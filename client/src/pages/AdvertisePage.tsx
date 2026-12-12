import React, { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import {
  AD_RULES,
  COLUMBUS_CITY_ZIP_LIST,
  COLUMBUS_METRO_ZIPS,
  COLUMBUS_METRO_ZIP_LIST,
  DEFAULT_AD_PRODUCTS,
  PROHIBITED_AD_CATEGORIES,
  SUPPORT_EMAIL,
  UMBRELLA_BRAND,
  type AdProduct,
  type ColumbusRegion,
} from "@shared/schema";
import { api } from "@/lib/api";
import { PorchlightWordmark } from "@/components/Primitives";

export function AdvertisePage({
  onBack,
  onToast,
}: {
  onBack: () => void;
  onToast: (msg: string, variant?: "default" | "error") => void;
}) {
  const [products, setProducts] = useState<AdProduct[]>(DEFAULT_AD_PRODUCTS);
  const [selectedPlacement, setSelectedPlacement] = useState<string>(DEFAULT_AD_PRODUCTS[0].id);
  const [business, setBusiness] = useState("");
  const [zips, setZips] = useState("ALL_COLUMBUS");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    api.getAdProducts().then((r) => {
      if (r.products?.length) setProducts(r.products);
    }).catch(() => {});
  }, []);

  const validZips =
    /^(ALL_COLUMBUS|ALL COLUMBUS|ALL COLUMBUS ZIPS|COLUMBUS_CORE|432XX)$/i.test(zips.trim()) ||
    /^\d{5}(\s*,\s*\d{5})*$/.test(zips.trim());
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit = business.trim().length >= 2 && validZips && validEmail && !submitting;

  const zipRegions: ColumbusRegion[] = [
    "Columbus City Proper (432xx)",
    "North & West Suburbs (430xx)",
    "South & East Suburbs (431xx)",
  ];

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

        <header className="stack-xs" style={{ paddingTop: 8 }}>
          <span className="ad-label">For local businesses · {UMBRELLA_BRAND}</span>
          <h1 className="font-display" style={{ margin: 0, fontSize: 32, fontWeight: 600, lineHeight: 1.15 }}>
            Reach local parents right when they&apos;re deciding what to do today.
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: 15.5, maxWidth: 640 }}>
            Porchlight is 100% free for every family forever because trusted neighborhood businesses sponsor the
            app—targeted strictly by ZIP code, with zero child tracking.
          </p>
        </header>

        {/* Honest Launch Market Facts (Ohio CSPA § 1345.02 — ZERO fabricated audience numbers!) */}
        <section className="grid-2-responsive">
          <div className="card stack-xs">
            <span className="ad-label">Greater Columbus Launch Coverage</span>
            <strong className="font-display" style={{ fontSize: 22 }}>
              Columbus, OH · All {COLUMBUS_METRO_ZIP_LIST.length} Metro ZIPs
            </strong>
            <span className="muted" style={{ fontSize: 13 }}>
              Live across all {COLUMBUS_CITY_ZIP_LIST.length} Columbus 432xx city ZIPs plus all 26 Franklin County
              &amp; suburban ZIPs (Dublin, Upper Arlington, Clintonville, German Village, Bexley, Grandview,
              Worthington, Westerville, Gahanna, New Albany, Hilliard, Powell, Grove City, Pickerington &amp; more).
            </span>
          </div>
          <div className="card stack-xs">
            <span className="ad-label">Targeting &amp; Transparency</span>
            <strong className="font-display" style={{ fontSize: 22 }}>
              100% ZIP-Only
            </strong>
            <span className="muted" style={{ fontSize: 13 }}>
              Zero child data ever shared. Every offer includes clear terms &amp; exclusions (Ohio OAC 109:4-3-02).
              Sponsor a single neighborhood ZIP, a cluster, or all {COLUMBUS_METRO_ZIP_LIST.length} Columbus ZIPs.
            </span>
          </div>
        </section>

        {/* Supported Columbus Metro ZIP Directory */}
        <section className="card-subtle">
          <details>
            <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 14 }}>
              View all {COLUMBUS_METRO_ZIP_LIST.length} supported Columbus, OH ZIP codes (432xx · 430xx · 431xx)
            </summary>
            <div className="stack-sm" style={{ marginTop: 12 }}>
              {zipRegions.map((region) => {
                const items = COLUMBUS_METRO_ZIPS.filter((z) => z.region === region);
                return (
                  <div key={region} className="stack-xs">
                    <span className="ad-label">
                      {region} · {items.length} ZIPs
                    </span>
                    <div className="chip-row">
                      {items.map((entry) => (
                        <span key={entry.zip} className="meta-chip">
                          <strong>{entry.zip}</strong> · {entry.area}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </section>

        {/* Founding Sponsor Callout */}
        <section
          className="card stack-xs"
          style={{ background: "var(--glow-soft)", borderColor: "hsla(42, 90%, 50%, 0.45)" }}
        >
          <div className="row" style={{ gap: 8, alignItems: "flex-start", color: "var(--glow-ink)" }}>
            <Sparkles size={18} style={{ flexShrink: 0, marginTop: 3 }} />
            <strong className="font-display" style={{ fontSize: 17 }}>
              Columbus Founding Sponsor Window (Max 8 per ZIP · 1 per category)
            </strong>
          </div>
          <p style={{ margin: 0, fontSize: 14, color: "var(--foreground)" }}>
            Lock in <strong>$149/mo</strong> for 12 months with category exclusivity (1 ice cream shop, 1 family pizza
            spot, 1 indoor play park, 1 swim school, etc.)—including Banner, Offer Card, and Local Picks placements.
            Paid billing starts only after your ZIP reaches our active-family launch threshold.
          </p>
        </section>

        {/* Database-Driven Placement Radio Cards (§2.2 & §4.5) */}
        <section className="stack-sm">
          <h2 className="section-title">Choose a local placement</h2>
          <div className="stack-sm">
            {products.map((prod) => {
              const selected = selectedPlacement === prod.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedPlacement(prod.id)}
                  className="card"
                  style={{
                    textAlign: "left",
                    borderColor: selected ? "var(--primary)" : "var(--card-border)",
                    boxShadow: selected ? "0 0 0 2px var(--primary-soft)" : undefined,
                  }}
                >
                  <div className="row-between" style={{ alignItems: "flex-start" }}>
                    <div className="stack-xs">
                      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                        <strong className="font-display" style={{ fontSize: 17 }}>
                          {prod.name}
                        </strong>
                        {prod.badge && <span className="meta-chip amber">{prod.badge}</span>}
                      </div>
                      <span className="muted" style={{ fontSize: 12.5 }}>
                        {prod.billingNote}
                      </span>
                    </div>
                    <strong className="font-display" style={{ fontSize: 19, color: "var(--primary)" }}>
                      {prod.priceLabel}
                    </strong>
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: 13.5, color: "var(--foreground)" }}>{prod.description}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Ad Rules Box */}
        <section className="card-subtle stack-xs">
          <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
            <ShieldCheck size={18} style={{ color: "var(--live)", flexShrink: 0, marginTop: 2 }} />
            <strong className="font-display" style={{ fontSize: 15 }}>
              Porchlight Ad Rules &amp; Family Standards
            </strong>
          </div>
          <p style={{ margin: 0, fontSize: 13.5 }}>{AD_RULES}</p>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
            <strong>Never accepted:</strong> {PROHIBITED_AD_CATEGORIES.join(" · ")}.
          </p>
        </section>

        {/* Lead Form */}
        <section className="card stack-md">
          <div className="stack-xs">
            <h2 className="section-title">Reserve a ZIP spot</h2>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
              No payment today. We&apos;ll reply from <strong>{SUPPORT_EMAIL}</strong> to confirm category availability
              and review your family offer &amp; terms.
            </p>
          </div>

          {submitted ? (
            <div className="card-subtle stack-xs" style={{ background: "var(--live-soft)" }}>
              <div className="row" style={{ gap: 8, color: "var(--live)" }}>
                <CheckCircle2 size={20} />
                <strong className="font-display" style={{ fontSize: 17 }}>
                  Inquiry received
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: 14 }}>
                Thank you! We saved your inquiry for <strong>{business}</strong> in ZIP <strong>{zips}</strong> and
                will reach out shortly.
              </p>
              <div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setSubmitted(false);
                    setBusiness("");
                    setEmail("");
                    setNotes("");
                  }}
                >
                  Submit another business
                </button>
              </div>
            </div>
          ) : (
            <div className="stack-sm">
              <label className="field">
                <span className="field-label">Business name (2–80 chars)</span>
                <input
                  className="input"
                  maxLength={80}
                  placeholder="e.g. Short North Scoops & Bakery"
                  value={business}
                  onChange={(e) => setBusiness(e.target.value)}
                />
              </label>

              <div className="stack-xs">
                <span className="field-label">Quick Columbus ZIP presets</span>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`toggle-pill ${zips === "ALL_COLUMBUS" ? "active" : ""}`}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setZips("ALL_COLUMBUS")}
                  >
                    All {COLUMBUS_METRO_ZIP_LIST.length} Columbus ZIPs
                  </button>
                  <button
                    type="button"
                    className={`toggle-pill ${zips === "COLUMBUS_CORE" ? "active" : ""}`}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setZips("COLUMBUS_CORE")}
                  >
                    Columbus Core (432xx)
                  </button>
                  <button
                    type="button"
                    className={`toggle-pill ${zips === "43220, 43221, 43212, 43017, 43016, 43065" ? "active" : ""}`}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setZips("43220, 43221, 43212, 43017, 43016, 43065")}
                  >
                    NW / UA / Grandview / Dublin
                  </button>
                  <button
                    type="button"
                    className={`toggle-pill ${zips === "43081, 43082, 43054, 43230, 43209" ? "active" : ""}`}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setZips("43081, 43082, 43054, 43230, 43209")}
                  >
                    NE / Westerville / New Albany / Gahanna
                  </button>
                  <button
                    type="button"
                    className={`toggle-pill ${zips === "43026, 43123, 43147, 43110" ? "active" : ""}`}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setZips("43026, 43123, 43147, 43110")}
                  >
                    Hilliard / Grove City / Pickerington
                  </button>
                </div>
              </div>

              <div className="grid-2-responsive">
                <label className="field">
                  <span className="field-label">Target 5-digit ZIP code(s) or ALL_COLUMBUS</span>
                  <input
                    className="input"
                    placeholder="43214, 43221, 43017 or ALL_COLUMBUS"
                    value={zips}
                    onChange={(e) => setZips(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Work email</span>
                  <input
                    className="input"
                    type="email"
                    placeholder="owner@yourshop.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field-label">Optional family offer idea &amp; exclusions</span>
                <textarea
                  className="textarea"
                  maxLength={300}
                  placeholder="e.g. Free kids scoop with adult cone Mon–Thu (excludes holidays)…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>

              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={!canSubmit}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await api.submitAdvertiseLead({
                      business: business.trim(),
                      zips: zips.trim(),
                      email: email.trim(),
                      placement: selectedPlacement,
                      notes: notes.trim() || undefined,
                    });
                    setSubmitted(true);
                    onToast("Sponsor inquiry saved! We'll be in touch soon.");
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : "Could not submit inquiry", "error");
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                {submitting ? "Submitting…" : "Request local sponsor spot"}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
