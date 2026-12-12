import React, { useState } from "react";
import { Check, Copy, ChevronDown, ChevronUp, MessageSquare, Share2, X, LogOut } from "lucide-react";
import {
  CIRCLE_KINDS,
  CIRCLE_KIND_LABELS,
  PUBLIC_DOMAIN,
  type CircleKind,
  type CircleView,
} from "@shared/schema";
import { HouseAvatar, TrustPill } from "@/components/Primitives";

function CircleCard({
  circle,
  onApprove,
  onDeny,
  onLeave,
  onCopyLink,
}: {
  circle: CircleView;
  onApprove: (memberId: number) => void;
  onDeny: (memberId: number) => void;
  onLeave: (circleId: number) => void;
  onCopyLink: (circle: CircleView) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const shareUrl = `${PUBLIC_DOMAIN}/#/join/${circle.inviteCode}`;
  const shareBody = `Join our "${circle.name}" circle on Porchlight so the kids can find each other to play: ${shareUrl}`;

  return (
    <article className="card stack-sm">
      <div className="row-between" style={{ alignItems: "flex-start" }}>
        <div className="stack-xs">
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <strong className="font-display" style={{ fontSize: 17 }}>
              {circle.name}
            </strong>
            <span className="meta-chip">{CIRCLE_KIND_LABELS[circle.kind]}</span>
          </div>
          <div className="muted" style={{ fontSize: 13 }}>
            {circle.approvedCount} {circle.approvedCount === 1 ? "family" : "families"}
            {circle.isOwner ? " · you organize" : ""}
            {circle.schoolZone ? ` · ${circle.schoolZone}` : ""}
          </div>
        </div>
        <div className="avatar-stack">
          {circle.members.slice(0, 5).map((m) => (
            <HouseAvatar key={m.householdId} name={m.householdName} hue={m.hue} size={30} />
          ))}
        </div>
      </div>

      {/* Organizer-only Pending Approval Box (§4.5) */}
      {circle.isOwner && circle.pendingMembers.length > 0 && (
        <div
          className="card-subtle stack-xs"
          style={{ background: "var(--glow-soft)", borderColor: "hsla(42, 90%, 50%, 0.45)" }}
        >
          <span className="ad-label" style={{ color: "var(--glow-ink)" }}>
            Waiting for your approval ({circle.pendingMembers.length})
          </span>
          {circle.pendingMembers.map((pm) => (
            <div key={pm.memberId} className="row-between" style={{ paddingTop: 4 }}>
              <div className="row" style={{ minWidth: 0 }}>
                <HouseAvatar name={pm.householdName} hue={pm.hue} size={32} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{pm.householdName}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {pm.parentName} · {pm.neighborhood}
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Deny ${pm.householdName}`}
                  onClick={() => onDeny(pm.memberId)}
                  style={{ minWidth: 36, minHeight: 36 }}
                >
                  <X size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`Approve ${pm.householdName}`}
                  onClick={() => onApprove(pm.memberId)}
                  style={{ minWidth: 36, minHeight: 36, padding: "0 10px" }}
                >
                  <Check size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Share Row (§4.5 & §6.1) */}
      <div className="chip-row" style={{ alignItems: "center" }}>
        <span className="meta-chip" style={{ fontFamily: "monospace", fontWeight: 700, letterSpacing: "0.04em" }}>
          Code {circle.inviteCode}
        </span>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => onCopyLink(circle)}>
          <Copy size={14} />
          Copy link
        </button>
        <a
          className="btn btn-outline btn-sm"
          href={`sms:?&body=${encodeURIComponent(shareBody)}`}
          style={{ textDecoration: "none" }}
        >
          <MessageSquare size={14} />
          Text
        </a>
        <a
          className="btn btn-outline btn-sm"
          href={`https://wa.me/?text=${encodeURIComponent(shareBody)}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: "none" }}
        >
          <Share2 size={14} />
          WhatsApp
        </a>
        <a
          className="btn btn-outline btn-sm"
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: "none" }}
        >
          Facebook
        </a>
      </div>

      {/* Expandable families drawer + Leave circle */}
      <div className="row-between">
        <button
          type="button"
          className="btn-ghost row"
          onClick={() => setExpanded((e) => !e)}
          style={{ fontSize: 13 }}
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {expanded ? "Hide families" : "See families"}
        </button>

        {!circle.isOwner && (
          <button
            type="button"
            className="btn-ghost row"
            onClick={() => onLeave(circle.id)}
            style={{ fontSize: 13, color: "var(--destructive)" }}
          >
            <LogOut size={14} />
            Leave circle
          </button>
        )}
      </div>

      {expanded && (
        <div className="stack-xs" style={{ paddingTop: 4 }}>
          {circle.members.map((m) => (
            <div key={m.householdId} className="card-subtle row-between" style={{ padding: "10px 12px" }}>
              <div className="row" style={{ minWidth: 0 }}>
                <HouseAvatar name={m.householdName} hue={m.hue} size={32} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{m.householdName}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {m.parentName} · {m.neighborhood} · {m.kidsCount} {m.kidsCount === 1 ? "kid" : "kids"}
                  </div>
                </div>
              </div>
              <TrustPill level={m.verificationLevel} compact />
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export function CirclesPage({
  circles,
  pendingJoins,
  onApproveMember,
  onDenyMember,
  onLeaveCircle,
  onJoinCode,
  onCreateCircle,
  onCopyLink,
}: {
  circles: CircleView[];
  pendingJoins: Array<{ circleId: number; circleName: string; kind: CircleKind }>;
  onApproveMember: (memberId: number) => Promise<void>;
  onDenyMember: (memberId: number) => Promise<void>;
  onLeaveCircle: (circleId: number) => Promise<void>;
  onJoinCode: (code: string) => Promise<void>;
  onCreateCircle: (payload: { name: string; kind: CircleKind; schoolZone?: string }) => Promise<void>;
  onCopyLink: (circle: CircleView) => void;
}) {
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);

  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<CircleKind>("neighbors");
  const [newZone, setNewZone] = useState("");
  const [creating, setCreating] = useState(false);

  return (
    <div className="stack-md">
      <header className="stack-xs">
        <h1 className="font-display" style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>
          Circles
        </h1>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          Private groups of families you already know. Nobody sees your kids unless you&apos;re both in a circle.
        </p>
      </header>

      {pendingJoins.length > 0 && (
        <div className="card-subtle stack-xs" style={{ background: "var(--glow-soft)" }}>
          <span className="ad-label" style={{ color: "var(--glow-ink)" }}>
            Pending organizer approval
          </span>
          {pendingJoins.map((pj) => (
            <div key={pj.circleId} style={{ fontSize: 13.5 }}>
              <strong>{pj.circleName}</strong> — Waiting for the organizer to approve your family. You&apos;ll see their
              posts as soon as you&apos;re approved.
            </div>
          ))}
        </div>
      )}

      {/* 1. Your circles */}
      <section className="stack-sm">
        <h2 className="section-title">Your circles</h2>
        {circles.length === 0 ? (
          <div className="card-subtle">
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
              No approved circles yet. Join one below with an invite code or start your own.
            </p>
          </div>
        ) : (
          circles.map((c) => (
            <CircleCard
              key={c.id}
              circle={c}
              onApprove={onApproveMember}
              onDeny={onDenyMember}
              onLeave={onLeaveCircle}
              onCopyLink={onCopyLink}
            />
          ))
        )}
      </section>

      {/* 2. Join with an invite code */}
      <section className="card stack-sm">
        <h2 className="section-title">Join with an invite code</h2>
        <div className="row">
          <input
            className="input"
            placeholder="e.g. OAKH-4821"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={joinCode.trim().length < 4 || joining}
            onClick={async () => {
              setJoining(true);
              try {
                await onJoinCode(joinCode.trim());
                setJoinCode("");
              } finally {
                setJoining(false);
              }
            }}
          >
            {joining ? "Sending…" : "Join"}
          </button>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
          The organizer approves every new family before they can see anything.
        </p>
      </section>

      {/* 3. Start a circle */}
      <section className="card stack-sm">
        <h2 className="section-title">Start a circle</h2>
        <label className="field">
          <span className="field-label">Circle name (2–40 chars)</span>
          <input
            className="input"
            maxLength={40}
            placeholder="e.g. Maple Street neighbors"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </label>

        <div className="field">
          <span className="field-label">Kind</span>
          <div className="chip-row">
            {CIRCLE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                className={`toggle-pill ${newKind === k ? "active" : ""}`}
                onClick={() => setNewKind(k)}
              >
                {CIRCLE_KIND_LABELS[k]}
              </button>
            ))}
          </div>
        </div>

        <label className="field">
          <span className="field-label">Elementary school zone (optional)</span>
          <input
            className="input"
            placeholder="e.g. Scottish Corners Elem"
            value={newZone}
            onChange={(e) => setNewZone(e.target.value)}
          />
        </label>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={newName.trim().length < 2 || creating}
          onClick={async () => {
            setCreating(true);
            try {
              await onCreateCircle({
                name: newName.trim(),
                kind: newKind,
                schoolZone: newZone.trim() || undefined,
              });
              setNewName("");
              setNewZone("");
            } finally {
              setCreating(false);
            }
          }}
        >
          {creating ? "Creating…" : "Create circle"}
        </button>
      </section>
    </div>
  );
}
