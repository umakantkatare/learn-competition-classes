import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

function normalizeError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(
    typeof error === "string" ? error : "An unknown database error occurred",
    { cause: error },
  );
}

function createDatabase() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }

  const isDevelopment = process.env.NODE_ENV === "development";

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on("error", (error: Error) => {
    const err = normalizeError(error);

    console.error("[DB POOL ERROR]", {
      name: err.name,
      message: err.message,
      cause: err.cause,
    });
  });

  if (isDevelopment) {
    const interval = setInterval(() => {
      console.log("[DB POOL STATS]", {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      });
    }, 30_000);

    interval.unref();
  }

  const db = drizzle({
    client: pool,
    logger: isDevelopment,
  });

  return { db, pool };
}

type DatabaseInstance = ReturnType<typeof createDatabase>;

const globalForDb = globalThis as typeof globalThis & {
  dbInstance?: DatabaseInstance;
};

function getDatabase(): DatabaseInstance {
  if (!globalForDb.dbInstance) {
    globalForDb.dbInstance = createDatabase();
  }

  return globalForDb.dbInstance;
}

export const db = new Proxy({} as DatabaseInstance["db"], {
  get(_target, property) {
    const database = getDatabase().db;
    const value = Reflect.get(database, property, database);

    return typeof value === "function" ? value.bind(database) : value;
  },
});

export const pool = new Proxy({} as Pool, {
  get(_target, property) {
    const databasePool = getDatabase().pool;
    const value = Reflect.get(databasePool, property, databasePool);

    return typeof value === "function" ? value.bind(databasePool) : value;
  },
});
