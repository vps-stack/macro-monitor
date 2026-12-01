export const KCAL_PER_GRAM = {
    carbohydrates: 4,
    fat: 9,
    protein: 4,
    saturatedFat: 9,
    sugar: 4,
} as const;

export type EnergyNutrient = keyof typeof KCAL_PER_GRAM;
export type NutrientValues = Record<EnergyNutrient, number>;
export type LimitValues = NutrientValues & { calories: number; salt: number };

export const DEFAULT_LIMIT_VALUES: Readonly<LimitValues> = {
    calories: 2000,
    carbohydrates: 0.55,
    fat: 0.3,
    protein: 0.15,
    saturatedFat: 0.1,
    sugar: 0.1,
    salt: 6,
};

export function mapEnergyNutrients<Value>(getValue: (nutrient: EnergyNutrient) => Value) {
    return {
        carbohydrates: getValue("carbohydrates"),
        fat: getValue("fat"),
        protein: getValue("protein"),
        saturatedFat: getValue("saturatedFat"),
        sugar: getValue("sugar"),
    };
}

export function gramsFromEnergyShare(calories: number, share: number, nutrient: EnergyNutrient) {
    return Math.round((calories * share) / KCAL_PER_GRAM[nutrient]);
}
