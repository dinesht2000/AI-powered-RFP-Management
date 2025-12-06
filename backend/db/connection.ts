import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URI is not set");
}

// Mongoose connection options
const mongooseOptions = {
  maxPoolSize: 20,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  connectTimeoutMS: 10000, // 10 seconds to establish connection
  heartbeatFrequencyMS: 10000, // Send heartbeat every 10 seconds
  retryWrites: true,
  retryReads: true,
};

// Connect to MongoDB
export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(mongoUri, mongooseOptions);
    console.log("✅ Connected to MongoDB database");
  } catch (error) {
    console.error("❌ Error connecting to MongoDB:", error);
    throw error;
  }
};

// Handle connection events
mongoose.connection.on("connected", () => {
  console.log("✅ Mongoose connected to MongoDB");
});

mongoose.connection.on("error", (err) => {
  console.error("❌ Mongoose connection error:", err);
});

mongoose.connection.on("disconnected", () => {
  console.log("⚠️  Mongoose disconnected from MongoDB");
});

// Handle connection close
mongoose.connection.on("close", () => {
  console.log("⚠️  MongoDB connection closed");
});

// Handle reconnection
mongoose.connection.on("reconnected", () => {
  console.log("✅ Mongoose reconnected to MongoDB");
});

// Graceful shutdown
export const closeConnection = async (): Promise<void> => {
  try {
    await mongoose.connection.close();
    console.log("Database connection closed");
  } catch (error) {
    console.error("Error closing database connection:", error);
    throw error;
  }
};

// Export mongoose for use in models
export { mongoose };
