/**
 * Initialize the database by connecting to MongoDB
 * MongoDB doesn't require schema initialization like SQL databases
 * Collections are created automatically when first document is inserted
 */
export declare function initializeDatabase(): Promise<void>;
/**
 * Drop all collections (use with caution - for development only)
 */
export declare function dropAllCollections(): Promise<void>;
/**
 * Reset database (drop all collections and reconnect)
 */
export declare function resetDatabase(): Promise<void>;
//# sourceMappingURL=init.d.ts.map