import React, { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock, Flag, Plus, ShieldAlert, ShieldCheck, Store } from "lucide-react";
import { AD_PLACEMENTS, type AdPlacement } from "@shared/schema";
import { api } from "@/lib/api";
import { hoursSince } from "@/lib/format";
import { PorchlightWordmark } from "@/components/Primitives";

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
  const [zipCodes, setZipCodes] = useState("43017, 43016");
  const [placement, setPlacement] = useState<AdPlacement>("banner");
  const [cta, setCta] = useState("Get deal");
  const [logo, setLogo] = useState("PL");
  const [website, setWebsite] = useState("https://projectporchlight.app/advertise");
  const [isFounding, setIsFounding] = useState(true);
  const [savingSponsor, setSavingSponsor] = useState(false);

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
            {/* Live KPI Strip */}
            <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
              <div className="card stack-xs">
                <span className="ad-label">Verified Lvl 3</span>
                <strong className="font-display" style={{ fontSize: 24 }}>
                  {snap.metrics.verifiedLvl3Households} / {snap.metrics.totalHouseholds}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {snap.metrics.nonDemoHouseholds} real signups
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
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">Business name</span>
                      <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Dublin Creamery" />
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
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">Target ZIPs (comma-separated)</span>
                      <input className="input" value={zipCodes} onChange={(e) => setZipCodes(e.target.value)} />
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
                        const parsedZips = zipCodes
                          .split(",")
                          .map((z) => z.trim())
                          .filter((z) => /^\d{5}$/.test(z));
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
                          distance: `In ${parsedZips[0] || "43017"}`,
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
                          <span className={`meta-chip ${sp.isActive ? "live" : ""}`}>
                            {sp.isActive ? "Active" : "Paused"}
                          </span>
                          {sp.isSampleDemo && <span className="meta-chip amber">Sample Demo</span>}
                        </div>
                        <div style={{ fontSize: 13.5 }}>{sp.offer}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          ZIPs: {sp.zipCodes.join(", ")} · {sp.impressions} imp · {sp.taps} taps · {sp.saves} saves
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
    </div>
  );
}
