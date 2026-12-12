import React from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import {
  CURRENT_TOS_VERSION,
  LEVEL3_DISCLOSURE,
  PUBLIC_DOMAIN,
  SUPPORT_EMAIL,
  UMBRELLA_BRAND,
  UMBRELLA_MISSION,
} from "@shared/schema";
import { PorchlightWordmark } from "@/components/Primitives";

export function LegalPage({ onBack }: { onBack: () => void }) {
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
          <span className="ad-label">
            Ohio &amp; Federal Legal, Privacy &amp; Child-Safety Framework · Version {CURRENT_TOS_VERSION}
          </span>
          <h1 className="font-display" style={{ margin: 0, fontSize: 28, fontWeight: 600 }}>
            Terms, Privacy, Data Retention &amp; Ohio Legal Notice
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Porchlight is built under <strong>{UMBRELLA_BRAND}</strong> ({PUBLIC_DOMAIN}) — “{UMBRELLA_MISSION}”.
            Questions or privacy requests: <strong>{SUPPORT_EMAIL}</strong>.
          </p>
        </header>

        <section className="card stack-sm">
          <div className="row" style={{ gap: 8 }}>
            <ShieldCheck size={18} style={{ color: "var(--live)" }} />
            <h2 className="section-title">1. Adults 18+ Only &amp; Federal COPPA / Ohio ORC § 1349.09 Controls</h2>
          </div>
          <p style={{ margin: 0, fontSize: 14 }}>
            Porchlight is strictly a parent-directed utility for adults aged 18 and older. Children never create
            accounts, never log in, never chat, and never have photos, last names, schools, or live GPS coordinates
            stored on Porchlight. In compliance with the FTC Amended COPPA Rule (16 CFR Part 312) and Ohio Rev. Code
            § 1349.09, underage account signups are blocked, and zero child fields are ever shared with advertising
            partners or analytics SDKs.
          </p>
        </section>

        <section className="card stack-sm">
          <h2 className="section-title">2. Written Data-Retention &amp; Deletion Schedule (COPPA § 312.10)</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, display: "flex", flexDirection: "column", gap: 6 }}>
            <li>
              <strong>Availability windows:</strong> Auto-expire immediately at the parent-chosen end time and are
              purged from active feeds on schedule.
            </li>
            <li>
              <strong>Street addresses (Address Vault):</strong> Stored encrypted at rest; disclosed only to the
              confirmed playdate partner after both Level 3 verified parents accept, and auto-hidden 2 hours after the
              playdate window ends.
            </li>
            <li>
              <strong>Government ID &amp; selfie verification:</strong> Delegated strictly to specialist verification
              providers (Persona / Stripe Identity). Porchlight never stores raw government ID images or selfie
              biometrics (Ohio Security Breach Notification Law, ORC § 1349.19).
            </li>
            <li>
              <strong>Self-service JSON Export &amp; Hard Deletion:</strong> Any parent can export their household JSON
              data or permanently delete child profiles or their entire account at any time from the Family tab.
            </li>
          </ul>
        </section>

        <section className="card stack-sm">
          <h2 className="section-title">3. Ohio Child-Care Exemption &amp; Playdate Liability Release (ORC Ch. 5104)</h2>
          <p style={{ margin: 0, fontSize: 14 }}>
            Porchlight is a private communication utility helping parents coordinate informal, unpaid social playdates
            within circles of families they already know. Porchlight is <strong>not</strong> a licensed child-care
            center, family child-care home, or caregiver placement agency under Ohio Rev. Code §§ 5104.01–5104.02, and
            never processes babysitting payments or supervision fees.
          </p>
          <p style={{ margin: 0, fontSize: 14 }}>
            <strong>Verification Disclosure:</strong> {LEVEL3_DISCLOSURE} Parents remain solely responsible for
            evaluating playdate partners, setting house rules, disclosing allergies, and supervising their children. By
            using Porchlight, adults affirmatively assume the ordinary risks of in-person social playdates and release
            Porchlight and {UMBRELLA_BRAND} from supervision liability to the maximum extent permitted by Ohio law.
          </p>
        </section>

        <section className="card stack-sm">
          <h2 className="section-title">4. Local Sponsor Transparency (Ohio CSPA ORC § 1345.02 &amp; OAC 109:4-3-02)</h2>
          <p style={{ margin: 0, fontSize: 14 }}>
            Every sponsored placement is clearly labeled <strong>Ad · Local sponsor</strong>, targets solely by 5-digit
            ZIP code, blocks prohibited categories (alcohol, vaping/tobacco, cannabis, gambling, dating, politics,
            payday loans, weight loss, sweepstakes), and displays material offer exclusions and conditions clearly
            inside the offer sheet in accordance with Ohio Admin. Code Rule 109:4-3-02(D).
          </p>
        </section>

        <section className="card stack-sm">
          <h2 className="section-title">5. Written Information Security Program (Ohio Data Protection Act · ORC Ch. 1354)</h2>
          <p style={{ margin: 0, fontSize: 14 }}>
            Porchlight operates under a Written Information Security Program (WISP) aligned with NIST CSF 2.0 and CIS
            Controls v8: HTTPS/TLS encryption in transit, server-enforced visibility invariants (INV-01 through INV-06),
            immutable moderation audit logs, 24-hour human safety-report review SLA, and a 72-hour Ohio breach incident
            response runbook (well within the 45-day ceiling in ORC § 1349.19).
          </p>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
            Notice: This prototype legal hub translates applicable Ohio and federal statutory guardrails into concrete
            product controls; independent Ohio privacy and startup counsel will review final production documents prior
            to public app store release.
          </p>
        </section>
      </div>
    </div>
  );
}
