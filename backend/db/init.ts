import { connectDatabase } from "./connection";

/**
 * Initialize the database by connecting to MongoDB
 * MongoDB doesn't require schema initialization like SQL databases
 * Collections are created automatically when first document is inserted
 */
export async function initializeDatabase(): Promise<void> {
  try {
    console.log("🔄 Initializing database...");
    await connectDatabase();
    console.log("✅ Database initialized successfully!");
  } catch (error) {
    console.error("❌ Error initializing database:", error);
    throw error;
  }
}

/**
 * Drop all collections (use with caution - for development only)
 */
export async function dropAllCollections(): Promise<void> {
  try {
    console.log("⚠️  Dropping all collections...");
    const { mongoose } = await import("./connection");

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
  } catch (error) {
    console.error("❌ Error dropping collections:", error);
    throw error;
  }
}

/**
 * Reset database (drop all collections and reconnect)
 */
export async function resetDatabase(): Promise<void> {
  try {
    await dropAllCollections();
    await initializeDatabase();
    console.log("✅ Database reset successfully!");
  } catch (error) {
    console.error("❌ Error resetting database:", error);
    throw error;
  }
}

// Run initialization if this file is executed directly
if (require.main === module) {
  initializeDatabase()
    .then(async () => {
      const { closeConnection } = await import("./connection");
      await closeConnection();
      console.log("✅ Database setup complete!");
      process.exit(0);
    })
    .catch(async (error) => {
      console.error("❌ Database setup failed:", error);
      const { closeConnection } = await import("./connection");
      await closeConnection();
      process.exit(1);
    });
}
