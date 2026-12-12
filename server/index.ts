import express from "express";
import fs from "node:fs";
import path from "node:path";
import { createSeedDB } from "../shared/seed";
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
} from "../shared/engine";
import type { AdPlacement, PorchlightDB } from "../shared/schema";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "porchlight-store.json");

function loadDB(): PorchlightDB {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as PorchlightDB;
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

const app = express();
app.use(express.json({ limit: "256kb" }));

function wrap(handler: (req: express.Request, res: express.Response) => unknown) {
  return (req: express.Request, res: express.Response) => {
    try {
      const result = handler(req, res);
      if (result !== undefined && !res.headersSent) {
        res.json(result);
      }
    } catch (err) {
      if (err instanceof PorchlightError) {
        res.status(err.status).json({ error: err.message, code: err.code });
      } else {
        res.status(500).json({ error: "Unexpected server error" });
      }
    }
  };
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", app: "porchlight", umbrella: "I Believe in You" });
});

// Demo Reset
app.post(
  "/api/demo/reset",
  wrap(() => {
    db = createSeedDB();
    saveDB(db);
    return { reset: true };
  })
);

// Public Onboarding (UF-01)
app.post(
  "/api/onboarding",
  wrap((req) => {
    const out = onboardHousehold(db, req.body);
    saveDB(db);
    return out;
  })
);

// Public Circle Invite Preview
app.get(
  "/api/join/:code",
  wrap((req) => {
    const preview = previewCircleByCode(db, String(req.params.code));
    if (!preview) throw new PorchlightError(404, "NOT_FOUND", "No circle matches that invite code.");
    return preview;
  })
);

// Public Advertise Metadata + Lead Form
app.get(
  "/api/advertise/products",
  wrap(() => ({ products: db.adProducts }))
);

app.post(
  "/api/advertise",
  wrap((req) => {
    const lead = submitAdvertiserLead(db, req.body);
    saveDB(db);
    return { lead };
  })
);

// Household-Scoped Endpoints (/api/h/:hid/*)
app.get(
  "/api/h/:hid/me",
  wrap((req) => getMe(db, Number(req.params.hid)))
);

app.get(
  "/api/h/:hid/feed",
  wrap((req) => getFeed(db, Number(req.params.hid)))
);

app.post(
  "/api/h/:hid/availability",
  wrap((req) => {
    const row = createAvailability(db, Number(req.params.hid), req.body);
    saveDB(db);
    return row;
  })
);

app.post(
  "/api/h/:hid/availability/:id/end",
  wrap((req) => {
    const row = endAvailability(db, Number(req.params.hid), Number(req.params.id));
    saveDB(db);
    return row;
  })
);

app.get(
  "/api/h/:hid/plans",
  wrap((req) => getPlans(db, Number(req.params.hid)))
);

app.post(
  "/api/h/:hid/plans",
  wrap((req) => {
    const plan = createPlan(db, Number(req.params.hid), req.body);
    saveDB(db);
    return plan;
  })
);

app.patch(
  "/api/h/:hid/plans/:id",
  wrap((req) => {
    const plan = updatePlan(db, Number(req.params.hid), Number(req.params.id), req.body);
    saveDB(db);
    return plan;
  })
);

app.post(
  "/api/h/:hid/kids",
  wrap((req) => {
    const kid = addKid(db, Number(req.params.hid), req.body);
    saveDB(db);
    return kid;
  })
);

app.patch(
  "/api/h/:hid/kids/:id",
  wrap((req) => {
    const kid = updateKid(db, Number(req.params.hid), Number(req.params.id), req.body);
    saveDB(db);
    return kid;
  })
);

app.delete(
  "/api/h/:hid/kids/:id",
  wrap((req) => {
    const out = deleteKid(db, Number(req.params.hid), Number(req.params.id));
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/circles",
  wrap((req) => {
    const circle = createCircle(db, Number(req.params.hid), req.body);
    saveDB(db);
    return circle;
  })
);

app.post(
  "/api/h/:hid/circles/join",
  wrap((req) => {
    const out = joinCircleByCode(db, Number(req.params.hid), req.body);
    saveDB(db);
    return out;
  })
);

app.patch(
  "/api/h/:hid/members/:mid",
  wrap((req) => {
    const out = resolveCircleMember(db, Number(req.params.hid), Number(req.params.mid), Boolean(req.body?.approve));
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/circles/:cid/leave",
  wrap((req) => {
    const out = leaveCircle(db, Number(req.params.hid), Number(req.params.cid));
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/block/:other",
  wrap((req) => {
    const out = blockHousehold(db, Number(req.params.hid), Number(req.params.other));
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/reports",
  wrap((req) => {
    const out = submitSafetyReport(db, Number(req.params.hid), req.body);
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/verification/level3",
  wrap((req) => {
    const vendor = req.body?.vendor === "stripe" ? "stripe" : "persona";
    const out = completeLevel3Verification(db, Number(req.params.hid), vendor);
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/coparents",
  wrap((req) => {
    const out = inviteCoParent(db, Number(req.params.hid), String(req.body?.name || ""), req.body?.role || "coparent");
    saveDB(db);
    return out;
  })
);

app.get(
  "/api/h/:hid/sponsors/:placement",
  wrap((req) => {
    const hid = Number(req.params.hid);
    const me = db.households.find((h) => h.id === hid);
    if (!me) throw new PorchlightError(404, "NOT_FOUND", "Household not found.");
    // INV-06: Only pass ZIP code + placement + householdId (for ad_reports/saved_offers). Zero child data!
    return getSponsorsForPlacement(db, {
      zipCode: me.zipCode,
      placement: req.params.placement as AdPlacement,
      householdId: hid,
    });
  })
);

app.post(
  "/api/h/:hid/sponsors/:sid/save",
  wrap((req) => {
    const out = toggleSaveOffer(db, Number(req.params.hid), Number(req.params.sid));
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/sponsors/:sid/report",
  wrap((req) => {
    const out = reportSponsorAd(db, Number(req.params.hid), Number(req.params.sid), req.body?.reason);
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/h/:hid/account/export",
  wrap((req) => {
    const out = exportHouseholdData(db, Number(req.params.hid));
    saveDB(db);
    return out;
  })
);

app.delete(
  "/api/h/:hid/account",
  wrap((req) => {
    const out = deleteHouseholdAccount(db, Number(req.params.hid));
    saveDB(db);
    return out;
  })
);

// Admin & Moderation Console API
app.get(
  "/api/admin/snapshot",
  wrap(() => getAdminSnapshot(db))
);

app.post(
  "/api/admin/safety-reports/:id",
  wrap((req) => {
    const out = resolveSafetyReport(db, Number(req.params.id), req.body?.action || "dismissed");
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/admin/sponsors",
  wrap((req) => {
    const out = createSponsorAdmin(db, req.body);
    saveDB(db);
    return out;
  })
);

app.post(
  "/api/admin/sponsors/:id/toggle",
  wrap((req) => {
    const out = toggleSponsorAdmin(db, Number(req.params.id));
    saveDB(db);
    return out;
  })
);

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
  console.log(`Porchlight server listening on http://localhost:${PORT}`);
});
