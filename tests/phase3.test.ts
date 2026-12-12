import { describe, it, expect } from "vitest";
import { createSeedDB } from "../shared/seed";
import {
  authorizeHouseholdAccess,
  createCircle,
  createSponsorAdmin,
  findHouseholdByAuth,
  getAdminSnapshot,
  getFeed,
  getMe,
  getSponsorsForPlacement,
  onboardHousehold,
  PorchlightError,
  purgeDemoData,
  setDemoMode,
  submitAdvertiserLead,
} from "../shared/engine";
import { handleApiRequest } from "../shared/router";
import type { PorchlightStore } from "../shared/pg-store";
import {
  COLUMBUS_CITY_ZIP_LIST,
  COLUMBUS_METRO_ZIP_LIST,
  expandZipInput,
  formatZipCoverage,
  getPublicSpotsForZip,
  lookupColumbusZip,
  type PorchlightDB,
} from "../shared/schema";

function makeMemoryStore(initial: PorchlightDB): PorchlightStore {
  let state = initial;
  return {
    backend: "local_json",
    async read<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      return fn(state);
    },
    async mutate<T>(fn: (db: PorchlightDB) => T): Promise<T> {
      return fn(state);
    },
    async replace(next: PorchlightDB): Promise<void> {
      state = next;
    },
  };
}

describe("Porchlight Phase 3: Launch Demo Controls, Multi-Device Auth & Edge Router", () => {
  it("Demo Mode Toggle: hides sample demo families & sample sponsors cleanly without deleting them", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Create 1 real Dublin 43017 family + 1 real live sponsor
    const real = onboardHousehold(
      db,
      {
        isAdult18Plus: true,
        acceptedTos: true,
        phone: "(614) 555-8821",
        email: "parent@dublinfamily.org",
        householdName: "The Miller Family",
        parentName: "Casey Miller",
        neighborhood: "Muirfield",
        zipCode: "43017",
        schoolZone: "Scottish Corners Elem",
        streetAddress: "6200 Muirfield Dr, Dublin, OH 43017",
        kids: [{ firstName: "Landon", age: 8, interests: ["Soccer"] }],
      },
      now,
      { uid: "fb_uid_miller_01", phoneNumber: "+16145558821", email: "parent@dublinfamily.org" }
    );

    createSponsorAdmin(
      db,
      {
        name: "Dublin Bike Works",
        category: "Family Bikes",
        offer: "Free kids helmet safety check",
        termsExclusions: "Valid Tue–Fri 10 AM–5 PM in ZIP 43017; limit 2 per family.",
        zipCodes: ["43017"],
        placement: "banner",
        cta: "Book check",
        logo: "DB",
        hue: 20,
        distance: "In 43017",
        website: "https://projectporchlight.app/advertise",
        isFounding: true,
      },
      now
    );

    // Hide demo mode -> real family switcher & sponsors should exclude demo records
    const toggledOff = setDemoMode(db, false, "admin:founder", now);
    expect(toggledOff.demoModeEnabled).toBe(false);
    expect(toggledOff.hasDemoRecords).toBe(true);

    const meHidden = getMe(db, real.household.id);
    expect(meHidden.demoModeEnabled).toBe(false);
    expect(meHidden.allDemoHouseholds.map((h) => h.id)).toEqual([real.household.id]);

    const sponsorsHidden = getSponsorsForPlacement(db, {
      zipCode: "43017",
      placement: "banner",
      householdId: real.household.id,
    });
    expect(sponsorsHidden.sponsors).toHaveLength(1);
    expect(sponsorsHidden.sponsors[0].name).toBe("Dublin Bike Works");
    expect(sponsorsHidden.sponsors.every((s) => !s.isSampleDemo)).toBe(true);

    // Re-enable demo mode -> demo records come right back intact
    const toggledOn = setDemoMode(db, true, "admin:founder", now);
    expect(toggledOn.demoModeEnabled).toBe(true);
    expect(getMe(db, real.household.id).allDemoHouseholds.length).toBeGreaterThan(5);
  });

  it("Demo Purge: permanently removes all sample demo data while preserving real families, real circles, real sponsors, and leads", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    const real = onboardHousehold(
      db,
      {
        isAdult18Plus: true,
        acceptedTos: true,
        phone: "6145559900",
        householdName: "The Harper Family",
        parentName: "Morgan Harper",
        neighborhood: "Avery Woods",
        zipCode: "43017",
        streetAddress: "6101 Avery Rd, Dublin, OH 43017",
        kids: [{ firstName: "Ellie", age: 7, interests: ["Bikes"] }],
      },
      now,
      { uid: "fb_uid_harper_01", phoneNumber: "+16145559900" }
    );
    const realCircle = createCircle(db, real.household.id, { name: "Avery Cul-de-Sac", kind: "neighbors" }, now);
    const lead = submitAdvertiserLead(
      db,
      {
        business: "Scioto Creamery",
        zips: "43017",
        email: "owner@sciotocreamery.com",
        placement: "founding-sponsor",
      },
      now
    );

    const purged = purgeDemoData(db, "admin:founder", now);
    expect(purged.purged).toBe(true);
    expect(purged.purgedHouseholds).toBe(7);
    expect(purged.purgedCircles).toBe(4);
    expect(purged.purgedSponsors).toBe(5);
    expect(purged.remainingRealHouseholds).toBe(1);

    // Real household, real circle, and real advertiser lead are 100% preserved
    expect(db.households.map((h) => h.id)).toEqual([real.household.id]);
    expect(db.circles.map((c) => c.id)).toEqual([realCircle.id]);
    expect(db.advertiserLeads.map((l) => l.id)).toEqual([lead.id]);
    expect(db.sponsors).toHaveLength(0);
    expect(db.auditLogs[0].action).toBe("DEMO_DATA_PURGED");

    const snap = getAdminSnapshot(db);
    expect(snap.demoState.hasDemoRecords).toBe(false);
    expect(snap.demoState.demoModeEnabled).toBe(false);
    expect(snap.demoState.realHouseholdsCount).toBe(1);

    // Unserved real ZIP cleanly falls back to AdMob Limited Ads (INV-06)
    const ads = getSponsorsForPlacement(db, { zipCode: "43017", placement: "banner", householdId: real.household.id });
    expect(ads.backfillMode).toBe("admob_limited_npa");
    expect(ads.sponsors).toHaveLength(0);

    // Real family feed works cleanly with zero leaked demo rows
    expect(getFeed(db, real.household.id, now)).toEqual([]);
  });

  it("Multi-Device Auth & Ownership Guard: resolves family across devices and blocks unauthorized access to real households", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    const real = onboardHousehold(
      db,
      {
        isAdult18Plus: true,
        acceptedTos: true,
        phone: "6145557711",
        email: "jordan@dublin.example",
        householdName: "The Reed Family",
        parentName: "Jordan Reed",
        neighborhood: "Indian Run",
        zipCode: "43017",
        streetAddress: "5900 Indian Run Dr, Dublin, OH 43017",
        kids: [{ firstName: "Noah", age: 9, interests: ["LEGO"] }],
      },
      now
    );

    // First sign-in from a second device links firebaseUid automatically by verified phone
    const matched = findHouseholdByAuth(db, { uid: "fb_uid_reed_99", phoneNumber: "+16145557711" }, now);
    expect(matched?.id).toBe(real.household.id);
    expect(matched?.firebaseUid).toBe("fb_uid_reed_99");

    // Unauthenticated request to a real household -> 401 AUTH_REQUIRED
    expect(() => authorizeHouseholdAccess(db, real.household.id, null, true)).toThrowError(PorchlightError);
    try {
      authorizeHouseholdAccess(db, real.household.id, null, true);
    } catch (e) {
      expect((e as PorchlightError).status).toBe(401);
      expect((e as PorchlightError).code).toBe("AUTH_REQUIRED");
    }

    // Wrong Firebase user attempting to access another real family -> 403 FORBIDDEN
    try {
      authorizeHouseholdAccess(db, real.household.id, { uid: "fb_uid_stranger" }, true);
      expect.fail("Expected 403 FORBIDDEN");
    } catch (e) {
      expect((e as PorchlightError).status).toBe(403);
      expect((e as PorchlightError).code).toBe("FORBIDDEN");
    }

    // Correct verified owner -> allowed
    const ok = authorizeHouseholdAccess(db, real.household.id, { uid: "fb_uid_reed_99" }, true);
    expect(ok.id).toBe(real.household.id);

    // Demo household allowed while demoModeEnabled === true, blocked when hidden
    expect(authorizeHouseholdAccess(db, 1, null, true).id).toBe(1);
    setDemoMode(db, false, "admin:founder", now);
    try {
      authorizeHouseholdAccess(db, 1, null, true);
      expect.fail("Expected 403 DEMO_MODE_DISABLED");
    } catch (e) {
      expect((e as PorchlightError).status).toBe(403);
      expect((e as PorchlightError).code).toBe("DEMO_MODE_DISABLED");
    }
  });

  it("Unified Router: serves /api/health, protects ADMIN_SECRET mutations, and enforces INV-04 over HTTP", async () => {
    const store = makeMemoryStore(createSeedDB());

    const healthRes = await handleApiRequest(new Request("https://projectporchlight.app/api/health"), store, {
      ADMIN_SECRET: "founder-secret-43017",
    });
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.app).toBe("porchlight");
    expect(healthJson.umbrella).toBe("I Believe in You");
    expect(healthJson.demoModeEnabled).toBe(true);

    // Missing admin key -> 401
    const deniedRes = await handleApiRequest(
      new Request("https://projectporchlight.app/api/admin/demo/mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      }),
      store,
      { ADMIN_SECRET: "founder-secret-43017" }
    );
    expect(deniedRes.status).toBe(401);

    // Valid admin key -> 200
    const okRes = await handleApiRequest(
      new Request("https://projectporchlight.app/api/admin/demo/mode", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Porchlight-Admin-Key": "founder-secret-43017",
        },
        body: JSON.stringify({ enabled: false }),
      }),
      store,
      { ADMIN_SECRET: "founder-secret-43017" }
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).demoModeEnabled).toBe(false);

    // INV-04 over HTTP: Level 1 household (6) cannot host -> 403 VERIFICATION_REQUIRED
    const hostDenied = await handleApiRequest(
      new Request("https://projectporchlight.app/api/h/6/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "free",
          kidIds: [12],
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 3600_000).toISOString(),
          activities: ["Bikes"],
          whereMode: "host",
          place: "",
          siblingsWelcome: true,
          dropoffOk: false,
          spots: 2,
          note: "",
          circleIds: [1],
        }),
      }),
      store
    );
    expect(hostDenied.status).toBe(403);
    expect((await hostDenied.json()).code).toBe("VERIFICATION_REQUIRED");

    // Allowlisted origin receives CORS headers; untrusted origin does not
    const corsOk = await handleApiRequest(
      new Request("https://project-porchlight.pages.dev/api/health", {
        headers: { Origin: "https://projectporchlight.app" },
      }),
      store
    );
    expect(corsOk.headers.get("Access-Control-Allow-Origin")).toBe("https://projectporchlight.app");

    const corsDenied = await handleApiRequest(
      new Request("https://project-porchlight.pages.dev/api/health", {
        headers: { Origin: "https://evil.example.com" },
      }),
      store
    );
    expect(corsDenied.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("Columbus Metro ZIP Expansion: all 55 Greater Columbus ZIPs work for onboarding, parks, leads, and ZIP-only sponsors", () => {
    expect(COLUMBUS_METRO_ZIP_LIST.length).toBe(55);
    expect(COLUMBUS_CITY_ZIP_LIST.length).toBe(29);
    expect(expandZipInput("ALL_COLUMBUS")).toEqual(COLUMBUS_METRO_ZIP_LIST);
    expect(expandZipInput("COLUMBUS_CORE")).toEqual(COLUMBUS_CITY_ZIP_LIST);
    expect(formatZipCoverage(COLUMBUS_METRO_ZIP_LIST)).toBe("All 55 Columbus Metro ZIPs");

    const db = createSeedDB();

    // Every single Columbus metro ZIP matches direct sponsors and has public meetup spots
    for (const zip of COLUMBUS_METRO_ZIP_LIST) {
      expect(lookupColumbusZip(zip)).not.toBeNull();
      const res = getSponsorsForPlacement(db, { zipCode: zip, placement: "banner" });
      expect(res.backfillMode).toBe("direct");
      expect(res.sponsors.length).toBeGreaterThan(0);
      expect(getPublicSpotsForZip(zip).length).toBeGreaterThanOrEqual(4);
    }

    // Real parent onboarding in Clintonville (43214) auto-resolves neighborhood/schoolZone metadata
    const clintonville = onboardHousehold(
      db,
      {
        isAdult18Plus: true,
        acceptedTos: true,
        phone: "(614) 555-2211",
        email: "parent@clintonville.example",
        householdName: "The Rivera Family",
        parentName: "Elena Rivera",
        neighborhood: "Clintonville",
        zipCode: "43214",
        streetAddress: "145 E Weber Rd, Columbus, OH 43214",
        kids: [{ firstName: "Mateo", age: 8, interests: ["Soccer"] }],
      },
      Date.now(),
      { uid: "fb_uid_rivera_43214", phoneNumber: "+16145552211", email: "parent@clintonville.example" }
    );
    expect(clintonville.household.zipCode).toBe("43214");
    expect(clintonville.household.schoolZone).toBe("Clintonville / Beechwold");

    // Advertiser lead supports ALL_COLUMBUS shorthand cleanly
    const lead = submitAdvertiserLead(db, {
      business: "Scioto Family Creamery",
      zips: "ALL_COLUMBUS",
      email: "owner@sciotocreamery.example",
      placement: "founding-sponsor",
    });
    expect(lead.zips).toBe("ALL_COLUMBUS");
  });
});
