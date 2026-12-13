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
  const isProduction = process.env.VERCEL_ENV === "production";

  const connectionString = isProduction
    ? process.env.DATABASE_URL
    : process.env.DATABASE_URL_DEV;

  if (!connectionString) {
    throw new Error(
      isProduction
        ? "DATABASE_URL (Production) is not configured"
        : "DATABASE_URL_DEV (Development) is not configured",
    );
  }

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

  if (process.env.NODE_ENV === "development") {
    const interval = setInterval(() => {
      console.log("[DB POOL STATS]", {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      });
    }, 5_000);

    interval.unref();
  }

  const db = drizzle({
    client: pool,
    logger: process.env.NODE_ENV === "development",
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
