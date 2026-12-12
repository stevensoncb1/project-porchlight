import React, { useEffect, useState } from "react";
import { ArrowLeft, ShieldCheck, Users } from "lucide-react";
import { CIRCLE_KIND_LABELS, UMBRELLA_BRAND, type CircleKind } from "@shared/schema";
import { api } from "@/lib/api";
import { PorchlightWordmark } from "@/components/Primitives";

export function JoinPage({
  code,
  currentHouseholdName,
  onJoinCurrent,
  onStartOnboardingWithCode,
  onBack,
}: {
  code: string;
  currentHouseholdName: string;
  onJoinCurrent: (code: string) => Promise<void>;
  onStartOnboardingWithCode: (code: string) => void;
  onBack: () => void;
}) {
  const [preview, setPreview] = useState<{
    id: number;
    name: string;
    kind: CircleKind;
    inviteCode: string;
    approvedCount: number;
    schoolZone?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    setError(null);
    api
      .previewJoinCode(code)
      .then((p) => setPreview(p))
      .catch((err) => {
        setPreview(null);
        setError(err instanceof Error ? err.message : "No circle matches that invite code.");
      });
  }, [code]);

  return (
    <div className="full-page-shell">
      <div className="full-page-inner stack-md" style={{ maxWidth: 500 }}>
        <div className="row-between">
          <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
            <ArrowLeft size={16} />
            Open Porchlight
          </button>
          <PorchlightWordmark onClick={onBack} />
        </div>

        <div className="card stack-md">
          <span className="ad-label">Private circle invitation · {UMBRELLA_BRAND}</span>

          {error ? (
            <div className="stack-sm">
              <h1 className="font-display" style={{ margin: 0, fontSize: 22 }}>
                Invite code not found
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                {error} Double-check the 8-character code (e.g. <strong>OAKH-4821</strong>) with the parent who sent
                it.
              </p>
              <button type="button" className="btn btn-primary" onClick={onBack}>
                Go to Porchlight
              </button>
            </div>
          ) : !preview ? (
            <p className="muted">Looking up circle invite {code}…</p>
          ) : (
            <>
              <div className="stack-xs">
                <h1 className="font-display" style={{ margin: 0, fontSize: 26, fontWeight: 600 }}>
                  Join “{preview.name}”
                </h1>
                <div className="chip-row">
                  <span className="meta-chip">{CIRCLE_KIND_LABELS[preview.kind]}</span>
                  <span className="meta-chip">
                    <Users size={13} />
                    {preview.approvedCount} approved {preview.approvedCount === 1 ? "family" : "families"}
                  </span>
                  <span className="meta-chip" style={{ fontFamily: "monospace" }}>
                    {preview.inviteCode}
                  </span>
                </div>
              </div>

              <div className="card-subtle row" style={{ alignItems: "flex-start" }}>
                <ShieldCheck size={18} style={{ color: "var(--live)", marginTop: 2, flexShrink: 0 }} />
                <p style={{ margin: 0, fontSize: 13.5 }}>
                  The organizer approves every new family before anyone can see kids, posts, or addresses. Adults 18+
                  only.
                </p>
              </div>

              <div className="stack-sm">
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={joining}
                  onClick={async () => {
                    setJoining(true);
                    try {
                      await onJoinCurrent(preview.inviteCode);
                      onBack();
                    } finally {
                      setJoining(false);
                    }
                  }}
                >
                  {joining ? "Requesting…" : `Request to join as ${currentHouseholdName}`}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-full"
                  onClick={() => onStartOnboardingWithCode(preview.inviteCode)}
                >
                  New to Porchlight? Create your 18+ family account
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
