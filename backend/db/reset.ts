import { closeConnection } from "./connection";
import { resetDatabase } from "./init";

/**
 * Reset the database (drop all collections and reconnect)
 */
async function main() {
  try {
    await resetDatabase();
    await closeConnection();
    console.log("✅ Database reset complete!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Database reset failed:", error);
    await closeConnection();
    process.exit(1);
  }
}

main();
