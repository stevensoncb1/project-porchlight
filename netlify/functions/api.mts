import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createSeedDB } from "../../shared/seed";
import { createPostgresStore, type PorchlightStore } from "../../shared/pg-store";
import { handleApiRequest } from "../../shared/router";
import type { PorchlightDB } from "../../shared/schema";

const STORE_KEY = "porchlight-state-v1";

function createBlobsStore(): PorchlightStore {
  async function loadState(): Promise<PorchlightDB> {
    const store = getStore({ name: "porchlight-db", consistency: "strong" });
    const existing = await store.get(STORE_KEY, { type: "json" });
    if (existing) {
      const parsed = existing as PorchlightDB;
      if (parsed.demoModeEnabled === undefined) parsed.demoModeEnabled = true;
      return parsed;
    }
    const fresh = createSeedDB();
    await store.setJSON(STORE_KEY, fresh);
    return fresh;
  }

  async function saveState(db: PorchlightDB): Promise<void> {
    const store = getStore({ name: "porchlight-db", consistency: "strong" });
    await store.setJSON(STORE_KEY, db);
  }

  return {
    backend: "netlify_blobs",
    async read<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      const db = await loadState();
      return fn(db);
    },
    async mutate<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      const db = await loadState();
      const out = fn(db);
      await saveState(db);
      return out;
    },
    async replace(next: PorchlightDB): Promise<void> {
      await saveState(next);
    },
  };
}

export default async (req: Request, _context: Context) => {
  const dbUrl = process.env.DATABASE_URL?.trim();
  const store = dbUrl ? createPostgresStore(dbUrl) : createBlobsStore();
  return handleApiRequest(req, store, {
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    ADMIN_SECRET: process.env.ADMIN_SECRET,
  });
};

export const config: Config = {
  path: "/api/*",
};
