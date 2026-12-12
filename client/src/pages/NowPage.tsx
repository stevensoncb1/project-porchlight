import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Clock,
  MapPin,
  MoreHorizontal,
  Flag,
  Ban,
  MessageCircleQuestion,
  CalendarPlus,
  SlidersHorizontal,
} from "lucide-react";
import { WHERE_MODE_LABELS, type CircleView, type FeedItem, type KidView, type SponsorView } from "@shared/schema";
import { clock, dayGroupLabel, formatKidNames, greetingForNow, remainingLabel } from "@/lib/format";
import { EmptyCard, HouseAvatar, TrustPill } from "@/components/Primitives";
import { SponsorCard } from "@/components/Ads";

function FeedCard({
  item,
  nowMs,
  onEndMine,
  onRespond,
  onReport,
  onBlock,
}: {
  item: FeedItem;
  nowMs: number;
  onEndMine: (id: number) => void;
  onRespond: (item: FeedItem) => void;
  onReport: (item: FeedItem) => void;
  onBlock: (item: FeedItem) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const isLive =
    item.kind === "free" &&
    new Date(item.startsAt).getTime() <= nowMs &&
    new Date(item.endsAt).getTime() > nowMs;

  const locationLabel =
    item.whereMode === "meetup" && item.place
      ? `Meet up · ${item.place}`
      : WHERE_MODE_LABELS[item.whereMode];

  const renderPrimaryAction = () => {
    if (item.isMine) {
      return (
        <button
          type="button"
          className="btn btn-outline btn-sm btn-full"
          onClick={() => onEndMine(item.id)}
        >
          {isLive ? "Turn off now" : "Remove this window"}
        </button>
      );
    }
    if (item.myPlanStatus === "accepted") {
      return (
        <button type="button" className="btn btn-outline btn-sm btn-full" disabled>
          It&apos;s a plan
        </button>
      );
    }
    if (item.myPlanStatus === "pending") {
      return (
        <button type="button" className="btn btn-outline btn-sm btn-full" disabled>
          Request sent · waiting
        </button>
      );
    }

    let label = "Ask to come play";
    if (item.kind === "ask") label = "We're in";
    else if (item.whereMode === "meetup") label = "We'll join you";
    else if (item.whereMode === "travel") label = "Invite them over";

    return (
      <button type="button" className="btn btn-primary btn-sm btn-full" onClick={() => onRespond(item)}>
        {label}
      </button>
    );
  };

  return (
    <article className="card stack-sm">
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div className="row" style={{ alignItems: "center", minWidth: 0 }}>
          <HouseAvatar name={item.householdName} hue={item.hue} size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15 }}>{item.householdName}</strong>
              {item.isMine && <span className="meta-chip amber">Yours</span>}
              {!item.isMine && <TrustPill level={item.verificationLevel} compact />}
            </div>
            {item.kids.length > 0 && (
              <div className="font-display" style={{ fontSize: 13.5, fontWeight: 600, marginTop: 2 }}>
                {item.kids.map((k) => `${k.firstName} ${k.age}`).join(" · ")}
              </div>
            )}
          </div>
        </div>

        {!item.isMine && (
          <div className="menu-wrap">
            <button
              type="button"
              className="icon-btn"
              aria-label={`More actions for ${item.householdName}`}
              style={{ minWidth: 34, minHeight: 34 }}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <MoreHorizontal size={17} />
            </button>
            {menuOpen && (
              <div className="menu-pop" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport(item);
                  }}
                >
                  <Flag size={15} />
                  Report a concern
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onBlock(item);
                  }}
                >
                  <Ban size={15} />
                  Block this family
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {item.note && (
        <p
          style={{
            margin: 0,
            fontSize: 14.5,
            fontStyle: item.kind === "ask" ? "italic" : "normal",
            color: "var(--foreground)",
          }}
        >
          {item.kind === "ask" ? `“${item.note}”` : item.note}
        </p>
      )}

      {/* Time & location chips */}
      <div className="chip-row">
        {isLive ? (
          <span className="meta-chip live">
            <span className="live-dot" aria-hidden="true" />
            Until {clock(item.endsAt)} · {remainingLabel(item.endsAt, nowMs)}
          </span>
        ) : (
          <span className="meta-chip">
            <Clock size={13} />
            {clock(item.startsAt)}–{clock(item.endsAt)}
          </span>
        )}
        <span className="meta-chip">
          <MapPin size={13} />
          {locationLabel}
        </span>
      </div>

      {item.activities.length > 0 && (
        <div className="chip-row">
          {item.activities.map((a) => (
            <span key={a} className="meta-chip" style={{ background: "var(--background)", border: "1px solid var(--border)" }}>
              {a}
            </span>
          ))}
        </div>
      )}

      <div className="muted" style={{ fontSize: 12.5 }}>
        {item.kind === "free" && (
          <>
            Room for {item.spots} more · {item.siblingsWelcome ? "siblings welcome" : "no siblings"} ·{" "}
            {item.dropoffOk ? "drop-off OK" : "parent stays"} ·{" "}
          </>
        )}
        {item.circleNames.join(", ")}
      </div>

      {renderPrimaryAction()}
    </article>
  );
}

export function NowPage({
  parentFirstName,
  kids,
  circles,
  feed,
  incomingPendingCount,
  feedSponsor,
  nowMs,
  onQuickLightOn,
  onEndAvailability,
  onOpenPostSheet,
  onGoToPlans,
  onRespond,
  onReport,
  onBlock,
  onOpenOffer,
  onOpenWhy,
}: {
  parentFirstName: string;
  kids: KidView[];
  circles: CircleView[];
  feed: FeedItem[];
  incomingPendingCount: number;
  feedSponsor: SponsorView | null;
  nowMs: number;
  onQuickLightOn: (kidIds: number[], durationHours: 1 | 2 | 3) => Promise<void>;
  onEndAvailability: (id: number) => Promise<void>;
  onOpenPostSheet: (mode: "free" | "ask", when: "now" | "later") => void;
  onGoToPlans: () => void;
  onRespond: (item: FeedItem) => void;
  onReport: (item: FeedItem) => void;
  onBlock: (item: FeedItem) => void;
  onOpenOffer: (sp: SponsorView) => void;
  onOpenWhy: (sp: SponsorView) => void;
}) {
  const [selectedKidIds, setSelectedKidIds] = useState<number[]>(kids.map((k) => k.id));
  const [duration, setDuration] = useState<1 | 2 | 3>(2);
  const [postingQuick, setPostingQuick] = useState(false);

  // Sync default selected kids when switching families
  React.useEffect(() => {
    setSelectedKidIds(kids.map((k) => k.id));
  }, [kids]);

  const liveNow = useMemo(
    () =>
      feed.filter(
        (i) =>
          i.kind === "free" &&
          new Date(i.startsAt).getTime() <= nowMs &&
          new Date(i.endsAt).getTime() > nowMs
      ),
    [feed, nowMs]
  );

  const myLiveLight = useMemo(() => liveNow.find((i) => i.isMine) || null, [liveNow]);
  const othersLiveNow = useMemo(() => liveNow.filter((i) => !i.isMine), [liveNow]);

  const asks = useMemo(() => feed.filter((i) => i.kind === "ask"), [feed]);

  const comingUp = useMemo(
    () =>
      feed.filter(
        (i) => i.kind === "free" && new Date(i.startsAt).getTime() > nowMs
      ),
    [feed, nowMs]
  );

  const comingUpGrouped = useMemo(() => {
    const groups: Array<{ day: string; items: FeedItem[] }> = [];
    for (const item of comingUp) {
      const label = dayGroupLabel(item.startsAt, nowMs);
      let g = groups.find((x) => x.day === label);
      if (!g) {
        g = { day: label, items: [] };
        groups.push(g);
      }
      g.items.push(item);
    }
    return groups;
  }, [comingUp, nowMs]);

  const liveFriendKidsCount = othersLiveNow.reduce((acc, item) => acc + item.kids.length, 0);

  const toggleKid = (id: number) => {
    setSelectedKidIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="stack-md">
      {/* Dynamic time-aware header (§4.3 & §6.1) */}
      <header className="stack-xs">
        <span className="muted" style={{ fontSize: 13.5, fontWeight: 500 }}>
          {greetingForNow(new Date(nowMs))}, {parentFirstName}
        </span>
        <h1 className="font-display" style={{ margin: 0, fontSize: 25, fontWeight: 600, lineHeight: 1.2 }}>
          {liveFriendKidsCount > 0
            ? `${liveFriendKidsCount} ${liveFriendKidsCount === 1 ? "friend" : "friends"} can play right now`
            : "Quiet on the street right now"}
        </h1>
      </header>

      {/* One-Tap Porch Light Hero Card (§4.3) */}
      {myLiveLight ? (
        <section className="porch-hero is-on stack-sm" aria-label="Your porch light is on">
          <div className="porch-status-row">
            <span className="lit-dot porch-glow" aria-hidden="true" />
            <span>Your porch light is on</span>
          </div>
          <div className="font-display" style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.25 }}>
            {formatKidNames(myLiveLight.kids)} can play until {clock(myLiveLight.endsAt)}
          </div>
          <div className="muted" style={{ fontSize: 13 }}>
            Visible to {myLiveLight.circleNames.join(", ")} · {remainingLabel(myLiveLight.endsAt, nowMs)}
          </div>
          <div style={{ paddingTop: 4 }}>
            <button
              type="button"
              className="btn btn-dark-off btn-full"
              onClick={() => onEndAvailability(myLiveLight.id)}
            >
              Turn it off
            </button>
          </div>
        </section>
      ) : (
        <section className="porch-hero stack-sm" aria-label="Turn porch light on">
          <div className="porch-status-row muted">
            <span className="hollow-dot" aria-hidden="true" />
            <span>Porch light is off</span>
          </div>
          <div className="font-display" style={{ fontSize: 20, fontWeight: 600 }}>
            Who&apos;s free to play?
          </div>

          {kids.length > 0 ? (
            <div className="chip-row">
              {kids.map((k) => {
                const active = selectedKidIds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    className={`toggle-pill ${active ? "active" : ""}`}
                    onClick={() => toggleKid(k.id)}
                  >
                    {k.firstName} · {k.age}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Add a child on the Family tab to turn your porch light on.
            </p>
          )}

          <div className="chip-row">
            {([1, 2, 3] as const).map((h) => (
              <button
                key={h}
                type="button"
                className={`toggle-pill ${duration === h ? "secondary-active" : ""}`}
                onClick={() => setDuration(h)}
              >
                {h}h
              </button>
            ))}
          </div>

          <div className="porch-cta-row">
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={selectedKidIds.length === 0 || circles.length === 0 || postingQuick}
              onClick={async () => {
                setPostingQuick(true);
                try {
                  await onQuickLightOn(selectedKidIds, duration);
                } finally {
                  setPostingQuick(false);
                }
              }}
            >
              {postingQuick ? "Turning on…" : "Turn porch light on"}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ flexShrink: 0 }}
              onClick={() => onOpenPostSheet("free", "now")}
            >
              <SlidersHorizontal size={15} />
              More options
            </button>
          </div>
        </section>
      )}

      {/* Pending Action Banner (§4.3) */}
      {incomingPendingCount > 0 && (
        <button type="button" className="pending-banner" onClick={onGoToPlans}>
          <span>
            {incomingPendingCount}{" "}
            {incomingPendingCount === 1 ? "family is" : "families are"} asking to play with your kids
          </span>
          <ArrowRight size={18} />
        </button>
      )}

      {/* Section 1: Out right now */}
      <section className="stack-sm">
        <div className="section-head">
          <h2 className="section-title">Out right now</h2>
          {othersLiveNow.length > 0 && (
            <span className="muted" style={{ fontSize: 12.5 }}>
              {othersLiveNow.length} {othersLiveNow.length === 1 ? "family" : "families"}
            </span>
          )}
        </div>
        {othersLiveNow.length === 0 ? (
          <EmptyCard
            title="No porch lights on"
            body="Nobody in your circles has posted for right now."
            action={
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onOpenPostSheet("ask", "now")}
              >
                Ask who&apos;s around
              </button>
            }
          />
        ) : (
          <div className="stack-sm">
            {othersLiveNow.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                nowMs={nowMs}
                onEndMine={onEndAvailability}
                onRespond={onRespond}
                onReport={onReport}
                onBlock={onBlock}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Who's around? */}
      <section className="stack-sm">
        <div className="section-head">
          <h2 className="section-title">Who&apos;s around?</h2>
        </div>
        {asks.length === 0 ? (
          <EmptyCard
            title="No open asks"
            body="Send one question to your circles instead of five separate texts."
          />
        ) : (
          <div className="stack-sm">
            {asks.map((item) => (
              <FeedCard
                key={item.id}
                item={item}
                nowMs={nowMs}
                onEndMine={onEndAvailability}
                onRespond={onRespond}
                onReport={onReport}
                onBlock={onBlock}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          className="btn btn-outline btn-full"
          onClick={() => onOpenPostSheet("ask", "now")}
        >
          <MessageCircleQuestion size={17} />
          Ask my circles who&apos;s free
        </button>
      </section>

      {/* Section 3: Inline Feed Sponsor Card (max 1 card, §4.3) */}
      {feedSponsor && (
        <SponsorCard sponsor={feedSponsor} onOpenOffer={onOpenOffer} onOpenWhy={onOpenWhy} />
      )}

      {/* Section 4: Coming up */}
      <section className="stack-sm">
        <div className="section-head">
          <h2 className="section-title">Coming up</h2>
        </div>
        {comingUpGrouped.length === 0 ? (
          <EmptyCard
            title="Nothing scheduled yet"
            body="Post a window for later this week so friends can plan ahead."
          />
        ) : (
          <div className="stack-sm">
            {comingUpGrouped.map((group) => (
              <div key={group.day}>
                <div className="day-header">{group.day}</div>
                <div className="stack-sm">
                  {group.items.map((item) => (
                    <FeedCard
                      key={item.id}
                      item={item}
                      nowMs={nowMs}
                      onEndMine={onEndAvailability}
                      onRespond={onRespond}
                      onReport={onReport}
                      onBlock={onBlock}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          className="btn btn-outline btn-full"
          onClick={() => onOpenPostSheet("free", "later")}
        >
          <CalendarPlus size={17} />
          Post a time for later
        </button>
      </section>
    </div>
  );
}
