import type { ErrorRequestHandler } from "express";
import { logServerError } from "../utils/logServerError";

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express detects error middleware by its four parameters.
export const apiError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) {
        res.destroy();
        return;
    }
    switch (error?.type) {
        case "entity.parse.failed":
        case "request.aborted":
        case "request.size.invalid":
            res.status(400).json({ msg: "Invalid request body." });
            return;
        case "entity.too.large":
        case "parameters.too.many":
            res.status(413).json({ msg: "Request body is too large." });
            return;
        case "encoding.unsupported":
        case "charset.unsupported":
            res.status(415).json({ msg: "Unsupported request encoding." });
            return;
    }

    logServerError("Handle API request failed", error);
    res.status(500).json({ msg: "Internal server error." });
};
