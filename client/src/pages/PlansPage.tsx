import React from "react";
import { CalendarPlus, Check, Clock, Lock, MapPin, ShieldCheck, UserCheck } from "lucide-react";
import { generatePlanIcs } from "@shared/engine";
import type { PlanView, SponsorView } from "@shared/schema";
import { clock, dayGroupLabel, downloadTextFile, formatKidNames } from "@/lib/format";
import { EmptyCard, HouseAvatar, TrustPill } from "@/components/Primitives";
import { SponsorCard } from "@/components/Ads";

function PlanCard({
  plan,
  onAccept,
  onDecline,
  onCancel,
  onMarkHappened,
  onPromptVerify,
}: {
  plan: PlanView;
  onAccept: (plan: PlanView) => void;
  onDecline: (plan: PlanView) => void;
  onCancel: (plan: PlanView) => void;
  onMarkHappened: (plan: PlanView, happened: boolean) => void;
  onPromptVerify: () => void;
}) {
  const otherName = plan.direction === "incoming" ? plan.fromHouseholdName : plan.toHouseholdName;
  const otherHue = plan.direction === "incoming" ? plan.fromHue : plan.toHue;
  const otherLevel = plan.direction === "incoming" ? plan.fromVerificationLevel : plan.toVerificationLevel;

  const isHistorical = plan.status === "declined" || plan.status === "cancelled";

  return (
    <article className="card stack-sm" style={{ opacity: isHistorical ? 0.7 : 1 }}>
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div className="row" style={{ minWidth: 0 }}>
          <HouseAvatar name={otherName} hue={otherHue} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15 }}>{otherName}</strong>
              <TrustPill level={otherLevel} compact />
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              {formatKidNames(plan.requesterKids)} + {formatKidNames(plan.hostKids)}
            </div>
          </div>
        </div>
        {plan.status === "accepted" && (
          <span className="meta-chip live">
            <Check size={13} />
            Confirmed
          </span>
        )}
        {plan.status === "pending" && <span className="meta-chip amber">Pending</span>}
        {plan.status === "declined" && <span className="meta-chip">Declined</span>}
        {plan.status === "cancelled" && <span className="meta-chip">Cancelled</span>}
      </div>

      <div className="stack-xs" style={{ fontSize: 13.5 }}>
        <div className="row" style={{ gap: 7 }}>
          <Clock size={14} className="muted" />
          <span>
            {dayGroupLabel(plan.startsAt)} · {clock(plan.startsAt)}–{clock(plan.endsAt)}
          </span>
        </div>
        <div className="row" style={{ gap: 7 }}>
          <MapPin size={14} className="muted" />
          <span>
            {plan.location}
            {plan.status === "accepted" && plan.hostAddress ? " · address shared" : ""}
          </span>
        </div>
        <div className="row" style={{ gap: 7 }}>
          <UserCheck size={14} className="muted" />
          <span>{plan.supervisor}</span>
        </div>
      </div>

      {/* INV-03 Unlocked Address Vault */}
      {plan.status === "accepted" && plan.hostAddress && (
        <div className="card-subtle row-between" style={{ background: "var(--live-soft)", borderColor: "transparent" }}>
          <div className="stack-xs">
            <span className="ad-label" style={{ color: "var(--live)" }}>
              Unlocked home address (both Level 3 verified)
            </span>
            <strong style={{ fontSize: 14, color: "var(--foreground)" }}>{plan.hostAddress}</strong>
          </div>
          <ShieldCheck size={18} style={{ color: "var(--live)", flexShrink: 0 }} />
        </div>
      )}

      {plan.status === "accepted" && !plan.hostAddress && plan.addressLockReason && (
        <div className="card-subtle stack-xs">
          <div className="row" style={{ fontSize: 12.5, color: "var(--muted-foreground)" }}>
            <Lock size={14} />
            <span>{plan.addressLockReason}</span>
          </div>
          {plan.addressLockReason.includes("Level 3") && (
            <button type="button" className="btn btn-outline btn-sm" onClick={onPromptVerify}>
              Complete Level 3 ID check
            </button>
          )}
        </div>
      )}

      {plan.message && (
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          “{plan.message}”
        </p>
      )}

      {/* Incoming Pending CTAs */}
      {plan.status === "pending" && plan.direction === "incoming" && (
        <div className="grid-2" style={{ paddingTop: 4 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => onDecline(plan)}>
            Not this time
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onAccept(plan)}>
            Accept
          </button>
        </div>
      )}

      {/* Outgoing Pending CTA */}
      {plan.status === "pending" && plan.direction === "outgoing" && (
        <button type="button" className="btn btn-outline btn-sm btn-full" onClick={() => onCancel(plan)}>
          Withdraw request
        </button>
      )}

      {/* Confirmed Plan CTAs: Calendar Export (.ics), North-Star Pulse, Cancel */}
      {plan.status === "accepted" && (
        <div className="stack-xs" style={{ paddingTop: 4 }}>
          <div className="grid-2">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                const ics = generatePlanIcs(plan);
                downloadTextFile(`porchlight-playdate-${plan.id}.ics`, ics, "text/calendar;charset=utf-8");
              }}
            >
              <CalendarPlus size={15} />
              Add to calendar
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onCancel(plan)}>
              Cancel plan
            </button>
          </div>

          <div className="card-subtle row-between" style={{ padding: "8px 12px" }}>
            <span style={{ fontSize: 12.5, fontWeight: 500 }}>
              {plan.happenedConfirmed === true
                ? "Counted! Glad the kids got to play."
                : plan.happenedConfirmed === false
                ? "Marked as didn't happen."
                : "Did this playdate happen?"}
            </span>
            {plan.happenedConfirmed === null && (
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                  onClick={() => onMarkHappened(plan, true)}
                >
                  Yes
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ minHeight: 30, padding: "0 10px", fontSize: 12 }}
                  onClick={() => onMarkHappened(plan, false)}
                >
                  No
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export function PlansPage({
  plans,
  plansSponsor,
  onAccept,
  onDecline,
  onCancel,
  onMarkHappened,
  onPromptVerify,
  onOpenOffer,
  onOpenWhy,
}: {
  plans: PlanView[];
  plansSponsor: SponsorView | null;
  onAccept: (plan: PlanView) => void;
  onDecline: (plan: PlanView) => void;
  onCancel: (plan: PlanView) => void;
  onMarkHappened: (plan: PlanView, happened: boolean) => void;
  onPromptVerify: () => void;
  onOpenOffer: (sp: SponsorView) => void;
  onOpenWhy: (sp: SponsorView) => void;
}) {
  const incomingPending = plans.filter((p) => p.status === "pending" && p.direction === "incoming");
  const confirmed = plans.filter((p) => p.status === "accepted");
  const outgoingPending = plans.filter((p) => p.status === "pending" && p.direction === "outgoing");
  const history = plans.filter((p) => p.status === "declined" || p.status === "cancelled");

  return (
    <div className="stack-md">
      <header className="stack-xs">
        <h1 className="font-display" style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>
          Plans
        </h1>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          Both parents confirm every playdate. Street addresses unlock only after a plan is accepted.
        </p>
      </header>

      {/* 1. Needs your answer */}
      <section className="stack-sm">
        <h2 className="section-title">Needs your answer</h2>
        {incomingPending.length === 0 ? (
          <EmptyCard
            title="You're all caught up"
            body="New requests from other families show up here."
          />
        ) : (
          incomingPending.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              onAccept={onAccept}
              onDecline={onDecline}
              onCancel={onCancel}
              onMarkHappened={onMarkHappened}
              onPromptVerify={onPromptVerify}
            />
          ))
        )}
      </section>

      {/* 2. Confirmed */}
      <section className="stack-sm">
        <h2 className="section-title">Confirmed</h2>
        {confirmed.length === 0 ? (
          <EmptyCard
            title="No confirmed plans yet"
            body="Accepted requests land here with time, place, and who's supervising."
          />
        ) : (
          <>
            {confirmed.map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                onAccept={onAccept}
                onDecline={onDecline}
                onCancel={onCancel}
                onMarkHappened={onMarkHappened}
                onPromptVerify={onPromptVerify}
              />
            ))}
            {/* Confirmed Plan SponsorCard deal (§4.5) */}
            {plansSponsor && (
              <SponsorCard
                sponsor={plansSponsor}
                contextLabel="Playdate deal"
                onOpenOffer={onOpenOffer}
                onOpenWhy={onOpenWhy}
              />
            )}
          </>
        )}
      </section>

      {/* 3. Waiting on others */}
      <section className="stack-sm">
        <h2 className="section-title">Waiting on others</h2>
        {outgoingPending.length === 0 ? (
          <EmptyCard
            title="No requests out"
            body="When you ask to play, it waits here until they answer."
          />
        ) : (
          outgoingPending.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              onAccept={onAccept}
              onDecline={onDecline}
              onCancel={onCancel}
              onMarkHappened={onMarkHappened}
              onPromptVerify={onPromptVerify}
            />
          ))
        )}
      </section>

      {/* 4. Declined or cancelled (shown only when non-empty, §4.5) */}
      {history.length > 0 && (
        <section className="stack-sm">
          <h2 className="section-title">Declined or cancelled</h2>
          {history.map((p) => (
            <PlanCard
              key={p.id}
              plan={p}
              onAccept={onAccept}
              onDecline={onDecline}
              onCancel={onCancel}
              onMarkHappened={onMarkHappened}
              onPromptVerify={onPromptVerify}
            />
          ))}
        </section>
      )}
    </div>
  );
}
