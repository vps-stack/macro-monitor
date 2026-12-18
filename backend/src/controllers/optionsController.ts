import { Request, Response } from "express";
import { Options } from "../models/options";
import { AuthRequest } from "../middleware/auth"; // Reuse shared interface
import { gramsFromEnergyShare, mapEnergyNutrients } from "../models/limitValues";
import { logServerError } from "../utils/logServerError";

export const createOptions = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;

    try {
        const count = await Options.countDocuments({ userId: authReq.userId });

        if (count === 0) {
            const options = new Options({
                ...authReq.body,
                userId: authReq.userId,
            });
            const response = await options.save();
            res.status(201).json({ msg: "Options created", data: response });
            return 
        }
        res.status(409).json({ msg: "Options already created!" });
        return 
    } catch (error) {
        logServerError("Create nutrition targets failed", error);
        res.status(500).json({ msg: "Could not save nutrition targets." });
    }
};

export const updateOptions = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;

    try {
        const { id, calories, salt } = authReq.body;

        const energyShares = mapEnergyNutrients((nutrient) => Number(authReq.body[nutrient]));
        const grams = mapEnergyNutrients((nutrient) =>
            gramsFromEnergyShare(Number(calories), energyShares[nutrient], nutrient)
        );

        const response = await Options.findOneAndUpdate(
            { _id: id, userId: authReq.userId },
            { calories: Number(calories), ...grams, salt: Number(salt), energyShares },
            { new: true }
        );

        res.status(200).json({ msg: "Options updated", data: response });
    } catch (error) {
        logServerError("Update nutrition targets failed", error);
        res.status(500).json({ msg: "Could not update nutrition targets." });
    }
};

export const getAllOptions = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;

    try {
        const data = await Options.find({ userId: authReq.userId });
        res.status(200).send(data);
    } catch (error) {
        logServerError("Read nutrition targets failed", error);
        res.status(500).json({ msg: "Could not load nutrition targets." });
    }
};
