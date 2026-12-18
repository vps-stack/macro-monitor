import express from "express";
import dotenv from "dotenv";
dotenv.config();
import foodRouter from "./routes/foodRouter";
import optionsRouter from "./routes/optionsRouter";
import consumptionRouter from "./routes/consumptionRouter";
import archiveRouter from "./routes/archiveRouter";
import authRouter from "./routes/authRouter";
import { connectDatabase } from "./utils/mongodb";
import cors from "cors";
import cookieParser from "cookie-parser";
import { generalLimiter } from "./middleware/rate-limiter";
import helmet from "helmet";
import { apiError } from "./middleware/apiError";
import { startImageDeletionWorker } from "./cloudinary/imageDeletion";
import { logServerError } from "./utils/logServerError";

const app = express();

app.use(helmet());
app.use(cookieParser());
const PORT = process.env.PORT;

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true 
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.set('trust proxy', 1);

app.use(generalLimiter);

app.use("/api/", authRouter);
app.use("/api/", foodRouter);
app.use("/api/", optionsRouter);
app.use("/api/", consumptionRouter);
app.use("/api/", archiveRouter);
app.use("/api", (_req, res) => res.status(404).json({ msg: "API route not found." }));
app.use(apiError);

export const startServer = async (): Promise<void> => {
    try {
        await connectDatabase();
    } catch (error) {
        logServerError("MongoDB startup failed", error);
        process.exitCode = 1;
        return;
    }

    app.listen(PORT, () => {
        console.log("API server started");
        startImageDeletionWorker();
    });
};

if (require.main === module) {
    void startServer();
}
