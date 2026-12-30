import express, { Express, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { authenticate, buyer } from "./middleware/access";
import rfpsRouter from "./routes/rfps";
import vendorsRouter from "./routes/vendors";
import emailsRouter from "./routes/emails";
import proposalsRouter from "./routes/proposals";

export function createApp(): Express {
  const app: Express = express();
  const origin = process.env.FRONTEND_URL || "http://localhost:3000";

  // Middleware
  app.use(helmet());
  app.use(cors({ origin }));
  app.use(morgan("dev"));
  app.use("/api", authenticate(process.env.RFP_USERS_JSON, origin));
  app.get("/api/session", (_req, res) => { res.json({ data: res.locals.user }); });
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Request timeout middleware (30 seconds)
  app.use((req: Request, res: Response, next) => {
    const timeout = 30000; // 30 seconds
    req.setTimeout(timeout, () => {
      if (!res.headersSent) {
        res.status(408).json({ error: "Request timeout" });
      }
    });
    next();
  });

  // Health check route
  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", message: "Server is running" });
  });

  // API routes
  app.get("/api", (_req: Request, res: Response) => {
    res.json({ message: "API is working" });
  });

  app.use("/api/rfps", rfpsRouter);
  app.use("/api/vendors", vendorsRouter);
  app.use("/api/emails", buyer, emailsRouter);
  app.use("/api/proposals", proposalsRouter);

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "Route not found" });
  });

  // Error handler
  app.use(
    (err: Error, _req: Request, res: Response, next: express.NextFunction) => {
      // Don't send response if headers already sent
      if (res.headersSent) {
        return next(err);
      }

      console.error("Error:", err.message);
      if (process.env.NODE_ENV === "development") {
        console.error("Stack:", err.stack);
      }

      // Handle specific error types
      if (err.name === "ValidationError") {
        return res.status(400).json({ error: err.message });
      }

      if (err.name === "CastError" || err.message.includes("ObjectId")) {
        return res.status(400).json({ error: "Invalid ID format" });
      }

      if (err.message.includes("timeout") || err.message.includes("ETIMEDOUT")) {
        return res.status(408).json({ error: "Request timeout" });
      }

      if (err.message.includes("ECONNRESET") || err.message.includes("socket hang up")) {
        return res.status(503).json({ error: "Connection error. Please try again." });
      }

      // Default error response
      res.status(500).json({
        error: process.env.NODE_ENV === "development" ? err.message : "Something went wrong!",
      });
      next();
    }
  );

  return app;
}
