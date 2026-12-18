/* eslint-env node */
/* eslint @typescript-eslint/no-var-requires: "off" */
const assert = require("node:assert/strict");
const { test, mock } = require("node:test");
const path = require("node:path");

require("ts-node").register({ project: path.join(__dirname, "../tsconfig.json") });
mock.method(require("dotenv"), "config", () => ({}));
const { apiError } = require("../src/middleware/apiError");
const { validateSchema } = require("../src/middleware/schema-validation");
const { productSchema } = require("../src/schemas/newProductSchema");
const { getArchive } = require("../src/controllers/archiveController");
const { Archive } = require("../src/models/archive");

const marker = "fixture-account@private.invalid";

function response() {
    return {
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
}

test("malformed and oversized request bodies have fixed responses and create no error logs", (t) => {
    const logs = t.mock.method(console, "error", () => {});
    for (const [type, status, msg] of [
        ["entity.parse.failed", 400, "Invalid request body."],
        ["entity.too.large", 413, "Request body is too large."],
    ]) {
        const res = response();
        apiError(Object.assign(new Error(marker), { type, body: marker }), {}, res, () => assert.fail());
        assert.equal(res.statusCode, status);
        assert.deepEqual(res.body, { msg });
    }
    assert.equal(logs.mock.callCount(), 0);
});

test("invalid product field values are not reflected in validation responses", async (t) => {
    const logs = t.mock.method(console, "error", () => {});
    const req = { body: { calories: marker } };
    const res = response();
    for (const validate of productSchema) await validate.run(req);
    validateSchema(req, res, () => assert.fail());
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { msg: "Check the submitted product fields." });
    assert.equal(logs.mock.callCount(), 0);
});

test("failed archive queries log only the fixed operation and allowed driver metadata", async (t) => {
    const logs = t.mock.method(console, "error", () => {});
    t.mock.method(Archive, "find", async () => {
        throw Object.assign(new Error(marker), { name: "MongoServerError", code: 91, cause: { email: marker } });
    });
    const res = response();
    await getArchive({ userId: marker }, res);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { msg: "Could not load archive." });
    assert.deepEqual(logs.mock.calls[0].arguments, ["Read archive failed", { errorType: "MongoServerError", code: 91 }]);
});

test("the API error handler omits arbitrary names, codes and nested error values", (t) => {
    const logs = t.mock.method(console, "error", () => {});
    const res = response();
    apiError(Object.assign(new Error(marker), { name: marker, code: marker, cause: new Error(marker) }), {}, res, () => assert.fail());
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { msg: "Internal server error." });
    assert.deepEqual(logs.mock.calls[0].arguments, ["Handle API request failed", { errorType: "Error" }]);
});
