import { model, Schema } from "mongoose";

const imageDeletionSchema = new Schema({
    _id: { type: String, required: true },
    uploadTag: String,
    uploadedPublicId: String,
    nextAttemptAt: { type: Date, required: true, index: true },
    attempts: { type: Number, required: true, default: 0 },
}, { timestamps: true });

export const ImageDeletion = model("ImageDeletion", imageDeletionSchema);
