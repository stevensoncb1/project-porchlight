import React, { useState } from "react";
import {
  Bookmark,
  Download,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  FileText,
} from "lucide-react";
import {
  ACTIVITIES,
  LEVEL3_DISCLOSURE,
  type CircleView,
  type KidView,
  type SponsorView,
} from "@shared/schema";
import { HouseAvatar, Sheet, TrustPill } from "@/components/Primitives";
import { FreeForEveryFamily } from "@/components/Ads";

export function FamilyPage({
  household,
  kids,
  circles,
  savedSponsors,
  onAddKid,
  onUpdateKidVisibility,
  onDeleteKid,
  onInviteCoParent,
  onOpenVerifyLevel3,
  onOpenAdvertise,
  onOpenOffer,
  onDownloadData,
  onDeleteAccount,
  onOpenLegal,
}: {
  household: {
    id: number;
    name: string;
    parentName: string;
    neighborhood: string;
    zipCode: string;
    schoolZone?: string;
    hue: number;
    verificationLevel: 1 | 2 | 3;
    coParents: Array<{ id: string; name: string; role: string; status: string; inviteCode?: string }>;
  };
  kids: KidView[];
  circles: CircleView[];
  savedSponsors: SponsorView[];
  onAddKid: (payload: { firstName: string; age: number; interests: string[] }) => Promise<void>;
  onUpdateKidVisibility: (kidId: number, visibleCircleIds: number[], firstName: string) => Promise<void>;
  onDeleteKid: (kidId: number, firstName: string) => Promise<void>;
  onInviteCoParent: (name: string, role: "coparent" | "grandparent" | "sitter") => Promise<void>;
  onOpenVerifyLevel3: () => void;
  onOpenAdvertise: () => void;
  onOpenOffer: (sp: SponsorView) => void;
  onDownloadData: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onOpenLegal: () => void;
}) {
  const [addingKid, setAddingKid] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [age, setAge] = useState("8");
  const [interests, setInterests] = useState<string[]>(["Bikes"]);
  const [savingKid, setSavingKid] = useState(false);

  const [coName, setCoName] = useState("");
  const [coRole, setCoRole] = useState<"coparent" | "grandparent" | "sitter">("coparent");
  const [invitingCo, setInvitingCo] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const toggleInterest = (item: string) => {
    setInterests((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  };

  const toggleCircleForKid = (kid: KidView, circleId: number | "any") => {
    if (circleId === "any") {
      onUpdateKidVisibility(kid.id, [], kid.firstName);
      return;
    }
    const current = kid.visibleCircleIds || [];
    const next = current.includes(circleId)
      ? current.filter((id) => id !== circleId)
      : [...current, circleId];
    onUpdateKidVisibility(kid.id, next, kid.firstName);
  };

  return (
    <div className="stack-md">
      {/* 1. Household Header & Trust Status */}
      <section className="card stack-sm">
        <div className="row" style={{ alignItems: "center" }}>
          <HouseAvatar name={household.name} hue={household.hue} size={48} />
          <div className="stack-xs" style={{ minWidth: 0 }}>
            <h1 className="font-display" style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>
              {household.name}
            </h1>
            <div className="muted" style={{ fontSize: 13.5 }}>
              {household.parentName} · {household.neighborhood} ({household.zipCode})
            </div>
          </div>
        </div>

        <div className="row-between" style={{ flexWrap: "wrap", gap: 8 }}>
          <TrustPill level={household.verificationLevel} />
          {household.verificationLevel < 3 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenVerifyLevel3}>
              <ShieldCheck size={15} />
              Verify ID (Level 3)
            </button>
          )}
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {LEVEL3_DISCLOSURE} Level 4 (&ldquo;Screened Host&rdquo;) remains disabled in Phase 1 pending FCRA review.
        </p>
      </section>

      {/* 2. Kids (N) with Per-Child Circle Visibility Lock (INV-02) */}
      <section className="stack-sm">
        <div className="row-between">
          <h2 className="section-title">Kids ({kids.length})</h2>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setAddingKid((v) => !v)}
          >
            <Plus size={15} />
            Add a child
          </button>
        </div>

        {addingKid && (
          <div className="card stack-sm">
            <strong className="font-display" style={{ fontSize: 15 }}>
              Add a child (first name &amp; age only)
            </strong>
            <div className="grid-2">
              <label className="field">
                <span className="field-label">First name</span>
                <input
                  className="input"
                  maxLength={30}
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Age (0–17)</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={17}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                />
              </label>
            </div>
            <div className="field">
              <span className="field-label">Interests (optional)</span>
              <div className="chip-row">
                {ACTIVITIES.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`toggle-pill ${interests.includes(a) ? "secondary-active" : ""}`}
                    onClick={() => toggleInterest(a)}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAddingKid(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={firstName.trim().length === 0 || Number(age) < 0 || Number(age) > 17 || savingKid}
                onClick={async () => {
                  setSavingKid(true);
                  try {
                    await onAddKid({ firstName: firstName.trim(), age: Number(age), interests });
                    setFirstName("");
                    setAge("8");
                    setInterests(["Bikes"]);
                    setAddingKid(false);
                  } finally {
                    setSavingKid(false);
                  }
                }}
              >
                {savingKid ? "Saving…" : "Save child"}
              </button>
            </div>
          </div>
        )}

        {kids.map((kid) => {
          const lockedCircles = kid.visibleCircleIds || [];
          const isAny = lockedCircles.length === 0;
          return (
            <article key={kid.id} className="card stack-sm">
              <div className="row-between">
                <div>
                  <strong className="font-display" style={{ fontSize: 17 }}>
                    {kid.firstName}
                  </strong>
                  <span className="muted" style={{ marginLeft: 8, fontSize: 13.5 }}>
                    Age {kid.age}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label={`Remove ${kid.firstName}`}
                  onClick={() => onDeleteKid(kid.id, kid.firstName)}
                  style={{ color: "var(--muted-foreground)" }}
                >
                  <Trash2 size={15} />
                </button>
              </div>

              {kid.interests.length > 0 && (
                <div className="chip-row">
                  {kid.interests.map((int) => (
                    <span key={int} className="meta-chip">
                      {int}
                    </span>
                  ))}
                </div>
              )}

              <div className="stack-xs" style={{ paddingTop: 4 }}>
                <div className="row" style={{ gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <Lock size={13} className="muted" />
                  <span>Who can see {kid.firstName}</span>
                </div>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`toggle-pill ${isAny ? "active" : ""}`}
                    onClick={() => toggleCircleForKid(kid, "any")}
                  >
                    Any circle I post to
                  </button>
                  {circles.map((c) => {
                    const selected = lockedCircles.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`toggle-pill ${selected ? "active" : ""}`}
                        onClick={() => toggleCircleForKid(kid, c.id)}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* 3. Co-Parents & Caregivers (Phase 1) */}
      <section className="card stack-sm">
        <div className="row" style={{ gap: 8 }}>
          <UserPlus size={17} />
          <h2 className="section-title">Co-Parents &amp; Caregivers</h2>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Invite a second verified adult into your shared household so you don&apos;t manage duplicate kids.
        </p>
        {household.coParents.length > 0 && (
          <div className="stack-xs">
            {household.coParents.map((cp) => (
              <div key={cp.id} className="card-subtle row-between" style={{ padding: "8px 12px" }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>{cp.name}</strong>
                  <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>
                    {cp.role} · {cp.status}
                  </span>
                </div>
                {cp.inviteCode && <span className="meta-chip">{cp.inviteCode}</span>}
              </div>
            ))}
          </div>
        )}
        <div className="row">
          <input
            className="input"
            placeholder="Co-parent name"
            value={coName}
            onChange={(e) => setCoName(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 136, flexShrink: 0 }}
            value={coRole}
            onChange={(e) => setCoRole(e.target.value as "coparent" | "grandparent" | "sitter")}
          >
            <option value="coparent">Co-parent</option>
            <option value="grandparent">Grandparent</option>
            <option value="sitter">Sitter</option>
          </select>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={coName.trim().length < 2 || invitingCo}
          onClick={async () => {
            setInvitingCo(true);
            try {
              await onInviteCoParent(coName.trim(), coRole);
              setCoName("");
            } finally {
              setInvitingCo(false);
            }
          }}
        >
          Send household invite
        </button>
      </section>

      {/* 4. How privacy works here (Verbatim 6-bullet card, §6.2) */}
      <section className="card stack-sm" id="section-privacy">
        <h2 className="section-title">How privacy works here</h2>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, display: "flex", flexDirection: "column", gap: 7 }}>
          <li>Kids never have their own logins. Parents post and approve everything.</li>
          <li>No photos, last names, schools, or live locations are stored for kids.</li>
          <li>Posts are visible only to approved families in the circles you choose, and expire on their own.</li>
          <li>Addresses are shared only after a plan is accepted.</li>
          <li>Local sponsors are matched by zip code and neighborhood, never by your kids&apos; data.</li>
          <li>Adults 18 and older only. Kids&apos; data (first name, age, interests) is never shared with advertisers.</li>
        </ol>
      </section>

      {/* Free for every family (§6.2) */}
      <FreeForEveryFamily onOpenAdvertise={onOpenAdvertise} />

      {/* 5. Account Controls (Phase 1 — UF-08) */}
      <section className="card stack-sm">
        <h2 className="section-title">Account &amp; data controls</h2>

        {savedSponsors.length > 0 && (
          <div className="stack-xs">
            <span className="ad-label">Saved local offers ({savedSponsors.length})</span>
            {savedSponsors.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className="card-subtle row-between"
                style={{ width: "100%", textAlign: "left", padding: "10px 12px" }}
                onClick={() => onOpenOffer(sp)}
              >
                <div>
                  <strong style={{ fontSize: 13.5 }}>{sp.name}</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {sp.offer}
                  </div>
                </div>
                <Bookmark size={16} style={{ color: "var(--primary)" }} />
              </button>
            ))}
          </div>
        )}

        <div className="stack-xs">
          <button type="button" className="btn btn-outline btn-full" onClick={onDownloadData}>
            <Download size={16} />
            Download my data (JSON)
          </button>
          <button type="button" className="btn btn-outline btn-full" onClick={onOpenLegal}>
            <FileText size={16} />
            Terms, Privacy, Retention &amp; Ohio Legal Notice
          </button>
          <button
            type="button"
            className="btn btn-destructive-soft btn-full"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 size={16} />
            Delete account &amp; child profiles
          </button>
        </div>
      </section>

      <Sheet
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title="Delete your family account?"
        subtitle="Hard-purges all child profiles, availability history, plans, and household PII."
      >
        <div className="stack-md">
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            In compliance with federal COPPA data-retention rules and store deletion requirements, deleting your account
            immediately removes your household, child profiles, circles, and plans. Only anonymized aggregate counts
            and legally required safety ban records are retained.
          </p>
          <div className="grid-2">
            <button type="button" className="btn btn-outline" onClick={() => setConfirmDeleteOpen(false)}>
              Keep account
            </button>
            <button
              type="button"
              className="btn btn-destructive"
              onClick={async () => {
                await onDeleteAccount();
                setConfirmDeleteOpen(false);
              }}
            >
              Yes, delete now
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
