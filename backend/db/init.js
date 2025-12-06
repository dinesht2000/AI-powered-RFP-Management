"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.initializeDatabase = initializeDatabase;
exports.dropAllCollections = dropAllCollections;
exports.resetDatabase = resetDatabase;
const connection_1 = require("./connection");
/**
 * Initialize the database by connecting to MongoDB
 * MongoDB doesn't require schema initialization like SQL databases
 * Collections are created automatically when first document is inserted
 */
async function initializeDatabase() {
    try {
        console.log("🔄 Initializing database...");
        await (0, connection_1.connectDatabase)();
        console.log("✅ Database initialized successfully!");
    }
    catch (error) {
        console.error("❌ Error initializing database:", error);
        throw error;
    }
}
/**
 * Drop all collections (use with caution - for development only)
 */
async function dropAllCollections() {
    try {
        console.log("⚠️  Dropping all collections...");
        const { mongoose } = await Promise.resolve().then(() => __importStar(require("./connection")));
        if (!mongoose.connection.db) {
            throw new Error("MongoDB connection not established");
        }
        const collections = await mongoose.connection.db
            .listCollections()
            .toArray();
        for (const collection of collections) {
            await mongoose.connection.db.collection(collection.name).drop();
            console.log(`  ✅ Dropped collection: ${collection.name}`);
        }
        console.log("✅ All collections dropped successfully!");
    }
    catch (error) {
        console.error("❌ Error dropping collections:", error);
        throw error;
    }
}
/**
 * Reset database (drop all collections and reconnect)
 */
async function resetDatabase() {
    try {
        await dropAllCollections();
        await initializeDatabase();
        console.log("✅ Database reset successfully!");
    }
    catch (error) {
        console.error("❌ Error resetting database:", error);
        throw error;
    }
}
// Run initialization if this file is executed directly
if (require.main === module) {
    initializeDatabase()
        .then(async () => {
        const { closeConnection } = await Promise.resolve().then(() => __importStar(require("./connection")));
        await closeConnection();
        console.log("✅ Database setup complete!");
        process.exit(0);
    })
        .catch(async (error) => {
        console.error("❌ Database setup failed:", error);
        const { closeConnection } = await Promise.resolve().then(() => __importStar(require("./connection")));
        await closeConnection();
        process.exit(1);
    });
}
//# sourceMappingURL=init.js.map