import {Schema, model} from "mongoose";
import {
    DEFAULT_LIMIT_VALUES,
    gramsFromEnergyShare,
    mapEnergyNutrients,
    type LimitValues,
    type NutrientValues,
} from "./limitValues";

type Options = LimitValues & {
    userId: string;
    energyShares?: NutrientValues;
};

const optionsSchema = new Schema({
    userId: {type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true},
    calories:{type:Number, default: DEFAULT_LIMIT_VALUES.calories},
    carbohydrates:{type:Number, default: DEFAULT_LIMIT_VALUES.carbohydrates},
    fat:{type:Number, default: DEFAULT_LIMIT_VALUES.fat},
    protein:{type:Number, default: DEFAULT_LIMIT_VALUES.protein},
    saturatedFat:{type:Number, default: DEFAULT_LIMIT_VALUES.saturatedFat},
    sugar:{type:Number, default: DEFAULT_LIMIT_VALUES.sugar},
    salt:{type:Number, default: DEFAULT_LIMIT_VALUES.salt},
    energyShares: mapEnergyNutrients(() => Number),
});

optionsSchema.pre('save', function(next) {
    if (this.calories) {
        const energyShares = mapEnergyNutrients((nutrient) => this[nutrient]);
        const grams = mapEnergyNutrients((nutrient) =>
            gramsFromEnergyShare(this.calories, energyShares[nutrient], nutrient)
        );
        this.set({ ...grams, energyShares });
    }
    next();
});

export const Options = model<Options>("Options", optionsSchema);
