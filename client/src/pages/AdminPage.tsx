import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Database,
  Eye,
  EyeOff,
  Flag,
  KeyRound,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Store,
  Trash2,
} from "lucide-react";
import {
  AD_PLACEMENTS,
  COLUMBUS_CITY_ZIP_LIST,
  COLUMBUS_METRO_ZIP_LIST,
  expandZipInput,
  formatZipCoverage,
  type AdPlacement,
} from "@shared/schema";
import { api, getStoredAdminKey, setStoredAdminKey } from "@/lib/api";
import { hoursSince } from "@/lib/format";
import { PorchlightWordmark, Sheet } from "@/components/Primitives";

type AdminSnapshot = Awaited<ReturnType<typeof api.getAdminSnapshot>>;

export function AdminPage({
  onBack,
  onToast,
  onMutated,
}: {
  onBack: () => void;
  onToast: (msg: string, variant?: "default" | "error") => void;
  onMutated: () => Promise<void>;
}) {
  const [snap, setSnap] = useState<AdminSnapshot | null>(null);
  const [tab, setTab] = useState<"safety" | "sponsors" | "zones" | "leads" | "audit">("safety");

  // New Sponsor Form
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Ice Cream");
  const [offer, setOffer] = useState("");
  const [termsExclusions, setTermsExclusions] = useState("");
  const [zipCodes, setZipCodes] = useState("ALL_COLUMBUS");
  const [placement, setPlacement] = useState<AdPlacement>("banner");
  const [cta, setCta] = useState("Get deal");
  const [logo, setLogo] = useState("PL");
  const [website, setWebsite] = useState("https://projectporchlight.app/advertise");
  const [isFounding, setIsFounding] = useState(true);
  const [savingSponsor, setSavingSponsor] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [purgeConfirmOpen, setPurgeConfirmOpen] = useState(false);
  const [adminKey, setAdminKey] = useState(() => getStoredAdminKey());

  const load = async () => {
    const data = await api.getAdminSnapshot();
    setSnap(data);
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolveReport = async (id: number, action: "warned" | "suspended" | "banned" | "dismissed") => {
    try {
      await api.resolveSafetyReport(id, action);
      onToast(`Safety report #${id} marked ${action} (logged to immutable audit trail).`);
      await load();
      await onMutated();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  return (
    <div className="full-page-shell">
      <div className="full-page-inner stack-md">
        <div className="row-between">
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={16} />
            Back to Porchlight
          </button>
          <PorchlightWordmark onClick={onBack} />
        </div>

        <header className="stack-xs">
          <span className="ad-label">Founder Operations &amp; Safety Console · &lt;24h SLA</span>
          <h1 className="font-display" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
            Admin &amp; Moderation Console
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            Every moderation decision and sponsor change writes an immutable row to <code>audit_logs</code> (Ohio ORC
            Ch. 1354 Safe Harbor).
          </p>
        </header>

        {snap && (
          <>
            {/* Launch Readiness, Live Backend Status & Sample Demo Controls */}
            <section className="card stack-sm">
              <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
                <div className="row" style={{ gap: 8 }}>
                  <Database size={17} style={{ color: "var(--primary)" }} />
                  <h2 className="section-title">Launch Readiness &amp; Sample Demo Controls</h2>
                </div>
                <div className="chip-row">
                  <span className={`meta-chip ${snap.runtime?.storage === "postgres" ? "live" : ""}`}>
                    Storage:{" "}
                    {snap.runtime?.storage === "postgres"
                      ? "Managed Postgres"
                      : snap.runtime?.storage === "netlify_blobs"
                      ? "Netlify Blobs"
                      : snap.runtime?.storage === "local_json"
                      ? "Local JSON"
                      : "Browser Prototype"}
                  </span>
                  <span className={`meta-chip ${snap.runtime?.authMode === "firebase" ? "live" : ""}`}>
                    Auth: {snap.runtime?.authMode === "firebase" ? "Firebase Live" : "Prototype OTP"}
                  </span>
                  <span
                    className={`meta-chip ${
                      !snap.demoState.hasDemoRecords
                        ? "live"
                        : snap.demoState.demoModeEnabled
                        ? "amber"
                        : ""
                    }`}
                  >
                    {!snap.demoState.hasDemoRecords
                      ? "Demo Purged · Launch Ready"
                      : snap.demoState.demoModeEnabled
                      ? `Demo Visible (${snap.demoState.demoHouseholdsCount} families · ${snap.demoState.demoSponsorsCount} sample ads)`
                      : `Demo Hidden (${snap.demoState.demoHouseholdsCount} parked)`}
                  </span>
                </div>
              </div>

              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                Toggle Columbus sample families &amp; sample sponsor ads on/off at any time, or permanently purge
                all sample demo records before inviting real families—100% of real parent accounts (
                <strong>{snap.demoState.realHouseholdsCount}</strong>), real sponsors (
                <strong>{snap.demoState.realSponsorsCount}</strong>), and advertiser leads are preserved.
              </p>

              {snap.runtime?.adminKeyRequired && (
                <div className="row" style={{ gap: 8 }}>
                  <KeyRound size={15} className="muted" />
                  <input
                    className="input"
                    type="password"
                    placeholder="Enter founder ADMIN_SECRET to unlock admin mutations"
                    value={adminKey}
                    onChange={(e) => {
                      setAdminKey(e.target.value);
                      setStoredAdminKey(e.target.value);
                    }}
                  />
                </div>
              )}

              <div className="admin-demo-actions">
                {snap.demoState.hasDemoRecords && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={demoBusy}
                    onClick={async () => {
                      setDemoBusy(true);
                      try {
                        const next = !snap.demoState.demoModeEnabled;
                        await api.setDemoMode(next);
                        onToast(
                          next
                            ? "Sample demo neighborhood & demo ads are now visible."
                            : "Sample demo data hidden cleanly (real families & sponsors remain active)."
                        );
                        await load();
                        await onMutated();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : "Could not toggle demo mode", "error");
                      } finally {
                        setDemoBusy(false);
                      }
                    }}
                  >
                    {snap.demoState.demoModeEnabled ? <EyeOff size={15} /> : <Eye size={15} />}
                    {snap.demoState.demoModeEnabled ? "Hide sample demo data" : "Show sample demo data"}
                  </button>
                )}

                {snap.demoState.hasDemoRecords && (
                  <button
                    type="button"
                    className="btn btn-destructive-soft btn-sm"
                    disabled={demoBusy}
                    onClick={() => setPurgeConfirmOpen(true)}
                  >
                    <Trash2 size={15} />
                    Purge all sample demo data
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={demoBusy}
                  onClick={async () => {
                    setDemoBusy(true);
                    try {
                      await api.resetDemo();
                      onToast("Fresh Columbus demo neighborhood restored.");
                      await load();
                      await onMutated();
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Reset failed", "error");
                    } finally {
                      setDemoBusy(false);
                    }
                  }}
                >
                  <RotateCcw size={15} />
                  Restore demo seed (staging)
                </button>
              </div>
            </section>

            {/* Live KPI Strip */}
            <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <div className="card stack-xs">
                <span className="ad-label">Verified Lvl 3</span>
                <strong className="font-display" style={{ fontSize: 24 }}>
                  {snap.metrics.verifiedLvl3Households} / {snap.metrics.totalHouseholds}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {snap.metrics.nonDemoHouseholds}{" "}
                  {snap.metrics.nonDemoHouseholds === 1 ? "real signup" : "real signups"}
                </span>
              </div>
              <div className="card stack-xs">
                <span className="ad-label">Confirmed Plans</span>
                <strong className="font-display" style={{ fontSize: 24, color: "var(--live)" }}>
                  {snap.metrics.confirmedPlans}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {snap.metrics.happenedConfirmedPlans} happened confirmed
                </span>
              </div>
              <div className="card stack-xs">
                <span className="ad-label">Open Safety Queue</span>
                <strong
                  className="font-display"
                  style={{ fontSize: 24, color: snap.metrics.openSafetyReports > 0 ? "var(--destructive)" : "var(--live)" }}
                >
                  {snap.metrics.openSafetyReports}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {snap.metrics.openAdReports} ad reports
                </span>
              </div>
              <div className="card stack-xs">
                <span className="ad-label">Local Sponsors</span>
                <strong className="font-display" style={{ fontSize: 24 }}>
                  {snap.metrics.activeSponsors}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {snap.metrics.advertiserLeadsCount} inbound leads
                </span>
              </div>
            </section>

            {/* Sub-tabs */}
            <div className="chip-row">
              {(
                [
                  ["safety", `Safety & Ad Queue (${snap.metrics.openSafetyReports + snap.metrics.openAdReports})`],
                  ["sponsors", `Sponsors (${snap.sponsors.length})`],
                  ["zones", "School-Zone Density"],
                  ["leads", `Sponsor Leads (${snap.advertiserLeads.length})`],
                  ["audit", `Audit Logs (${snap.auditLogs.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`toggle-pill ${tab === key ? "active" : ""}`}
                  onClick={() => setTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "safety" && (
              <section className="stack-sm">
                <h2 className="section-title">Safety Report Triage Queue (&lt;24h SLA)</h2>
                {snap.safetyReports.length === 0 ? (
                  <div className="card-subtle">No safety reports logged.</div>
                ) : (
                  snap.safetyReports.map((r) => {
                    const ageHrs = hoursSince(r.createdAt);
                    return (
                      <div key={r.id} className="card stack-sm">
                        <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
                          <div className="row" style={{ gap: 8 }}>
                            <ShieldAlert size={17} style={{ color: r.status === "open" ? "var(--destructive)" : "var(--live)" }} />
                            <strong>
                              Report #{r.id}: {r.targetName}
                            </strong>
                            <span className={`meta-chip ${r.status === "open" ? "danger" : "live"}`}>
                              {r.status.toUpperCase()}
                            </span>
                          </div>
                          <span className="meta-chip">
                            <Clock size={12} />
                            {ageHrs}h / 24h SLA
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: 12.5 }}>
                          Reported by {r.reporterName}
                        </div>
                        <p style={{ margin: 0, fontSize: 14 }}>{r.reason}</p>
                        {r.status === "open" && (
                          <div className="chip-row">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleResolveReport(r.id, "dismissed")}
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleResolveReport(r.id, "warned")}
                            >
                              Issue warning
                            </button>
                            <button
                              type="button"
                              className="btn btn-destructive-soft btn-sm"
                              onClick={() => handleResolveReport(r.id, "suspended")}
                            >
                              Suspend account
                            </button>
                            <button
                              type="button"
                              className="btn btn-destructive btn-sm"
                              onClick={() => handleResolveReport(r.id, "banned")}
                            >
                              Identity-ban
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                <h2 className="section-title" style={{ marginTop: 12 }}>
                  Ad Report Queue
                </h2>
                {snap.adReports.length === 0 ? (
                  <div className="card-subtle">Zero ad reports filed.</div>
                ) : (
                  snap.adReports.map((ar) => (
                    <div key={ar.id} className="card-subtle row-between">
                      <div>
                        <div className="row" style={{ gap: 6 }}>
                          <Flag size={14} />
                          <strong>{ar.sponsorName}</strong>
                        </div>
                        <span className="muted" style={{ fontSize: 12.5 }}>
                          Reported by {ar.reporterName}: {ar.reason}
                        </span>
                      </div>
                      <span className="meta-chip amber">{ar.status}</span>
                    </div>
                  ))
                )}
              </section>
            )}

            {tab === "sponsors" && (
              <section className="stack-md">
                <div className="card stack-sm">
                  <div className="row" style={{ gap: 8 }}>
                    <Plus size={17} />
                    <h2 className="section-title">Create Live ZIP Sponsor Campaign</h2>
                  </div>
                  <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                    Ohio OAC Rule 109:4-3-02(D) enforces a mandatory Offer Terms &amp; Exclusions field on every
                    campaign.
                  </p>
                  <div className="grid-2-responsive">
                    <label className="field">
                      <span className="field-label">Business name</span>
                      <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Columbus Creamery" />
                    </label>
                    <label className="field">
                      <span className="field-label">Category</span>
                      <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label">Family offer</span>
                    <input className="input" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="Free kids scoop with adult cone" />
                  </label>
                  <label className="field">
                    <span className="field-label">Mandatory Terms &amp; Exclusions (Ohio OAC 109:4-3-02)</span>
                    <input
                      className="input"
                      value={termsExclusions}
                      onChange={(e) => setTermsExclusions(e.target.value)}
                      placeholder="Valid Mon–Thu 2–6 PM; limit 1 per family; excludes holidays."
                    />
                  </label>
                  <div className="grid-2-responsive">
                    <label className="field">
                      <span className="field-label">Target ZIPs (comma-separated or ALL_COLUMBUS)</span>
                      <input className="input" value={zipCodes} onChange={(e) => setZipCodes(e.target.value)} />
                      <div className="chip-row" style={{ marginTop: 4 }}>
                        <button
                          type="button"
                          className="toggle-pill"
                          style={{ minHeight: 28, fontSize: 11.5 }}
                          onClick={() => setZipCodes("ALL_COLUMBUS")}
                        >
                          All {COLUMBUS_METRO_ZIP_LIST.length} Columbus ZIPs
                        </button>
                        <button
                          type="button"
                          className="toggle-pill"
                          style={{ minHeight: 28, fontSize: 11.5 }}
                          onClick={() => setZipCodes("COLUMBUS_CORE")}
                        >
                          Columbus 432xx ({COLUMBUS_CITY_ZIP_LIST.length})
                        </button>
                      </div>
                    </label>
                    <label className="field">
                      <span className="field-label">Placement</span>
                      <select
                        className="select"
                        value={placement}
                        onChange={(e) => setPlacement(e.target.value as AdPlacement)}
                      >
                        {AD_PLACEMENTS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">2-letter logo mark</span>
                      <input className="input" maxLength={3} value={logo} onChange={(e) => setLogo(e.target.value.toUpperCase())} />
                    </label>
                    <label className="field">
                      <span className="field-label">CTA label</span>
                      <input className="input" value={cta} onChange={(e) => setCta(e.target.value)} />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label">Website URL</span>
                    <input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} />
                  </label>
                  <label className="row" style={{ fontSize: 13.5 }}>
                    <input type="checkbox" checked={isFounding} onChange={(e) => setIsFounding(e.target.checked)} />
                    <span>Mark as Founding Local Sponsor</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!name.trim() || !offer.trim() || !termsExclusions.trim() || savingSponsor}
                    onClick={async () => {
                      setSavingSponsor(true);
                      try {
                        const parsedZips = expandZipInput(zipCodes);
                        await api.createSponsorAdmin({
                          name: name.trim(),
                          category: category.trim(),
                          offer: offer.trim(),
                          termsExclusions: termsExclusions.trim(),
                          zipCodes: parsedZips,
                          placement,
                          cta: cta.trim() || "Get deal",
                          logo: logo.trim() || "SP",
                          hue: 24,
                          distance:
                            parsedZips.length > 3
                              ? "Columbus, OH"
                              : `In ${parsedZips[0] || "Columbus"}`,
                          website: website.trim(),
                          isFounding,
                        });
                        setName("");
                        setOffer("");
                        setTermsExclusions("");
                        onToast("Sponsor campaign published live for selected ZIPs.");
                        await load();
                        await onMutated();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : "Could not create sponsor", "error");
                      } finally {
                        setSavingSponsor(false);
                      }
                    }}
                  >
                    <Store size={16} />
                    {savingSponsor ? "Publishing…" : "Publish local sponsor"}
                  </button>
                </div>

                <div className="stack-sm">
                  {snap.sponsors.map((sp) => (
                    <div key={sp.id} className="card row-between" style={{ alignItems: "flex-start" }}>
                      <div className="stack-xs">
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          <strong>{sp.name}</strong>
                          <span className="meta-chip">{sp.placement}</span>
                          <span
                            className={`meta-chip ${
                              sp.isActive && !(sp.isSampleDemo && !snap.demoState.demoModeEnabled) ? "live" : ""
                            }`}
                          >
                            {!sp.isActive
                              ? "Paused"
                              : sp.isSampleDemo && !snap.demoState.demoModeEnabled
                              ? "Parked"
                              : "Active"}
                          </span>
                          {sp.isSampleDemo && <span className="meta-chip amber">Sample Demo</span>}
                        </div>
                        <div style={{ fontSize: 13.5 }}>{sp.offer}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          ZIPs: {formatZipCoverage(sp.zipCodes)} · {sp.impressions} imp · {sp.taps} taps · {sp.saves} saves
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          await api.toggleSponsorAdmin(sp.id);
                          await load();
                          await onMutated();
                        }}
                      >
                        {sp.isActive ? "Pause" : "Resume"}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === "zones" && (
              <section className="stack-sm">
                <h2 className="section-title">School-Zone Density Tracker (Target: 40 Verified Families / Zone)</h2>
                {snap.schoolZones.map((z) => {
                  const pct = Math.min(100, Math.round((z.verifiedLvl3 / 40) * 100));
                  return (
                    <div key={z.zone} className="card stack-xs">
                      <div className="row-between">
                        <strong className="font-display" style={{ fontSize: 16 }}>
                          {z.zone}
                        </strong>
                        <span className="meta-chip live">
                          <ShieldCheck size={13} />
                          {z.verifiedLvl3} / 40 verified ({z.totalFamilies} total)
                        </span>
                      </div>
                      <div
                        style={{
                          height: 10,
                          borderRadius: 999,
                          background: "var(--secondary)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: "100%",
                            background: "var(--live)",
                            borderRadius: 999,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {tab === "leads" && (
              <section className="stack-sm">
                <h2 className="section-title">Inbound Local Sponsor Leads</h2>
                {snap.advertiserLeads.length === 0 ? (
                  <div className="card-subtle">No advertiser inquiries yet. Submit one from /advertise to test.</div>
                ) : (
                  snap.advertiserLeads.map((l) => (
                    <div key={l.id} className="card stack-xs">
                      <div className="row-between">
                        <strong>{l.business}</strong>
                        <span className="meta-chip amber">{l.placement}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 13 }}>
                        ZIPs: {l.zips} · {l.email}
                      </div>
                      {l.notes && <div style={{ fontSize: 13 }}>{l.notes}</div>}
                    </div>
                  ))
                )}
              </section>
            )}

            {tab === "audit" && (
              <section className="stack-sm">
                <h2 className="section-title">Immutable Audit Trail</h2>
                {snap.auditLogs.map((log) => (
                  <div key={log.id} className="card-subtle row-between" style={{ padding: "10px 12px" }}>
                    <div className="stack-xs">
                      <div className="row" style={{ gap: 6 }}>
                        <CheckCircle2 size={14} style={{ color: "var(--live)" }} />
                        <strong style={{ fontSize: 13 }}>{log.action}</strong>
                        <span className="muted" style={{ fontSize: 12 }}>
                          by {log.actorId}
                        </span>
                      </div>
                      <span className="muted" style={{ fontSize: 11.5, fontFamily: "monospace" }}>
                        {log.targetType}:{log.targetId} · {JSON.stringify(log.metadata)}
                      </span>
                    </div>
                    <span className="muted" style={{ fontSize: 11.5, flexShrink: 0 }}>
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </div>

      <Sheet
        open={purgeConfirmOpen}
        onClose={() => setPurgeConfirmOpen(false)}
        title="Purge all sample demo data?"
        subtitle="Permanently removes demo families, demo circles, demo posts/plans/reports, and sample demo sponsors."
      >
        <div className="stack-md">
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            This prepares Porchlight for live Columbus, OH families: every real parent signup, real circle, real local
            sponsor, and inbound advertiser lead stays untouched, and an immutable <code>DEMO_DATA_PURGED</code> entry
            is written to <code>audit_logs</code>.
          </p>
          <div className="grid-2">
            <button type="button" className="btn btn-outline" onClick={() => setPurgeConfirmOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-destructive"
              disabled={demoBusy}
              onClick={async () => {
                setDemoBusy(true);
                try {
                  const res = await api.purgeDemoData();
                  setPurgeConfirmOpen(false);
                  onToast(
                    `Purged ${res.purgedHouseholds} demo families, ${res.purgedCircles} demo circles & ${res.purgedSponsors} sample ads. Launch ready!`
                  );
                  await load();
                  await onMutated();
                } catch (err) {
                  onToast(err instanceof Error ? err.message : "Purge failed", "error");
                } finally {
                  setDemoBusy(false);
                }
              }}
            >
              {demoBusy ? "Purging…" : "Yes, purge demo data"}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
