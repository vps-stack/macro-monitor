/* eslint-env node */
/* eslint @typescript-eslint/no-var-requires: "off" */
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtemp, realpath, rm } = require("node:fs/promises");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { test, mock } = require("node:test");

const mongod = process.env.MACROMONITOR_TEST_MONGOD;

async function localReplica(t, mongoose) {
    const port = await new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.once("error", reject);
        probe.listen(0, "127.0.0.1", () => {
            const { port } = probe.address();
            probe.close(() => resolve(port));
        });
    });
    const tempRoot = await realpath(os.tmpdir());
    const dir = await mkdtemp(path.join(tempRoot, "macromonitor-mongo-test-"));
    const replica = "macromonitorTest";
    const address = `127.0.0.1:${port}`;
    const child = spawn(mongod, ["--bind_ip", "127.0.0.1", "--port", String(port), "--replSet", replica,
        "--dbpath", dir, "--logpath", path.join(dir, "mongod.log")], { windowsHide: true, stdio: "ignore" });
    const exited = new Promise((resolve) => child.once("close", resolve));
    const spawnFailed = new Promise((_, reject) => child.once("error", reject));
    t.after(async () => {
        await mongoose.disconnect();
        if (child.exitCode === null) child.kill();
        await exited;
        assert.equal(path.dirname(dir), tempRoot);
        assert.match(path.basename(dir), /^macromonitor-mongo-test-/);
        await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    });

    const client = new mongoose.mongo.MongoClient(`mongodb://${address}/?directConnection=true`, { serverSelectionTimeoutMS: 15_000 });
    try {
        await Promise.race([client.connect(), spawnFailed]);
        await client.db("admin").command({ replSetInitiate: { _id: replica, members: [{ _id: 0, host: address }] } });
    } finally {
        await client.close();
    }
    await mongoose.connect(`mongodb://${address}/macro_monitor_fixture?replicaSet=${replica}`, { serverSelectionTimeoutMS: 20_000 });
}

function response() {
    return {
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        end() { return this; },
        clearCookie(name) { this.clearedCookie = name; return this; },
    };
}

test("product and account image lifecycle commits and retries on a local MongoDB replica set", {
    timeout: 90_000,
    skip: !mongod && "Set MACROMONITOR_TEST_MONGOD to a local mongod executable",
}, async (t) => {
    require("ts-node").register({ project: path.join(__dirname, "../tsconfig.json") });
    mock.method(require("dotenv"), "config", () => ({}));
    const mongoose = require("mongoose");
    const { User } = require("../src/models/user");
    const { Food } = require("../src/models/nutrients");
    const { ImageDeletion } = require("../src/models/imageDeletion");
    const { cloudinary } = require("../src/cloudinary/cloudinary");
    const { processImageDeletions } = require("../src/cloudinary/imageDeletion");
    const { createFood, uploadImage, deleteFoodItem } = require("../src/controllers/nutrientsController");
    const { deleteAccount } = require("../src/controllers/authController");
    t.mock.method(cloudinary.uploader, "upload", async (_, options) => ({ public_id: `fixture-folder/${options.public_id}` }));
    t.mock.method(cloudinary.api, "resources_by_tag", () => assert.fail("Confirmed fixture uploads require no provider lookup"));
    const destroy = t.mock.method(cloudinary.uploader, "destroy", async () => ({ result: "ok" }));
    t.mock.method(console, "error", () => {});

    await localReplica(t, mongoose);
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    const owner = await User.create({ email: "owner@example.test", password: "fixture-password" });
    const other = await User.create({ email: "other@example.test", password: "fixture-password" });
    const nutrition = { calories: 1, carbohydrates: 1, fat: 1, protein: 1, saturatedFat: 1, sugar: 1, salt: 1 };
    const created = response();
    await createFood({ userId: owner.id, body: { ...nutrition, name: "Fixture product", image: "forged-id" } }, created);
    assert.equal(created.statusCode, 201);
    assert.equal(created.body.data.image, undefined);
    const productId = created.body.data.id;

    const shared = await Food.create({ ...nutrition, name: "Shared", userId: other.id, image: "shared-legacy-id" });
    await Food.findByIdAndUpdate(productId, { image: shared.image });
    const replacements = [response(), response()];
    await Promise.all(replacements.map((res) => uploadImage({
        userId: owner.id, params: { id: productId }, body: { image: "data:image/png;base64,fixture" },
    }, res)));
    for (const res of replacements) assert.equal(res.statusCode, 200);
    const latest = (await Food.findById(productId)).image;
    const obsolete = replacements.map(({ body }) => body.image).find((id) => id !== latest);
    assert.ok(obsolete);
    assert.deepEqual((await ImageDeletion.find().distinct("_id")).sort(), [obsolete, shared.image].sort());

    await processImageDeletions();
    assert.deepEqual(destroy.mock.calls.map(({ arguments: args }) => args[0]), [obsolete]);
    assert.ok(await ImageDeletion.exists({ _id: shared.image }));

    const removed = response();
    await deleteFoodItem({ userId: owner.id, body: { name: "Fixture product" } }, removed);
    assert.equal(removed.statusCode, 204);
    assert.equal(await Food.exists({ _id: productId }), null);
    destroy.mock.mockImplementation(async () => { throw new Error("transient fixture failure"); });
    await processImageDeletions();
    const retry = await ImageDeletion.findById(latest);
    assert.equal(retry.attempts, 1);
    assert.ok(retry.nextAttemptAt > new Date());
    destroy.mock.mockImplementation(async () => ({ result: "not found" }));
    await ImageDeletion.updateOne({ _id: latest }, { nextAttemptAt: new Date() });
    await processImageDeletions();
    assert.equal(await ImageDeletion.exists({ _id: latest }), null);

    const failQueue = t.mock.method(ImageDeletion, "bulkWrite", async () => { throw new Error("fixture queue failure"); });
    const rejected = response();
    const request = { userId: other.id, body: { password: "fixture-password" } };
    await deleteAccount(request, rejected);
    assert.equal(rejected.statusCode, 500);
    assert.ok(await User.exists({ _id: other.id }));
    assert.ok(await Food.exists({ _id: shared.id }));
    assert.equal(rejected.clearedCookie, undefined);
    failQueue.mock.restore();

    const deleted = response();
    await deleteAccount(request, deleted);
    assert.equal(deleted.statusCode, 200);
    assert.equal(deleted.clearedCookie, "jwt");
    assert.equal(await User.exists({ _id: other.id }), null);
    assert.equal(await Food.exists({ _id: shared.id }), null);
    assert.ok(await User.exists({ _id: owner.id }));
    await ImageDeletion.updateOne({ _id: shared.image }, { nextAttemptAt: new Date() });
    await processImageDeletions();
    assert.equal(await ImageDeletion.countDocuments(), 0);
    assert.ok(destroy.mock.calls.some(({ arguments: args }) => args[0] === shared.image && args[1].invalidate));
});
