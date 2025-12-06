import express, { Express, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";
import { connectDatabase } from "../db/connection";
import rfpsRouter from "./routes/rfps";
import vendorsRouter from "./routes/vendors";
import emailsRouter from "./routes/emails";
import proposalsRouter from "./routes/proposals";

// Load environment variables
dotenv.config();

const app: Express = express();
const PORT = process.env.PORT || 5500;

// Middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(morgan("dev"));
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
app.use("/api/emails", emailsRouter);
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

// Handle unhandled promise rejections
process.on("unhandledRejection", (reason: unknown) => {
  console.error("❌ Unhandled Promise Rejection:", reason);
  // Don't exit the process, just log the error
  // This prevents the server from crashing on unhandled promise rejections
});

// Handle uncaught exceptions
process.on("uncaughtException", (error: Error) => {
  console.error("❌ Uncaught Exception:", error);
  // Gracefully shutdown
  process.exit(1);
});

// Start server
const startServer = async () => {
  try {
    // Connect to database
    await connectDatabase();

    // Start listening
    const server = app.listen(PORT, () => {
      console.log(`🚀 Server is running on http://localhost:${PORT}`);
      console.log(`📝 Environment: ${process.env.NODE_ENV || "development"}`);
    });

    // Handle server errors
    server.on("error", (error: NodeJS.ErrnoException) => {
      if (error.syscall !== "listen") {
        throw error;
      }

      const bind = typeof PORT === "string" ? `Pipe ${PORT}` : `Port ${PORT}`;

      switch (error.code) {
        case "EACCES":
          console.error(`❌ ${bind} requires elevated privileges`);
          process.exit(1);
          break;
        case "EADDRINUSE":
          console.error(`❌ ${bind} is already in use`);
          process.exit(1);
          break;
        default:
          throw error;
      }
    });

    // Graceful shutdown
    const gracefulShutdown = async (signal: string) => {
      console.log(`\n${signal} received. Starting graceful shutdown...`);
      server.close(async () => {
        console.log("HTTP server closed.");
        try {
          const { closeConnection } = await import("../db/connection");
          await closeConnection();
          console.log("Database connection closed.");
          process.exit(0);
        } catch (error) {
          console.error("Error during shutdown:", error);
          process.exit(1);
        }
      });
    };

    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));
  } catch (error) {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
