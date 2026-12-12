import { createSeedDB } from "@shared/seed";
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
} from "@shared/engine";
import type { AdPlacement, PorchlightDB } from "@shared/schema";

const LS_KEY = "porchlight_live_db_v1";

function loadLocalDB(): PorchlightDB {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PorchlightDB;
      if (parsed && Array.isArray(parsed.households) && parsed.nextIds) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh = createSeedDB();
  saveLocalDB(fresh);
  return fresh;
}

function saveLocalDB(db: PorchlightDB) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

let remoteAvailable: boolean | null = null;

async function checkRemote(): Promise<boolean> {
  if (remoteAvailable !== null) return remoteAvailable;
  try {
    const res = await fetch("/api/health", { method: "GET" });
    if (res.ok) {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const data = await res.json();
        if (data?.app === "porchlight") {
          remoteAvailable = true;
          return true;
        }
      }
    }
  } catch {
    // fallback to embedded authoritative engine
  }
  remoteAvailable = false;
  return false;
}

async function remoteFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PorchlightError(res.status, data.code || "API_ERROR", data.error || "Request failed");
  }
  return data as T;
}

function runLocal<T>(fn: (db: PorchlightDB) => T, mutate: boolean = false): T {
  const db = loadLocalDB();
  const out = fn(db);
  if (mutate) saveLocalDB(db);
  return out;
}

/**
 * Unified Porchlight API Client.
 * Uses the live Express / Netlify Functions API when hosted with a backend,
 * and seamlessly executes the exact same server-invariant engine locally on static hosts (GitHub Pages).
 */
export const api = {
  async resetDemo() {
    if (await checkRemote()) return remoteFetch("/api/demo/reset", { method: "POST" });
    const fresh = createSeedDB();
    saveLocalDB(fresh);
    return { reset: true };
  },

  async getMe(hid: number) {
    if (await checkRemote()) return remoteFetch<ReturnType<typeof getMe>>(`/api/h/${hid}/me`);
    return runLocal((db) => getMe(db, hid));
  },

  async getFeed(hid: number) {
    if (await checkRemote()) return remoteFetch<ReturnType<typeof getFeed>>(`/api/h/${hid}/feed`);
    return runLocal((db) => getFeed(db, hid));
  },

  async createAvailability(hid: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/availability`, { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => createAvailability(db, hid, body), true);
  },

  async endAvailability(hid: number, id: number) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/availability/${id}/end`, { method: "POST" });
    }
    return runLocal((db) => endAvailability(db, hid, id), true);
  },

  async getPlans(hid: number) {
    if (await checkRemote()) return remoteFetch<ReturnType<typeof getPlans>>(`/api/h/${hid}/plans`);
    return runLocal((db) => getPlans(db, hid));
  },

  async createPlan(hid: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/plans`, { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => createPlan(db, hid, body), true);
  },

  async updatePlan(hid: number, planId: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/plans/${planId}`, { method: "PATCH", body: JSON.stringify(body) });
    }
    return runLocal((db) => updatePlan(db, hid, planId, body), true);
  },

  async addKid(hid: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/kids`, { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => addKid(db, hid, body), true);
  },

  async updateKid(hid: number, kidId: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/kids/${kidId}`, { method: "PATCH", body: JSON.stringify(body) });
    }
    return runLocal((db) => updateKid(db, hid, kidId, body), true);
  },

  async deleteKid(hid: number, kidId: number) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/kids/${kidId}`, { method: "DELETE" });
    }
    return runLocal((db) => deleteKid(db, hid, kidId), true);
  },

  async createCircle(hid: number, body: unknown) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/circles`, { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => createCircle(db, hid, body), true);
  },

  async previewJoinCode(code: string) {
    if (await checkRemote()) {
      return remoteFetch<ReturnType<typeof previewCircleByCode>>(`/api/join/${encodeURIComponent(code)}`);
    }
    return runLocal((db) => {
      const p = previewCircleByCode(db, code);
      if (!p) throw new PorchlightError(404, "NOT_FOUND", "No circle matches that invite code.");
      return p;
    });
  },

  async joinCircle(hid: number, code: string) {
    if (await checkRemote()) {
      return remoteFetch<{ circleName: string; status: string; duplicate: boolean }>(
        `/api/h/${hid}/circles/join`,
        { method: "POST", body: JSON.stringify({ code }) }
      );
    }
    return runLocal((db) => joinCircleByCode(db, hid, { code }), true);
  },

  async resolveCircleMember(hid: number, memberId: number, approve: boolean) {
    if (await checkRemote()) {
      return remoteFetch<{ approved: boolean; householdName: string }>(`/api/h/${hid}/members/${memberId}`, {
        method: "PATCH",
        body: JSON.stringify({ approve }),
      });
    }
    return runLocal((db) => resolveCircleMember(db, hid, memberId, approve), true);
  },

  async leaveCircle(hid: number, circleId: number) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/circles/${circleId}/leave`, { method: "POST" });
    }
    return runLocal((db) => leaveCircle(db, hid, circleId), true);
  },

  async blockHousehold(hid: number, otherHid: number) {
    if (await checkRemote()) {
      return remoteFetch<{ blocked: boolean; householdName: string; cancelledPendingPlans: number }>(
        `/api/h/${hid}/block/${otherHid}`,
        { method: "POST" }
      );
    }
    return runLocal((db) => blockHousehold(db, hid, otherHid), true);
  },

  async submitSafetyReport(hid: number, body: { targetHouseholdId: number; planId?: number | null; reason: string }) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/reports`, { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => submitSafetyReport(db, hid, body), true);
  },

  async verifyLevel3(hid: number, vendor: "persona" | "stripe" = "persona") {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/verification/level3`, {
        method: "POST",
        body: JSON.stringify({ vendor }),
      });
    }
    return runLocal((db) => completeLevel3Verification(db, hid, vendor), true);
  },

  async onboardHousehold(body: unknown) {
    if (await checkRemote()) {
      return remoteFetch<ReturnType<typeof onboardHousehold>>("/api/onboarding", {
        method: "POST",
        body: JSON.stringify(body),
      });
    }
    return runLocal((db) => onboardHousehold(db, body), true);
  },

  async inviteCoParent(hid: number, name: string, role: "coparent" | "grandparent" | "sitter") {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/coparents`, {
        method: "POST",
        body: JSON.stringify({ name, role }),
      });
    }
    return runLocal((db) => inviteCoParent(db, hid, name, role), true);
  },

  async getSponsors(hid: number, placement: AdPlacement) {
    if (await checkRemote()) {
      return remoteFetch<ReturnType<typeof getSponsorsForPlacement>>(`/api/h/${hid}/sponsors/${placement}`);
    }
    return runLocal((db) => {
      const h = db.households.find((x) => x.id === hid);
      return getSponsorsForPlacement(db, {
        zipCode: h?.zipCode || "43017",
        placement,
        householdId: hid,
      });
    });
  },

  async toggleSaveOffer(hid: number, sponsorId: number) {
    if (await checkRemote()) {
      return remoteFetch<{ saved: boolean; sponsorName: string }>(`/api/h/${hid}/sponsors/${sponsorId}/save`, {
        method: "POST",
      });
    }
    return runLocal((db) => toggleSaveOffer(db, hid, sponsorId), true);
  },

  async reportAd(hid: number, sponsorId: number, reason?: string) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/sponsors/${sponsorId}/report`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
    }
    return runLocal((db) => reportSponsorAd(db, hid, sponsorId, reason), true);
  },

  async getAdProducts() {
    if (await checkRemote()) {
      return remoteFetch<{ products: PorchlightDB["adProducts"] }>("/api/advertise/products");
    }
    return runLocal((db) => ({ products: db.adProducts }));
  },

  async submitAdvertiseLead(body: unknown) {
    if (await checkRemote()) {
      return remoteFetch("/api/advertise", { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => ({ lead: submitAdvertiserLead(db, body) }), true);
  },

  async exportMyData(hid: number) {
    if (await checkRemote()) {
      return remoteFetch<ReturnType<typeof exportHouseholdData>>(`/api/h/${hid}/account/export`, {
        method: "POST",
      });
    }
    return runLocal((db) => exportHouseholdData(db, hid), true);
  },

  async deleteAccount(hid: number) {
    if (await checkRemote()) {
      return remoteFetch(`/api/h/${hid}/account`, { method: "DELETE" });
    }
    return runLocal((db) => deleteHouseholdAccount(db, hid), true);
  },

  async getAdminSnapshot() {
    if (await checkRemote()) return remoteFetch<ReturnType<typeof getAdminSnapshot>>("/api/admin/snapshot");
    return runLocal((db) => getAdminSnapshot(db));
  },

  async resolveSafetyReport(reportId: number, action: "warned" | "suspended" | "banned" | "dismissed") {
    if (await checkRemote()) {
      return remoteFetch(`/api/admin/safety-reports/${reportId}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
    }
    return runLocal((db) => resolveSafetyReport(db, reportId, action), true);
  },

  async createSponsorAdmin(body: unknown) {
    if (await checkRemote()) {
      return remoteFetch("/api/admin/sponsors", { method: "POST", body: JSON.stringify(body) });
    }
    return runLocal((db) => createSponsorAdmin(db, body), true);
  },

  async toggleSponsorAdmin(sponsorId: number) {
    if (await checkRemote()) {
      return remoteFetch(`/api/admin/sponsors/${sponsorId}/toggle`, { method: "POST" });
    }
    return runLocal((db) => toggleSponsorAdmin(db, sponsorId), true);
  },
};
