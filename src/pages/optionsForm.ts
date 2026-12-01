import {
   DEFAULT_LIMIT_VALUES,
   KCAL_PER_GRAM,
   gramsFromEnergyShare,
   mapEnergyNutrients,
   type EnergyNutrient,
   type LimitValues,
} from "../../backend/src/models/limitValues";
import type { Options } from "../context/OptionContext";
import { Nutrient } from "../types/Nutrient";

export const MACRONUTRIENTS = [Nutrient.Carbohydrates, Nutrient.Fat, Nutrient.Protein] as const;
type LimitInputs = Record<keyof LimitValues, string>;

const legacyPrecisions = [1, 100, 1_000_000];

function limitInputs(calories: number, salt: number, percentage: (nutrient: EnergyNutrient) => number) {
   return {
      calories: String(calories),
      salt: String(salt),
      ...mapEnergyNutrients((nutrient) => String(percentage(nutrient))),
   };
}

function percentageFromShare(share: number) {
   return Number((share * 100).toPrecision(15));
}

export const defaultInputs = limitInputs(
   DEFAULT_LIMIT_VALUES.calories,
   DEFAULT_LIMIT_VALUES.salt,
   (nutrient) => percentageFromShare(DEFAULT_LIMIT_VALUES[nutrient]),
);

function legacyShareRange(limits: LimitValues, nutrient: EnergyNutrient, precision: number, cap = 100) {
   const grams = limits[nutrient];
   const pointsPerGram = (KCAL_PER_GRAM[nutrient] * 100 * precision) / limits.calories;
   // The old record only retains rounded grams. Keep inferred shares inside that gram's rounding interval.
   let min = Math.max(1, Math.ceil((grams - 0.5) * pointsPerGram));
   let max = Math.ceil((grams + 0.5) * pointsPerGram) - 1;

   // Check both boundaries with the same floating-point calculation used when saving.
   if (min > 1 && recoversGrams(limits, nutrient, (min - 1) / precision)) min -= 1;
   if (!recoversGrams(limits, nutrient, min / precision)) min += 1;
   if (recoversGrams(limits, nutrient, (max + 1) / precision)) max += 1;
   if (!recoversGrams(limits, nutrient, max / precision)) max -= 1;

   const capPoints = Math.round(cap * precision);
   max = Math.min(max, capPoints / precision > cap ? capPoints - 1 : capPoints);
   const points = Math.min(max, Math.max(min, Math.round(grams * pointsPerGram)));
   return { nutrient, min, max, points };
}

function recoversGrams(limits: LimitValues, nutrient: EnergyNutrient, percent: number) {
   return gramsFromEnergyShare(limits.calories, percent / 100, nutrient) === limits[nutrient];
}

function inferLegacyMacroSplit(limits: LimitValues) {
   for (const precision of legacyPrecisions) {
      const ranges = MACRONUTRIENTS.map((nutrient) => legacyShareRange(limits, nutrient, precision));
      if (ranges.some(({ min, max }) => min > max)) continue;

      let remaining = 100 * precision - ranges.reduce((total, range) => total + range.points, 0);
      for (const range of ranges) {
         const adjustment = Math.min(range.max - range.points, Math.max(range.min - range.points, remaining));
         range.points += adjustment;
         remaining -= adjustment;
      }

      if (remaining === 0 && ranges.every(({ nutrient, points }) => recoversGrams(limits, nutrient, points / precision))) {
         const [carbohydrates, fat, protein] = ranges.map(({ points }) => points / precision);
         return { carbohydrates, fat, protein };
      }
   }
}

function inferLegacySubset(limits: LimitValues, nutrient: EnergyNutrient, cap: number) {
   for (const precision of legacyPrecisions) {
      const { min, max, points } = legacyShareRange(limits, nutrient, precision, cap);
      const percent = points / precision;
      if (min <= max && recoversGrams(limits, nutrient, percent)) return percent;
   }
}

export function savedInputs(limits: Options): LimitInputs {
   const { calories, salt, energyShares } = limits;
   const savedPercentages = energyShares && mapEnergyNutrients((nutrient) => percentageFromShare(energyShares[nutrient]));
   if (savedPercentages && Object.values(savedPercentages).every(Number.isFinite)) {
      return limitInputs(calories, salt, (nutrient) => savedPercentages[nutrient]);
   }

   const estimated = mapEnergyNutrients((nutrient) => (
      calories > 0 ? Number(((limits[nutrient] * KCAL_PER_GRAM[nutrient] * 100) / calories).toFixed(2)) : 0
   ));
   const split = calories > 0 ? inferLegacyMacroSplit(limits) : undefined;
   const percentages = split ? {
      ...split,
      saturatedFat: inferLegacySubset(limits, "saturatedFat", split.fat) ?? estimated.saturatedFat,
      sugar: inferLegacySubset(limits, "sugar", split.carbohydrates) ?? estimated.sugar,
   } : estimated;

   return limitInputs(calories, salt, (nutrient) => percentages[nutrient]);
}

export function parseLimitInputs(inputs: LimitInputs): LimitValues {
   return {
      calories: Number(inputs.calories),
      salt: Number(inputs.salt),
      ...mapEnergyNutrients((nutrient) => Number(inputs[nutrient])),
   };
}

export function limitsPayload(values: LimitValues): LimitValues {
   return {
      calories: values.calories,
      salt: values.salt,
      ...mapEnergyNutrients((nutrient) => values[nutrient] / 100),
   };
}

export function macroTotal(values: LimitValues) {
   return Number((values.carbohydrates + values.fat + values.protein).toFixed(6));
}

export function previewGrams(values: LimitValues, nutrient: EnergyNutrient) {
   const percent = values[nutrient];
   if (!Number.isFinite(values.calories) || values.calories <= 0 || !Number.isFinite(percent) || percent <= 0 || percent > 100) return null;
   return gramsFromEnergyShare(values.calories, percent / 100, nutrient);
}

export function validateLimits(values: LimitValues) {
   if (Object.values(values).some((value) => !Number.isFinite(value) || value <= 0)) {
      return "Enter a value greater than 0 in every field.";
   }
   if (values.calories <= 100) return "Calories must be greater than 100 kcal/day.";
   if (macroTotal(values) !== 100) return "Carbohydrates, fat and protein must add up to 100%.";
   if (values.saturatedFat > values.fat) return "Saturated fat cannot exceed your fat target.";
   if (values.sugar > values.carbohydrates) return "Sugar cannot exceed your carbohydrate target.";
   return "";
}
