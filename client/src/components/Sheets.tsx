import React, { useEffect, useMemo, useState } from "react";
import { Minus, Plus, ShieldCheck, AlertTriangle, CheckCircle2, Lock, Smartphone, Mail } from "lucide-react";
import {
  ACTIVITIES,
  COLUMBUS_METRO_ZIPS,
  getPublicSpotsForZip,
  LEVEL3_DISCLOSURE,
  lookupColumbusZip,
  WHERE_MODES,
  WHERE_MODE_LABELS,
  type CircleView,
  type FeedItem,
  type KidView,
  type WhereMode,
} from "@shared/schema";
import { clock, dayGroupLabel, formatKidNames, shortDayLabel } from "@/lib/format";
import {
  authenticateFirebaseEmail,
  confirmFirebasePhoneOtp,
  isFirebaseConfigured,
  isPhoneAuthPreferred,
  sendFirebasePhoneOtp,
} from "@/lib/firebase";
import { Sheet } from "./Primitives";

// Generate 30-min slots 7:00 AM -> 8:00 PM
const TIME_SLOTS: Array<{ label: string; hour: number; minute: number }> = [];
for (let h = 7; h <= 20; h++) {
  for (const m of [0, 30]) {
    if (h === 20 && m === 30) continue;
    const ampm = h >= 12 ? "PM" : "AM";
    const hr12 = h % 12 === 0 ? 12 : h % 12;
    TIME_SLOTS.push({ label: `${hr12}:${m === 0 ? "00" : "30"} ${ampm}`, hour: h, minute: m });
  }
}

export function PostSheet({
  open,
  initialMode,
  initialWhen,
  householdZip,
  kids,
  circles,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initialMode: "free" | "ask";
  initialWhen: "now" | "later";
  householdZip?: string;
  kids: KidView[];
  circles: CircleView[];
  onClose: () => void;
  onSubmit: (payload: {
    kind: "free" | "ask";
    kidIds: number[];
    startsAt: string;
    endsAt: string;
    activities: string[];
    whereMode: WhereMode;
    place: string;
    siblingsWelcome: boolean;
    dropoffOk: boolean;
    spots: number;
    note: string;
    circleIds: number[];
  }) => Promise<void>;
}) {
  const [mode, setMode] = useState<"free" | "ask">(initialMode);
  const [kidIds, setKidIds] = useState<number[]>(kids.map((k) => k.id));
  const [whenTab, setWhenTab] = useState<"now" | "later">(initialWhen);
  const [nowChoice, setNowChoice] = useState<"1h" | "2h" | "until6" | "until8">("2h");
  const [dayOffset, setDayOffset] = useState(1); // Tomorrow default
  const [fromIdx, setFromIdx] = useState(16); // 3:00 PM
  const [toIdx, setToIdx] = useState(20); // 5:00 PM
  const [activities, setActivities] = useState<string[]>(["Bikes", "Playground"]);
  const [whereMode, setWhereMode] = useState<WhereMode>(initialMode === "ask" ? "flexible" : "host");
  const [place, setPlace] = useState("");
  const [spots, setSpots] = useState(2);
  const [siblingsWelcome, setSiblingsWelcome] = useState(true);
  const [dropoffOk, setDropoffOk] = useState(false);
  const [circleIds, setCircleIds] = useState<number[]>(circles.map((c) => c.id));
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setWhenTab(initialWhen);
    setKidIds(kids.map((k) => k.id));
    setCircleIds(circles.map((c) => c.id));
    setWhereMode(initialMode === "ask" ? "flexible" : "host");
    setPlace("");
    setNote("");
    setSpots(2);
    setSiblingsWelcome(true);
    setDropoffOk(false);
    setNowChoice("2h");
    setDayOffset(1);
    setFromIdx(16);
    setToIdx(20);
  }, [open, initialMode, initialWhen, kids, circles]);

  const now = new Date();
  const sixPm = new Date(now);
  sixPm.setHours(18, 0, 0, 0);
  const eightPm = new Date(now);
  eightPm.setHours(20, 0, 0, 0);
  const showUntil6 = sixPm.getTime() - now.getTime() >= 60 * 60_000;
  const showUntil8 = eightPm.getTime() - now.getTime() >= 60 * 60_000;

  const next7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [open]);

  const computedWindow = useMemo(() => {
    if (whenTab === "now") {
      const start = new Date();
      let end = new Date(start.getTime() + 2 * 3600_000);
      if (nowChoice === "1h") end = new Date(start.getTime() + 1 * 3600_000);
      else if (nowChoice === "until6" && showUntil6) end = sixPm;
      else if (nowChoice === "until8" && showUntil8) end = eightPm;
      return { startsAt: start.toISOString(), endsAt: end.toISOString() };
    } else {
      const base = new Date(next7Days[dayOffset]);
      const start = new Date(base);
      start.setHours(TIME_SLOTS[fromIdx].hour, TIME_SLOTS[fromIdx].minute, 0, 0);
      const end = new Date(base);
      end.setHours(TIME_SLOTS[toIdx].hour, TIME_SLOTS[toIdx].minute, 0, 0);
      return { startsAt: start.toISOString(), endsAt: end.toISOString() };
    }
  }, [whenTab, nowChoice, dayOffset, fromIdx, toIdx, next7Days, showUntil6, showUntil8]);

  const validTime = new Date(computedWindow.endsAt).getTime() > new Date(computedWindow.startsAt).getTime();
  const canSubmit =
    (mode === "ask" || kidIds.length > 0) &&
    circleIds.length > 0 &&
    validTime &&
    (whereMode !== "meetup" || place.trim().length > 0) &&
    !submitting;

  const ctaLabel =
    mode === "ask"
      ? "Ask my circles"
      : whenTab === "now"
      ? "Turn porch light on"
      : "Post availability";

  const toggleId = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const toggleAct = (act: string) => {
    setActivities((prev) => (prev.includes(act) ? prev.filter((x) => x !== act) : [...prev, act]));
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={mode === "ask" ? "Ask who's around" : "Post playdate availability"}
      subtitle="Only approved families in the circles you pick will see this. It turns off by itself when the time ends."
    >
      <div className="stack-md">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "free"}
            className={`segmented-btn ${mode === "free" ? "active" : ""}`}
            onClick={() => {
              setMode("free");
              if (whereMode === "flexible") setWhereMode("host");
            }}
          >
            My kids are free
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ask"}
            className={`segmented-btn ${mode === "ask" ? "active" : ""}`}
            onClick={() => {
              setMode("ask");
              setWhereMode("flexible");
            }}
          >
            Ask who&apos;s free
          </button>
        </div>

        {/* Kids selector */}
        <div className="field">
          <span className="field-label">Kids</span>
          <div className="chip-row">
            {kids.map((k) => {
              const active = kidIds.includes(k.id);
              return (
                <button
                  key={k.id}
                  type="button"
                  className={`toggle-pill ${active ? "active" : ""}`}
                  onClick={() => toggleId(kidIds, k.id, setKidIds)}
                >
                  {k.firstName} · {k.age}
                </button>
              );
            })}
          </div>
        </div>

        {/* When selector */}
        <div className="field">
          <span className="field-label">When</span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${whenTab === "now" ? "active" : ""}`}
              onClick={() => setWhenTab("now")}
            >
              Right now
            </button>
            <button
              type="button"
              className={`segmented-btn ${whenTab === "later" ? "active" : ""}`}
              onClick={() => setWhenTab("later")}
            >
              Later
            </button>
          </div>

          {whenTab === "now" ? (
            <div className="chip-row" style={{ marginTop: 6 }}>
              <button
                type="button"
                className={`toggle-pill ${nowChoice === "1h" ? "active" : ""}`}
                onClick={() => setNowChoice("1h")}
              >
                1 hour
              </button>
              <button
                type="button"
                className={`toggle-pill ${nowChoice === "2h" ? "active" : ""}`}
                onClick={() => setNowChoice("2h")}
              >
                2 hours
              </button>
              {showUntil6 && (
                <button
                  type="button"
                  className={`toggle-pill ${nowChoice === "until6" ? "active" : ""}`}
                  onClick={() => setNowChoice("until6")}
                >
                  Until 6
                </button>
              )}
              {showUntil8 && (
                <button
                  type="button"
                  className={`toggle-pill ${nowChoice === "until8" ? "active" : ""}`}
                  onClick={() => setNowChoice("until8")}
                >
                  Until 8
                </button>
              )}
            </div>
          ) : (
            <div className="stack-sm" style={{ marginTop: 6 }}>
              <div className="chip-row" style={{ overflowX: "auto", flexWrap: "nowrap", paddingBottom: 4 }}>
                {next7Days.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`toggle-pill ${dayOffset === idx ? "active" : ""}`}
                    onClick={() => setDayOffset(idx)}
                    style={{ flexShrink: 0 }}
                  >
                    {shortDayLabel(d, idx)}
                  </button>
                ))}
              </div>
              <div className="grid-2">
                <label className="field">
                  <span className="muted" style={{ fontSize: 12 }}>
                    From
                  </span>
                  <select
                    className="select"
                    value={fromIdx}
                    onChange={(e) => {
                      const nextFrom = Number(e.target.value);
                      setFromIdx(nextFrom);
                      if (toIdx <= nextFrom) setToIdx(Math.min(TIME_SLOTS.length - 1, nextFrom + 4));
                    }}
                  >
                    {TIME_SLOTS.slice(0, -1).map((s, i) => (
                      <option key={s.label} value={i}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="muted" style={{ fontSize: 12 }}>
                    To
                  </span>
                  <select className="select" value={toIdx} onChange={(e) => setToIdx(Number(e.target.value))}>
                    {TIME_SLOTS.map((s, i) => (
                      <option key={s.label} value={i} disabled={i <= fromIdx}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Up for */}
        <div className="field">
          <span className="field-label">Up for</span>
          <div className="chip-row">
            {ACTIVITIES.map((act) => (
              <button
                key={act}
                type="button"
                className={`toggle-pill ${activities.includes(act) ? "secondary-active" : ""}`}
                onClick={() => toggleAct(act)}
              >
                {act}
              </button>
            ))}
          </div>
        </div>

        {/* Where */}
        <div className="field">
          <span className="field-label">Where</span>
          <div className="chip-row">
            {WHERE_MODES.map((wm) => (
              <button
                key={wm}
                type="button"
                className={`toggle-pill ${whereMode === wm ? "active" : ""}`}
                onClick={() => setWhereMode(wm)}
              >
                {WHERE_MODE_LABELS[wm]}
              </button>
            ))}
          </div>
          {whereMode === "meetup" && (
            <div className="stack-xs" style={{ marginTop: 6 }}>
              <input
                className="input"
                placeholder={`General area (e.g., ${getPublicSpotsForZip(householdZip)[0] || "Near Park of Roses"})`}
                value={place}
                onChange={(e) => setPlace(e.target.value)}
              />
              <div className="chip-row">
                {getPublicSpotsForZip(householdZip).slice(0, 4).map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    className="toggle-pill"
                    style={{ minHeight: 30, fontSize: 12 }}
                    onClick={() => setPlace(spot)}
                  >
                    {spot}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Spots + switches */}
        {mode === "free" && (
          <div className="card-subtle stack-xs">
            <div className="row-between">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Room for how many kids?</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Default 2 · adjustable 1–8
                </div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSpots((s) => Math.max(1, s - 1))}
                  aria-label="Decrease spots"
                >
                  <Minus size={16} />
                </button>
                <strong style={{ minWidth: 20, textAlign: "center" }}>{spots}</strong>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSpots((s) => Math.min(8, s + 1))}
                  aria-label="Increase spots"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            <div className="divider" />

            <div className="switch-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Siblings welcome</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Other families can bring brothers or sisters along
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={siblingsWelcome}
                className={`switch-track ${siblingsWelcome ? "on" : ""}`}
                onClick={() => setSiblingsWelcome((v) => !v)}
              >
                <span className="switch-thumb" />
              </button>
            </div>

            <div className="switch-row">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Drop-off is OK</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Otherwise a parent stays during the playdate
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={dropoffOk}
                className={`switch-track ${dropoffOk ? "on" : ""}`}
                onClick={() => setDropoffOk((v) => !v)}
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>
        )}

        {/* Audience circles */}
        <div className="field">
          <span className="field-label">Audience (approved circles only)</span>
          <div className="chip-row">
            {circles.map((c) => {
              const active = circleIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`toggle-pill ${active ? "active" : ""}`}
                  onClick={() => toggleId(circleIds, c.id, setCircleIds)}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Note */}
        <label className="field">
          <span className="field-label">Note ({note.length}/240)</span>
          <textarea
            className="textarea"
            maxLength={240}
            placeholder={
              mode === "ask"
                ? "Anyone up for bikes after homework?"
                : "Optional note: snacks, what to bring, gate code later…"
            }
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={!canSubmit}
          onClick={async () => {
            setSubmitting(true);
            try {
              await onSubmit({
                kind: mode,
                kidIds,
                startsAt: computedWindow.startsAt,
                endsAt: computedWindow.endsAt,
                activities,
                whereMode,
                place,
                siblingsWelcome,
                dropoffOk,
                spots,
                note,
                circleIds,
              });
              onClose();
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {submitting ? "Posting…" : ctaLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function RespondSheet({
  item,
  myKids,
  myShortName,
  onClose,
  onSubmit,
}: {
  item: FeedItem | null;
  myKids: KidView[];
  myShortName: string;
  onClose: () => void;
  onSubmit: (payload: {
    availabilityId: number;
    kidIds: number[];
    location: string;
    supervisor: string;
    message: string;
  }) => Promise<void>;
}) {
  const [kidIds, setKidIds] = useState<number[]>([]);
  const [location, setLocation] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!item) return;
    // Smart ±2yr kid pre-select (§4.4)
    const hostAges = item.kids.map((k) => k.age);
    const matching =
      hostAges.length > 0
        ? myKids.filter((mk) => hostAges.some((ha) => Math.abs(mk.age - ha) <= 2)).map((k) => k.id)
        : [];
    setKidIds(matching.length > 0 ? matching : myKids.map((k) => k.id));

    const hostShort = item.householdName.replace(/^The\s+/i, "").replace(/\s+Family$/i, "");
    if (item.whereMode === "host") {
      setLocation(`At the ${hostShort}s'`);
      setSupervisor(item.dropoffOk ? `${item.parentFirstName} hosting` : "Both parents there");
    } else if (item.whereMode === "travel") {
      setLocation(`At the ${myShortName}s'`);
      setSupervisor("Both parents there");
    } else if (item.whereMode === "meetup") {
      setLocation(item.place || "Neighborhood park");
      setSupervisor("Both parents there");
    } else {
      setLocation("We'll decide together");
      setSupervisor("Both parents there");
    }
    setMessage("");
  }, [item, myKids, myShortName]);

  if (!item) return null;

  const hostKidsLabel = formatKidNames(item.kids);
  const subtitle = `${dayGroupLabel(item.startsAt)} · ${clock(item.startsAt)}–${clock(item.endsAt)}. ${item.parentFirstName} confirms before anything is set.`;

  const noSiblingsWarning = !item.siblingsWelcome && kidIds.length > 1;
  const spotsWarning = kidIds.length > item.spots;
  const canSubmit = kidIds.length > 0 && location.trim().length > 0 && supervisor.trim().length > 0 && !submitting;

  const toggleKid = (id: number) => {
    setKidIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <Sheet open={Boolean(item)} onClose={onClose} title={`Play with ${hostKidsLabel}?`} subtitle={subtitle}>
      <div className="stack-md">
        <div className="field">
          <span className="field-label">Which of your kids?</span>
          <div className="chip-row">
            {myKids.map((k) => (
              <button
                key={k.id}
                type="button"
                className={`toggle-pill ${kidIds.includes(k.id) ? "active" : ""}`}
                onClick={() => toggleKid(k.id)}
              >
                {k.firstName} · {k.age}
              </button>
            ))}
          </div>
          {noSiblingsWarning && (
            <div className="meta-chip amber" style={{ borderRadius: 12, padding: "8px 12px" }}>
              <AlertTriangle size={14} />
              They asked for no siblings this time. Consider sending one.
            </div>
          )}
          {spotsWarning && (
            <div className="meta-chip amber" style={{ borderRadius: 12, padding: "8px 12px" }}>
              <AlertTriangle size={14} />
              They have room for {item.spots}.
            </div>
          )}
        </div>

        <label className="field">
          <span className="field-label">Where</span>
          <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
        </label>

        <label className="field">
          <span className="field-label">Supervising adult</span>
          <input className="input" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} />
        </label>

        <label className="field">
          <span className="field-label">Optional note ({message.length}/240)</span>
          <textarea
            className="textarea"
            maxLength={240}
            placeholder="Allergies, pickup timing, or what they're bringing…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>

        <p className="muted row" style={{ margin: 0, fontSize: 12.5 }}>
          <Lock size={14} />
          Exact addresses are shared only after the plan is accepted.
        </p>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={!canSubmit}
          onClick={async () => {
            setSubmitting(true);
            try {
              await onSubmit({
                availabilityId: item.id,
                kidIds,
                location: location.trim(),
                supervisor: supervisor.trim(),
                message: message.trim(),
              });
              onClose();
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {submitting ? "Sending…" : "Send request"}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Screen 0F: Level 3 Parent ID + Selfie Gate (INV-04)
 */
export function Level3VerifyModal({
  open,
  reason,
  onClose,
  onVerify,
}: {
  open: boolean;
  reason?: string;
  onClose: () => void;
  onVerify: (vendor: "persona" | "stripe") => Promise<void>;
}) {
  const [vendor, setVendor] = useState<"persona" | "stripe">("persona");
  const [attested, setAttested] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Verify your parent ID (Level 3)"
      subtitle={reason || "Required once before hosting at home or unlocking an accepted street address."}
    >
      <div className="stack-md">
        <div className="card-subtle stack-xs">
          <div className="row" style={{ gap: 8 }}>
            <ShieldCheck size={18} style={{ color: "var(--live)" }} />
            <strong style={{ fontSize: 14 }}>How Level 3 ID check works</strong>
          </div>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--muted-foreground)" }}>
            <li>Scan government photo ID + quick live selfie match via specialist vendor.</li>
            <li>Zero raw ID photos or selfie biometrics are stored on Porchlight servers (Ohio ORC § 1349.19).</li>
            <li>Only your verification status and vendor inquiry ID are recorded.</li>
          </ul>
        </div>

        <div className="field">
          <span className="field-label">Verification provider (prototype simulation)</span>
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${vendor === "persona" ? "active" : ""}`}
              onClick={() => setVendor("persona")}
            >
              Persona SDK
            </button>
            <button
              type="button"
              className={`segmented-btn ${vendor === "stripe" ? "active" : ""}`}
              onClick={() => setVendor("stripe")}
            >
              Stripe Identity
            </button>
          </div>
        </div>

        <div className="meta-chip amber" style={{ borderRadius: 12, padding: "10px 12px", lineHeight: 1.4 }}>
          {LEVEL3_DISCLOSURE}
        </div>

        <label className="row" style={{ alignItems: "flex-start", fontSize: 13.5, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={attested}
            onChange={(e) => setAttested(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span>
            I confirm I am an adult parent/guardian (18+) and understand ID Verified confirms government ID + selfie
            match only—not a criminal background check.
          </span>
        </label>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={!attested || loading}
          onClick={async () => {
            setLoading(true);
            try {
              await onVerify(vendor);
              setAttested(false);
              onClose();
            } finally {
              setLoading(false);
            }
          }}
        >
          <CheckCircle2 size={17} />
          {loading ? "Verifying…" : `Complete Level 3 check (${vendor === "persona" ? "Persona" : "Stripe"})`}
        </button>
      </div>
    </Sheet>
  );
}

export function SafetyReportModal({
  target,
  onClose,
  onSubmit,
}: {
  target: { householdId: number; householdName: string } | null;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;
  return (
    <Sheet
      open={Boolean(target)}
      onClose={onClose}
      title={`Report a concern about ${target.householdName}`}
      subtitle="Reviewed by a human moderator within 24 hours. Your report is confidential."
    >
      <div className="stack-md">
        <label className="field">
          <span className="field-label">What happened?</span>
          <textarea
            className="textarea"
            placeholder="Share what concerned you so our safety team can review promptly…"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
          />
        </label>
        <button
          type="button"
          className="btn btn-destructive btn-full"
          disabled={reason.trim().length < 5 || submitting}
          onClick={async () => {
            setSubmitting(true);
            try {
              await onSubmit(reason.trim());
              setReason("");
              onClose();
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {submitting ? "Submitting…" : "Send confidential safety report"}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Screens 0A–0E: Real 18+ Adult Onboarding & Household Setup (Ohio ORC § 1349.09 + FTC COPPA 2026)
 */
export function OnboardingModal({
  open,
  prefillCode,
  prefillPhone,
  prefillEmail,
  prefillFirebaseUid,
  onClose,
  onOpenLegal,
  onComplete,
}: {
  open: boolean;
  prefillCode?: string;
  prefillPhone?: string;
  prefillEmail?: string;
  prefillFirebaseUid?: string;
  onClose: () => void;
  onOpenLegal: () => void;
  onComplete: (payload: {
    isAdult18Plus: true;
    acceptedTos: true;
    phone: string;
    email?: string;
    firebaseUid?: string;
    householdName: string;
    parentName: string;
    neighborhood: string;
    zipCode: string;
    schoolZone: string;
    streetAddress: string;
    kids: Array<{ firstName: string; age: number; interests: string[] }>;
    joinCode: string;
  }) => Promise<void>;
}) {
  const firebaseLive = isFirebaseConfigured();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [ageStatus, setAgeStatus] = useState<"unknown" | "adult" | "under18">("unknown");
  const [acceptedTos, setAcceptedTos] = useState(false);
  const [authTab, setAuthTab] = useState<"phone" | "email">(() => (isPhoneAuthPreferred() ? "phone" : "email"));
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [householdName, setHouseholdName] = useState("");
  const [parentName, setParentName] = useState("");
  const [neighborhood, setNeighborhood] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [schoolZone, setSchoolZone] = useState("");
  const matchedColumbusZip = useMemo(() => lookupColumbusZip(zipCode), [zipCode]);
  const [streetAddress, setStreetAddress] = useState("");
  const [joinCode, setJoinCode] = useState(prefillCode || "");
  const [kids, setKids] = useState<Array<{ firstName: string; age: string; interests: string[] }>>([
    { firstName: "", age: "9", interests: ["Bikes", "Playground"] },
  ]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setAgeStatus("unknown");
      setAcceptedTos(false);
      setAuthTab(isPhoneAuthPreferred() ? "phone" : "email");
      setPhone(prefillPhone || "");
      setEmail(prefillEmail || "");
      setPassword("");
      setOtpSent(false);
      setOtp("");
      setAuthError(null);
      setVerifiedUid(prefillFirebaseUid || null);
      setJoinCode(prefillCode || "");
    }
  }, [open, prefillCode, prefillPhone, prefillEmail, prefillFirebaseUid]);

  const phoneDigits = phone.replace(/\D/g, "");
  const isVerifiedForStep1 = firebaseLive
    ? Boolean(verifiedUid) && phoneDigits.length >= 10
    : phoneDigits.length >= 10 && otp.trim().length === 6;
  const canStep2 = ageStatus === "adult" && acceptedTos && isVerifiedForStep1;
  const canStep3 =
    householdName.trim().length >= 2 &&
    parentName.trim().length >= 2 &&
    neighborhood.trim().length >= 2 &&
    /^\d{5}$/.test(zipCode.trim());
  const validKids = kids.filter((k) => k.firstName.trim().length > 0 && Number(k.age) >= 0 && Number(k.age) <= 17);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Create your family account"
      subtitle="Adults 18+ only · Built under I Believe in You · 100% free for every family"
    >
      {ageStatus === "under18" ? (
        <div className="stack-md">
          <div className="card-subtle stack-xs" style={{ background: "var(--destructive-soft)" }}>
            <strong style={{ color: "var(--destructive)" }}>Adults 18 and older only</strong>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              Porchlight is strictly for parents and guardians 18+. Under Ohio law (ORC § 1349.09) and federal COPPA
              rules, children never create accounts or log in—ask a parent to set up your household.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-full" onClick={onClose}>
            Close
          </button>
        </div>
      ) : step === 1 ? (
        <div className="stack-md">
          <div id="porchlight-recaptcha-onboard" />

          <div className="field">
            <span className="field-label">1. Confirm you are an adult parent/guardian (18+)</span>
            <div className="grid-2">
              <button
                type="button"
                className={`toggle-pill ${ageStatus === "adult" ? "active" : ""}`}
                style={{ justifyContent: "center", minHeight: 44 }}
                onClick={() => setAgeStatus("adult")}
              >
                I am 18 or older
              </button>
              <button
                type="button"
                className="toggle-pill"
                style={{ justifyContent: "center", minHeight: 44 }}
                onClick={() => setAgeStatus("under18")}
              >
                Under 18
              </button>
            </div>
          </div>

          <label className="row" style={{ alignItems: "flex-start", fontSize: 13, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={acceptedTos}
              onChange={(e) => setAcceptedTos(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              I accept the{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onClose();
                  onOpenLegal();
                }}
                style={{ background: "none", border: "none", padding: 0, color: "var(--primary)", textDecoration: "underline" }}
              >
                Terms of Service, Privacy Policy &amp; Ohio Playdate Liability Release
              </button>{" "}
              (logged with UTC timestamp).
            </span>
          </label>

          <div className="field">
            <span className="field-label">
              2. Level 1 Parent Verification {firebaseLive ? "(Live Firebase Auth)" : "(Prototype Mode)"}
            </span>

            {firebaseLive && !verifiedUid && (
              <div className="segmented" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  className={`segmented-btn ${authTab === "phone" ? "active" : ""}`}
                  onClick={() => {
                    setAuthTab("phone");
                    setAuthError(null);
                  }}
                >
                  <Smartphone size={14} style={{ marginRight: 5 }} />
                  Phone SMS OTP
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${authTab === "email" ? "active" : ""}`}
                  onClick={() => {
                    setAuthTab("email");
                    setAuthError(null);
                  }}
                >
                  <Mail size={14} style={{ marginRight: 5 }} />
                  Email ($0 Spark)
                </button>
              </div>
            )}

            {verifiedUid ? (
              <div className="card-subtle stack-xs" style={{ background: "var(--live-soft)" }}>
                <div className="row" style={{ gap: 6, color: "var(--live)" }}>
                  <CheckCircle2 size={16} />
                  <strong>Parent identity verified</strong>
                </div>
                {phoneDigits.length < 10 && (
                  <label className="field">
                    <span className="field-label">Parent mobile number (10 digits, for household record)</span>
                    <input
                      className="input"
                      type="tel"
                      placeholder="(614) 555-0199"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </label>
                )}
              </div>
            ) : !firebaseLive || authTab === "phone" ? (
              <>
                <div className="row" style={{ alignItems: "stretch" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 0 }}
                    type="tel"
                    placeholder="(614) 555-0199"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                    disabled={phoneDigits.length < 10 || authBusy}
                    onClick={async () => {
                      setAuthError(null);
                      if (!firebaseLive) {
                        setOtpSent(true);
                        setOtp("430170");
                        return;
                      }
                      setAuthBusy(true);
                      try {
                        await sendFirebasePhoneOtp(phone, "porchlight-recaptcha-onboard");
                        setOtpSent(true);
                      } catch (err) {
                        setAuthError(err instanceof Error ? err.message : "Could not send code.");
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                  >
                    {authBusy ? "Sending…" : otpSent ? "Resend" : "Send code"}
                  </button>
                </div>
                {otpSent && (
                  <div className="stack-xs" style={{ marginTop: 6 }}>
                    <div className="row">
                      <input
                        className="input"
                        placeholder="Enter 6-digit code"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      />
                      {firebaseLive && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={otp.trim().length !== 6 || authBusy}
                          onClick={async () => {
                            setAuthError(null);
                            setAuthBusy(true);
                            try {
                              const res = await confirmFirebasePhoneOtp(otp);
                              setVerifiedUid(res.uid);
                              if (res.phoneNumber) setPhone(res.phoneNumber);
                            } catch (err) {
                              setAuthError(err instanceof Error ? err.message : "Invalid verification code.");
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                        >
                          {authBusy ? "Checking…" : "Verify"}
                        </button>
                      )}
                    </div>
                    {!firebaseLive && (
                      <span className="muted" style={{ fontSize: 12 }}>
                        Prototype verification code pre-filled: <strong>430170</strong> (no SMS charges in prototype mode).
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="stack-xs">
                <input
                  className="input"
                  type="tel"
                  placeholder="Parent phone: (614) 555-0199"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <input
                  className="input"
                  type="email"
                  placeholder="parent@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  className="input"
                  type="password"
                  placeholder="Create password (6+ characters)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={phoneDigits.length < 10 || !email.includes("@") || password.length < 6 || authBusy}
                  onClick={async () => {
                    setAuthError(null);
                    setAuthBusy(true);
                    try {
                      const res = await authenticateFirebaseEmail(email, password, "signup");
                      setVerifiedUid(res.uid);
                    } catch (err) {
                      setAuthError(err instanceof Error ? err.message : "Could not verify email account.");
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                >
                  {authBusy ? "Creating secure login…" : "Verify & continue with Email"}
                </button>
              </div>
            )}

            {authError && (
              <div className="meta-chip danger" style={{ borderRadius: 10, padding: "8px 10px", marginTop: 6 }}>
                {authError}
              </div>
            )}
          </div>

          <button type="button" className="btn btn-primary btn-full" disabled={!canStep2} onClick={() => setStep(2)}>
            Continue to household setup
          </button>
        </div>
      ) : step === 2 ? (
        <div className="stack-md">
          <label className="field">
            <span className="field-label">Household name</span>
            <input
              className="input"
              placeholder="The Stevenson Family"
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Your adult display name</span>
            <input
              className="input"
              placeholder="Casey Stevenson"
              value={parentName}
              onChange={(e) => setParentName(e.target.value)}
            />
          </label>
          <div className="grid-2">
            <label className="field">
              <span className="field-label">5-digit Columbus ZIP</span>
              <input
                className="input"
                list="columbus-zip-options"
                maxLength={5}
                placeholder="e.g., 43214, 43221, 43017"
                value={zipCode}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, "").slice(0, 5);
                  setZipCode(next);
                  const found = lookupColumbusZip(next);
                  if (found && !neighborhood.trim()) {
                    setNeighborhood(found.area.split(" / ")[0]);
                  }
                }}
              />
              <datalist id="columbus-zip-options">
                {COLUMBUS_METRO_ZIPS.map((z) => (
                  <option key={z.zip} value={z.zip}>
                    {z.zip} — {z.area}
                  </option>
                ))}
              </datalist>
            </label>
            <label className="field">
              <span className="field-label">Neighborhood</span>
              <input
                className="input"
                placeholder="e.g., Clintonville, German Village"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
              />
            </label>
          </div>
          {matchedColumbusZip && (
            <div className="row" style={{ gap: 6 }}>
              <span className="meta-chip live">
                <CheckCircle2 size={12} />
                {matchedColumbusZip.area} · Columbus, OH ({matchedColumbusZip.zip})
              </span>
            </div>
          )}
          <label className="field">
            <span className="field-label">Elementary school zone (optional, for neighborhood density tracker)</span>
            <input
              className="input"
              placeholder="e.g., Clinton Elem, Windermere, Scottish Corners"
              value={schoolZone}
              onChange={(e) => setSchoolZone(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Home street address (optional · vaulted until a plan is accepted)</span>
            <input
              className="input"
              placeholder="Never shown in feeds or circles"
              value={streetAddress}
              onChange={(e) => setStreetAddress(e.target.value)}
            />
          </label>
          <div className="grid-2">
            <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="btn btn-primary" disabled={!canStep3} onClick={() => setStep(3)}>
              Add your kids
            </button>
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            First name and age only—no last names, no photos, no school fields, and no child logins. Supports 1 to 12+ kids.
          </p>

          {kids.map((k, idx) => (
            <div key={idx} className="card-subtle stack-xs">
              <div className="grid-2">
                <input
                  className="input"
                  placeholder="First name"
                  maxLength={30}
                  value={k.firstName}
                  onChange={(e) => {
                    const next = [...kids];
                    next[idx] = { ...k, firstName: e.target.value };
                    setKids(next);
                  }}
                />
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={17}
                  placeholder="Age (0–17)"
                  value={k.age}
                  onChange={(e) => {
                    const next = [...kids];
                    next[idx] = { ...k, age: e.target.value };
                    setKids(next);
                  }}
                />
              </div>
            </div>
          ))}

          {kids.length < 12 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setKids([...kids, { firstName: "", age: "8", interests: ["Bikes"] }])}
            >
              + Add another child
            </button>
          )}

          <label className="field">
            <span className="field-label">Circle invite code (optional — e.g. OAKH-4821)</span>
            <input
              className="input"
              placeholder="OAKH-4821"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            />
          </label>

          <div className="grid-2">
            <button type="button" className="btn btn-outline" onClick={() => setStep(2)}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={validKids.length === 0 || submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await onComplete({
                    isAdult18Plus: true,
                    acceptedTos: true,
                    phone,
                    email: email.trim() || undefined,
                    firebaseUid: verifiedUid || undefined,
                    householdName,
                    parentName,
                    neighborhood,
                    zipCode,
                    schoolZone,
                    streetAddress,
                    kids: validKids.map((k) => ({
                      firstName: k.firstName.trim(),
                      age: Number(k.age),
                      interests: k.interests,
                    })),
                    joinCode: joinCode.trim(),
                  });
                  onClose();
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {submitting ? "Creating…" : "Enter Porchlight"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/**
 * Multi-Device Returning Parent Sign-In (Firebase Phone OTP or Spark $0 Email)
 */
export function SignInModal({
  open,
  onClose,
  onAuthenticated,
}: {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (info: { uid: string; phoneNumber: string | null; email: string | null }) => Promise<void>;
}) {
  const firebaseLive = isFirebaseConfigured();
  const [tab, setTab] = useState<"phone" | "email">(() => (isPhoneAuthPreferred() ? "phone" : "email"));
  const [phone, setPhone] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOtpSent(false);
      setOtp("");
      setError(null);
      setTab(isPhoneAuthPreferred() ? "phone" : "email");
    }
  }, [open]);

  const phoneDigits = phone.replace(/\D/g, "");

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Sign in on this device"
      subtitle="Access your family's live circles, porch light, and confirmed plans from any phone or computer."
    >
      <div className="stack-md">
        <div id="porchlight-recaptcha-signin" />

        {!firebaseLive ? (
          <div className="card-subtle stack-xs">
            <strong>Live Firebase Auth not connected yet</strong>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Configure <code>VITE_FIREBASE_*</code> and <code>FIREBASE_PROJECT_ID</code> in Cloudflare Pages to enable
              live multi-device Phone OTP and Email sign-in for Columbus, OH families.
            </p>
          </div>
        ) : (
          <>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${tab === "phone" ? "active" : ""}`}
                onClick={() => {
                  setTab("phone");
                  setError(null);
                }}
              >
                <Smartphone size={14} style={{ marginRight: 5 }} />
                Phone OTP
              </button>
              <button
                type="button"
                className={`segmented-btn ${tab === "email" ? "active" : ""}`}
                onClick={() => {
                  setTab("email");
                  setError(null);
                }}
              >
                <Mail size={14} style={{ marginRight: 5 }} />
                Email
              </button>
            </div>

            {tab === "phone" ? (
              <div className="stack-sm">
                <div className="row" style={{ alignItems: "stretch" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 0 }}
                    type="tel"
                    placeholder="(614) 555-0199"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                    disabled={phoneDigits.length < 10 || busy}
                    onClick={async () => {
                      setError(null);
                      setBusy(true);
                      try {
                        await sendFirebasePhoneOtp(phone, "porchlight-recaptcha-signin");
                        setOtpSent(true);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not send SMS code.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {busy ? "Sending…" : otpSent ? "Resend" : "Send code"}
                  </button>
                </div>
                {otpSent && (
                  <>
                    <input
                      className="input"
                      placeholder="Enter 6-digit SMS code"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      disabled={otp.trim().length !== 6 || busy}
                      onClick={async () => {
                        setError(null);
                        setBusy(true);
                        try {
                          const res = await confirmFirebasePhoneOtp(otp);
                          await onAuthenticated(res);
                          onClose();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "Invalid code.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {busy ? "Signing in…" : "Verify & sign in"}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="stack-sm">
                <input
                  className="input"
                  type="email"
                  placeholder="parent@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <input
                  className="input"
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={!email.includes("@") || password.length < 6 || busy}
                  onClick={async () => {
                    setError(null);
                    setBusy(true);
                    try {
                      const res = await authenticateFirebaseEmail(email, password, "signin");
                      await onAuthenticated(res);
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Sign in failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {busy ? "Signing in…" : "Sign in with Email"}
                </button>
              </div>
            )}

            {error && (
              <div className="meta-chip danger" style={{ borderRadius: 10, padding: "8px 10px" }}>
                {error}
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
