import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createSeedDB } from "../shared/seed";
import { createPostgresStore, type PorchlightStore } from "../shared/pg-store";
import { handleApiRequest } from "../shared/router";
import type { PorchlightDB } from "../shared/schema";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "porchlight-store.json");

function createFileStore(): PorchlightStore {
  function loadDB(): PorchlightDB {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as PorchlightDB;
        if (parsed.demoModeEnabled === undefined) parsed.demoModeEnabled = true;
        return parsed;
      }
    } catch {
      // fallback to fresh seed
    }
    const db = createSeedDB();
    saveDB(db);
    return db;
  }

  function saveDB(db: PorchlightDB) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf-8");
  }

  let db = loadDB();

  return {
    backend: "local_json",
    async read<T>(fn: (current: PorchlightDB) => T): Promise<T> {
      return fn(db);
    },
    async mutate<T>(fn: (current: PorchlightDB) => T): Promise<T> {
      const out = fn(db);
      saveDB(db);
      return out;
    },
    async replace(next: PorchlightDB): Promise<void> {
      db = next;
      saveDB(db);
    },
  };
}

const dbUrl = process.env.DATABASE_URL?.trim();
const store: PorchlightStore = dbUrl ? createPostgresStore(dbUrl) : createFileStore();

const app = express();
app.use(express.json({ limit: "256kb" }));

// Delegate all /api/* routes to the unified Fetch-standard Porchlight router
app.use("/api", async (req, res) => {
  const protocol = req.protocol || "http";
  const host = req.get("host") || "localhost:4173";
  const fullUrl = `${protocol}://${host}${req.originalUrl}`;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(", "));
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const webReq = new Request(fullUrl, {
    method: req.method,
    headers,
    body: hasBody && req.body !== undefined ? JSON.stringify(req.body) : undefined,
  });

  const webRes = await handleApiRequest(webReq, store, {
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    ADMIN_SECRET: process.env.ADMIN_SECRET,
  });

  res.status(webRes.status);
  webRes.headers.forEach((value, key) => res.setHeader(key, value));
  const text = await webRes.text();
  res.send(text);
});

// Serve built SPA in production
const distDir = path.resolve(process.cwd(), "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

const PORT = Number(process.env.PORT || 4173);
app.listen(PORT, () => {
  console.log(
    `Porchlight server listening on http://localhost:${PORT} (storage: ${store.backend}, auth: ${
      process.env.FIREBASE_PROJECT_ID ? "firebase" : "prototype"
    })`
  );
});
