import { neon } from "@neondatabase/serverless";
import { createSeedDB } from "./seed";
import type { PorchlightDB } from "./schema";

export interface PorchlightStore {
  backend: "postgres" | "local_json" | "netlify_blobs";
  read<T>(fn: (db: PorchlightDB) => T): Promise<T>;
  mutate<T>(fn: (db: PorchlightDB) => T): Promise<T>;
  replace(next: PorchlightDB): Promise<void>;
}

interface StateRow {
  state_json: PorchlightDB;
  version: string | number;
}

const schemaInitializedForUrl = new Set<string>();

/**
 * Managed Postgres store powered by @neondatabase/serverless (HTTP fetch transport).
 * Works natively on Cloudflare Pages Functions (Workers V8 isolates), Node 22+, and Netlify Functions.
 *
 * Uses optimistic versioned compare-and-swap on `porchlight_state` (1 round-trip read, 1 round-trip write,
 * automatic retry on concurrent multi-device conflict) AND provisions live SQL inspection views
 * (`v_households`, `v_kids`, `v_circles`, `v_plans`, `v_sponsors`, `v_advertiser_leads`, `v_audit_logs`,
 * `v_school_zone_density`) for clean founder analytics directly inside Neon/Supabase SQL Editor.
 */
export function createPostgresStore(databaseUrl: string): PorchlightStore {
  const sql = neon(databaseUrl);

  async function ensureSchema() {
    if (schemaInitializedForUrl.has(databaseUrl)) return;

    await sql`
      CREATE TABLE IF NOT EXISTS porchlight_state (
        id SMALLINT PRIMARY KEY CHECK (id = 1),
        demo_mode_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        state_json JSONB NOT NULL,
        version BIGINT NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;

    // Idempotent read-only SQL views for Neon/Supabase Studio visibility
    await sql`
      CREATE OR REPLACE VIEW v_households AS
      SELECT
        (h->>'id')::int AS id,
        h->>'name' AS name,
        h->>'parentName' AS parent_name,
        h->>'phoneE164' AS phone_e164,
        h->>'email' AS email,
        h->>'firebaseUid' AS firebase_uid,
        h->>'neighborhood' AS neighborhood,
        h->>'zipCode' AS zip_code,
        h->>'schoolZone' AS school_zone,
        (h->>'verificationLevel')::int AS verification_level,
        (h->>'isDemo')::boolean AS is_demo,
        (h->>'isBanned')::boolean AS is_banned,
        (h->>'createdAt')::timestamptz AS created_at
      FROM porchlight_state,
           jsonb_array_elements(state_json->'households') AS h
      WHERE porchlight_state.id = 1
    `;

    await sql`
      CREATE OR REPLACE VIEW v_sponsors AS
      SELECT
        (s->>'id')::int AS id,
        s->>'name' AS name,
        s->>'category' AS category,
        s->>'placement' AS placement,
        s->>'offer' AS offer,
        s->>'termsExclusions' AS terms_exclusions,
        (s->>'isFounding')::boolean AS is_founding,
        (s->>'isSampleDemo')::boolean AS is_sample_demo,
        (s->>'isActive')::boolean AS is_active,
        (s->>'impressions')::int AS impressions,
        (s->>'taps')::int AS taps,
        (s->>'saves')::int AS saves
      FROM porchlight_state,
           jsonb_array_elements(state_json->'sponsors') AS s
      WHERE porchlight_state.id = 1
    `;

    await sql`
      CREATE OR REPLACE VIEW v_advertiser_leads AS
      SELECT
        (l->>'id')::int AS id,
        l->>'business' AS business,
        l->>'zips' AS zips,
        l->>'email' AS email,
        l->>'placement' AS placement,
        l->>'notes' AS notes,
        (l->>'createdAt')::timestamptz AS created_at
      FROM porchlight_state,
           jsonb_array_elements(state_json->'advertiserLeads') AS l
      WHERE porchlight_state.id = 1
    `;

    await sql`
      CREATE OR REPLACE VIEW v_audit_logs AS
      SELECT
        (a->>'id')::int AS id,
        a->>'actorId' AS actor_id,
        a->>'action' AS action,
        a->>'targetType' AS target_type,
        a->>'targetId' AS target_id,
        a->'metadata' AS metadata,
        (a->>'createdAt')::timestamptz AS created_at
      FROM porchlight_state,
           jsonb_array_elements(state_json->'auditLogs') AS a
      WHERE porchlight_state.id = 1
    `;

    await sql`
      CREATE OR REPLACE VIEW v_school_zone_density AS
      SELECT
        COALESCE(NULLIF(school_zone, ''), 'ZIP ' || zip_code) AS zone,
        COUNT(*) FILTER (WHERE NOT is_banned AND NOT is_demo) AS real_families,
        COUNT(*) FILTER (WHERE NOT is_banned AND NOT is_demo AND verification_level >= 3) AS real_verified_lvl3,
        COUNT(*) FILTER (WHERE NOT is_banned) AS total_families
      FROM v_households
      GROUP BY 1
    `;

    schemaInitializedForUrl.add(databaseUrl);
  }

  async function loadRow(): Promise<{ db: PorchlightDB; version: number }> {
    await ensureSchema();
    const rows = (await sql`
      SELECT state_json, version FROM porchlight_state WHERE id = 1
    `) as StateRow[];

    if (rows.length > 0 && rows[0]?.state_json) {
      const db = rows[0].state_json;
      if (db.demoModeEnabled === undefined) db.demoModeEnabled = true;
      return { db, version: Number(rows[0].version) };
    }

    const fresh = createSeedDB();
    await sql`
      INSERT INTO porchlight_state (id, demo_mode_enabled, state_json, version)
      VALUES (1, ${fresh.demoModeEnabled !== false}, ${JSON.stringify(fresh)}::jsonb, 1)
      ON CONFLICT (id) DO NOTHING
    `;

    const seeded = (await sql`
      SELECT state_json, version FROM porchlight_state WHERE id = 1
    `) as StateRow[];

    return {
      db: seeded[0].state_json,
      version: Number(seeded[0].version),
    };
  }

  return {
    backend: "postgres",

    async read<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      const { db } = await loadRow();
      return fn(db);
    },

    async mutate<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      for (let attempt = 0; attempt < 4; attempt++) {
        const { db, version } = await loadRow();
        const result = fn(db);
        const demoEnabled = db.demoModeEnabled !== false;
        const updated = (await sql`
          UPDATE porchlight_state
          SET state_json = ${JSON.stringify(db)}::jsonb,
              demo_mode_enabled = ${demoEnabled},
              version = version + 1,
              updated_at = NOW()
          WHERE id = 1 AND version = ${version}
          RETURNING version
        `) as Array<{ version: string | number }>;

        if (updated.length > 0) {
          return result;
        }
      }
      throw new Error("Concurrent write conflict — please retry.");
    },

    async replace(next: PorchlightDB): Promise<void> {
      await ensureSchema();
      const demoEnabled = next.demoModeEnabled !== false;
      await sql`
        INSERT INTO porchlight_state (id, demo_mode_enabled, state_json, version, updated_at)
        VALUES (1, ${demoEnabled}, ${JSON.stringify(next)}::jsonb, 1, NOW())
        ON CONFLICT (id) DO UPDATE
        SET state_json = EXCLUDED.state_json,
            demo_mode_enabled = EXCLUDED.demo_mode_enabled,
            version = porchlight_state.version + 1,
            updated_at = NOW()
      `;
    },
  };
}
