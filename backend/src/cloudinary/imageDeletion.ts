import type { ClientSession } from "mongoose";
import { ImageDeletion } from "../models/imageDeletion";
import { Food } from "../models/nutrients";
import { logServerError } from "../utils/logServerError";
import { cloudinary } from "./cloudinary";

const minute = 60_000;
const uploadGracePeriod = 60 * minute;
const leaseDuration = 2 * minute;
const batchSize = 10;
const destroyOptions = { resource_type: "image", type: "upload", invalidate: true, timeout: 30_000 } as const;

export async function reserveUpload(publicId: string) {
    const uploadTag = `macromonitor-upload-${publicId}`;
    await ImageDeletion.create({ _id: publicId, uploadTag, nextAttemptAt: new Date(Date.now() + uploadGracePeriod) });
    return uploadTag;
}

export async function keepUpload(publicId: string, session: ClientSession) {
    const result = await ImageDeletion.deleteOne({
        _id: publicId,
        attempts: 0,
        nextAttemptAt: { $gt: new Date() },
    }, { session });
    if (result.deletedCount !== 1) throw new Error("Upload reservation expired");
}

export async function queueImageDeletions(images: (string | undefined)[], session: ClientSession) {
    const ids = [...new Set(images.filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return;

    const now = new Date();
    await ImageDeletion.bulkWrite(ids.map((_id) => ({
        updateOne: {
            filter: { _id },
            update: { $setOnInsert: { nextAttemptAt: now, attempts: 0 } },
            upsert: true,
        },
    })), { session });
}

export async function expediteUploadDeletion(reservation: string, uploadedPublicId: string) {
    // No upsert. If a commit succeeded but its acknowledgement was lost, its reservation is gone.
    await ImageDeletion.updateOne({ _id: reservation, attempts: 0 }, {
        $set: { uploadedPublicId },
        $min: { nextAttemptAt: new Date() },
    });
}

async function getDeletionTarget(job: { _id: string; uploadedPublicId?: string | null; uploadTag?: string | null }) {
    if (job.uploadedPublicId) return job.uploadedPublicId;
    if (!job.uploadTag) return job._id;

    // A preset can add a folder to the ID. Recover timed-out uploads by their unique tag.
    const lookup = await cloudinary.api.resources_by_tag(job.uploadTag, {
        resource_type: "image", type: "upload", max_results: 2,
    });
    // The SDK declares a tuple, but an Admin API lookup can also return an empty array.
    const resources: { public_id: string }[] = lookup.resources;
    if (!Array.isArray(resources) || resources.length > 1 || lookup.next_cursor) {
        throw new Error("Upload reservation has an ambiguous deletion target");
    }
    if (resources.length === 0) return job._id;
    const publicId = resources[0].public_id;
    if (!publicId) throw new Error("Upload reservation lookup returned no public ID");
    return publicId;
}

export async function processImageDeletions() {
    for (let index = 0; index < batchSize; index++) {
        const now = new Date();
        const job = await ImageDeletion.findOneAndUpdate(
            { nextAttemptAt: { $lte: now } },
            { $set: { nextAttemptAt: new Date(now.getTime() + leaseDuration) }, $inc: { attempts: 1 } },
            { sort: { nextAttemptAt: 1 }, new: true },
        );
        if (!job) return;

        const lease = { _id: job._id, attempts: job.attempts };
        let retryDelay = 5 * minute;
        try {
            const publicId = await getDeletionTarget(job);
            // Legacy products can share an ID. Wait for the last reference to disappear.
            if (!await Food.exists({ image: publicId })) {
                const { result } = await cloudinary.uploader.destroy(publicId, destroyOptions);
                if (result !== "ok" && result !== "not found") throw new Error("Image deletion unconfirmed");
                await ImageDeletion.deleteOne(lease);
                continue;
            }
        } catch (error) {
            logServerError("Cloudinary image deletion failed", error);
            retryDelay = Math.min(2 ** Math.min(job.attempts - 1, 9), 360) * minute;
        }

        await ImageDeletion.updateOne(lease, { $set: { nextAttemptAt: new Date(Date.now() + retryDelay) } });
    }
}

export function startImageDeletionWorker() {
    const poll = async () => {
        try {
            await processImageDeletions();
        } catch (error) {
            logServerError("Image deletion queue polling failed", error);
        } finally {
            setTimeout(poll, 15_000).unref();
        }
    };
    void poll();
}
