import { randomUUID } from "node:crypto";
import { Request, Response } from "express";
import mongoose, { isObjectIdOrHexString } from "mongoose";
import { Food } from "../models/nutrients";
import { User } from "../models/user";
import { cloudinary } from "../cloudinary/cloudinary";
import { expediteUploadDeletion, keepUpload, queueImageDeletions, reserveUpload } from "../cloudinary/imageDeletion";
import { AuthRequest } from "../middleware/auth";
import { logServerError } from "../utils/logServerError";

export const createFood = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;

    try {
        const { name, calories, carbohydrates, fat, protein, saturatedFat, sugar, salt } = authReq.body;
        const food = await mongoose.connection.transaction(async (session) => {
            // Serialize new products with deletion of their owning account.
            const owner = await User.updateOne({ _id: authReq.userId }, { $inc: { foodWriteVersion: 1 } }, { session });
            if (owner.matchedCount !== 1) return null;

            const product = new Food({ userId: authReq.userId, name, calories, carbohydrates, fat, protein, saturatedFat, sugar, salt });
            return product.save({ session });
        });
        if (!food) {
            res.status(404).json({ msg: "User not found!" });
            return;
        }
        res.status(201).json({ msg: "Food created", data: food });
    } catch (error) {
        if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
            res.status(409).json({ msg: "A product with this name already exists." });
            return;
        }
        logServerError("Create product failed", error);
        res.status(500).json({ msg: "Could not create product." });
    }
};

export const getAllFood = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;

    try {
        const data = await Food.find({ userId: authReq.userId }).sort({ name: "ascending" });
        res.status(200).json(data);
    } catch (error) {
        logServerError("Read products failed", error);
        res.status(500).json({ msg: "Could not load products." });
    }
};

export const uploadImage = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;
    const { id } = authReq.params;
    const { image } = authReq.body;
    if (!isObjectIdOrHexString(id)) {
        res.status(404).json({ msg: "Food not found!" });
        return;
    }
    if (typeof image !== "string" || !image.startsWith("data:image/")) {
        res.status(400).json({ msg: "An image file is required." });
        return;
    }

    const foodFilter = { _id: id, userId: authReq.userId };
    const reservation = randomUUID();
    let uploadedPublicId: string | undefined;

    try {
        if (!await Food.exists(foodFilter)) {
            res.status(404).json({ msg: "Food not found!" });
            return;
        }

        // Record the ID before contacting Cloudinary, so a timeout or restart cannot lose it.
        const uploadTag = await reserveUpload(reservation);
        const asset = await cloudinary.uploader.upload(image, {
            upload_preset: process.env.CLOUDINARY_SIGNED_UPLOAD_PRESET,
            public_id: reservation,
            tags: [uploadTag],
            resource_type: "image",
            type: "upload",
            overwrite: false,
            backup: false,
            allowed_formats: ["jpg", "png", "jpeg", "gif", "svg"],
            timeout: 30_000,
        });
        if (!asset.public_id) throw new Error("Cloudinary returned no upload ID");
        const publicId = asset.public_id;
        uploadedPublicId = publicId;

        const response = await mongoose.connection.transaction(async (session) => {
            const food = await Food.findOne(foodFilter).session(session);
            if (!food) return null;

            const previousImage = food.image;
            food.image = publicId;
            await food.save({ session });
            await keepUpload(reservation, session);
            await queueImageDeletions([previousImage], session);
            return food;
        });
        if (!response) {
            await expediteUploadDeletion(reservation, publicId);
            res.status(404).json({ msg: "Food not found!" });
            return;
        }
        res.status(200).json(response);
    } catch (error) {
        if (uploadedPublicId) {
            try {
                await expediteUploadDeletion(reservation, uploadedPublicId);
            } catch (cleanupError) {
                logServerError("Expedite unused image deletion failed", cleanupError);
            }
        }
        logServerError("Update product image failed", error);
        res.status(500).json({ msg: "Image update failed!" });
    }
};

export const deleteFoodItem = async (req: Request, res: Response): Promise<void> => {
    const authReq = req as AuthRequest;
    const { name } = authReq.body;
    if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({ msg: "A product name is required." });
        return;
    }

    try {
        await mongoose.connection.transaction(async (session) => {
            const removed = await Food.findOneAndDelete({ name, userId: authReq.userId }, { session });
            await queueImageDeletions([removed?.image], session);
        });
        res.status(204).end();
    } catch (error) {
        logServerError("Delete product failed", error);
        res.status(500).json({ msg: "Could not delete product." });
    }
};
