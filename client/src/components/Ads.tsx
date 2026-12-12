import React, { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, ExternalLink, Flag, ShieldCheck, Megaphone } from "lucide-react";
import { AD_RULES, PROHIBITED_AD_CATEGORIES, type SponsorView } from "@shared/schema";
import { Sheet } from "./Primitives";

export function AdMark({ logo, hue }: { logo: string; hue: number }) {
  return (
    <span
      className="ad-mark"
      aria-hidden="true"
      style={{ background: `hsl(${hue} 42% 42%)` }}
    >
      {logo}
    </span>
  );
}

export function AdBanner({
  sponsors,
  paused,
  onOpenOffer,
  onOpenWhy,
  onOpenAdvertise,
}: {
  sponsors: SponsorView[];
  paused: boolean;
  onOpenOffer: (sp: SponsorView) => void;
  onOpenWhy: (sp: SponsorView) => void;
  onOpenAdvertise: () => void;
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (sponsors.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setIdx((prev) => (prev + 1) % sponsors.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [sponsors.length, paused]);

  useEffect(() => {
    if (idx >= sponsors.length) setIdx(0);
  }, [sponsors.length, idx]);

  // Non-personalized local sponsor backfill when no direct ZIP sponsor is active
  if (sponsors.length === 0) {
    return (
      <div className="ad-banner">
        <span className="ad-mark" style={{ background: "hsl(222 20% 36%)" }}>
          AD
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="ad-label">Ad · Columbus Local Sponsor</div>
          <div style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.25 }}>
            Reach Columbus parents
          </div>
          <div className="truncate-2 muted" style={{ fontSize: 12 }}>
            ZIP-only · zero child data · Founding spots open
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm btn-pill"
          style={{ flexShrink: 0, whiteSpace: "nowrap" }}
          onClick={onOpenAdvertise}
        >
          Advertise
        </button>
      </div>
    );
  }

  const sp = sponsors[idx] || sponsors[0];

  return (
    <div className="ad-banner" aria-label="Local sponsor banner">
      <AdMark logo={sp.logo} hue={sp.hue} />
      <div key={sp.id} className="ad-fade" style={{ flex: 1, minWidth: 0 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="ad-label">Ad · Local sponsor</span>
          {sp.isSampleDemo && (
            <span className="ad-label" style={{ opacity: 0.8 }}>
              · Demo
            </span>
          )}
        </div>
        <div className="truncate-1" style={{ fontSize: 13.5, fontWeight: 600 }}>
          {sp.name}
        </div>
        <div className="truncate-2 muted" style={{ fontSize: 12 }}>
          {sp.offer}
        </div>
        <div className="row" style={{ gap: 10, marginTop: 2 }}>
          <button
            type="button"
            onClick={() => onOpenWhy(sp)}
            style={{
              background: "transparent",
              border: "none",
              padding: 0,
              fontSize: 11.5,
              color: "var(--muted-foreground)",
              textDecoration: "underline",
            }}
          >
            Why this ad?
          </button>
          {sponsors.length > 1 && (
            <span className="row" style={{ gap: 4 }} aria-hidden="true">
              {sponsors.map((s, i) => (
                <span
                  key={s.id}
                  style={{
                    width: i === idx ? 12 : 5,
                    height: 5,
                    borderRadius: 999,
                    background:
                      i === idx
                        ? "var(--primary)"
                        : "color-mix(in srgb, var(--muted-foreground) 45%, transparent)",
                    transition: "width 0.2s ease",
                  }}
                />
              ))}
            </span>
          )}
        </div>
      </div>
      <button
        type="button"
        className="btn btn-primary btn-sm btn-pill"
        style={{ flexShrink: 0, whiteSpace: "nowrap" }}
        onClick={() => onOpenOffer(sp)}
      >
        {sp.cta}
      </button>
    </div>
  );
}

export function SponsorCard({
  sponsor,
  contextLabel,
  onOpenOffer,
  onOpenWhy,
}: {
  sponsor: SponsorView;
  contextLabel?: string;
  onOpenOffer: (sp: SponsorView) => void;
  onOpenWhy: (sp: SponsorView) => void;
}) {
  return (
    <div className="card-subtle stack-sm">
      <div className="row-between">
        <span className="ad-label">
          Ad · Local sponsor{contextLabel ? ` · ${contextLabel}` : ""}
        </span>
        <button
          type="button"
          onClick={() => onOpenWhy(sponsor)}
          style={{
            background: "transparent",
            border: "none",
            padding: 0,
            fontSize: 12,
            color: "var(--muted-foreground)",
            textDecoration: "underline",
          }}
        >
          Why this ad?
        </button>
      </div>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <AdMark logo={sponsor.logo} hue={sponsor.hue} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{sponsor.name}</div>
          <div className="muted" style={{ fontSize: 12.5 }}>
            {sponsor.category} · {sponsor.distance}
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 500 }}>{sponsor.offer}</p>
        </div>
      </div>
      <div className="row-between">
        <span className="muted" style={{ fontSize: 12 }}>
          Matched by ZIP only · terms inside
        </span>
        <button
          type="button"
          className="btn btn-outline btn-sm btn-pill"
          onClick={() => onOpenOffer(sponsor)}
        >
          {sponsor.cta}
        </button>
      </div>
    </div>
  );
}

export function OfferSheet({
  sponsor,
  onClose,
  onToggleSave,
  onOpenWhy,
  onOpenAdvertise,
}: {
  sponsor: SponsorView | null;
  onClose: () => void;
  onToggleSave: (sp: SponsorView) => void;
  onOpenWhy: (sp: SponsorView) => void;
  onOpenAdvertise: () => void;
}) {
  if (!sponsor) return null;
  return (
    <Sheet open={Boolean(sponsor)} onClose={onClose} title={sponsor.name} subtitle={`${sponsor.category} · ${sponsor.distance}`}>
      <div className="stack-md">
        <div className="row">
          <AdMark logo={sponsor.logo} hue={sponsor.hue} />
          <div className="stack-xs">
            <span className="ad-label">Ad · Local sponsor</span>
            {sponsor.isFounding && (
              <span className="meta-chip amber" style={{ width: "fit-content" }}>
                Founding Local Sponsor
              </span>
            )}
          </div>
        </div>

        <div
          className="card-subtle stack-xs"
          style={{ background: "var(--glow-soft)", borderColor: "hsla(42, 90%, 50%, 0.4)" }}
        >
          <span className="ad-label" style={{ color: "var(--glow-ink)" }}>
            Porchlight offer
          </span>
          <strong style={{ fontSize: 16, color: "var(--foreground)" }}>{sponsor.offer}</strong>
        </div>

        {/* Mandatory under Ohio Admin. Code Rule 109:4-3-02(D) */}
        <div className="card-subtle stack-xs">
          <span className="ad-label">Offer terms &amp; exclusions (Ohio OAC 109:4-3-02)</span>
          <p style={{ margin: 0, fontSize: 13, color: "var(--muted-foreground)" }}>
            {sponsor.termsExclusions}
          </p>
        </div>

        <div className="grid-2">
          <button
            type="button"
            className={`btn ${sponsor.isSaved ? "btn-outline" : "btn-primary"}`}
            onClick={() => onToggleSave(sponsor)}
          >
            {sponsor.isSaved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
            {sponsor.isSaved ? "Saved" : "Save offer"}
          </button>
          <a
            href={sponsor.website}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline"
            style={{ textDecoration: "none" }}
          >
            Visit website
            <ExternalLink size={15} />
          </a>
        </div>

        <div className="row-between" style={{ paddingTop: 4 }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => onOpenWhy(sponsor)}
            style={{ textDecoration: "underline", fontSize: 13 }}
          >
            Why this ad?
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              onClose();
              onOpenAdvertise();
            }}
            style={{ textDecoration: "underline", fontSize: 13 }}
          >
            Advertise here
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function WhySheet({
  sponsor,
  onClose,
  onReportAd,
  onOpenAdvertise,
}: {
  sponsor: SponsorView | null;
  onClose: () => void;
  onReportAd: (sp: SponsorView) => void;
  onOpenAdvertise: () => void;
}) {
  if (!sponsor) return null;
  return (
    <Sheet
      open={Boolean(sponsor)}
      onClose={onClose}
      title="Why you're seeing this ad"
      subtitle="Porchlight is free for parents because local businesses advertise here."
    >
      <div className="stack-md">
        <div className="card-subtle stack-sm">
          <div className="row" style={{ alignItems: "flex-start" }}>
            <ShieldCheck size={18} style={{ color: "var(--live)", marginTop: 2, flexShrink: 0 }} />
            <div className="stack-xs">
              <strong style={{ fontSize: 14 }}>Shown to everyone in your area</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                The business picked your zip code. That&apos;s the only targeting.
              </span>
            </div>
          </div>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <ShieldCheck size={18} style={{ color: "var(--live)", marginTop: 2, flexShrink: 0 }} />
            <div className="stack-xs">
              <strong style={{ fontSize: 14 }}>Nothing about your kids is shared</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                No names, ages, interests or locations go to advertisers.
              </span>
            </div>
          </div>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <ShieldCheck size={18} style={{ color: "var(--live)", marginTop: 2, flexShrink: 0 }} />
            <div className="stack-xs">
              <strong style={{ fontSize: 14 }}>No tracking across apps</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                We don&apos;t follow you around the web or sell data.
              </span>
            </div>
          </div>
        </div>

        <div className="stack-xs">
          <span className="ad-label">Blocked categories (never allowed on Porchlight)</span>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
            {PROHIBITED_AD_CATEGORIES.join(" · ")}
          </p>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
          {AD_RULES}
        </p>

        <div className="stack-sm">
          <button
            type="button"
            className="btn btn-destructive-soft btn-full"
            onClick={() => onReportAd(sponsor)}
          >
            <Flag size={16} />
            Report this ad ({sponsor.name})
          </button>
          <button
            type="button"
            className="btn btn-outline btn-full"
            onClick={() => {
              onClose();
              onOpenAdvertise();
            }}
          >
            <Megaphone size={16} />
            Advertise here
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export function FreeForEveryFamily({ onOpenAdvertise }: { onOpenAdvertise: () => void }) {
  return (
    <div className="card stack-sm">
      <div className="stack-xs">
        <h3 className="section-title">Free for every family</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          Porchlight never charges parents. Local businesses pay for it by advertising in the app.
        </p>
      </div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, display: "flex", flexDirection: "column", gap: 6 }}>
        <li>Every feature included: porch light, requests, circles, privacy controls</li>
        <li>No subscriptions, no trials, no card on file</li>
        <li>Ads are labeled and target your area, never your kids</li>
      </ul>
      <div>
        <button type="button" className="btn btn-outline btn-sm" onClick={onOpenAdvertise}>
          Advertise your business
        </button>
      </div>
    </div>
  );
}
