import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "logistics-api",
  });
});

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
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
