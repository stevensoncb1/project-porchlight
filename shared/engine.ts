import {
  CURRENT_TOS_VERSION,
  insertAvailabilitySchema,
  insertCircleSchema,
  insertKidSchema,
  insertLeadSchema,
  insertPlanSchema,
  insertSafetyReportSchema,
  insertSponsorSchema,
  joinCircleSchema,
  lookupColumbusZip,
  onboardingHouseholdSchema,
  updateKidSchema,
  updatePlanSchema,
  type AdPlacement,
  type CircleView,
  type FeedItem,
  type Household,
  type KidView,
  type PlanView,
  type PorchlightDB,
  type SponsorView,
} from "./schema";

export class PorchlightError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function appendAudit(
  db: PorchlightDB,
  actorId: string,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown> = {},
  nowMs: number = Date.now()
) {
  db.auditLogs.unshift({
    id: db.nextIds.auditLog++,
    actorId,
    action,
    targetType,
    targetId,
    metadata,
    createdAt: new Date(nowMs).toISOString(),
  });
}

function getHouseholdOrThrow(db: PorchlightDB, hid: number): Household {
  const h = db.households.find((x) => x.id === hid);
  if (!h) throw new PorchlightError(404, "HOUSEHOLD_NOT_FOUND", "Household not found.");
  return h;
}

export interface VerifiedAuthIdentity {
  uid: string;
  phoneNumber?: string;
  email?: string;
}

export function normalizePhoneE164(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `+1${digits}` : `+${digits}`;
}

export function isDemoVisible(db: PorchlightDB): boolean {
  return db.demoModeEnabled !== false;
}

export function hasDemoData(db: PorchlightDB): boolean {
  return db.households.some((h) => h.isDemo) || db.sponsors.some((s) => s.isSampleDemo);
}

/**
 * Multi-device account resolution: finds a real household by verified Firebase UID,
 * normalized E.164 phone number, or email, linking firebaseUid on first match.
 */
export function findHouseholdByAuth(
  db: PorchlightDB,
  auth: VerifiedAuthIdentity,
  nowMs: number = Date.now()
): Household | null {
  const byUid = db.households.find((h) => !h.isBanned && h.firebaseUid === auth.uid);
  if (byUid) return byUid;

  const normPhone = auth.phoneNumber ? normalizePhoneE164(auth.phoneNumber) : "";
  if (normPhone) {
    const byPhone = db.households.find(
      (h) => !h.isBanned && !h.isDemo && normalizePhoneE164(h.phoneE164) === normPhone
    );
    if (byPhone) {
      byPhone.firebaseUid = auth.uid;
      appendAudit(db, `household:${byPhone.id}`, "AUTH_DEVICE_LINKED", "household", String(byPhone.id), {
        method: "phone",
      }, nowMs);
      return byPhone;
    }
  }

  const normEmail = auth.email?.trim().toLowerCase();
  if (normEmail) {
    const byEmail = db.households.find(
      (h) => !h.isBanned && !h.isDemo && h.email?.trim().toLowerCase() === normEmail
    );
    if (byEmail) {
      byEmail.firebaseUid = auth.uid;
      appendAudit(db, `household:${byEmail.id}`, "AUTH_DEVICE_LINKED", "household", String(byEmail.id), {
        method: "email",
      }, nowMs);
      return byEmail;
    }
  }

  return null;
}

/**
 * Enforces server-side household ownership when Firebase Auth is configured.
 * - Real households (isDemo === false) require a verified token matching firebaseUid or verified phone/email.
 * - Demo households remain accessible for interactive evaluation ONLY while demoModeEnabled is true.
 */
export function authorizeHouseholdAccess(
  db: PorchlightDB,
  hid: number,
  authUser: VerifiedAuthIdentity | null,
  authEnforced: boolean
): Household {
  const target = getHouseholdOrThrow(db, hid);
  if (!authEnforced) return target;

  if (target.isDemo) {
    if (!isDemoVisible(db)) {
      throw new PorchlightError(403, "DEMO_MODE_DISABLED", "Sample demo neighborhood is currently hidden.");
    }
    return target;
  }

  if (!authUser) {
    throw new PorchlightError(401, "AUTH_REQUIRED", "Sign in with your verified parent account to access this household.");
  }

  const uidMatch = Boolean(target.firebaseUid && target.firebaseUid === authUser.uid);
  const phoneMatch = Boolean(
    !target.firebaseUid &&
      authUser.phoneNumber &&
      normalizePhoneE164(target.phoneE164) === normalizePhoneE164(authUser.phoneNumber)
  );
  const emailMatch = Boolean(
    !target.firebaseUid &&
      authUser.email &&
      target.email &&
      target.email.trim().toLowerCase() === authUser.email.trim().toLowerCase()
  );

  if (!uidMatch && !phoneMatch && !emailMatch) {
    throw new PorchlightError(403, "FORBIDDEN", "You can only access your own family household.");
  }

  if (!target.firebaseUid) {
    target.firebaseUid = authUser.uid;
  }
  return target;
}

/**
 * INV-05 helper: Two-way block check.
 */
export function isBlockedBetween(db: PorchlightDB, h1: number, h2: number): boolean {
  if (h1 === h2) return false;
  return db.blocks.some(
    (b) =>
      (b.householdId === h1 && b.blockedHouseholdId === h2) ||
      (b.householdId === h2 && b.blockedHouseholdId === h1)
  );
}

/**
 * Approved circle IDs for a household.
 */
export function getApprovedCircleIds(db: PorchlightDB, hid: number): number[] {
  return db.circleMembers
    .filter((m) => m.householdId === hid && m.status === "approved")
    .map((m) => m.circleId);
}

function intersect(a: number[], b: number[]): number[] {
  const setB = new Set(b);
  return a.filter((x) => setB.has(x));
}

function generateInviteCode(db: PorchlightDB, name: string): string {
  const letters = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const prefix = (letters + "PORC").slice(0, 4);
  for (let i = 0; i < 40; i++) {
    const digits = String(1000 + Math.floor(Math.random() * 9000));
    const code = `${prefix}-${digits}`;
    if (!db.circles.some((c) => c.inviteCode === code)) return code;
  }
  return `${prefix}-${String(Date.now()).slice(-4)}`;
}

/**
 * GET /v1/me (or /api/h/:hid/me)
 * Returns sanitized household, kids (with visibleCircleIds for owner), and circles
 * (pending members visible to circle owner ONLY per Section 4.5).
 */
export function getMe(db: PorchlightDB, hid: number) {
  const h = getHouseholdOrThrow(db, hid);
  const myKids: KidView[] = db.kids
    .filter((k) => k.householdId === hid)
    .map((k) => ({
      id: k.id,
      firstName: k.firstName,
      age: k.age,
      interests: [...k.interests],
      visibleCircleIds: [...k.visibleCircleIds],
    }));

  const myMemberships = db.circleMembers.filter((m) => m.householdId === hid && m.status === "approved");
  const circles: CircleView[] = myMemberships
    .map((mem): CircleView | null => {
      const c = db.circles.find((x) => x.id === mem.circleId);
      if (!c) return null;
      const isOwner = c.ownerHouseholdId === hid;
      const allMembers = db.circleMembers.filter((m) => m.circleId === c.id);

      const toMemberView = (m: (typeof allMembers)[number]) => {
        const mh = db.households.find((x) => x.id === m.householdId);
        if (!mh || mh.isBanned) return null;
        if (isBlockedBetween(db, hid, mh.id)) return null;
        const kidsCount = db.kids.filter(
          (k) => k.householdId === mh.id && (k.visibleCircleIds.length === 0 || k.visibleCircleIds.includes(c.id))
        ).length;
        return {
          memberId: m.id,
          householdId: mh.id,
          householdName: mh.name,
          parentName: mh.parentName,
          neighborhood: mh.neighborhood,
          hue: mh.hue,
          verificationLevel: mh.verificationLevel,
          status: m.status,
          kidsCount,
        };
      };

      const members = allMembers
        .filter((m) => m.status === "approved")
        .map(toMemberView)
        .filter((x): x is NonNullable<typeof x> => x !== null);

      // Strict Section 4.5 guard: Non-owners NEVER receive pending member rows
      const pendingMembers = isOwner
        ? allMembers
            .filter((m) => m.status === "pending")
            .map(toMemberView)
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [];

      return {
        id: c.id,
        name: c.name,
        kind: c.kind,
        inviteCode: c.inviteCode,
        zipCode: c.zipCode,
        schoolZone: c.schoolZone,
        isOwner,
        approvedCount: members.length,
        members,
        pendingMembers,
      };
    })
    .filter((x): x is CircleView => x !== null);

  const pendingJoins = db.circleMembers
    .filter((m) => m.householdId === hid && m.status === "pending")
    .map((m) => {
      const c = db.circles.find((x) => x.id === m.circleId);
      return c ? { circleId: c.id, circleName: c.name, kind: c.kind } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const savedOfferIds = db.savedOffers.filter((s) => s.householdId === hid).map((s) => s.sponsorId);

  return {
    household: {
      id: h.id,
      name: h.name,
      shortName: h.shortName,
      parentName: h.parentName,
      parentFirstName: h.parentFirstName,
      neighborhood: h.neighborhood,
      zipCode: h.zipCode,
      schoolZone: h.schoolZone,
      hasHomeAddress: h.encryptedStreetAddress.trim().length > 0,
      hue: h.hue,
      verificationLevel: h.verificationLevel,
      identityVendor: h.identityVendor,
      osAgeVerified: h.osAgeVerified,
      tosVersion: h.tosVersion,
      tosAcceptedAt: h.tosAcceptedAt,
      isBanned: h.isBanned,
      isDemo: h.isDemo,
      hasFirebaseAuth: Boolean(h.firebaseUid),
      email: h.email,
      coParents: h.coParents,
    },
    kids: myKids,
    circles,
    pendingJoins,
    savedOfferIds,
    demoModeEnabled: isDemoVisible(db),
    hasDemoRecords: hasDemoData(db),
    allDemoHouseholds: db.households
      .filter((x) => !x.isBanned && (isDemoVisible(db) || !x.isDemo))
      .map((x) => ({
        id: x.id,
        name: x.name,
        shortName: x.shortName,
        parentName: x.parentName,
        neighborhood: x.neighborhood,
        zipCode: x.zipCode,
        hue: x.hue,
        verificationLevel: x.verificationLevel,
        isDemo: x.isDemo,
      })),
  };
}

/**
 * GET /v1/feed (or /api/h/:hid/feed)
 * Strictly enforces:
 * - INV-01 (Circle Gate + expiry)
 * - INV-02 (Per-Child Filter — drops empty free availability shells!)
 * - INV-03 (ZERO street addresses ever included in feed!)
 * - INV-05 (Two-Way Block suppression)
 */
export function getFeed(db: PorchlightDB, viewerHid: number, nowMs: number = Date.now()): FeedItem[] {
  getHouseholdOrThrow(db, viewerHid);
  const viewerCircles = getApprovedCircleIds(db, viewerHid);

  const items: FeedItem[] = [];

  for (const a of db.availability) {
    // INV-01: Active / non-expired only
    if (new Date(a.endsAt).getTime() <= nowMs) continue;

    const owner = db.households.find((x) => x.id === a.householdId);
    if (!owner || owner.isBanned) continue;

    const isMine = a.householdId === viewerHid;
    if (!isMine && !isDemoVisible(db) && owner.isDemo) continue;

    // INV-05: Two-way block suppression
    if (!isMine && isBlockedBetween(db, viewerHid, a.householdId)) continue;

    // INV-01: Circle overlap check (pending & non-member households get 0 rows)
    const sharedCircles = isMine ? a.circleIds : intersect(a.circleIds, viewerCircles);
    if (!isMine && sharedCircles.length === 0) continue;

    // INV-02: Per-child visibility filter
    const rawKids = a.kidIds
      .map((kidId) => db.kids.find((k) => k.id === kidId && k.householdId === a.householdId))
      .filter((k): k is NonNullable<typeof k> => k !== undefined);

    const visibleKids = isMine
      ? rawKids
      : rawKids.filter(
          (k) => k.visibleCircleIds.length === 0 || intersect(k.visibleCircleIds, sharedCircles).length > 0
        );

    // INV-02: If kind === 'free' and resulting visible_kids = [], drop availability shell entirely!
    if (a.kind === "free" && visibleKids.length === 0) continue;

    const circleNames = sharedCircles
      .map((cid) => db.circles.find((c) => c.id === cid)?.name)
      .filter((n): n is string => Boolean(n));

    // Check existing non-cancelled/non-declined plan by viewer on this availability
    const existingPlan = !isMine
      ? db.plans.find(
          (p) =>
            p.availabilityId === a.id &&
            p.fromHouseholdId === viewerHid &&
            (p.status === "pending" || p.status === "accepted")
        )
      : undefined;

    items.push({
      id: a.id,
      householdId: owner.id,
      householdName: owner.name,
      parentFirstName: owner.parentFirstName,
      neighborhood: owner.neighborhood,
      hue: owner.hue,
      verificationLevel: owner.verificationLevel,
      isMine,
      kind: a.kind,
      kids: visibleKids.map((k) => ({ id: k.id, firstName: k.firstName, age: k.age })),
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      activities: [...a.activities],
      whereMode: a.whereMode,
      place: a.place,
      siblingsWelcome: a.siblingsWelcome,
      dropoffOk: a.dropoffOk,
      spots: a.spots,
      note: a.note,
      circleNames,
      circleIds: sharedCircles,
      myPlanStatus: existingPlan?.status ?? null,
      myPlanId: existingPlan?.id ?? null,
    });
  }

  return items.sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
}

/**
 * POST /v1/availability
 * Enforces Zod validation + INV-04 (Host ID Gate: hosting requires Level 3 + not banned).
 */
export function createAvailability(
  db: PorchlightDB,
  hid: number,
  input: unknown,
  nowMs: number = Date.now()
) {
  const h = getHouseholdOrThrow(db, hid);
  if (h.isBanned) {
    throw new PorchlightError(403, "ACCOUNT_BANNED", "This account is suspended from posting.");
  }

  const parsed = insertAvailabilitySchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid post");
  }
  const data = parsed.data;

  // INV-04: Host ID Gate
  if (data.whereMode === "host" && h.verificationLevel < 3) {
    throw new PorchlightError(
      403,
      "VERIFICATION_REQUIRED",
      "Hosting at home requires Level 3 Parent ID + Selfie verification first."
    );
  }

  // Ensure caller only posts to their own approved circles
  const approvedCircles = new Set(getApprovedCircleIds(db, hid));
  const validCircles = data.circleIds.filter((cid) => approvedCircles.has(cid));
  if (validCircles.length === 0) {
    throw new PorchlightError(403, "CIRCLE_NOT_APPROVED", "You can only post to circles where you are approved.");
  }

  // Ensure kidIds belong to caller
  const myKidIds = new Set(db.kids.filter((k) => k.householdId === hid).map((k) => k.id));
  const validKidIds = data.kidIds.filter((kidId) => myKidIds.has(kidId));
  if (data.kind === "free" && validKidIds.length === 0) {
    throw new PorchlightError(400, "NO_KIDS_SELECTED", "Select at least one of your children.");
  }

  const row = {
    id: db.nextIds.availability++,
    householdId: hid,
    kind: data.kind,
    kidIds: validKidIds,
    startsAt: data.startsAt,
    endsAt: data.endsAt,
    activities: data.activities,
    whereMode: data.whereMode,
    place: data.whereMode === "meetup" ? data.place.trim() : "",
    siblingsWelcome: data.siblingsWelcome,
    dropoffOk: data.dropoffOk,
    spots: data.spots,
    note: data.note.trim(),
    circleIds: validCircles,
    createdAt: new Date(nowMs).toISOString(),
  };

  db.availability.unshift(row);
  appendAudit(db, `household:${hid}`, "AVAILABILITY_CREATED", "availability", String(row.id), {
    kind: row.kind,
    whereMode: row.whereMode,
    circleCount: row.circleIds.length,
  }, nowMs);
  return row;
}

/**
 * POST /v1/availability/:id/end
 */
export function endAvailability(
  db: PorchlightDB,
  hid: number,
  availabilityId: number,
  nowMs: number = Date.now()
) {
  const row = db.availability.find((a) => a.id === availabilityId);
  if (!row) throw new PorchlightError(404, "NOT_FOUND", "Availability window not found.");
  if (row.householdId !== hid) {
    throw new PorchlightError(403, "FORBIDDEN", "Only the family who posted this window can turn it off.");
  }
  row.endsAt = new Date(nowMs - 1000).toISOString();
  appendAudit(db, `household:${hid}`, "AVAILABILITY_ENDED", "availability", String(row.id), {}, nowMs);
  return row;
}

/**
 * GET /v1/plans
 * Strictly enforces INV-03 (Address Vault) and INV-05 (Two-Way Block).
 */
export function getPlans(db: PorchlightDB, viewerHid: number, nowMs: number = Date.now()): PlanView[] {
  getHouseholdOrThrow(db, viewerHid);

  return db.plans
    .filter((p) => {
      if (p.fromHouseholdId !== viewerHid && p.toHouseholdId !== viewerHid) return false;
      const otherHid = p.fromHouseholdId === viewerHid ? p.toHouseholdId : p.fromHouseholdId;
      // INV-05: Hide mutual plans with blocked families
      if (isBlockedBetween(db, viewerHid, otherHid)) return false;
      return true;
    })
    .map((p) => {
      const fromH = db.households.find((x) => x.id === p.fromHouseholdId)!;
      const toH = db.households.find((x) => x.id === p.toHouseholdId)!;
      const direction: "incoming" | "outgoing" = p.toHouseholdId === viewerHid ? "incoming" : "outgoing";

      const requesterKids = p.kidIds
        .map((id) => db.kids.find((k) => k.id === id))
        .filter((k): k is NonNullable<typeof k> => Boolean(k))
        .map((k) => ({ id: k.id, firstName: k.firstName, age: k.age }));

      const hostKids = p.hostKidIds
        .map((id) => db.kids.find((k) => k.id === id))
        .filter((k): k is NonNullable<typeof k> => Boolean(k))
        .map((k) => ({ id: k.id, firstName: k.firstName, age: k.age }));

      // INV-03 Address Vault:
      // Decrypted & returned ONLY when:
      // 1) caller is from or to (checked above)
      // 2) status === 'accepted'
      // 3) now <= endsAt + 2 hours
      // 4) BOTH households have verificationLevel >= 3
      // 5) whereMode is home-hosted ('host' or 'travel' — reveal host's address)
      let hostAddress: string | null = null;
      let addressLockReason: string | null = null;

      if (p.status === "accepted") {
        const endsMs = new Date(p.endsAt).getTime();
        const withinRevealWindow = nowMs <= endsMs + 2 * 60 * 60 * 1000;
        const bothLvl3 = fromH.verificationLevel >= 3 && toH.verificationLevel >= 3;
        const hostingHousehold = p.whereMode === "travel" ? fromH : toH;

        if (!withinRevealWindow) {
          addressLockReason = "Address auto-hid 2 hours after the playdate window ended.";
        } else if (!bothLvl3) {
          addressLockReason = "Both families must complete Level 3 ID verification to unlock street addresses.";
        } else if (p.whereMode === "meetup") {
          hostAddress = null;
          addressLockReason = null;
        } else {
          hostAddress = hostingHousehold.encryptedStreetAddress || null;
        }
      }

      return {
        id: p.id,
        availabilityId: p.availabilityId,
        direction,
        fromHouseholdId: fromH.id,
        fromHouseholdName: fromH.name,
        fromParentFirstName: fromH.parentFirstName,
        fromHue: fromH.hue,
        fromVerificationLevel: fromH.verificationLevel,
        toHouseholdId: toH.id,
        toHouseholdName: toH.name,
        toParentFirstName: toH.parentFirstName,
        toHue: toH.hue,
        toVerificationLevel: toH.verificationLevel,
        requesterKids,
        hostKids,
        startsAt: p.startsAt,
        endsAt: p.endsAt,
        location: p.location,
        whereMode: p.whereMode,
        supervisor: p.supervisor,
        message: p.message,
        status: p.status,
        happenedConfirmed: p.happenedConfirmed,
        hostAddress,
        addressLockReason,
        createdAt: p.createdAt,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * POST /v1/plans
 * Enforces INV-01 (shared circle), INV-04 (if inviting to requester's home on travel mode), INV-05 (block reject 403).
 */
export function createPlan(
  db: PorchlightDB,
  fromHid: number,
  input: unknown,
  nowMs: number = Date.now()
) {
  const fromH = getHouseholdOrThrow(db, fromHid);
  if (fromH.isBanned) throw new PorchlightError(403, "ACCOUNT_BANNED", "Account is suspended.");

  const parsed = insertPlanSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid request");
  }
  const data = parsed.data;

  const avail = db.availability.find((a) => a.id === data.availabilityId);
  if (!avail) throw new PorchlightError(404, "NOT_FOUND", "Availability window not found.");
  if (avail.householdId === fromHid) {
    throw new PorchlightError(400, "SELF_REQUEST", "You cannot request your own availability window.");
  }
  if (new Date(avail.endsAt).getTime() <= nowMs) {
    throw new PorchlightError(400, "WINDOW_EXPIRED", "That porch light window has already ended.");
  }

  // INV-05: Reject play requests between blocked households with 403
  if (isBlockedBetween(db, fromHid, avail.householdId)) {
    throw new PorchlightError(403, "BLOCKED", "Unable to send a play request to this household.");
  }

  // INV-01: Must share an approved circle
  const viewerCircles = getApprovedCircleIds(db, fromHid);
  if (intersect(avail.circleIds, viewerCircles).length === 0) {
    throw new PorchlightError(403, "CIRCLE_GATE", "You must be in an approved circle with this family.");
  }

  // INV-04: If requester is inviting the other family to requester's home ('travel' mode), require Level 3
  if (avail.whereMode === "travel" && fromH.verificationLevel < 3) {
    throw new PorchlightError(
      403,
      "VERIFICATION_REQUIRED",
      "Inviting a family to your home requires Level 3 Parent ID + Selfie verification."
    );
  }

  const myKidIds = new Set(db.kids.filter((k) => k.householdId === fromHid).map((k) => k.id));
  const validKidIds = data.kidIds.filter((id) => myKidIds.has(id));
  if (validKidIds.length === 0) {
    throw new PorchlightError(400, "NO_KIDS", "Select at least one of your children.");
  }

  const plan = {
    id: db.nextIds.plan++,
    availabilityId: avail.id,
    fromHouseholdId: fromHid,
    toHouseholdId: avail.householdId,
    kidIds: validKidIds,
    hostKidIds: [...avail.kidIds],
    startsAt: avail.startsAt,
    endsAt: avail.endsAt,
    location: data.location,
    whereMode: avail.whereMode,
    supervisor: data.supervisor,
    message: data.message.trim(),
    status: "pending" as const,
    happenedConfirmed: null,
    createdAt: new Date(nowMs).toISOString(),
    updatedAt: new Date(nowMs).toISOString(),
  };

  db.plans.unshift(plan);
  appendAudit(db, `household:${fromHid}`, "PLAN_REQUESTED", "plan", String(plan.id), {
    toHouseholdId: avail.householdId,
  }, nowMs);
  return plan;
}

/**
 * PATCH /v1/plans/:id
 * Strict authorization:
 * - Only toHouseholdId can accept or decline (HTTP 403 otherwise).
 * - Either party can cancel.
 * - INV-04: Accepting a home-hosted plan requires verificationLevel >= 3.
 */
export function updatePlan(
  db: PorchlightDB,
  actorHid: number,
  planId: number,
  input: unknown,
  nowMs: number = Date.now()
) {
  const actor = getHouseholdOrThrow(db, actorHid);
  const plan = db.plans.find((p) => p.id === planId);
  if (!plan) throw new PorchlightError(404, "NOT_FOUND", "Plan not found.");

  const isHost = plan.toHouseholdId === actorHid;
  const isRequester = plan.fromHouseholdId === actorHid;
  if (!isHost && !isRequester) {
    throw new PorchlightError(403, "FORBIDDEN", "You are not part of this playdate plan.");
  }

  const parsed = updatePlanSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", "Invalid plan update.");
  }
  const { status, happenedConfirmed } = parsed.data;

  if (status) {
    if ((status === "accepted" || status === "declined") && !isHost) {
      throw new PorchlightError(403, "HOST_ONLY", "Only the host family can accept or decline a request.");
    }
    if (status === "accepted") {
      // INV-04: Accepting home-hosted plan requires Level 3
      if (plan.whereMode === "host" && (actor.verificationLevel < 3 || actor.isBanned)) {
        throw new PorchlightError(
          403,
          "VERIFICATION_REQUIRED",
          "Accepting a home-hosted playdate requires Level 3 Parent ID + Selfie verification."
        );
      }
      if (isBlockedBetween(db, plan.fromHouseholdId, plan.toHouseholdId)) {
        throw new PorchlightError(403, "BLOCKED", "Unable to accept this plan.");
      }
    }
    plan.status = status;
  }

  if (typeof happenedConfirmed === "boolean") {
    plan.happenedConfirmed = happenedConfirmed;
  }

  plan.updatedAt = new Date(nowMs).toISOString();
  appendAudit(db, `household:${actorHid}`, "PLAN_UPDATED", "plan", String(plan.id), {
    status: plan.status,
    happenedConfirmed: plan.happenedConfirmed,
  }, nowMs);
  return plan;
}

/**
 * Kids CRUD + Per-Child Circle Visibility Lock (INV-02)
 */
export function addKid(db: PorchlightDB, hid: number, input: unknown, nowMs: number = Date.now()) {
  getHouseholdOrThrow(db, hid);
  const parsed = insertKidSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid child details");
  }
  const kid = {
    id: db.nextIds.kid++,
    householdId: hid,
    firstName: parsed.data.firstName,
    age: parsed.data.age,
    interests: parsed.data.interests,
    visibleCircleIds: parsed.data.visibleCircleIds,
  };
  db.kids.push(kid);
  appendAudit(db, `household:${hid}`, "KID_ADDED", "kid", String(kid.id), { firstName: kid.firstName }, nowMs);
  return kid;
}

export function updateKid(db: PorchlightDB, hid: number, kidId: number, input: unknown, nowMs: number = Date.now()) {
  const kid = db.kids.find((k) => k.id === kidId && k.householdId === hid);
  if (!kid) throw new PorchlightError(404, "NOT_FOUND", "Child not found.");
  const parsed = updateKidSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid update");
  }
  if (parsed.data.firstName !== undefined) kid.firstName = parsed.data.firstName;
  if (parsed.data.age !== undefined) kid.age = parsed.data.age;
  if (parsed.data.interests !== undefined) kid.interests = parsed.data.interests;
  if (parsed.data.visibleCircleIds !== undefined) kid.visibleCircleIds = parsed.data.visibleCircleIds;
  appendAudit(db, `household:${hid}`, "KID_UPDATED", "kid", String(kid.id), {
    visibleCircleIds: kid.visibleCircleIds,
  }, nowMs);
  return kid;
}

export function deleteKid(db: PorchlightDB, hid: number, kidId: number, nowMs: number = Date.now()) {
  const idx = db.kids.findIndex((k) => k.id === kidId && k.householdId === hid);
  if (idx === -1) throw new PorchlightError(404, "NOT_FOUND", "Child not found.");
  db.kids.splice(idx, 1);
  // Remove kid from active availability windows (and expire windows left empty)
  for (const a of db.availability) {
    if (a.householdId === hid) {
      a.kidIds = a.kidIds.filter((id) => id !== kidId);
      if (a.kind === "free" && a.kidIds.length === 0) {
        a.endsAt = new Date(nowMs - 1000).toISOString();
      }
    }
  }
  appendAudit(db, `household:${hid}`, "KID_DELETED", "kid", String(kidId), {}, nowMs);
  return { deleted: true };
}

/**
 * Circles CRUD, Invite Code Join, Organizer Approval, Leave
 */
export function createCircle(db: PorchlightDB, hid: number, input: unknown, nowMs: number = Date.now()) {
  const h = getHouseholdOrThrow(db, hid);
  const parsed = insertCircleSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid circle");
  }
  const circle = {
    id: db.nextIds.circle++,
    name: parsed.data.name,
    kind: parsed.data.kind,
    ownerHouseholdId: hid,
    inviteCode: generateInviteCode(db, parsed.data.name),
    zipCode: h.zipCode,
    schoolZone: parsed.data.schoolZone || h.schoolZone,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.circles.push(circle);
  db.circleMembers.push({
    id: db.nextIds.circleMember++,
    circleId: circle.id,
    householdId: hid,
    status: "approved",
    createdAt: new Date(nowMs).toISOString(),
  });
  appendAudit(db, `household:${hid}`, "CIRCLE_CREATED", "circle", String(circle.id), {
    inviteCode: circle.inviteCode,
  }, nowMs);
  return circle;
}

export function previewCircleByCode(db: PorchlightDB, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const c = db.circles.find((x) => x.inviteCode.toUpperCase() === code);
  if (!c) return null;
  const approvedCount = db.circleMembers.filter((m) => m.circleId === c.id && m.status === "approved").length;
  // Never expose kids, names, or addresses in public invite preview!
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    inviteCode: c.inviteCode,
    approvedCount,
    schoolZone: c.schoolZone,
  };
}

export function joinCircleByCode(db: PorchlightDB, hid: number, input: unknown, nowMs: number = Date.now()) {
  getHouseholdOrThrow(db, hid);
  const parsed = joinCircleSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", "Enter a valid invite code (e.g., OAKH-4821).");
  }
  const code = parsed.data.code.trim().toUpperCase();
  const circle = db.circles.find((c) => c.inviteCode.toUpperCase() === code);
  if (!circle) {
    throw new PorchlightError(404, "CODE_NOT_FOUND", "No circle matches that invite code.");
  }

  const existing = db.circleMembers.find((m) => m.circleId === circle.id && m.householdId === hid);
  if (existing) {
    return {
      circleName: circle.name,
      status: existing.status,
      duplicate: true,
    };
  }

  const member = {
    id: db.nextIds.circleMember++,
    circleId: circle.id,
    householdId: hid,
    status: "pending" as const,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.circleMembers.push(member);
  appendAudit(db, `household:${hid}`, "CIRCLE_JOIN_REQUESTED", "circle", String(circle.id), { code }, nowMs);
  return { circleName: circle.name, status: member.status, duplicate: false };
}

export function resolveCircleMember(
  db: PorchlightDB,
  ownerHid: number,
  memberId: number,
  approve: boolean,
  nowMs: number = Date.now()
) {
  const idx = db.circleMembers.findIndex((m) => m.id === memberId);
  if (idx === -1) throw new PorchlightError(404, "NOT_FOUND", "Membership request not found.");
  const mem = db.circleMembers[idx];
  const circle = db.circles.find((c) => c.id === mem.circleId);
  if (!circle || circle.ownerHouseholdId !== ownerHid) {
    throw new PorchlightError(403, "OWNER_ONLY", "Only the circle organizer can approve or deny requests.");
  }
  const targetH = db.households.find((x) => x.id === mem.householdId);
  if (approve) {
    mem.status = "approved";
    // Record vouch from organizer; 2 vouches upgrades Level 1 -> Level 2 (UF-02)
    if (!db.vouches.some((v) => v.fromHouseholdId === ownerHid && v.toHouseholdId === mem.householdId)) {
      db.vouches.push({
        fromHouseholdId: ownerHid,
        toHouseholdId: mem.householdId,
        createdAt: new Date(nowMs).toISOString(),
      });
    }
    const vouchCount = db.vouches.filter((v) => v.toHouseholdId === mem.householdId).length;
    if (targetH && targetH.verificationLevel === 1 && vouchCount >= 2) {
      targetH.verificationLevel = 2;
    }
    appendAudit(db, `household:${ownerHid}`, "CIRCLE_MEMBER_APPROVED", "circle_member", String(memberId), {
      householdId: mem.householdId,
    }, nowMs);
    return { approved: true, householdName: targetH?.name ?? "Family" };
  } else {
    db.circleMembers.splice(idx, 1);
    appendAudit(db, `household:${ownerHid}`, "CIRCLE_MEMBER_DENIED", "circle_member", String(memberId), {
      householdId: mem.householdId,
    }, nowMs);
    return { approved: false, householdName: targetH?.name ?? "Family" };
  }
}

export function leaveCircle(db: PorchlightDB, hid: number, circleId: number, nowMs: number = Date.now()) {
  const circle = db.circles.find((c) => c.id === circleId);
  if (!circle) throw new PorchlightError(404, "NOT_FOUND", "Circle not found.");
  if (circle.ownerHouseholdId === hid) {
    throw new PorchlightError(400, "OWNER_CANNOT_LEAVE", "Organizers cannot leave their own circle.");
  }
  const idx = db.circleMembers.findIndex((m) => m.circleId === circleId && m.householdId === hid);
  if (idx !== -1) db.circleMembers.splice(idx, 1);
  appendAudit(db, `household:${hid}`, "CIRCLE_LEFT", "circle", String(circleId), {}, nowMs);
  return { left: true };
}

/**
 * INV-05: Two-Way Block (atomic cancel of pending plans + silent suppression)
 */
export function blockHousehold(
  db: PorchlightDB,
  hid: number,
  targetHid: number,
  nowMs: number = Date.now()
) {
  getHouseholdOrThrow(db, hid);
  const target = getHouseholdOrThrow(db, targetHid);
  if (hid === targetHid) throw new PorchlightError(400, "INVALID", "Cannot block your own household.");

  if (!db.blocks.some((b) => b.householdId === hid && b.blockedHouseholdId === targetHid)) {
    db.blocks.push({
      householdId: hid,
      blockedHouseholdId: targetHid,
      createdAt: new Date(nowMs).toISOString(),
    });
  }

  // Atomically cancel any pending plans between H1 and H2 (INV-05)
  let cancelledCount = 0;
  for (const p of db.plans) {
    const involvesBoth =
      (p.fromHouseholdId === hid && p.toHouseholdId === targetHid) ||
      (p.fromHouseholdId === targetHid && p.toHouseholdId === hid);
    if (involvesBoth && p.status === "pending") {
      p.status = "cancelled";
      p.updatedAt = new Date(nowMs).toISOString();
      cancelledCount++;
    }
  }

  appendAudit(db, `household:${hid}`, "HOUSEHOLD_BLOCKED", "household", String(targetHid), {
    cancelledPendingPlans: cancelledCount,
  }, nowMs);
  return { blocked: true, householdName: target.name, cancelledPendingPlans: cancelledCount };
}

/**
 * UF-06: Submit Safety Report (<24h SLA Admin Console triage)
 */
export function submitSafetyReport(
  db: PorchlightDB,
  reporterHid: number,
  input: unknown,
  nowMs: number = Date.now()
) {
  getHouseholdOrThrow(db, reporterHid);
  const parsed = insertSafetyReportSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Describe the concern.");
  }
  const report = {
    id: db.nextIds.safetyReport++,
    reporterHouseholdId: reporterHid,
    targetHouseholdId: parsed.data.targetHouseholdId,
    planId: parsed.data.planId ?? null,
    reason: parsed.data.reason,
    status: "open" as const,
    reviewedBy: null,
    resolvedAt: null,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.safetyReports.unshift(report);
  appendAudit(db, `household:${reporterHid}`, "SAFETY_REPORT_FILED", "safety_report", String(report.id), {
    targetHouseholdId: report.targetHouseholdId,
  }, nowMs);
  return report;
}

/**
 * UF-01 / 0F: Level 3 Parent ID + Selfie Verification (Persona / Stripe Identity prototype gate)
 */
export function completeLevel3Verification(
  db: PorchlightDB,
  hid: number,
  vendor: "persona" | "stripe" = "persona",
  nowMs: number = Date.now()
) {
  const h = getHouseholdOrThrow(db, hid);
  if (h.isBanned) throw new PorchlightError(403, "ACCOUNT_BANNED", "Suspended accounts cannot verify.");
  h.verificationLevel = 3;
  h.identityVendor = vendor;
  h.identityInquiryId = `${vendor === "persona" ? "inq" : "vs"}_verified_${hid}_${String(nowMs).slice(-6)}`;
  appendAudit(db, `household:${hid}`, "LEVEL3_ID_VERIFIED", "household", String(hid), {
    vendor,
    inquiryId: h.identityInquiryId,
    rawImagesStored: false,
  }, nowMs);
  return {
    verificationLevel: h.verificationLevel,
    identityVendor: h.identityVendor,
    identityInquiryId: h.identityInquiryId,
  };
}

/**
 * UF-01: Real 18+ Adult Onboarding & Household Creation
 */
export function onboardHousehold(
  db: PorchlightDB,
  input: unknown,
  nowMs: number = Date.now(),
  verifiedAuth?: VerifiedAuthIdentity | null
) {
  const parsed = onboardingHouseholdSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Check onboarding fields");
  }
  const data = parsed.data;
  const nowIso = new Date(nowMs).toISOString();
  const phoneE164 = verifiedAuth?.phoneNumber
    ? normalizePhoneE164(verifiedAuth.phoneNumber)
    : normalizePhoneE164(data.phone);
  const firebaseUid = verifiedAuth?.uid || data.firebaseUid || undefined;
  const email = (verifiedAuth?.email || data.email || "").trim().toLowerCase() || undefined;

  if (firebaseUid) {
    const existing = db.households.find((h) => !h.isBanned && h.firebaseUid === firebaseUid);
    if (existing) {
      return { household: existing, joinResult: null };
    }
  }

  const parentFirstName = data.parentName.trim().split(/\s+/)[0] || data.parentName.trim();
  const shortName =
    data.householdName
      .replace(/^the\s+/i, "")
      .replace(/\s+family$/i, "")
      .trim() || parentFirstName;

  const hid = db.nextIds.household++;
  const hues = [18, 158, 202, 265, 325, 42, 130];
  const zipTrimmed = data.zipCode.trim();
  const zipMeta = lookupColumbusZip(zipTrimmed);
  const household: Household = {
    id: hid,
    name: data.householdName.trim(),
    shortName,
    parentName: data.parentName.trim(),
    parentFirstName,
    phoneE164,
    email,
    firebaseUid,
    neighborhood: data.neighborhood.trim() || zipMeta?.area || `ZIP ${zipTrimmed}`,
    zipCode: zipTrimmed,
    schoolZone: data.schoolZone?.trim() || zipMeta?.defaultSchoolZone || (zipMeta ? zipMeta.area : undefined),
    encryptedStreetAddress: data.streetAddress.trim(),
    hue: hues[hid % hues.length],
    verificationLevel: 1, // Level 1 Phone Verified (Level 3 triggered lazily on hosting!)
    osAgeVerified: true,
    tosVersion: CURRENT_TOS_VERSION,
    tosAcceptedAt: nowIso,
    isBanned: false,
    isDemo: false,
    coParents: [],
    createdAt: nowIso,
  };
  db.households.push(household);

  for (const k of data.kids) {
    db.kids.push({
      id: db.nextIds.kid++,
      householdId: hid,
      firstName: k.firstName.trim(),
      age: k.age,
      interests: k.interests,
      visibleCircleIds: [],
    });
  }

  let joinResult: { circleName: string; status: string } | null = null;
  if (data.joinCode && data.joinCode.trim().length >= 4) {
    const c = db.circles.find((x) => x.inviteCode.toUpperCase() === data.joinCode!.trim().toUpperCase());
    if (c) {
      db.circleMembers.push({
        id: db.nextIds.circleMember++,
        circleId: c.id,
        householdId: hid,
        status: "pending",
        createdAt: nowIso,
      });
      joinResult = { circleName: c.name, status: "pending" };
    }
  }

  appendAudit(db, `household:${hid}`, "ADULT_ONBOARDING_COMPLETED", "household", String(hid), {
    zipCode: household.zipCode,
    tosVersion: CURRENT_TOS_VERSION,
    kidsCount: data.kids.length,
  }, nowMs);

  return { household, joinResult };
}

/**
 * Invite a Co-Parent / Caregiver to share this household (UF-01)
 */
export function inviteCoParent(
  db: PorchlightDB,
  hid: number,
  name: string,
  role: "coparent" | "grandparent" | "sitter" = "coparent",
  nowMs: number = Date.now()
) {
  const h = getHouseholdOrThrow(db, hid);
  const trimmed = name.trim();
  if (trimmed.length < 2) throw new PorchlightError(400, "VALIDATION_ERROR", "Enter their name.");
  const code = `FAM-${String(1000 + Math.floor(Math.random() * 9000))}`;
  const entry = {
    id: `cp_${Date.now()}`,
    name: trimmed,
    role,
    status: "invited" as const,
    inviteCode: code,
  };
  h.coParents.push(entry);
  appendAudit(db, `household:${hid}`, "COPARENT_INVITED", "household", String(hid), { role }, nowMs);
  return entry;
}

/**
 * INV-06: Child-Data Ad Firewall
 * Accepts ONLY household zipCode + placement + householdId (strictly to filter household's ad_reports & saved_offers).
 * ZERO child names, ages, interests, circles, or coordinates are ever read or returned!
 */
export function getSponsorsForPlacement(
  db: PorchlightDB,
  params: { zipCode: string; placement: AdPlacement; householdId?: number }
): { sponsors: SponsorView[]; backfillMode: "direct" | "admob_limited_npa" } {
  const { zipCode, placement, householdId } = params;
  const reportedIds = new Set(
    householdId ? db.adReports.filter((r) => r.householdId === householdId).map((r) => r.sponsorId) : []
  );
  const savedIds = new Set(
    householdId ? db.savedOffers.filter((s) => s.householdId === householdId).map((s) => s.sponsorId) : []
  );

  // Direct ZIP-matched sponsors first (waterfall tier 1)
  const allowDemoSponsors = isDemoVisible(db);
  const matching = db.sponsors.filter(
    (s) =>
      s.isActive &&
      (allowDemoSponsors || !s.isSampleDemo) &&
      s.placement === placement &&
      s.zipCodes.includes(zipCode) &&
      !reportedIds.has(s.id)
  );

  // If no exact placement sponsor in ZIP, fall back to any active ZIP sponsor for banner/feed before AdMob Limited Ads
  const finalRows =
    matching.length > 0
      ? matching
      : db.sponsors.filter(
          (s) =>
            s.isActive &&
            (allowDemoSponsors || !s.isSampleDemo) &&
            s.zipCodes.includes(zipCode) &&
            !reportedIds.has(s.id) &&
            (placement === "banner" || placement === "feed" || placement === "plans")
        );

  const views: SponsorView[] = finalRows.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    offer: s.offer,
    termsExclusions: s.termsExclusions,
    placement: s.placement,
    cta: s.cta,
    logo: s.logo,
    hue: s.hue,
    distance: s.distance,
    website: s.website,
    isFounding: s.isFounding,
    isSampleDemo: s.isSampleDemo,
    isSaved: savedIds.has(s.id),
  }));

  return {
    sponsors: views,
    backfillMode: views.length > 0 ? "direct" : "admob_limited_npa",
  };
}

export function toggleSaveOffer(db: PorchlightDB, hid: number, sponsorId: number, nowMs: number = Date.now()) {
  getHouseholdOrThrow(db, hid);
  const sponsor = db.sponsors.find((s) => s.id === sponsorId);
  if (!sponsor) throw new PorchlightError(404, "NOT_FOUND", "Sponsor not found.");
  const idx = db.savedOffers.findIndex((s) => s.householdId === hid && s.sponsorId === sponsorId);
  if (idx !== -1) {
    db.savedOffers.splice(idx, 1);
    return { saved: false, sponsorName: sponsor.name };
  }
  db.savedOffers.push({ householdId: hid, sponsorId, createdAt: new Date(nowMs).toISOString() });
  sponsor.saves += 1;
  return { saved: true, sponsorName: sponsor.name };
}

export function reportSponsorAd(
  db: PorchlightDB,
  hid: number,
  sponsorId: number,
  reason: string = "Parent hid/reported ad",
  nowMs: number = Date.now()
) {
  getHouseholdOrThrow(db, hid);
  const sponsor = db.sponsors.find((s) => s.id === sponsorId);
  if (!sponsor) throw new PorchlightError(404, "NOT_FOUND", "Sponsor not found.");
  if (!db.adReports.some((r) => r.householdId === hid && r.sponsorId === sponsorId)) {
    db.adReports.push({
      id: db.nextIds.adReport++,
      householdId: hid,
      sponsorId,
      reason: reason.trim() || "Parent reported ad",
      status: "open",
      createdAt: new Date(nowMs).toISOString(),
    });
  }
  appendAudit(db, `household:${hid}`, "AD_REPORTED", "sponsor", String(sponsorId), { reason }, nowMs);
  return { reported: true };
}

export function submitAdvertiserLead(db: PorchlightDB, input: unknown, nowMs: number = Date.now()) {
  const parsed = insertLeadSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Check lead form");
  }
  const lead = {
    id: db.nextIds.lead++,
    business: parsed.data.business,
    zips: parsed.data.zips,
    email: parsed.data.email,
    placement: parsed.data.placement,
    notes: parsed.data.notes,
    createdAt: new Date(nowMs).toISOString(),
  };
  db.advertiserLeads.unshift(lead);
  appendAudit(db, "public", "ADVERTISER_LEAD_SUBMITTED", "advertiser_lead", String(lead.id), {
    business: lead.business,
    zips: lead.zips,
  }, nowMs);
  return lead;
}

/**
 * UF-08: Self-service JSON Data Export & Hard Account Deletion
 */
export function exportHouseholdData(db: PorchlightDB, hid: number, nowMs: number = Date.now()) {
  const h = getHouseholdOrThrow(db, hid);
  appendAudit(db, `household:${hid}`, "DATA_EXPORT_DOWNLOADED", "household", String(hid), {}, nowMs);
  return {
    exportedAt: new Date(nowMs).toISOString(),
    notice: "Porchlight self-service JSON data export (I Believe in You · projectporchlight.app)",
    household: {
      id: h.id,
      name: h.name,
      parentName: h.parentName,
      neighborhood: h.neighborhood,
      zipCode: h.zipCode,
      schoolZone: h.schoolZone,
      verificationLevel: h.verificationLevel,
      tosVersion: h.tosVersion,
      tosAcceptedAt: h.tosAcceptedAt,
      createdAt: h.createdAt,
    },
    kids: db.kids.filter((k) => k.householdId === hid),
    circles: db.circleMembers
      .filter((m) => m.householdId === hid)
      .map((m) => {
        const c = db.circles.find((x) => x.id === m.circleId);
        return { circleId: m.circleId, name: c?.name, kind: c?.kind, status: m.status };
      }),
    availabilityHistory: db.availability.filter((a) => a.householdId === hid),
    plans: db.plans.filter((p) => p.fromHouseholdId === hid || p.toHouseholdId === hid),
    savedOffers: db.savedOffers
      .filter((s) => s.householdId === hid)
      .map((s) => db.sponsors.find((sp) => sp.id === s.sponsorId)?.name)
      .filter(Boolean),
  };
}

export function deleteHouseholdAccount(db: PorchlightDB, hid: number, nowMs: number = Date.now()) {
  const idx = db.households.findIndex((h) => h.id === hid);
  if (idx === -1) throw new PorchlightError(404, "NOT_FOUND", "Household not found.");

  db.households.splice(idx, 1);
  db.kids = db.kids.filter((k) => k.householdId !== hid);
  db.circleMembers = db.circleMembers.filter((m) => m.householdId !== hid);
  db.availability = db.availability.filter((a) => a.householdId !== hid);
  db.plans = db.plans.filter((p) => p.fromHouseholdId !== hid && p.toHouseholdId !== hid);
  db.blocks = db.blocks.filter((b) => b.householdId !== hid && b.blockedHouseholdId !== hid);
  db.savedOffers = db.savedOffers.filter((s) => s.householdId !== hid);
  db.vouches = db.vouches.filter((v) => v.fromHouseholdId !== hid && v.toHouseholdId !== hid);

  appendAudit(db, `household:${hid}`, "ACCOUNT_HARD_PURGED", "household", String(hid), {
    retentionNote: "PII and child records purged immediately; anonymized audit record retained.",
  }, nowMs);
  return { deleted: true };
}

/**
 * Admin & Moderation Console (Section 4.5 + Section 9.3)
 */
export function getAdminSnapshot(db: PorchlightDB) {
  const schoolZones = new Map<string, { zone: string; verifiedLvl3: number; totalFamilies: number }>();
  const includeDemoInZones = isDemoVisible(db);
  for (const h of db.households) {
    if (h.isBanned) continue;
    if (!includeDemoInZones && h.isDemo) continue;
    const zone = h.schoolZone || `ZIP ${h.zipCode}`;
    const entry = schoolZones.get(zone) || { zone, verifiedLvl3: 0, totalFamilies: 0 };
    entry.totalFamilies += 1;
    if (h.verificationLevel >= 3) entry.verifiedLvl3 += 1;
    schoolZones.set(zone, entry);
  }

  const demoHouseholdsCount = db.households.filter((h) => h.isDemo).length;
  const realHouseholdsCount = db.households.filter((h) => !h.isDemo && !h.isBanned).length;
  const demoSponsorsCount = db.sponsors.filter((s) => s.isSampleDemo).length;
  const realSponsorsCount = db.sponsors.filter((s) => !s.isSampleDemo).length;

  return {
    demoState: {
      demoModeEnabled: isDemoVisible(db),
      hasDemoRecords: hasDemoData(db),
      demoHouseholdsCount,
      realHouseholdsCount,
      demoSponsorsCount,
      realSponsorsCount,
    },
    metrics: {
      totalHouseholds: db.households.filter((h) => !h.isBanned && (includeDemoInZones || !h.isDemo)).length,
      nonDemoHouseholds: realHouseholdsCount,
      verifiedLvl3Households: db.households.filter(
        (h) => !h.isBanned && (includeDemoInZones || !h.isDemo) && h.verificationLevel >= 3
      ).length,
      confirmedPlans: db.plans.filter((p) => p.status === "accepted").length,
      happenedConfirmedPlans: db.plans.filter((p) => p.happenedConfirmed === true).length,
      openSafetyReports: db.safetyReports.filter((r) => r.status === "open").length,
      openAdReports: db.adReports.filter((r) => r.status === "open").length,
      activeSponsors: db.sponsors.filter((s) => s.isActive && (includeDemoInZones || !s.isSampleDemo)).length,
      advertiserLeadsCount: db.advertiserLeads.length,
    },
    schoolZones: Array.from(schoolZones.values()),
    safetyReports: db.safetyReports.map((r) => ({
      ...r,
      reporterName: db.households.find((h) => h.id === r.reporterHouseholdId)?.name ?? `Household #${r.reporterHouseholdId}`,
      targetName: db.households.find((h) => h.id === r.targetHouseholdId)?.name ?? `Household #${r.targetHouseholdId}`,
    })),
    adReports: db.adReports.map((r) => ({
      ...r,
      sponsorName: db.sponsors.find((s) => s.id === r.sponsorId)?.name ?? `Sponsor #${r.sponsorId}`,
      reporterName: db.households.find((h) => h.id === r.householdId)?.name ?? `Household #${r.householdId}`,
    })),
    sponsors: db.sponsors,
    adProducts: db.adProducts,
    advertiserLeads: db.advertiserLeads,
    auditLogs: db.auditLogs.slice(0, 50),
  };
}

/**
 * Cleanly toggle sample demo neighborhood & sample sponsor visibility ON/OFF without data loss.
 */
export function setDemoMode(
  db: PorchlightDB,
  enabled: boolean,
  adminActor: string = "admin:founder",
  nowMs: number = Date.now()
) {
  db.demoModeEnabled = Boolean(enabled);
  appendAudit(
    db,
    adminActor,
    enabled ? "DEMO_MODE_ENABLED" : "DEMO_MODE_HIDDEN",
    "system",
    "demo_mode",
    {
      demoHouseholdsCount: db.households.filter((h) => h.isDemo).length,
      demoSponsorsCount: db.sponsors.filter((s) => s.isSampleDemo).length,
    },
    nowMs
  );
  return {
    demoModeEnabled: db.demoModeEnabled,
    hasDemoRecords: hasDemoData(db),
    demoHouseholdsCount: db.households.filter((h) => h.isDemo).length,
    demoSponsorsCount: db.sponsors.filter((s) => s.isSampleDemo).length,
  };
}

/**
 * Permanently purges all sample demo households, demo circles, demo posts/plans/reports,
 * and sample demo sponsors prior to real Dublin 43017 public launch — preserving 100% of
 * real parent households, real circles, real sponsors, and inbound advertiser leads.
 */
export function purgeDemoData(
  db: PorchlightDB,
  adminActor: string = "admin:founder",
  nowMs: number = Date.now()
) {
  const demoHids = new Set(db.households.filter((h) => h.isDemo).map((h) => h.id));
  const demoCircleIds = new Set(db.circles.filter((c) => demoHids.has(c.ownerHouseholdId)).map((c) => c.id));
  const demoSponsorIds = new Set(db.sponsors.filter((s) => s.isSampleDemo).map((s) => s.id));

  db.households = db.households.filter((h) => !h.isDemo);
  db.kids = db.kids
    .filter((k) => !demoHids.has(k.householdId))
    .map((k) => ({
      ...k,
      visibleCircleIds: k.visibleCircleIds.filter((cid) => !demoCircleIds.has(cid)),
    }));
  db.circles = db.circles.filter((c) => !demoCircleIds.has(c.id));
  db.circleMembers = db.circleMembers.filter(
    (m) => !demoHids.has(m.householdId) && !demoCircleIds.has(m.circleId)
  );
  db.vouches = db.vouches.filter(
    (v) => !demoHids.has(v.fromHouseholdId) && !demoHids.has(v.toHouseholdId)
  );
  db.availability = db.availability
    .filter((a) => !demoHids.has(a.householdId))
    .map((a) => ({
      ...a,
      circleIds: a.circleIds.filter((cid) => !demoCircleIds.has(cid)),
    }))
    .filter((a) => a.circleIds.length > 0);
  db.plans = db.plans.filter(
    (p) => !demoHids.has(p.fromHouseholdId) && !demoHids.has(p.toHouseholdId)
  );
  db.blocks = db.blocks.filter(
    (b) => !demoHids.has(b.householdId) && !demoHids.has(b.blockedHouseholdId)
  );
  db.safetyReports = db.safetyReports.filter(
    (r) => !demoHids.has(r.reporterHouseholdId) && !demoHids.has(r.targetHouseholdId)
  );
  db.sponsors = db.sponsors.filter((s) => !s.isSampleDemo);
  db.savedOffers = db.savedOffers.filter(
    (s) => !demoHids.has(s.householdId) && !demoSponsorIds.has(s.sponsorId)
  );
  db.adReports = db.adReports.filter(
    (r) => !demoHids.has(r.householdId) && !demoSponsorIds.has(r.sponsorId)
  );

  db.demoModeEnabled = false;

  appendAudit(
    db,
    adminActor,
    "DEMO_DATA_PURGED",
    "system",
    "launch_purge",
    {
      purgedHouseholds: demoHids.size,
      purgedCircles: demoCircleIds.size,
      purgedSponsors: demoSponsorIds.size,
      remainingRealHouseholds: db.households.length,
      remainingRealSponsors: db.sponsors.length,
      preservedLeads: db.advertiserLeads.length,
    },
    nowMs
  );

  return {
    purged: true,
    demoModeEnabled: false,
    purgedHouseholds: demoHids.size,
    purgedCircles: demoCircleIds.size,
    purgedSponsors: demoSponsorIds.size,
    remainingRealHouseholds: db.households.length,
    remainingRealSponsors: db.sponsors.length,
  };
}

export function resolveSafetyReport(
  db: PorchlightDB,
  reportId: number,
  action: "warned" | "suspended" | "banned" | "dismissed",
  adminActor: string = "admin:founder",
  nowMs: number = Date.now()
) {
  const report = db.safetyReports.find((r) => r.id === reportId);
  if (!report) throw new PorchlightError(404, "NOT_FOUND", "Safety report not found.");
  report.status = action;
  report.reviewedBy = adminActor;
  report.resolvedAt = new Date(nowMs).toISOString();

  if (action === "banned" || action === "suspended") {
    const target = db.households.find((h) => h.id === report.targetHouseholdId);
    if (target) {
      target.isBanned = true;
      // Expire all live windows immediately
      for (const a of db.availability) {
        if (a.householdId === target.id) a.endsAt = new Date(nowMs - 1000).toISOString();
      }
    }
  }

  appendAudit(db, adminActor, `SAFETY_REPORT_${action.toUpperCase()}`, "safety_report", String(reportId), {
    targetHouseholdId: report.targetHouseholdId,
  }, nowMs);
  return report;
}

export function createSponsorAdmin(db: PorchlightDB, input: unknown, nowMs: number = Date.now()) {
  const parsed = insertSponsorSchema.safeParse(input);
  if (!parsed.success) {
    throw new PorchlightError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message || "Invalid sponsor");
  }
  const sponsor = {
    id: db.nextIds.sponsor++,
    ...parsed.data,
    logo: parsed.data.logo.toUpperCase(),
    isSampleDemo: false,
    isActive: true,
    impressions: 0,
    taps: 0,
    saves: 0,
  };
  db.sponsors.unshift(sponsor);
  appendAudit(db, "admin:founder", "SPONSOR_CREATED", "sponsor", String(sponsor.id), {
    name: sponsor.name,
    zips: sponsor.zipCodes,
  }, nowMs);
  return sponsor;
}

export function toggleSponsorAdmin(db: PorchlightDB, sponsorId: number, nowMs: number = Date.now()) {
  const sp = db.sponsors.find((s) => s.id === sponsorId);
  if (!sp) throw new PorchlightError(404, "NOT_FOUND", "Sponsor not found.");
  sp.isActive = !sp.isActive;
  appendAudit(db, "admin:founder", sp.isActive ? "SPONSOR_ACTIVATED" : "SPONSOR_PAUSED", "sponsor", String(sponsorId), {}, nowMs);
  return sp;
}

/**
 * Generates an RFC 5545 .ics calendar invite for a confirmed playdate plan (Section 2.1 Phase 1 MVP).
 */
export function generatePlanIcs(plan: PlanView): string {
  const fmt = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  const kidsSummary = [...plan.requesterKids, ...plan.hostKids].map((k) => k.firstName).join(", ");
  const loc = plan.hostAddress ? `${plan.location} — ${plan.hostAddress}` : plan.location;
  const desc = `Porchlight Playdate (${plan.supervisor}). ${plan.message ? plan.message + " " : ""}Organized via https://projectporchlight.app`;

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Porchlight//I Believe in You//EN",
    "BEGIN:VEVENT",
    `UID:porchlight-plan-${plan.id}@projectporchlight.app`,
    `DTSTAMP:${fmt(new Date().toISOString())}`,
    `DTSTART:${fmt(plan.startsAt)}`,
    `DTEND:${fmt(plan.endsAt)}`,
    `SUMMARY:Playdate: ${kidsSummary}`,
    `LOCATION:${loc.replace(/[,;\n]/g, " ")}`,
    `DESCRIPTION:${desc.replace(/\n/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
