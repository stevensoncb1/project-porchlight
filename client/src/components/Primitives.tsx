import React, { useEffect } from "react";
import { ShieldCheck, Shield, X } from "lucide-react";
import { initialsFromName } from "@/lib/format";
import { LEVEL3_DISCLOSURE } from "@shared/schema";

export function PorchlightWordmark({
  onClick,
  glow = true,
}: {
  onClick?: () => void;
  glow?: boolean;
}) {
  return (
    <button type="button" className="wordmark" onClick={onClick} aria-label="porchlight home">
      <span className={`wordmark-dot ${glow ? "porch-glow" : ""}`} aria-hidden="true" />
      <span>porchlight</span>
    </button>
  );
}

export function HouseAvatar({
  name,
  hue,
  size = 36,
}: {
  name: string;
  hue: number;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: `hsl(${hue} 45% 40%)`,
        color: "#ffffff",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--font-display)",
        fontWeight: 600,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        flexShrink: 0,
        letterSpacing: "0.01em",
      }}
    >
      {initialsFromName(name)}
    </span>
  );
}

export function TrustPill({
  level,
  compact = false,
}: {
  level: 1 | 2 | 3;
  compact?: boolean;
}) {
  if (level >= 3) {
    return (
      <span className="meta-chip live" title={LEVEL3_DISCLOSURE}>
        <ShieldCheck size={13} strokeWidth={2.2} />
        {compact ? "Lvl 3 · ID Verified" : "Level 3 · ID Verified"}
      </span>
    );
  }
  if (level === 2) {
    return (
      <span className="meta-chip amber" title="Vouched by 2 circle families. Complete Level 3 ID check to host at home.">
        <Shield size={13} strokeWidth={2} />
        {compact ? "Lvl 2 · Vouched" : "Level 2 · Vouched"}
      </span>
    );
  }
  return (
    <span className="meta-chip" title="Phone verified. Complete Level 3 ID + selfie check before hosting or viewing addresses.">
      <Shield size={13} strokeWidth={2} />
      {compact ? "Lvl 1 · Phone" : "Level 1 · Phone Verified"}
    </span>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-head">
          <div className="stack-xs">
            <h2 className="sheet-title">{title}</h2>
            {subtitle && (
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
            style={{ minWidth: 36, minHeight: 36 }}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export interface ToastMessage {
  id: string;
  text: string;
  variant?: "default" | "error";
}

export function ToastRack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-rack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast-item ${t.variant === "error" ? "error" : ""}`}>
          <span>{t.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            style={{
              background: "transparent",
              border: "none",
              color: "inherit",
              padding: 4,
              display: "inline-flex",
            }}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function EmptyCard({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card-subtle stack-sm" style={{ textAlign: "left" }}>
      <div className="stack-xs">
        <strong className="font-display" style={{ fontSize: 15 }}>
          {title}
        </strong>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
          {body}
        </p>
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}
