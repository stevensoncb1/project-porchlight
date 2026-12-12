import { z } from "zod";
import { COLUMBUS_PUBLIC_SPOTS } from "./columbus-zips";

export * from "./columbus-zips";

export const BRAND_NAME = "porchlight";
export const UMBRELLA_BRAND = "I Believe in You";
export const UMBRELLA_MISSION =
  "In a world of Instagram perfect, we are here to show that sometimes you just need someone to believe in you.";
export const PUBLIC_DOMAIN = "https://projectporchlight.app";
export const SUPPORT_EMAIL = "hello@projectporchlight.app";
export const CURRENT_TOS_VERSION = "2026.12-ohio-v1";

export const ACTIVITIES = [
  "Bikes",
  "Basketball",
  "Soccer",
  "Playground",
  "LEGO",
  "Art",
  "Board games",
  "Scooters",
  "Video games",
  "Sandbox",
  "Trucks",
  "Hang out",
] as const;

export type Activity = (typeof ACTIVITIES)[number];

export const CIRCLE_KINDS = ["neighbors", "school", "team", "close"] as const;
export type CircleKind = (typeof CIRCLE_KINDS)[number];

export const CIRCLE_KIND_LABELS: Record<CircleKind, string> = {
  neighbors: "Neighbors",
  school: "School",
  team: "Team",
  close: "Close friends",
};

export const WHERE_MODES = ["host", "travel", "meetup", "flexible"] as const;
export type WhereMode = (typeof WHERE_MODES)[number];

export const WHERE_MODE_LABELS: Record<WhereMode, string> = {
  host: "We can host",
  travel: "We'll come to you",
  meetup: "Meet up",
  flexible: "Flexible on where",
};

export const AD_PLACEMENTS = ["banner", "feed", "plans", "spot", "camps"] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export const AD_RULES =
  'Every ad says "Ad." Targeting is by zip code only, never by a child\'s age, name or behavior. No ads for alcohol, vaping/tobacco, cannabis, gambling, dating, politics, payday loans, weight loss, or sweepstakes. Parents can report any ad.';

export const PROHIBITED_AD_CATEGORIES = [
  "Alcohol",
  "Vaping & Tobacco",
  "Cannabis",
  "Gambling & Betting",
  "Dating",
  "Politics",
  "Payday / Title Loans",
  "Weight Loss",
  "Sweepstakes",
  "Anyone requesting child data",
] as const;

export const LEVEL3_DISCLOSURE =
  "ID Verified confirms government ID + selfie match only—not a criminal background check.";

export interface AdProduct {
  id: string;
  name: string;
  priceLabel: string;
  billingNote: string;
  description: string;
  badge?: string;
  placement: AdPlacement | "bundle";
  capNote: string;
}

/**
 * Database-driven local sponsor rate card (Section 2.2 — Greater Columbus Metro, all 55 ZIPs).
 * Stored as data rather than hardcoded UI copy so founders can adjust rates without an app release.
 */
export const DEFAULT_AD_PRODUCTS: AdProduct[] = [
  {
    id: "founding-sponsor",
    name: "Founding Sponsor",
    priceLabel: "$149/mo",
    billingNote: "3-mo minimum · 12-mo rate lock · 1 per category",
    description:
      "Includes rotating bottom Banner, Now-feed Offer Card, and Local Picks placement in your Columbus ZIP code(s).",
    badge: "Max 8 per ZIP · Category exclusive",
    placement: "bundle",
    capNote: "1 business per category per Columbus ZIP",
  },
  {
    id: "offer-card",
    name: "Offer Card",
    priceLabel: "$59/mo",
    billingNote: "Monthly · cancel anytime",
    description:
      "Inline sponsor card in the Now feed and Confirmed Plans with a Porchlight family offer and tap-to-save.",
    placement: "feed",
    capNote: "Max 12 active per ZIP",
  },
  {
    id: "local-picks",
    name: "Local Picks",
    priceLabel: "$25/mo",
    billingNote: "Monthly · cancel anytime",
    description:
      "Featured neighborhood spot when parents choose a public place to meet up for playdates.",
    placement: "spot",
    capNote: "ZIP-matched local spots",
  },
  {
    id: "seasonal-post",
    name: "Seasonal Post",
    priceLabel: "$35 / 2 wks",
    billingNote: "Two-week campaign run",
    description:
      "Ideal for summer camps, swim lessons, youth sports clinics, and back-to-school registration windows.",
    placement: "camps",
    capNote: "2-week featured flight",
  },
];

/** Legacy alias retained for compatibility; prefer COLUMBUS_PUBLIC_SPOTS / getPublicSpotsForZip(). */
export const DUBLIN_PUBLIC_SPOTS = COLUMBUS_PUBLIC_SPOTS;

export interface Household {
  id: number;
  name: string; // e.g. "The Brooks Family"
  shortName: string; // e.g. "Brooks"
  parentName: string; // e.g. "Jordan Brooks"
  parentFirstName: string; // e.g. "Jordan"
  phoneE164: string;
  email?: string;
  firebaseUid?: string;
  neighborhood: string;
  zipCode: string;
  schoolZone?: string;
  /** Stored encrypted in production KMS; never serialized in feed or circle payloads (INV-03). */
  encryptedStreetAddress: string;
  hue: number;
  verificationLevel: 1 | 2 | 3;
  identityVendor?: "persona" | "stripe" | "demo";
  identityInquiryId?: string;
  osAgeVerified: boolean;
  tosVersion: string;
  tosAcceptedAt: string;
  isBanned: boolean;
  isDemo: boolean;
  coParents: Array<{ id: string; name: string; role: "coparent" | "grandparent" | "sitter"; status: "active" | "invited"; inviteCode?: string }>;
  createdAt: string;
}

export interface Kid {
  id: number;
  householdId: number;
  firstName: string;
  age: number; // 0-17
  interests: string[];
  /** Empty array [] means visible in ANY circle the parent posts to. Non-empty restricts strictly to listed circle IDs (INV-02). */
  visibleCircleIds: number[];
}

export interface Circle {
  id: number;
  name: string;
  kind: CircleKind;
  ownerHouseholdId: number;
  inviteCode: string; // AAAA-1234
  zipCode: string;
  schoolZone?: string;
  createdAt: string;
}

export interface CircleMember {
  id: number;
  circleId: number;
  householdId: number;
  status: "pending" | "approved";
  createdAt: string;
}

export interface Vouch {
  fromHouseholdId: number;
  toHouseholdId: number;
  createdAt: string;
}

export interface Availability {
  id: number;
  householdId: number;
  kind: "free" | "ask";
  kidIds: number[];
  startsAt: string; // ISO
  endsAt: string; // ISO
  activities: string[];
  whereMode: WhereMode;
  place: string;
  siblingsWelcome: boolean;
  dropoffOk: boolean;
  spots: number; // 1-12
  note: string;
  circleIds: number[];
  createdAt: string;
}

export type PlanStatus = "pending" | "accepted" | "declined" | "cancelled";

export interface Plan {
  id: number;
  availabilityId: number | null;
  fromHouseholdId: number;
  toHouseholdId: number;
  kidIds: number[];
  hostKidIds: number[];
  startsAt: string;
  endsAt: string;
  location: string;
  whereMode: WhereMode;
  supervisor: string;
  message: string;
  status: PlanStatus;
  happenedConfirmed: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export interface Block {
  householdId: number;
  blockedHouseholdId: number;
  createdAt: string;
}

export interface SafetyReport {
  id: number;
  reporterHouseholdId: number;
  targetHouseholdId: number;
  planId: number | null;
  reason: string;
  status: "open" | "warned" | "suspended" | "banned" | "dismissed";
  reviewedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface Sponsor {
  id: number;
  name: string;
  category: string;
  offer: string;
  /** Mandatory under Ohio OAC Rule 109:4-3-02(D) — rendered clearly inside OfferSheet. */
  termsExclusions: string;
  zipCodes: string[];
  placement: AdPlacement;
  cta: string;
  logo: string; // 2-letter initials
  hue: number;
  distance: string;
  website: string;
  isFounding: boolean;
  isSampleDemo: boolean;
  isActive: boolean;
  impressions: number;
  taps: number;
  saves: number;
}

export interface SavedOffer {
  householdId: number;
  sponsorId: number;
  createdAt: string;
}

export interface AdReport {
  id: number;
  householdId: number;
  sponsorId: number;
  reason: string;
  status: "open" | "reviewed" | "removed";
  createdAt: string;
}

export interface AdvertiserLead {
  id: number;
  business: string;
  zips: string;
  email: string;
  placement: string;
  notes?: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface PorchlightDB {
  demoModeEnabled?: boolean;
  nextIds: {
    household: number;
    kid: number;
    circle: number;
    circleMember: number;
    availability: number;
    plan: number;
    safetyReport: number;
    sponsor: number;
    adReport: number;
    lead: number;
    auditLog: number;
  };
  households: Household[];
  kids: Kid[];
  circles: Circle[];
  circleMembers: CircleMember[];
  vouches: Vouch[];
  availability: Availability[];
  plans: Plan[];
  blocks: Block[];
  safetyReports: SafetyReport[];
  sponsors: Sponsor[];
  savedOffers: SavedOffer[];
  adReports: AdReport[];
  advertiserLeads: AdvertiserLead[];
  adProducts: AdProduct[];
  auditLogs: AuditLog[];
}

// ---- API View Models (Strictly sanitized for INV-01 through INV-06) ----

export interface KidView {
  id: number;
  firstName: string;
  age: number;
  interests: string[];
  visibleCircleIds?: number[]; // Only returned to owning household
}

export interface CircleMemberView {
  memberId: number;
  householdId: number;
  householdName: string;
  parentName: string;
  neighborhood: string;
  hue: number;
  verificationLevel: 1 | 2 | 3;
  status: "pending" | "approved";
  kidsCount: number;
}

export interface CircleView {
  id: number;
  name: string;
  kind: CircleKind;
  inviteCode: string;
  zipCode: string;
  schoolZone?: string;
  isOwner: boolean;
  approvedCount: number;
  members: CircleMemberView[];
  /** Non-owners NEVER receive pending members (Section 4.5). */
  pendingMembers: CircleMemberView[];
}

export interface FeedItem {
  id: number;
  householdId: number;
  householdName: string;
  parentFirstName: string;
  neighborhood: string;
  hue: number;
  verificationLevel: 1 | 2 | 3;
  isMine: boolean;
  kind: "free" | "ask";
  kids: Array<{ id: number; firstName: string; age: number }>;
  startsAt: string;
  endsAt: string;
  activities: string[];
  whereMode: WhereMode;
  place: string;
  siblingsWelcome: boolean;
  dropoffOk: boolean;
  spots: number;
  note: string;
  circleNames: string[];
  circleIds: number[];
  myPlanStatus: PlanStatus | null;
  myPlanId: number | null;
}

export interface PlanView {
  id: number;
  availabilityId: number | null;
  direction: "incoming" | "outgoing";
  fromHouseholdId: number;
  fromHouseholdName: string;
  fromParentFirstName: string;
  fromHue: number;
  fromVerificationLevel: 1 | 2 | 3;
  toHouseholdId: number;
  toHouseholdName: string;
  toParentFirstName: string;
  toHue: number;
  toVerificationLevel: 1 | 2 | 3;
  requesterKids: Array<{ id: number; firstName: string; age: number }>;
  hostKids: Array<{ id: number; firstName: string; age: number }>;
  startsAt: string;
  endsAt: string;
  location: string;
  whereMode: WhereMode;
  supervisor: string;
  message: string;
  status: PlanStatus;
  happenedConfirmed: boolean | null;
  /** Decrypted ONLY when INV-03 passes (accepted, caller is party, within window + 2h, both Lvl 3). */
  hostAddress: string | null;
  addressLockReason: string | null;
  createdAt: string;
}

export interface SponsorView {
  id: number;
  name: string;
  category: string;
  offer: string;
  termsExclusions: string;
  placement: AdPlacement;
  cta: string;
  logo: string;
  hue: number;
  distance: string;
  website: string;
  isFounding: boolean;
  isSampleDemo: boolean;
  isSaved: boolean;
}

// ---- Zod Request Schemas ----

export const insertAvailabilitySchema = z
  .object({
    kind: z.enum(["free", "ask"]),
    kidIds: z.array(z.number().int().positive()),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    activities: z.array(z.string()).max(12).default([]),
    whereMode: z.enum(WHERE_MODES).default("host"),
    place: z.string().max(100).default(""),
    siblingsWelcome: z.boolean().default(true),
    dropoffOk: z.boolean().default(false),
    spots: z.number().int().min(1).max(12).default(2),
    note: z.string().max(240).default(""),
    circleIds: z.array(z.number().int().positive()).min(1, "Pick at least one circle"),
  })
  .refine((v) => v.kind === "ask" || v.kidIds.length > 0, {
    message: "Select at least one child",
    path: ["kidIds"],
  })
  .refine((v) => new Date(v.endsAt).getTime() > new Date(v.startsAt).getTime(), {
    message: "End time must be after start time",
    path: ["endsAt"],
  })
  .refine((v) => v.whereMode !== "meetup" || v.place.trim().length > 0, {
    message: "Enter a meet-up place",
    path: ["place"],
  });

export const insertPlanSchema = z.object({
  availabilityId: z.number().int().positive(),
  kidIds: z.array(z.number().int().positive()).min(1, "Pick at least one child"),
  location: z.string().trim().min(1, "Enter where they'll play").max(120),
  supervisor: z.string().trim().min(1, "Enter who's supervising").max(80),
  message: z.string().max(240).default(""),
});

export const updatePlanSchema = z.object({
  status: z.enum(["accepted", "declined", "cancelled"]).optional(),
  happenedConfirmed: z.boolean().optional(),
});

export const insertKidSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name").max(30),
  age: z.number().int().min(0).max(17),
  interests: z.array(z.string()).max(12).default([]),
  visibleCircleIds: z.array(z.number().int().positive()).default([]),
});

export const updateKidSchema = z.object({
  firstName: z.string().trim().min(1).max(30).optional(),
  age: z.number().int().min(0).max(17).optional(),
  interests: z.array(z.string()).max(12).optional(),
  visibleCircleIds: z.array(z.number().int().positive()).optional(),
});

export const insertCircleSchema = z.object({
  name: z.string().trim().min(2, "Circle name must be 2–40 characters").max(40),
  kind: z.enum(CIRCLE_KINDS),
  schoolZone: z.string().trim().max(60).optional(),
});

export const joinCircleSchema = z.object({
  code: z.string().trim().min(4).max(16),
});

export const insertLeadSchema = z.object({
  business: z.string().trim().min(2, "Enter your business name").max(80),
  zips: z
    .string()
    .trim()
    .refine(
      (v) =>
        /^(ALL_COLUMBUS|ALL COLUMBUS|ALL COLUMBUS ZIPS|COLUMBUS_CORE|432XX)$/i.test(v) ||
        /^\d{5}(\s*,\s*\d{5})*$/.test(v),
      "Enter 5-digit Columbus ZIP codes separated by commas (e.g., 43214, 43221, 43017) or ALL_COLUMBUS"
    ),
  email: z.string().trim().email("Enter a valid email address"),
  placement: z.string().trim().min(2).max(40),
  notes: z.string().max(300).optional(),
});

export const insertSafetyReportSchema = z.object({
  targetHouseholdId: z.number().int().positive(),
  planId: z.number().int().positive().nullable().optional(),
  reason: z.string().trim().min(5, "Please briefly describe the concern").max(500),
});

export const onboardingHouseholdSchema = z.object({
  isAdult18Plus: z.literal(true, { errorMap: () => ({ message: "Porchlight is for adults 18 and older only." }) }),
  acceptedTos: z.literal(true, { errorMap: () => ({ message: "Please accept the Terms, Privacy Policy & Liability Release." }) }),
  phone: z.string().trim().min(10, "Enter a valid 10-digit US phone number").max(20),
  email: z.string().trim().email("Enter a valid email address").optional().or(z.literal("")),
  firebaseUid: z.string().trim().max(128).optional(),
  householdName: z.string().trim().min(2).max(60),
  parentName: z.string().trim().min(2).max(50),
  neighborhood: z.string().trim().min(2).max(50),
  zipCode: z.string().trim().regex(/^\d{5}$/, "Enter a 5-digit ZIP code"),
  schoolZone: z.string().trim().max(60).optional(),
  streetAddress: z.string().trim().max(120).default(""),
  kids: z.array(
    z.object({
      firstName: z.string().trim().min(1).max(30),
      age: z.number().int().min(0).max(17),
      interests: z.array(z.string()).default([]),
    })
  ).min(1, "Add at least one child"),
  joinCode: z.string().trim().optional(),
});

export const insertSponsorSchema = z.object({
  name: z.string().trim().min(2).max(60),
  category: z.string().trim().min(2).max(40),
  offer: z.string().trim().min(4).max(140),
  termsExclusions: z.string().trim().min(4, "Ohio OAC 109:4-3-02(D) requires clear offer terms/exclusions").max(200),
  zipCodes: z.array(z.string().regex(/^\d{5}$/)).min(1),
  placement: z.enum(AD_PLACEMENTS),
  cta: z.string().trim().min(2).max(24).default("Get deal"),
  logo: z.string().trim().min(1).max(3),
  hue: z.number().int().min(0).max(360).default(24),
  distance: z.string().trim().max(24).default("Columbus, OH"),
  website: z.string().url("Enter a valid https:// URL"),
  isFounding: z.boolean().default(false),
});
