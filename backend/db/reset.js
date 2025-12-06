"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const connection_1 = require("./connection");
const init_1 = require("./init");
/**
 * Reset the database (drop all collections and reconnect)
 */
async function main() {
    try {
        await (0, init_1.resetDatabase)();
        await (0, connection_1.closeConnection)();
        console.log("✅ Database reset complete!");
        process.exit(0);
    }
    catch (error) {
        console.error("❌ Database reset failed:", error);
        await (0, connection_1.closeConnection)();
        process.exit(1);
    }
}
main();
//# sourceMappingURL=reset.js.map