import { createSeedDB } from "./seed";
import {
  addKid,
  authorizeHouseholdAccess,
  blockHousehold,
  completeLevel3Verification,
  createAvailability,
  createCircle,
  createPlan,
  createSponsorAdmin,
  deleteHouseholdAccount,
  deleteKid,
  endAvailability,
  exportHouseholdData,
  findHouseholdByAuth,
  getAdminSnapshot,
  getFeed,
  getMe,
  getPlans,
  getSponsorsForPlacement,
  hasDemoData,
  inviteCoParent,
  isDemoVisible,
  joinCircleByCode,
  leaveCircle,
  onboardHousehold,
  PorchlightError,
  previewCircleByCode,
  purgeDemoData,
  reportSponsorAd,
  resolveCircleMember,
  resolveSafetyReport,
  setDemoMode,
  submitAdvertiserLead,
  submitSafetyReport,
  toggleSaveOffer,
  toggleSponsorAdmin,
  updateKid,
  updatePlan,
  type VerifiedAuthIdentity,
} from "./engine";
import { extractBearerToken, verifyFirebaseIdToken } from "./firebase-verify";
import type { PorchlightStore } from "./pg-store";
import type { AdPlacement } from "./schema";

export interface PorchlightApiEnv {
  FIREBASE_PROJECT_ID?: string;
  ADMIN_SECRET?: string;
}

const ALLOWED_ORIGINS = new Set([
  "https://projectporchlight.app",
  "https://www.projectporchlight.app",
  "https://project-porchlight.pages.dev",
  "https://stevensoncb1.github.io",
]);

function resolveCorsOrigin(req: Request): string | null {
  const origin = req.headers.get("origin") || req.headers.get("Origin");
  if (!origin) return null;
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.project-porchlight\.pages\.dev$/i.test(origin)) return origin;
  if (/^http:\/\/localhost(:\d+)?$/i.test(origin)) return origin;
  return null;
}

function withCors(res: Response, corsOrigin: string | null): Response {
  if (!corsOrigin) return res;
  const headers = new Headers(res.headers);
  headers.set("Access-Control-Allow-Origin", corsOrigin);
  headers.set("Vary", "Origin");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Porchlight-Admin-Key");
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

function checkAdminAuth(req: Request, env: PorchlightApiEnv) {
  const secret = env.ADMIN_SECRET?.trim();
  if (!secret) return; // open in prototype/founder-staging until ADMIN_SECRET is set
  const provided =
    req.headers.get("x-porchlight-admin-key") ||
    req.headers.get("X-Porchlight-Admin-Key") ||
    "";
  if (provided !== secret) {
    throw new PorchlightError(401, "ADMIN_AUTH_REQUIRED", "Founder admin key required for this action.");
  }
}

/**
 * Single authoritative Porchlight API router shared across:
 * - Cloudflare Pages Functions (`functions/api/[[path]].ts`)
 * - Local Express / Node server (`server/index.ts`)
 * - Netlify Functions (`netlify/functions/api.mts`)
 *
 * Enforces all 6 mandatory security invariants (INV-01 through INV-06),
 * Firebase ID Token verification when `FIREBASE_PROJECT_ID` is configured,
 * and toggleable/purgeable demo data controls.
 */
export async function handleApiRequest(
  req: Request,
  store: PorchlightStore,
  env: PorchlightApiEnv = {}
): Promise<Response> {
  const corsOrigin = resolveCorsOrigin(req);
  if (req.method.toUpperCase() === "OPTIONS") {
    return withCors(new Response(null, { status: 204 }), corsOrigin);
  }
  const inner = await handleApiRequestInner(req, store, env);
  return withCors(inner, corsOrigin);
}

async function handleApiRequestInner(
  req: Request,
  store: PorchlightStore,
  env: PorchlightApiEnv = {}
): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const method = req.method.toUpperCase();
  const firebaseProjectId = env.FIREBASE_PROJECT_ID?.trim() || "";
  const authEnforced = firebaseProjectId.length > 0;

  try {
    if ((method === "GET" || method === "HEAD") && path === "/health") {
      if (method === "HEAD") {
        return new Response(null, { status: 200, headers: { "Content-Type": "application/json" } });
      }
      const meta = await store.read((db) => ({
        demoModeEnabled: isDemoVisible(db),
        hasDemoRecords: hasDemoData(db),
        realHouseholdsCount: db.households.filter((h) => !h.isDemo && !h.isBanned).length,
      }));
      return Response.json({
        status: "ok",
        app: "porchlight",
        umbrella: "I Believe in You",
        storage: store.backend,
        authMode: authEnforced ? "firebase" : "prototype",
        ...meta,
      });
    }

    // Resolve verified Firebase user if Bearer token is present
    let authUser: VerifiedAuthIdentity | null = null;
    if (authEnforced) {
      const token = extractBearerToken(req);
      if (token) {
        authUser = await verifyFirebaseIdToken(token, firebaseProjectId);
      }
    }

    const body: Record<string, unknown> =
      method === "GET" || method === "HEAD" ? {} : await req.json().catch(() => ({}));

    // Multi-device session lookup (Firebase Auth -> linked Postgres household)
    if (method === "POST" && path === "/auth/session") {
      if (!authEnforced) {
        return Response.json({
          authMode: "prototype",
          authenticated: false,
          household: null,
          needsOnboarding: true,
        });
      }
      if (!authUser) {
        throw new PorchlightError(401, "INVALID_TOKEN", "Please verify your parent account first.");
      }
      const resolved = await store.mutate((db) => {
        const h = findHouseholdByAuth(db, authUser!);
        if (!h) {
          return {
            authMode: "firebase" as const,
            authenticated: true,
            needsOnboarding: true,
            firebaseUid: authUser!.uid,
            phoneE164: authUser!.phoneNumber || null,
            email: authUser!.email || null,
            household: null,
          };
        }
        return {
          authMode: "firebase" as const,
          authenticated: true,
          needsOnboarding: false,
          firebaseUid: authUser!.uid,
          phoneE164: h.phoneE164,
          email: h.email || null,
          household: {
            id: h.id,
            name: h.name,
            shortName: h.shortName,
            parentFirstName: h.parentFirstName,
          },
        };
      });
      return Response.json(resolved);
    }

    // Demo Reset (staging convenience)
    if (method === "POST" && path === "/demo/reset") {
      checkAdminAuth(req, env);
      const fresh = createSeedDB();
      await store.replace(fresh);
      return Response.json({ reset: true, demoModeEnabled: true });
    }

    // Public 18+ Adult Onboarding (UF-01)
    if (method === "POST" && path === "/onboarding") {
      if (authEnforced && !authUser) {
        throw new PorchlightError(
          401,
          "AUTH_REQUIRED",
          "Complete parent phone/account verification before creating a live household."
        );
      }
      const out = await store.mutate((db) => onboardHousehold(db, body, Date.now(), authUser));
      return Response.json(out);
    }

    // Public Circle Invite Preview (never leaks kids or addresses)
    const joinPreview = path.match(/^\/join\/([^/]+)$/);
    if (method === "GET" && joinPreview) {
      const preview = await store.read((db) => previewCircleByCode(db, decodeURIComponent(joinPreview[1])));
      if (!preview) throw new PorchlightError(404, "NOT_FOUND", "No circle matches that invite code.");
      return Response.json(preview);
    }

    // Public Advertise Metadata + Lead Form
    if (method === "GET" && path === "/advertise/products") {
      const products = await store.read((db) => db.adProducts);
      return Response.json({ products });
    }

    if (method === "POST" && path === "/advertise") {
      const lead = await store.mutate((db) => submitAdvertiserLead(db, body));
      return Response.json({ lead });
    }

    // Admin & Moderation Console API
    if (method === "GET" && path === "/admin/snapshot") {
      const snap = await store.read((db) => getAdminSnapshot(db));
      return Response.json({
        ...snap,
        runtime: {
          storage: store.backend,
          authMode: authEnforced ? "firebase" : "prototype",
          adminKeyRequired: Boolean(env.ADMIN_SECRET?.trim()),
        },
      });
    }

    if (method === "POST" && path === "/admin/demo/mode") {
      checkAdminAuth(req, env);
      const out = await store.mutate((db) => setDemoMode(db, Boolean(body.enabled)));
      return Response.json(out);
    }

    if (method === "POST" && path === "/admin/demo/purge") {
      checkAdminAuth(req, env);
      const out = await store.mutate((db) => purgeDemoData(db));
      return Response.json(out);
    }

    const adminReport = path.match(/^\/admin\/safety-reports\/(\d+)$/);
    if (method === "POST" && adminReport) {
      checkAdminAuth(req, env);
      const action = (body.action as "warned" | "suspended" | "banned" | "dismissed") || "dismissed";
      const out = await store.mutate((db) => resolveSafetyReport(db, Number(adminReport[1]), action));
      return Response.json(out);
    }

    if (method === "POST" && path === "/admin/sponsors") {
      checkAdminAuth(req, env);
      const out = await store.mutate((db) => createSponsorAdmin(db, body));
      return Response.json(out);
    }

    const adminSponsorToggle = path.match(/^\/admin\/sponsors\/(\d+)\/toggle$/);
    if (method === "POST" && adminSponsorToggle) {
      checkAdminAuth(req, env);
      const out = await store.mutate((db) => toggleSponsorAdmin(db, Number(adminSponsorToggle[1])));
      return Response.json(out);
    }

    // Household-Scoped Endpoints (/api/h/:hid/*)
    const hMatch = path.match(/^\/h\/(\d+)(\/.*)$/);
    if (hMatch) {
      const hid = Number(hMatch[1]);
      const sub = hMatch[2];

      if (method === "GET" && sub === "/me") {
        const out = await store.read((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return getMe(db, hid);
        });
        return Response.json(out);
      }

      if (method === "GET" && sub === "/feed") {
        const out = await store.read((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return getFeed(db, hid);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/availability") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return createAvailability(db, hid, body);
        });
        return Response.json(out);
      }

      const endAvail = sub.match(/^\/availability\/(\d+)\/end$/);
      if (method === "POST" && endAvail) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return endAvailability(db, hid, Number(endAvail[1]));
        });
        return Response.json(out);
      }

      if (method === "GET" && sub === "/plans") {
        const out = await store.read((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return getPlans(db, hid);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/plans") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return createPlan(db, hid, body);
        });
        return Response.json(out);
      }

      const patchPlan = sub.match(/^\/plans\/(\d+)$/);
      if (method === "PATCH" && patchPlan) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return updatePlan(db, hid, Number(patchPlan[1]), body);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/kids") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return addKid(db, hid, body);
        });
        return Response.json(out);
      }

      const kidSub = sub.match(/^\/kids\/(\d+)$/);
      if (kidSub && method === "PATCH") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return updateKid(db, hid, Number(kidSub[1]), body);
        });
        return Response.json(out);
      }

      if (kidSub && method === "DELETE") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return deleteKid(db, hid, Number(kidSub[1]));
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/circles") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return createCircle(db, hid, body);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/circles/join") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return joinCircleByCode(db, hid, body);
        });
        return Response.json(out);
      }

      const memberSub = sub.match(/^\/members\/(\d+)$/);
      if (method === "PATCH" && memberSub) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return resolveCircleMember(db, hid, Number(memberSub[1]), Boolean(body.approve));
        });
        return Response.json(out);
      }

      const leaveSub = sub.match(/^\/circles\/(\d+)\/leave$/);
      if (method === "POST" && leaveSub) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return leaveCircle(db, hid, Number(leaveSub[1]));
        });
        return Response.json(out);
      }

      const blockSub = sub.match(/^\/block\/(\d+)$/);
      if (method === "POST" && blockSub) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return blockHousehold(db, hid, Number(blockSub[1]));
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/reports") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return submitSafetyReport(db, hid, body);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/verification/level3") {
        const vendor = body.vendor === "stripe" ? "stripe" : "persona";
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return completeLevel3Verification(db, hid, vendor);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/coparents") {
        const role =
          body.role === "grandparent" || body.role === "sitter" ? body.role : "coparent";
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return inviteCoParent(db, hid, String(body.name || ""), role);
        });
        return Response.json(out);
      }

      const spGet = sub.match(/^\/sponsors\/([a-z]+)$/);
      if (method === "GET" && spGet) {
        const out = await store.read((db) => {
          const me = authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          // INV-06: Only pass ZIP code + placement + householdId (for ad_reports/saved_offers). Zero child data!
          return getSponsorsForPlacement(db, {
            zipCode: me.zipCode,
            placement: spGet[1] as AdPlacement,
            householdId: hid,
          });
        });
        return Response.json(out);
      }

      const spAction = sub.match(/^\/sponsors\/(\d+)\/(save|report)$/);
      if (method === "POST" && spAction) {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return spAction[2] === "save"
            ? toggleSaveOffer(db, hid, Number(spAction[1]))
            : reportSponsorAd(db, hid, Number(spAction[1]), typeof body.reason === "string" ? body.reason : undefined);
        });
        return Response.json(out);
      }

      if (method === "POST" && sub === "/account/export") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return exportHouseholdData(db, hid);
        });
        return Response.json(out);
      }

      if (method === "DELETE" && sub === "/account") {
        const out = await store.mutate((db) => {
          authorizeHouseholdAccess(db, hid, authUser, authEnforced);
          return deleteHouseholdAccount(db, hid);
        });
        return Response.json(out);
      }
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  } catch (err) {
    if (err instanceof PorchlightError) {
      return Response.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return Response.json({ error: "Unexpected server error" }, { status: 500 });
  }
}
