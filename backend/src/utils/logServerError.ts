const errorNames = new Set([
    "CastError", "MongoBulkWriteError", "MongoNetworkError", "MongoNetworkTimeoutError",
    "MongoServerError", "MongoServerSelectionError", "MongooseServerSelectionError",
    "MongoWriteConcernError", "SyntaxError", "TimeoutError", "TypeError", "ValidationError",
]);

const errorCodes = new Set<string | number>([
    13, 18, 50, 64, 91, 112, 121, 11000,
    "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ENETUNREACH", "ENOTFOUND", "ETIMEDOUT",
]);

export function logServerError(operation: string, error: unknown) {
    const details = typeof error === "object" && error !== null
        ? error as { name?: unknown; code?: unknown }
        : {};
    const { name, code } = details;
    const errorType = typeof name === "string" && errorNames.has(name) ? name : "Error";

    // Driver and provider messages can contain credentials and request or document values.
    if ((typeof code === "string" || typeof code === "number") && errorCodes.has(code)) {
        console.error(operation, { errorType, code });
    } else {
        console.error(operation, { errorType });
    }
}
