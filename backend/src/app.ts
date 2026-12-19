import cors from "cors";
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { environment } from "./config/environment.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingRouter } from "./modules/bookings/booking.routes.js";
import { transporterRouter } from "./modules/transporters/transporter.routes.js";
import { tripRouter } from "./modules/trips/trip.routes.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    credentials: true,
    origin: (origin, callback) => {
      if (!origin || environment.allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(
        Object.assign(new Error("Origin is not allowed"), {
          statusCode: 403,
          code: "ORIGIN_NOT_ALLOWED",
        }),
      );
    },
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(
  "/api/v1/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "logistics-api",
  });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1", tripRouter);
app.use("/api/v1", bookingRouter);
app.use("/api/v1", transporterRouter);

const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  const status = error.statusCode ?? 500;
  response.status(status).json({
    error: {
      code: error.code ?? "INTERNAL_SERVER_ERROR",
      message:
        process.env.NODE_ENV === "production"
          ? "An unexpected error occurred"
          : error.message,
    },
  });
};

app.use(errorHandler);
