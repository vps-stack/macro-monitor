import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

export const connectDatabase = async (): Promise<void> => {
    const mongoUrl = process.env.MONGO_URL;
    if (!mongoUrl) {
        throw new Error("MONGO_URL is not configured.");
    }

    await mongoose.connect(mongoUrl, { dbName: process.env.DATABASE });
};
