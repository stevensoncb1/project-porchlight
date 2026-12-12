import { createSeedDB } from "../../shared/seed";
import { createPostgresStore, type PorchlightStore } from "../../shared/pg-store";
import { handleApiRequest } from "../../shared/router";
import type { PorchlightDB } from "../../shared/schema";

interface PagesEnv {
  DATABASE_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_SECRET?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: PagesEnv;
}

let memoryFallbackDB: PorchlightDB | null = null;

function createMemoryStore(): PorchlightStore {
  return {
    backend: "local_json",
    async read<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      if (!memoryFallbackDB) memoryFallbackDB = createSeedDB();
      return fn(memoryFallbackDB);
    },
    async mutate<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      if (!memoryFallbackDB) memoryFallbackDB = createSeedDB();
      return fn(memoryFallbackDB);
    },
    async replace(next: PorchlightDB): Promise<void> {
      memoryFallbackDB = next;
    },
  };
}

/**
 * Cloudflare Pages Functions catch-all handler for `/api/*`.
 * Uses Managed Postgres (Neon/Supabase) over HTTPS when `DATABASE_URL` is configured,
 * and enforces Firebase Auth ID tokens when `FIREBASE_PROJECT_ID` is configured.
 */
export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const dbUrl = context.env.DATABASE_URL?.trim();
  const store = dbUrl ? createPostgresStore(dbUrl) : createMemoryStore();
  return handleApiRequest(context.request, store, {
    FIREBASE_PROJECT_ID: context.env.FIREBASE_PROJECT_ID,
    ADMIN_SECRET: context.env.ADMIN_SECRET,
  });
}
