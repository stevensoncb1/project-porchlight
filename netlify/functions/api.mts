import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { createSeedDB } from "../../shared/seed";
import {
  addKid,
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
  getAdminSnapshot,
  getFeed,
  getMe,
  getPlans,
  getSponsorsForPlacement,
  inviteCoParent,
  joinCircleByCode,
  leaveCircle,
  onboardHousehold,
  PorchlightError,
  previewCircleByCode,
  reportSponsorAd,
  resolveCircleMember,
  resolveSafetyReport,
  submitAdvertiserLead,
  submitSafetyReport,
  toggleSaveOffer,
  toggleSponsorAdmin,
  updateKid,
  updatePlan,
} from "../../shared/engine";
import type { AdPlacement, PorchlightDB } from "../../shared/schema";

const STORE_KEY = "porchlight-state-v1";

async function loadState(): Promise<PorchlightDB> {
  const store = getStore({ name: "porchlight-db", consistency: "strong" });
  const existing = await store.get(STORE_KEY, { type: "json" });
  if (existing) return existing as PorchlightDB;
  const fresh = createSeedDB();
  await store.setJSON(STORE_KEY, fresh);
  return fresh;
}

async function saveState(db: PorchlightDB): Promise<void> {
  const store = getStore({ name: "porchlight-db", consistency: "strong" });
  await store.setJSON(STORE_KEY, db);
}

export default async (req: Request, _context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "");
  const method = req.method.toUpperCase();

  try {
    if (method === "GET" && path === "/health") {
      return Response.json({ status: "ok", app: "porchlight", umbrella: "I Believe in You" });
    }

    let db = await loadState();
    const body = method === "GET" || method === "HEAD" ? {} : await req.json().catch(() => ({}));

    if (method === "POST" && path === "/demo/reset") {
      db = createSeedDB();
      await saveState(db);
      return Response.json({ reset: true });
    }

    if (method === "POST" && path === "/onboarding") {
      const out = onboardHousehold(db, body);
      await saveState(db);
      return Response.json(out);
    }

    const joinPreview = path.match(/^\/join\/([^/]+)$/);
    if (method === "GET" && joinPreview) {
      const preview = previewCircleByCode(db, decodeURIComponent(joinPreview[1]));
      if (!preview) throw new PorchlightError(404, "NOT_FOUND", "No circle matches that invite code.");
      return Response.json(preview);
    }

    if (method === "GET" && path === "/advertise/products") {
      return Response.json({ products: db.adProducts });
    }

    if (method === "POST" && path === "/advertise") {
      const lead = submitAdvertiserLead(db, body);
      await saveState(db);
      return Response.json({ lead });
    }

    if (method === "GET" && path === "/admin/snapshot") {
      return Response.json(getAdminSnapshot(db));
    }

    const adminReport = path.match(/^\/admin\/safety-reports\/(\d+)$/);
    if (method === "POST" && adminReport) {
      const out = resolveSafetyReport(db, Number(adminReport[1]), body.action || "dismissed");
      await saveState(db);
      return Response.json(out);
    }

    if (method === "POST" && path === "/admin/sponsors") {
      const out = createSponsorAdmin(db, body);
      await saveState(db);
      return Response.json(out);
    }

    const adminSponsorToggle = path.match(/^\/admin\/sponsors\/(\d+)\/toggle$/);
    if (method === "POST" && adminSponsorToggle) {
      const out = toggleSponsorAdmin(db, Number(adminSponsorToggle[1]));
      await saveState(db);
      return Response.json(out);
    }

    const hMatch = path.match(/^\/h\/(\d+)(\/.*)$/);
    if (hMatch) {
      const hid = Number(hMatch[1]);
      const sub = hMatch[2];

      if (method === "GET" && sub === "/me") return Response.json(getMe(db, hid));
      if (method === "GET" && sub === "/feed") return Response.json(getFeed(db, hid));

      if (method === "POST" && sub === "/availability") {
        const out = createAvailability(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }

      const endAvail = sub.match(/^\/availability\/(\d+)\/end$/);
      if (method === "POST" && endAvail) {
        const out = endAvailability(db, hid, Number(endAvail[1]));
        await saveState(db);
        return Response.json(out);
      }

      if (method === "GET" && sub === "/plans") return Response.json(getPlans(db, hid));
      if (method === "POST" && sub === "/plans") {
        const out = createPlan(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }

      const patchPlan = sub.match(/^\/plans\/(\d+)$/);
      if (method === "PATCH" && patchPlan) {
        const out = updatePlan(db, hid, Number(patchPlan[1]), body);
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/kids") {
        const out = addKid(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }

      const kidSub = sub.match(/^\/kids\/(\d+)$/);
      if (kidSub && method === "PATCH") {
        const out = updateKid(db, hid, Number(kidSub[1]), body);
        await saveState(db);
        return Response.json(out);
      }
      if (kidSub && method === "DELETE") {
        const out = deleteKid(db, hid, Number(kidSub[1]));
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/circles") {
        const out = createCircle(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }
      if (method === "POST" && sub === "/circles/join") {
        const out = joinCircleByCode(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }

      const memberSub = sub.match(/^\/members\/(\d+)$/);
      if (method === "PATCH" && memberSub) {
        const out = resolveCircleMember(db, hid, Number(memberSub[1]), Boolean(body.approve));
        await saveState(db);
        return Response.json(out);
      }

      const leaveSub = sub.match(/^\/circles\/(\d+)\/leave$/);
      if (method === "POST" && leaveSub) {
        const out = leaveCircle(db, hid, Number(leaveSub[1]));
        await saveState(db);
        return Response.json(out);
      }

      const blockSub = sub.match(/^\/block\/(\d+)$/);
      if (method === "POST" && blockSub) {
        const out = blockHousehold(db, hid, Number(blockSub[1]));
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/reports") {
        const out = submitSafetyReport(db, hid, body);
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/verification/level3") {
        const out = completeLevel3Verification(db, hid, body.vendor === "stripe" ? "stripe" : "persona");
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/coparents") {
        const out = inviteCoParent(db, hid, String(body.name || ""), body.role || "coparent");
        await saveState(db);
        return Response.json(out);
      }

      const spGet = sub.match(/^\/sponsors\/([a-z]+)$/);
      if (method === "GET" && spGet) {
        const me = db.households.find((h) => h.id === hid);
        if (!me) throw new PorchlightError(404, "NOT_FOUND", "Household not found.");
        return Response.json(
          getSponsorsForPlacement(db, {
            zipCode: me.zipCode,
            placement: spGet[1] as AdPlacement,
            householdId: hid,
          })
        );
      }

      const spAction = sub.match(/^\/sponsors\/(\d+)\/(save|report)$/);
      if (method === "POST" && spAction) {
        const out =
          spAction[2] === "save"
            ? toggleSaveOffer(db, hid, Number(spAction[1]))
            : reportSponsorAd(db, hid, Number(spAction[1]), body.reason);
        await saveState(db);
        return Response.json(out);
      }

      if (method === "POST" && sub === "/account/export") {
        const out = exportHouseholdData(db, hid);
        await saveState(db);
        return Response.json(out);
      }

      if (method === "DELETE" && sub === "/account") {
        const out = deleteHouseholdAccount(db, hid);
        await saveState(db);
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
};

export const config: Config = {
  path: "/api/*",
};
