"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mongoose = exports.closeConnection = exports.connectDatabase = void 0;
const mongoose_1 = __importDefault(require("mongoose"));
exports.mongoose = mongoose_1.default;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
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
const connectDatabase = async () => {
    try {
        await mongoose_1.default.connect(mongoUri, mongooseOptions);
        console.log("✅ Connected to MongoDB database");
    }
    catch (error) {
        console.error("❌ Error connecting to MongoDB:", error);
        throw error;
    }
};
exports.connectDatabase = connectDatabase;
// Handle connection events
mongoose_1.default.connection.on("connected", () => {
    console.log("✅ Mongoose connected to MongoDB");
});
mongoose_1.default.connection.on("error", (err) => {
    console.error("❌ Mongoose connection error:", err);
});
mongoose_1.default.connection.on("disconnected", () => {
    console.log("⚠️  Mongoose disconnected from MongoDB");
});
// Handle connection close
mongoose_1.default.connection.on("close", () => {
    console.log("⚠️  MongoDB connection closed");
});
// Handle reconnection
mongoose_1.default.connection.on("reconnected", () => {
    console.log("✅ Mongoose reconnected to MongoDB");
});
// Graceful shutdown
const closeConnection = async () => {
    try {
        await mongoose_1.default.connection.close();
        console.log("Database connection closed");
    }
    catch (error) {
        console.error("Error closing database connection:", error);
        throw error;
    }
};
exports.closeConnection = closeConnection;
//# sourceMappingURL=connection.js.map