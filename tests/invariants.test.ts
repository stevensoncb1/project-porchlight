import { describe, it, expect } from "vitest";
import { createSeedDB } from "../shared/seed";
import {
  blockHousehold,
  completeLevel3Verification,
  createAvailability,
  createPlan,
  getFeed,
  getMe,
  getPlans,
  getSponsorsForPlacement,
  PorchlightError,
  updatePlan,
} from "../shared/engine";

describe("Porchlight 6 Mandatory Security Invariants (Master Spec §8.3)", () => {
  it("INV-01 · Circle Gate: pending and non-member households receive 0 rows from a circle", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Household 7 (Alvarez) is PENDING in Circle 1 (Oak Hollow neighbors) and not in any other circle
    const alvarezFeed = getFeed(db, 7, now);
    expect(alvarezFeed).toHaveLength(0);

    // Non-owner (Patel, id 2) must NEVER see pending members of Circle 1 (Brooks owns Circle 1)
    const patelMe = getMe(db, 2);
    const circle1ForPatel = patelMe.circles.find((c) => c.id === 1);
    expect(circle1ForPatel?.pendingMembers).toHaveLength(0);

    // Owner (Brooks, id 1) DOES see pending member Alvarez
    const brooksMe = getMe(db, 1);
    const circle1ForBrooks = brooksMe.circles.find((c) => c.id === 1);
    expect(circle1ForBrooks?.pendingMembers.some((m) => m.householdId === 7)).toBe(true);
  });

  it("INV-02 · Per-Child Filter: Jack (locked to Neighbors) is hidden from School-only viewers, and Jack-only post drops entirely", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Chen (id 4) is in Circle 2 (School) & Circle 3 (Team), NOT Circle 1 (Oak Hollow neighbors).
    // Brooks (id 1) has seeded Availability #5 for Alex(1), Mia(2), Jack(3) posted to [1, 2].
    const chenFeed = getFeed(db, 4, now);
    const brooksMultiKidPost = chenFeed.find((item) => item.id === 5);
    expect(brooksMultiKidPost).toBeDefined();
    expect(brooksMultiKidPost!.kids.map((k) => k.firstName)).toEqual(["Alex", "Mia"]);
    expect(brooksMultiKidPost!.kids.some((k) => k.firstName === "Jack")).toBe(false);

    // Now post a Jack-only free window to [1, 2]
    const jackOnly = createAvailability(
      db,
      1,
      {
        kind: "free",
        kidIds: [3], // Jack only (visibleCircleIds: [1])
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + 2 * 3600_000).toISOString(),
        activities: ["Basketball"],
        whereMode: "host",
        place: "",
        siblingsWelcome: false,
        dropoffOk: false,
        spots: 1,
        note: "Driveway shootaround",
        circleIds: [1, 2],
      },
      now
    );

    // School-only member Chen sees NEITHER Jack NOR the empty availability shell
    const chenFeedAfter = getFeed(db, 4, now);
    expect(chenFeedAfter.find((i) => i.id === jackOnly.id)).toBeUndefined();

    // Neighbor Patel (in Circle 1) DOES see Jack's post
    const patelFeedAfter = getFeed(db, 2, now);
    const seenByPatel = patelFeedAfter.find((i) => i.id === jackOnly.id);
    expect(seenByPatel).toBeDefined();
    expect(seenByPatel!.kids.map((k) => k.firstName)).toEqual(["Jack"]);
  });

  it("INV-03 · Address Vault: street address is null on pending/declined/cancelled/expired plans and never in feed", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Never present on feed items
    const feedJson = JSON.stringify(getFeed(db, 1, now));
    expect(feedJson).not.toContain("6438 Oak Hollow");
    expect(feedJson).not.toContain("6412 Oak Hollow");

    // Seeded Plan #1 is PENDING -> hostAddress MUST be null
    const brooksPlans = getPlans(db, 1, now);
    const pendingPlan = brooksPlans.find((p) => p.id === 1)!;
    expect(pendingPlan.status).toBe("pending");
    expect(pendingPlan.hostAddress).toBeNull();

    // Seeded Plan #2 is ACCEPTED (both Level 3, within window) -> hostAddress UNLOCKED
    const acceptedPlan = brooksPlans.find((p) => p.id === 2)!;
    expect(acceptedPlan.status).toBe("accepted");
    expect(acceptedPlan.hostAddress).toBe("6438 Oak Hollow Ct, Dublin, OH 43017");

    // After window ends + 2h01m -> hostAddress MUST auto-relock to null
    const afterExpiry = new Date(acceptedPlan.endsAt).getTime() + 2 * 3600_000 + 60_000;
    const expiredPlans = getPlans(db, 1, afterExpiry);
    expect(expiredPlans.find((p) => p.id === 2)!.hostAddress).toBeNull();

    // Cancelling immediately revokes address visibility
    updatePlan(db, 1, 2, { status: "cancelled" }, now);
    const afterCancel = getPlans(db, 1, now);
    expect(afterCancel.find((p) => p.id === 2)!.hostAddress).toBeNull();
  });

  it("INV-04 · Host ID Gate: Level 1 user attempting to host receives 403 VERIFICATION_REQUIRED until Level 3 verified", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Household 6 (Bennett) is Level 1
    expect(() =>
      createAvailability(
        db,
        6,
        {
          kind: "free",
          kidIds: [12],
          startsAt: new Date(now).toISOString(),
          endsAt: new Date(now + 2 * 3600_000).toISOString(),
          activities: ["Basketball"],
          whereMode: "host",
          place: "",
          siblingsWelcome: true,
          dropoffOk: false,
          spots: 2,
          note: "Backyard hoops",
          circleIds: [1],
        },
        now
      )
    ).toThrowError(PorchlightError);

    try {
      createAvailability(
        db,
        6,
        {
          kind: "free",
          kidIds: [12],
          startsAt: new Date(now).toISOString(),
          endsAt: new Date(now + 2 * 3600_000).toISOString(),
          activities: ["Basketball"],
          whereMode: "host",
          place: "",
          siblingsWelcome: true,
          dropoffOk: false,
          spots: 2,
          note: "",
          circleIds: [1],
        },
        now
      );
    } catch (err) {
      expect(err).toBeInstanceOf(PorchlightError);
      expect((err as PorchlightError).status).toBe(403);
      expect((err as PorchlightError).code).toBe("VERIFICATION_REQUIRED");
    }

    // Complete Level 3 verification -> hosting now succeeds
    completeLevel3Verification(db, 6, "persona", now);
    const posted = createAvailability(
      db,
      6,
      {
        kind: "free",
        kidIds: [12],
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + 2 * 3600_000).toISOString(),
        activities: ["Basketball"],
        whereMode: "host",
        place: "",
        siblingsWelcome: true,
        dropoffOk: false,
        spots: 2,
        note: "Now verified!",
        circleIds: [1],
      },
      now
    );
    expect(posted.id).toBeGreaterThan(0);
  });

  it("INV-05 · Two-Way Block: atomically cancels pending plans, suppresses mutual visibility, and rejects new requests with 403", () => {
    const now = Date.now();
    const db = createSeedDB(now);

    // Before block, Plan #1 between Patel(2) and Brooks(1) is pending
    expect(db.plans.find((p) => p.id === 1)!.status).toBe("pending");

    // Brooks blocks Patel
    const res = blockHousehold(db, 1, 2, now);
    expect(res.cancelledPendingPlans).toBe(1);
    expect(db.plans.find((p) => p.id === 1)!.status).toBe("cancelled");

    // Neither household sees the other in feed or plans
    expect(getFeed(db, 1, now).some((i) => i.householdId === 2)).toBe(false);
    expect(getFeed(db, 2, now).some((i) => i.householdId === 1)).toBe(false);
    expect(getPlans(db, 1, now).some((p) => p.fromHouseholdId === 2 || p.toHouseholdId === 2)).toBe(false);
    expect(getPlans(db, 2, now).some((p) => p.fromHouseholdId === 1 || p.toHouseholdId === 1)).toBe(false);

    // Attempting to send a play request fails with HTTP 403
    try {
      createPlan(
        db,
        1,
        {
          availabilityId: 1, // Patel's live availability
          kidIds: [1],
          location: "At the Patels'",
          supervisor: "Both parents",
          message: "Hi",
        },
        now
      );
      expect.fail("Expected 403 BLOCKED");
    } catch (err) {
      expect((err as PorchlightError).status).toBe(403);
      expect((err as PorchlightError).code).toBe("BLOCKED");
    }
  });

  it("INV-06 · Child-Data Ad Firewall: sponsor endpoint uses only ZIP/placement and never leaks child metadata", () => {
    const db = createSeedDB();
    const result = getSponsorsForPlacement(db, {
      zipCode: "43017",
      placement: "banner",
      householdId: 1,
    });
    expect(result.backfillMode).toBe("direct");
    expect(result.sponsors.length).toBeGreaterThan(0);

    const payload = JSON.stringify(result);
    // Zero child names, ages, circle IDs, or street addresses
    for (const forbidden of ["Alex", "Mia", "Jack", "Rohan", "Oak Hollow Ct", "OAKH-4821"]) {
      expect(payload).not.toContain(forbidden);
    }

    // Every sponsor includes mandatory Ohio OAC 109:4-3-02(D) termsExclusions
    for (const sp of result.sponsors) {
      expect(sp.termsExclusions.length).toBeGreaterThan(10);
    }

    // Unserved ZIP triggers AdMob Limited Ads (npa=1) backfill mode cleanly
    const otherZip = getSponsorsForPlacement(db, {
      zipCode: "90210",
      placement: "banner",
      householdId: 1,
    });
    expect(otherZip.sponsors).toHaveLength(0);
    expect(otherZip.backfillMode).toBe("admob_limited_npa");
  });
});
