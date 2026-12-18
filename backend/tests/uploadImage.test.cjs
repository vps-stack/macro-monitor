/* eslint-env node */
/* eslint @typescript-eslint/no-var-requires: "off" */
const assert = require("node:assert/strict");
const { test, mock } = require("node:test");
const path = require("node:path");

require("ts-node").register({ project: path.join(__dirname, "../tsconfig.json") });
mock.method(require("dotenv"), "config", () => ({}));
const mongoose = require("mongoose");
const { cloudinary } = require("../src/cloudinary/cloudinary");
const { Food } = require("../src/models/nutrients");
const { ImageDeletion } = require("../src/models/imageDeletion");
const { uploadImage } = require("../src/controllers/nutrientsController");
const { processImageDeletions } = require("../src/cloudinary/imageDeletion");

const unexpected = () => { throw new Error("Unmocked external operation"); };
mock.method(cloudinary.uploader, "upload", unexpected);
mock.method(cloudinary.uploader, "destroy", unexpected);
mock.method(cloudinary.api, "resources_by_tag", unexpected);
mock.method(mongoose.connection, "transaction", unexpected);
for (const method of ["exists", "findOne"]) mock.method(Food, method, unexpected);
for (const method of ["create", "bulkWrite", "findOneAndUpdate", "deleteOne", "updateOne"]) {
    mock.method(ImageDeletion, method, unexpected);
}

const ownerId = "aaaaaaaaaaaaaaaaaaaaaaaa";
const foodId = "111111111111111111111111";
const privateMarker = "fixture@private.invalid";
const imageData = "data:image/png;base64,fixture";
const session = { fixture: true };

function uploadFixture(t, options = {}) {
    const calls = [];
    const food = {
        _id: foodId, userId: ownerId, image: options.hasImage === false ? undefined : "original-image",
        save: t.mock.fn(async () => { calls.push("save product"); }),
    };
    const exists = t.mock.method(Food, "exists", async (filter) => {
        return filter._id === foodId && filter.userId === ownerId ? { _id: foodId } : null;
    });
    const find = t.mock.method(Food, "findOne", () => ({ session: async (actual) => {
        assert.equal(actual, session);
        return options.deletedMeanwhile ? null : food;
    } }));
    const reserve = t.mock.method(ImageDeletion, "create", async () => { calls.push("reserve upload"); });
    const upload = t.mock.method(cloudinary.uploader, "upload", async (_, params) => {
        calls.push("upload");
        if (options.uploadError) throw new Error(privateMarker);
        return { public_id: (options.prefix ?? "") + params.public_id };
    });
    t.mock.method(mongoose.connection, "transaction", async (callback) => {
        const result = await callback(session);
        if (options.commitError) throw new Error(privateMarker);
        return result;
    });
    const keep = t.mock.method(ImageDeletion, "deleteOne", async () => {
        calls.push("remove reservation");
        return { deletedCount: 1 };
    });
    const queue = t.mock.method(ImageDeletion, "bulkWrite", async () => { calls.push("queue old image"); });
    const expedite = t.mock.method(ImageDeletion, "updateOne", async () => { calls.push("expedite reserved upload"); });
    const logs = t.mock.method(console, "error", () => {});
    const req = { userId: ownerId, params: { id: foodId }, body: { image: imageData, previousImage: "someone-elses-image" } };
    const res = { status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
    return { req, res, calls, exists, find, reserve, upload, keep, queue, expedite, logs };
}

for (const [label, id] of [["another user's product", "222222222222222222222222"], ["an invalid product ID", "invalid"]]) {
    test(`${label} cannot reserve, upload, or delete an image`, async (t) => {
        const f = uploadFixture(t);
        f.req.params.id = id;
        await uploadImage(f.req, f.res);
        assert.equal(f.res.statusCode, 404);
        assert.deepEqual(f.calls, []);
    });
}

test("replacement reserves a unique ID, atomically queues the stored image and ignores the supplied previous ID", async (t) => {
    const f = uploadFixture(t);
    await uploadImage(f.req, f.res);
    assert.equal(f.res.statusCode, 200);
    const id = f.res.body.image;
    assert.match(id, /^[\da-f-]{36}$/);
    assert.equal(f.reserve.mock.calls[0].arguments[0]._id, id);
    assert.deepEqual(f.exists.mock.calls[0].arguments, [{ _id: foodId, userId: ownerId }]);
    assert.deepEqual(f.find.mock.calls[0].arguments, [{ _id: foodId, userId: ownerId }]);
    assert.match(f.upload.mock.calls[0].arguments[0], /^data:image\//);
    assert.equal(f.upload.mock.calls[0].arguments[1].public_id, id);
    assert.deepEqual(f.upload.mock.calls[0].arguments[1].tags, [f.reserve.mock.calls[0].arguments[0].uploadTag]);
    assert.equal(f.upload.mock.calls[0].arguments[1].overwrite, false);
    assert.equal(f.upload.mock.calls[0].arguments[1].backup, false);
    assert.equal(f.keep.mock.calls[0].arguments[1].session, session);
    const [operations, settings] = f.queue.mock.calls[0].arguments;
    assert.equal(settings.session, session);
    assert.deepEqual(operations.map((op) => op.updateOne.filter._id), ["original-image"]);
    assert.deepEqual(f.calls, ["reserve upload", "upload", "save product", "remove reservation", "queue old image"]);
});

test("a Cloudinary preset folder is preserved without losing the upload reservation", async (t) => {
    const f = uploadFixture(t, { prefix: "preset-folder/" });
    await uploadImage(f.req, f.res);
    const reservation = f.reserve.mock.calls[0].arguments[0]._id;
    assert.equal(f.res.statusCode, 200);
    assert.equal(f.res.body.image, `preset-folder/${reservation}`);
    assert.equal(f.keep.mock.calls[0].arguments[0]._id, reservation);
});

test("the first upload queues no image from the client request", async (t) => {
    const f = uploadFixture(t, { hasImage: false });
    await uploadImage(f.req, f.res);
    assert.equal(f.res.statusCode, 200);
    assert.equal(f.queue.mock.callCount(), 0);
});

test("uploads of remote URLs cannot reach Cloudinary", async (t) => {
    const f = uploadFixture(t);
    f.req.body.image = "https://example.test/fixture.png";
    await uploadImage(f.req, f.res);
    assert.equal(f.res.statusCode, 400);
    assert.deepEqual(f.calls, []);
});

test("a failed upload leaves the pre-recorded ID for delayed cleanup without logging the provider message", async (t) => {
    const f = uploadFixture(t, { uploadError: true });
    await uploadImage(f.req, f.res);
    assert.equal(f.res.statusCode, 500);
    assert.deepEqual(f.calls, ["reserve upload", "upload"]);
    assert.ok(f.reserve.mock.calls[0].arguments[0].nextAttemptAt > new Date());
    assert.deepEqual(f.logs.mock.calls[0].arguments, ["Update product image failed", { errorType: "Error" }]);
    assert.ok(!JSON.stringify(f.res.body).includes(privateMarker));
});

for (const [label, options, status] of [
    ["the product is deleted during upload", { deletedMeanwhile: true }, 404],
    ["the transaction commit fails or loses its acknowledgement", { commitError: true }, 500],
]) {
    test(`${label}: expedite only the existing upload reservation`, async (t) => {
        const f = uploadFixture(t, options);
        await uploadImage(f.req, f.res);
        assert.equal(f.res.statusCode, status);
        const id = f.reserve.mock.calls[0].arguments[0]._id;
        assert.deepEqual(f.expedite.mock.calls[0].arguments[0], { _id: id, attempts: 0 });
        assert.equal(f.expedite.mock.calls[0].arguments.length, 2);
        assert.equal(f.calls.at(-1), "expedite reserved upload");
    });
}

test("the worker defers referenced images, retries failures and acknowledges confirmed deletions", async (t) => {
    const queue = ["referenced", "network-failure", "unconfirmed", "already-absent", "deleted"];
    const claim = t.mock.method(ImageDeletion, "findOneAndUpdate", async () => {
        const _id = queue.shift();
        return _id ? { _id, attempts: 3 } : null;
    });
    t.mock.method(Food, "exists", async ({ image }) => image === "referenced" ? { _id: foodId } : null);
    const destroy = t.mock.method(cloudinary.uploader, "destroy", async (id) => {
        if (id === "network-failure") throw Object.assign(new Error(privateMarker), { code: "ECONNRESET" });
        return { result: { unconfirmed: "unknown", "already-absent": "not found", deleted: "ok" }[id] };
    });
    const retry = t.mock.method(ImageDeletion, "updateOne", async () => {});
    const complete = t.mock.method(ImageDeletion, "deleteOne", async () => {});
    const logs = t.mock.method(console, "error", () => {});

    await processImageDeletions();

    assert.deepEqual(claim.mock.calls[0].arguments[1].$inc, { attempts: 1 });
    assert.deepEqual(destroy.mock.calls.map(({ arguments: args }) => args[0]), ["network-failure", "unconfirmed", "already-absent", "deleted"]);
    for (const { arguments: args } of destroy.mock.calls) {
        assert.deepEqual(args[1], { resource_type: "image", type: "upload", invalidate: true, timeout: 30_000 });
    }
    assert.deepEqual(retry.mock.calls.map(({ arguments: args }) => args[0]),
        ["referenced", "network-failure", "unconfirmed"].map((_id) => ({ _id, attempts: 3 })));
    assert.deepEqual(complete.mock.calls.map(({ arguments: args }) => args[0]),
        ["already-absent", "deleted"].map((_id) => ({ _id, attempts: 3 })));
    assert.deepEqual(logs.mock.calls[0].arguments, ["Cloudinary image deletion failed", { errorType: "Error", code: "ECONNRESET" }]);
    assert.ok(!JSON.stringify(logs.mock.calls).includes(privateMarker));
});

test("the worker resolves a timed-out upload with a preset folder by its recorded tag", async (t) => {
    const jobs = [{ _id: "uploaded-id", attempts: 1, uploadTag: "unique-upload-tag" }];
    t.mock.method(ImageDeletion, "findOneAndUpdate", async () => jobs.shift());
    const lookup = t.mock.method(cloudinary.api, "resources_by_tag", async () => ({ resources: [{ public_id: "preset-folder/uploaded-id" }] }));
    const exists = t.mock.method(Food, "exists", async () => null);
    const destroy = t.mock.method(cloudinary.uploader, "destroy", async () => ({ result: "ok" }));
    const complete = t.mock.method(ImageDeletion, "deleteOne", async () => {});

    await processImageDeletions();

    assert.equal(lookup.mock.calls[0].arguments[0], "unique-upload-tag");
    assert.deepEqual(exists.mock.calls[0].arguments, [{ image: "preset-folder/uploaded-id" }]);
    assert.equal(destroy.mock.calls[0].arguments[0], "preset-folder/uploaded-id");
    assert.deepEqual(complete.mock.calls[0].arguments, [{ _id: "uploaded-id", attempts: 1 }]);
});
