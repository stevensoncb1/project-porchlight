import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Baby,
  CalendarCheck,
  Home,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  UserPlus,
  Users,
  Megaphone,
  FileText,
  Sliders,
  Link2,
  LogIn,
  LogOut,
} from "lucide-react";
import { PorchlightError } from "@shared/engine";
import {
  PUBLIC_DOMAIN,
  UMBRELLA_BRAND,
  UMBRELLA_MISSION,
  type CircleView,
  type FeedItem,
  type PlanView,
  type SponsorView,
} from "@shared/schema";
import { api } from "@/lib/api";
import { isFirebaseConfigured, signOutFirebase, subscribeFirebaseAuth } from "@/lib/firebase";
import { downloadTextFile } from "@/lib/format";
import {
  HouseAvatar,
  PorchlightWordmark,
  Sheet,
  ToastRack,
  TrustPill,
  type ToastMessage,
} from "@/components/Primitives";
import { AdBanner, OfferSheet, WhySheet } from "@/components/Ads";
import {
  Level3VerifyModal,
  OnboardingModal,
  PostSheet,
  RespondSheet,
  SafetyReportModal,
  SignInModal,
} from "@/components/Sheets";
import { NowPage } from "@/pages/NowPage";
import { PlansPage } from "@/pages/PlansPage";
import { CirclesPage } from "@/pages/CirclesPage";
import { FamilyPage } from "@/pages/FamilyPage";
import { AdvertisePage } from "@/pages/AdvertisePage";
import { JoinPage } from "@/pages/JoinPage";
import { LegalPage } from "@/pages/LegalPage";
import { AdminPage } from "@/pages/AdminPage";

type RouteState =
  | { page: "now" }
  | { page: "plans" }
  | { page: "circles" }
  | { page: "family" }
  | { page: "advertise" }
  | { page: "legal" }
  | { page: "admin" }
  | { page: "join"; code: string };

function parseRoute(): RouteState {
  const hash = window.location.hash.replace(/^#/, "");
  const rawPath = hash || window.location.pathname;
  const clean = rawPath.replace(/^\/project-porchlight/, "") || "/";

  const joinMatch = clean.match(/^\/join\/([^/?#]+)/i);
  if (joinMatch) return { page: "join", code: decodeURIComponent(joinMatch[1]).toUpperCase() };
  if (clean.startsWith("/plans")) return { page: "plans" };
  if (clean.startsWith("/circles")) return { page: "circles" };
  if (clean.startsWith("/family")) return { page: "family" };
  if (clean.startsWith("/advertise")) return { page: "advertise" };
  if (clean.startsWith("/legal")) return { page: "legal" };
  if (clean.startsWith("/admin")) return { page: "admin" };
  return { page: "now" };
}

type MePayload = Awaited<ReturnType<typeof api.getMe>>;

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parseRoute());
  const [hid, setHid] = useState<number>(() => {
    const saved = Number(localStorage.getItem("porchlight_active_hid") || "1");
    return Number.isFinite(saved) && saved > 0 ? saved : 1;
  });
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    localStorage.getItem("porchlight_theme") === "dark" ? "dark" : "light"
  );

  const [me, setMe] = useState<MePayload | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [plans, setPlans] = useState<PlanView[]>([]);
  const [bannerSponsors, setBannerSponsors] = useState<SponsorView[]>([]);
  const [feedSponsors, setFeedSponsors] = useState<SponsorView[]>([]);
  const [plansSponsors, setPlansSponsors] = useState<SponsorView[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [postSheet, setPostSheet] = useState<{ open: boolean; mode: "free" | "ask"; when: "now" | "later" }>({
    open: false,
    mode: "free",
    when: "now",
  });
  const [respondItem, setRespondItem] = useState<FeedItem | null>(null);
  const [offerSponsor, setOfferSponsor] = useState<SponsorView | null>(null);
  const [whySponsor, setWhySponsor] = useState<SponsorView | null>(null);
  const [verifyModal, setVerifyModal] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [reportTarget, setReportTarget] = useState<{ householdId: number; householdName: string } | null>(null);
  const [onboarding, setOnboarding] = useState<{
    open: boolean;
    prefillCode?: string;
    prefillPhone?: string;
    prefillEmail?: string;
    prefillFirebaseUid?: string;
  }>({ open: false });
  const [signInOpen, setSignInOpen] = useState(false);
  const [firebaseSignedIn, setFirebaseSignedIn] = useState(false);
  const [needsLaunchAuth, setNeedsLaunchAuth] = useState(false);
  const [demoModeEnabled, setDemoModeEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const pushToast = useCallback((text: string, variant: "default" | "error" = "default") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const navigate = useCallback((path: string) => {
    window.location.hash = path;
    setRoute(parseRoute());
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("porchlight_theme", theme);
  }, [theme]);

  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onHash);
    };
  }, []);

  // Tick every 15s for live countdowns & automatic expiry (§4.3)
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const refreshAll = useCallback(
    async (targetHid: number = hid) => {
      try {
        const health = await api.getHealth();
        if (health) {
          setDemoModeEnabled(health.demoModeEnabled);
          if (!health.demoModeEnabled && targetHid <= 7 && !firebaseSignedIn) {
            setMe(null);
            setNeedsLaunchAuth(true);
            return;
          }
        }
        const meData = await api.getMe(targetHid);
        setMe(meData);
        setDemoModeEnabled(meData.demoModeEnabled !== false);
        setNeedsLaunchAuth(false);
        const [feedData, plansData, bSp, fSp, pSp] = await Promise.all([
          api.getFeed(targetHid),
          api.getPlans(targetHid),
          api.getSponsors(targetHid, "banner"),
          api.getSponsors(targetHid, "feed"),
          api.getSponsors(targetHid, "plans"),
        ]);
        setFeed(feedData);
        setPlans(plansData);
        setBannerSponsors(bSp.sponsors);
        setFeedSponsors(fSp.sponsors);
        setPlansSponsors(pSp.sponsors);
        setNowMs(Date.now());
      } catch (err) {
        // When demo data is hidden or purged, cleanly show the real family sign-in / onboarding welcome view
        if (
          err instanceof PorchlightError &&
          (err.code === "HOUSEHOLD_NOT_FOUND" || err.code === "DEMO_MODE_DISABLED" || err.code === "AUTH_REQUIRED")
        ) {
          if (targetHid !== 1) {
            setHid(1);
            localStorage.setItem("porchlight_active_hid", "1");
            return;
          }
          setMe(null);
          setNeedsLaunchAuth(true);
          return;
        }
        if (targetHid !== 1) {
          setHid(1);
          localStorage.setItem("porchlight_active_hid", "1");
        } else {
          pushToast(err instanceof Error ? err.message : "Could not load Porchlight", "error");
        }
      }
    },
    [hid, firebaseSignedIn, pushToast]
  );

  // Automatically restore real multi-device Firebase parent sessions on load
  useEffect(() => {
    return subscribeFirebaseAuth((user) => {
      setFirebaseSignedIn(Boolean(user));
      if (!user) return;
      api
        .resolveAuthSession()
        .then((session) => {
          if (session.household) {
            setHid(session.household.id);
            localStorage.setItem("porchlight_active_hid", String(session.household.id));
            setNeedsLaunchAuth(false);
          }
        })
        .catch(() => {
          // keep current household if offline/static
        });
    });
  }, []);

  useEffect(() => {
    refreshAll(hid);
  }, [hid, refreshAll]);

  const switchHousehold = (nextHid: number) => {
    setHid(nextHid);
    localStorage.setItem("porchlight_active_hid", String(nextHid));
    setSwitcherOpen(false);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  const incomingPendingCount = useMemo(
    () => plans.filter((p) => p.status === "pending" && p.direction === "incoming").length,
    [plans]
  );

  const allUniqueSponsors = useMemo(() => {
    const map = new Map<number, SponsorView>();
    for (const s of [...bannerSponsors, ...feedSponsors, ...plansSponsors]) {
      map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [bannerSponsors, feedSponsors, plansSponsors]);

  const savedSponsors = useMemo(
    () => allUniqueSponsors.filter((s) => s.isSaved),
    [allUniqueSponsors]
  );

  const handleApiError = (err: unknown) => {
    if (err instanceof PorchlightError && err.code === "VERIFICATION_REQUIRED") {
      setVerifyModal({ open: true, reason: err.message });
      return;
    }
    pushToast(err instanceof Error ? err.message : "Something went wrong", "error");
  };

  // --- Full-page routes ---
  if (route.page === "advertise") {
    return (
      <>
        <ToastRack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
        <AdvertisePage onBack={() => navigate("/")} onToast={pushToast} />
      </>
    );
  }

  if (route.page === "legal") {
    return (
      <>
        <ToastRack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
        <LegalPage onBack={() => navigate("/")} />
      </>
    );
  }

  if (route.page === "admin") {
    return (
      <>
        <ToastRack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
        <AdminPage onBack={() => navigate("/")} onToast={pushToast} onMutated={() => refreshAll(hid)} />
      </>
    );
  }

  if (route.page === "join") {
    return (
      <>
        <ToastRack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
        <JoinPage
          code={route.code}
          currentHouseholdName={me?.household.name || "Your family"}
          onBack={() => navigate("/circles")}
          onJoinCurrent={async (code) => {
            try {
              const res = await api.joinCircle(hid, code);
              pushToast(
                res.duplicate
                  ? `Already ${res.status} in ${res.circleName}.`
                  : `Request sent. ${res.circleName}'s organizer will approve you.`
              );
              await refreshAll(hid);
            } catch (err) {
              handleApiError(err);
            }
          }}
          onStartOnboardingWithCode={(code) => {
            navigate("/");
            setOnboarding({ open: true, prefillCode: code });
          }}
        />
      </>
    );
  }

  // --- Main App Shell (Now / Plans / Circles / Family) ---
  return (
    <div className="app-stage">
      <ToastRack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />

      {/* Desktop Editorial Companion Rail (hidden on mobile phones) */}
      <aside className="desktop-rail" aria-label="Porchlight overview and test controls">
        <div className="stack-xs">
          <div className="row-between">
            <PorchlightWordmark onClick={() => navigate("/")} />
            <span className="meta-chip amber">{UMBRELLA_BRAND}</span>
          </div>
          <h2 className="font-display" style={{ margin: "6px 0 0", fontSize: 26, lineHeight: 1.18 }}>
            When the porch light is on, the kids can come over.
          </h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>
            See which friends can play. Skip the six texts. Free for parents. Paid for by local ads.
          </p>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 12.5, fontStyle: "italic" }}>
            “{UMBRELLA_MISSION}”
          </p>
        </div>

        <div className="card stack-sm">
          <span className="ad-label">
            {!demoModeEnabled ? "Family account access" : "Live prototype controls"}
          </span>
          <div className="stack-xs">
            <button
              type="button"
              className="btn btn-primary btn-sm btn-full"
              onClick={() => setOnboarding({ open: true })}
            >
              <UserPlus size={15} />
              Create your real 18+ family account
            </button>
            {isFirebaseConfigured() && !firebaseSignedIn && (
              <button
                type="button"
                className="btn btn-outline btn-sm btn-full"
                onClick={() => setSignInOpen(true)}
              >
                <LogIn size={15} />
                Sign in on this device
              </button>
            )}
            {firebaseSignedIn && (
              <button
                type="button"
                className="btn btn-outline btn-sm btn-full"
                onClick={async () => {
                  await signOutFirebase();
                  setFirebaseSignedIn(false);
                  pushToast("Signed out on this device.");
                  await refreshAll(1);
                }}
              >
                <LogOut size={15} />
                Sign out
              </button>
            )}
            {me && demoModeEnabled && (
              <button
                type="button"
                className="btn btn-outline btn-sm btn-full"
                onClick={() => setSwitcherOpen(true)}
              >
                Switch demo household ({me.household.shortName})
              </button>
            )}
          </div>
          {demoModeEnabled && (
            <>
              <div className="divider" />
              <div className="stack-xs" style={{ fontSize: 12.5 }}>
                <strong>Try the live safety invariants:</strong>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ textAlign: "left", justifyContent: "flex-start", padding: "4px 8px" }}
                  onClick={() => switchHousehold(4)}
                >
                  • Switch to <strong>Chen (School only)</strong> → 12-yr-old Jack stays hidden (INV-02)
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ textAlign: "left", justifyContent: "flex-start", padding: "4px 8px" }}
                  onClick={() => switchHousehold(6)}
                >
                  • Switch to <strong>Bennett (Level 1)</strong> → Hosting triggers ID Gate (INV-04)
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ textAlign: "left", justifyContent: "flex-start", padding: "4px 8px" }}
                  onClick={() => switchHousehold(7)}
                >
                  • Switch to <strong>Alvarez (Pending)</strong> → Sees 0 circle posts until approved (INV-01)
                </button>
              </div>
            </>
          )}
        </div>

        <div className="card-subtle stack-xs">
          <span className="ad-label">Platform routes</span>
          <div className="chip-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate("/advertise")}>
              <Megaphone size={14} />
              /advertise
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate("/admin")}>
              <Sliders size={14} />
              /admin
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate("/join/OAKH-4821")}>
              <Link2 size={14} />
              /join/OAKH-4821
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate("/legal")}>
              <FileText size={14} />
              Ohio Legal
            </button>
          </div>
        </div>
      </aside>

      {/* Primary Mobile App Column (§4.1) */}
      <div className="phone-column">
        {/* Top App Bar */}
        <header className="top-bar">
          <PorchlightWordmark onClick={() => navigate("/")} />
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              style={{ minWidth: 38, minHeight: 38 }}
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            {me && (
              <button
                type="button"
                className="household-pill"
                onClick={() => setSwitcherOpen(true)}
                aria-label="Open household switcher"
              >
                <HouseAvatar name={me.household.name} hue={me.household.hue} size={28} />
                <span>{me.household.shortName}</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Screen Content */}
        <main className="phone-scroll" ref={scrollRef}>
          {me?.household.isDemo && me.demoModeEnabled !== false && (
            <div className="demo-strip">
              <span>Columbus Demo · Tap {me.household.shortName} to switch or create yours</span>
              <button
                type="button"
                onClick={() => setOnboarding({ open: true })}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  color: "var(--primary)",
                  fontWeight: 600,
                  fontSize: 12,
                  whiteSpace: "nowrap",
                }}
              >
                + Real signup
              </button>
            </div>
          )}

          {needsLaunchAuth ? (
            <div className="card stack-md" style={{ marginTop: 12 }}>
              <div className="stack-xs">
                <span className="ad-label">{UMBRELLA_BRAND} · Columbus, OH</span>
                <h1 className="font-display" style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>
                  When the porch light is on, the kids can come over.
                </h1>
                <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                  Sample demo data is hidden for launch. Create your 18+ family account or sign in to access your
                  private parent circles.
                </p>
              </div>
              <div className="stack-xs">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => setOnboarding({ open: true })}
                >
                  <UserPlus size={16} />
                  Create your 18+ family account
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-full"
                  onClick={() => setSignInOpen(true)}
                >
                  <LogIn size={16} />
                  Sign in on this device
                </button>
              </div>
            </div>
          ) : !me ? (
            <div className="card">Loading Porchlight…</div>
          ) : route.page === "now" ? (
            <NowPage
              parentFirstName={me.household.parentFirstName}
              kids={me.kids}
              circles={me.circles}
              feed={feed}
              incomingPendingCount={incomingPendingCount}
              feedSponsor={feedSponsors[0] || null}
              nowMs={nowMs}
              onQuickLightOn={async (kidIds, durationHours) => {
                try {
                  const start = new Date();
                  const end = new Date(start.getTime() + durationHours * 3600_000);
                  await api.createAvailability(hid, {
                    kind: "free",
                    kidIds,
                    startsAt: start.toISOString(),
                    endsAt: end.toISOString(),
                    activities: ["Bikes", "Hang out"],
                    whereMode: "host",
                    place: "",
                    siblingsWelcome: true,
                    dropoffOk: false,
                    spots: 2,
                    note: "",
                    circleIds: me.circles.map((c) => c.id),
                  });
                  pushToast("Porch light's on. Your circles can see it now.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onEndAvailability={async (id) => {
                try {
                  await api.endAvailability(hid, id);
                  pushToast("Porch light off. Post removed.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onOpenPostSheet={(mode, when) => setPostSheet({ open: true, mode, when })}
              onGoToPlans={() => navigate("/plans")}
              onRespond={(item) => setRespondItem(item)}
              onReport={(item) =>
                setReportTarget({ householdId: item.householdId, householdName: item.householdName })
              }
              onBlock={async (item) => {
                try {
                  await api.blockHousehold(hid, item.householdId);
                  pushToast(`${item.householdName} is blocked. They won't see your family either.`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onOpenOffer={(sp) => setOfferSponsor(sp)}
              onOpenWhy={(sp) => setWhySponsor(sp)}
            />
          ) : route.page === "plans" ? (
            <PlansPage
              plans={plans}
              plansSponsor={plansSponsors[0] || null}
              onAccept={async (plan) => {
                try {
                  await api.updatePlan(hid, plan.id, { status: "accepted" });
                  pushToast("It's a plan. Both families have the details.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onDecline={async (plan) => {
                try {
                  await api.updatePlan(hid, plan.id, { status: "declined" });
                  pushToast("Declined — we let them know kindly");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onCancel={async (plan) => {
                try {
                  await api.updatePlan(hid, plan.id, { status: "cancelled" });
                  pushToast("Plan cancelled. The other family was notified.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onMarkHappened={async (plan, happened) => {
                try {
                  await api.updatePlan(hid, plan.id, { happenedConfirmed: happened });
                  pushToast(happened ? "Playdate counted! Glad the kids got outside." : "Thanks for letting us know.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onPromptVerify={() =>
                setVerifyModal({
                  open: true,
                  reason: "Complete Level 3 ID verification to unlock accepted street addresses.",
                })
              }
              onOpenOffer={(sp) => setOfferSponsor(sp)}
              onOpenWhy={(sp) => setWhySponsor(sp)}
            />
          ) : route.page === "circles" ? (
            <CirclesPage
              circles={me.circles}
              pendingJoins={me.pendingJoins}
              onApproveMember={async (memberId) => {
                try {
                  const res = await api.resolveCircleMember(hid, memberId, true);
                  pushToast(`${res.householdName} can now see this circle`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onDenyMember={async (memberId) => {
                try {
                  await api.resolveCircleMember(hid, memberId, false);
                  pushToast("Request declined.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onLeaveCircle={async (circleId) => {
                try {
                  await api.leaveCircle(hid, circleId);
                  pushToast("Left circle.");
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onJoinCode={async (code) => {
                try {
                  const res = await api.joinCircle(hid, code);
                  pushToast(
                    res.duplicate
                      ? `Already ${res.status} in ${res.circleName}.`
                      : `Request sent. ${res.circleName}'s organizer will approve you.`
                  );
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onCreateCircle={async (payload) => {
                try {
                  await api.createCircle(hid, payload);
                  pushToast(`Created "${payload.name}" circle.`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onCopyLink={(circle: CircleView) => {
                const url = `${PUBLIC_DOMAIN}/#/join/${circle.inviteCode}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                pushToast(`Copied invite link for ${circle.name} (${circle.inviteCode})`);
              }}
            />
          ) : (
            <FamilyPage
              household={me.household}
              kids={me.kids}
              circles={me.circles}
              savedSponsors={savedSponsors}
              onAddKid={async (payload) => {
                try {
                  await api.addKid(hid, payload);
                  pushToast(`Added ${payload.firstName} to your family.`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onUpdateKidVisibility={async (kidId, visibleCircleIds, firstName) => {
                try {
                  await api.updateKid(hid, kidId, { visibleCircleIds });
                  pushToast(`Updated who can see ${firstName}`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onDeleteKid={async (kidId, firstName) => {
                try {
                  await api.deleteKid(hid, kidId);
                  pushToast(`Removed ${firstName} from your household.`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onInviteCoParent={async (name, role) => {
                try {
                  await api.inviteCoParent(hid, name, role);
                  pushToast(`Household invite ready for ${name}.`);
                  await refreshAll(hid);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onOpenVerifyLevel3={() => setVerifyModal({ open: true })}
              onOpenAdvertise={() => navigate("/advertise")}
              onOpenOffer={(sp) => setOfferSponsor(sp)}
              onDownloadData={async () => {
                try {
                  const data = await api.exportMyData(hid);
                  downloadTextFile(
                    `porchlight-data-${me.household.shortName.toLowerCase()}.json`,
                    JSON.stringify(data, null, 2),
                    "application/json"
                  );
                  pushToast("Downloaded your household JSON data export.");
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onDeleteAccount={async () => {
                try {
                  await api.deleteAccount(hid);
                  pushToast("Household and child profiles purged.");
                  switchHousehold(1);
                  await refreshAll(1);
                } catch (err) {
                  handleApiError(err);
                }
              }}
              onOpenLegal={() => navigate("/legal")}
            />
          )}
        </main>

        {/* Persistent Bottom Chrome: AdBanner + 4-Tab BottomNav (§4.1) */}
        <div className="bottom-chrome">
          <AdBanner
            sponsors={bannerSponsors}
            paused={Boolean(offerSponsor || whySponsor)}
            onOpenOffer={(sp) => setOfferSponsor(sp)}
            onOpenWhy={(sp) => setWhySponsor(sp)}
            onOpenAdvertise={() => navigate("/advertise")}
          />
          <nav className="bottom-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-item ${route.page === "now" ? "active" : ""}`}
              onClick={() => navigate("/")}
            >
              <Home size={20} strokeWidth={route.page === "now" ? 2.4 : 1.8} />
              <span>Now</span>
            </button>
            <button
              type="button"
              className={`nav-item ${route.page === "plans" ? "active" : ""}`}
              onClick={() => navigate("/plans")}
            >
              <CalendarCheck size={20} strokeWidth={route.page === "plans" ? 2.4 : 1.8} />
              <span>Plans</span>
              {incomingPendingCount > 0 && (
                <span className="nav-badge" aria-label={`${incomingPendingCount} pending requests`}>
                  {incomingPendingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`nav-item ${route.page === "circles" ? "active" : ""}`}
              onClick={() => navigate("/circles")}
            >
              <Users size={20} strokeWidth={route.page === "circles" ? 2.4 : 1.8} />
              <span>Circles</span>
            </button>
            <button
              type="button"
              className={`nav-item ${route.page === "family" ? "active" : ""}`}
              onClick={() => navigate("/family")}
            >
              <Baby size={20} strokeWidth={route.page === "family" ? 2.4 : 1.8} />
              <span>Family</span>
            </button>
          </nav>
        </div>
      </div>

      {/* ---- Modals & Sheets ---- */}
      {me && (
        <>
          <PostSheet
            open={postSheet.open}
            initialMode={postSheet.mode}
            initialWhen={postSheet.when}
            householdZip={me.household.zipCode}
            kids={me.kids}
            circles={me.circles}
            onClose={() => setPostSheet((p) => ({ ...p, open: false }))}
            onSubmit={async (payload) => {
              try {
                await api.createAvailability(hid, payload);
                pushToast(
                  payload.kind === "ask"
                    ? "Asked your circles who's around"
                    : new Date(payload.startsAt).getTime() <= Date.now() + 60_000
                    ? "Porch light's on. Your circles can see it now."
                    : "Availability posted"
                );
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
                throw err;
              }
            }}
          />

          <RespondSheet
            item={respondItem}
            myKids={me.kids}
            myShortName={me.household.shortName}
            onClose={() => setRespondItem(null)}
            onSubmit={async (payload) => {
              try {
                const hostFirst = respondItem?.parentFirstName || "them";
                await api.createPlan(hid, payload);
                pushToast(`Sent to ${hostFirst}. You'll get a ping when they answer.`);
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
                throw err;
              }
            }}
          />

          <OfferSheet
            sponsor={offerSponsor}
            onClose={() => setOfferSponsor(null)}
            onToggleSave={async (sp) => {
              try {
                const res = await api.toggleSaveOffer(hid, sp.id);
                pushToast(res.saved ? `${res.sponsorName} offer saved` : `Removed ${res.sponsorName} from saved offers`);
                setOfferSponsor({ ...sp, isSaved: res.saved });
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
              }
            }}
            onOpenWhy={(sp) => {
              setOfferSponsor(null);
              setWhySponsor(sp);
            }}
            onOpenAdvertise={() => navigate("/advertise")}
          />

          <WhySheet
            sponsor={whySponsor}
            onClose={() => setWhySponsor(null)}
            onReportAd={async (sp) => {
              try {
                await api.reportAd(hid, sp.id, "Parent reported ad via Why this ad?");
                setWhySponsor(null);
                pushToast("Ad reported. We'll review it, and you won't see it again.");
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
              }
            }}
            onOpenAdvertise={() => navigate("/advertise")}
          />

          <Level3VerifyModal
            open={verifyModal.open}
            reason={verifyModal.reason}
            onClose={() => setVerifyModal({ open: false })}
            onVerify={async (vendor) => {
              try {
                await api.verifyLevel3(hid, vendor);
                pushToast("Level 3 ID check complete! You can now host and unlock accepted addresses.");
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
              }
            }}
          />

          <SafetyReportModal
            target={reportTarget}
            onClose={() => setReportTarget(null)}
            onSubmit={async (reason) => {
              if (!reportTarget) return;
              try {
                await api.submitSafetyReport(hid, {
                  targetHouseholdId: reportTarget.householdId,
                  reason,
                });
                pushToast("Safety report received. Our team reviews every report within 24 hours.");
                await refreshAll(hid);
              } catch (err) {
                handleApiError(err);
              }
            }}
          />

          {/* Household Switcher & Prototype Hub Sheet (§4.1) */}
          <Sheet
            open={switcherOpen}
            onClose={() => setSwitcherOpen(false)}
            title="Switch household or explore"
            subtitle="Test every circle, trust level, and per-child privacy lock across Greater Columbus, OH."
          >
            <div className="stack-md">
              <button
                type="button"
                className="btn btn-primary btn-full"
                onClick={() => {
                  setSwitcherOpen(false);
                  setOnboarding({ open: true });
                }}
              >
                <UserPlus size={16} />
                Create your own 18+ family account
              </button>

              {isFirebaseConfigured() && (
                <button
                  type="button"
                  className="btn btn-outline btn-full"
                  onClick={() => {
                    setSwitcherOpen(false);
                    setSignInOpen(true);
                  }}
                >
                  <LogIn size={16} />
                  Sign in (existing family)
                </button>
              )}

              <div className="stack-xs">
                <span className="ad-label">Demo neighborhood households</span>
                {me.allDemoHouseholds.map((h) => {
                  const active = h.id === hid;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      className="card-subtle row-between"
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "10px 12px",
                        borderColor: active ? "var(--primary)" : "var(--border)",
                      }}
                      onClick={() => switchHousehold(h.id)}
                    >
                      <div className="row" style={{ minWidth: 0 }}>
                        <HouseAvatar name={h.name} hue={h.hue} size={34} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {h.name} {!h.isDemo && <span className="meta-chip live">Real</span>}
                          </div>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {h.parentName} · {h.neighborhood} ({h.zipCode})
                          </div>
                        </div>
                      </div>
                      <TrustPill level={h.verificationLevel} compact />
                    </button>
                  );
                })}
              </div>

              <div className="divider" />

              <div className="grid-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSwitcherOpen(false);
                    navigate("/advertise");
                  }}
                >
                  <Megaphone size={14} />
                  Local Sponsors
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSwitcherOpen(false);
                    navigate("/admin");
                  }}
                >
                  <ShieldCheck size={14} />
                  Admin Console
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSwitcherOpen(false);
                    navigate("/legal");
                  }}
                >
                  <FileText size={14} />
                  Ohio Legal
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    await api.resetDemo();
                    switchHousehold(1);
                    await refreshAll(1);
                    pushToast("Demo neighborhood reset to fresh Columbus seed.");
                  }}
                >
                  <RotateCcw size={14} />
                  Reset demo data
                </button>
              </div>
            </div>
          </Sheet>
        </>
      )}

      <OnboardingModal
        open={onboarding.open}
        prefillCode={onboarding.prefillCode}
        prefillPhone={onboarding.prefillPhone}
        prefillEmail={onboarding.prefillEmail}
        prefillFirebaseUid={onboarding.prefillFirebaseUid}
        onClose={() => setOnboarding({ open: false })}
        onOpenLegal={() => navigate("/legal")}
        onComplete={async (payload) => {
          try {
            const res = await api.onboardHousehold(payload);
            switchHousehold(res.household.id);
            await refreshAll(res.household.id);
            pushToast(
              res.joinResult
                ? `Welcome, ${res.household.parentFirstName}! Request sent to ${res.joinResult.circleName}.`
                : `Welcome to Porchlight, ${res.household.parentFirstName}! Start or join a circle to begin.`
            );
          } catch (err) {
            handleApiError(err);
            throw err;
          }
        }}
      />

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onAuthenticated={async (info) => {
          setFirebaseSignedIn(true);
          const session = await api.resolveAuthSession();
          if (session.household) {
            switchHousehold(session.household.id);
            await refreshAll(session.household.id);
            pushToast(`Welcome back, ${session.household.parentFirstName}!`);
          } else {
            setOnboarding({
              open: true,
              prefillPhone: info.phoneNumber || undefined,
              prefillEmail: info.email || undefined,
              prefillFirebaseUid: info.uid,
            });
            pushToast("Verified! Finish setting up your family household.");
          }
        }}
      />
    </div>
  );
}

export default App;
