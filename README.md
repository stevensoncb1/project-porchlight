# porchlight — Project Porchlight

> **When the porch light is on, the kids can come over.**
> *See which friends can play. Skip the six texts. Free for parents. Paid for by local ads.*
>
> Built under **I Believe in You** — *"In a world of Instagram perfect, we are here to show that sometimes you just need someone to believe in you."*

Live Domain: **https://projectporchlight.app**

## What Is Built

- **4 Core Mobile Screens + 4 Full Web Routes**:
  - **Now (`/#/`)** — Dynamic time-aware greeting, one-tap Porch Light hero card (auto-expiring 1h/2h/3h windows), Pending Action banner, *Out right now*, *Who's around?*, ZIP-only inline sponsor card, and *Coming up* grouped by day.
  - **Plans (`/#/plans`)** — Two-parent handshake (*Needs your answer*, *Confirmed* with unlocked home address & `.ics` calendar export & North-Star playdate pulse, *Waiting on others*, *Declined or cancelled*).
  - **Circles (`/#/circles`)** — Private family groups (`Neighbors`, `School`, `Team`, `Close friends`), `AAAA-1234` invite codes, organizer-only pending approval queue, SMS/WhatsApp/Facebook/Copy share, and circle creation.
  - **Family (`/#/family`)** — Trust Level 1–3 status, per-child circle visibility locks, 1–12+ children (first name & age only — zero photos, last names, schools, or child logins), co-parent invites, verbatim privacy guarantees, self-service JSON Data Export & Hard Account Deletion.
  - **Public Local Sponsors (`/#/advertise`)** — Ohio CSPA-compliant local sponsor rate card (zero unverified placeholder stats), Founding Sponsor window, Ad Rules, and validated lead form.
  - **Circle Deep Link (`/#/join/:code`)** — Safe invite preview routing directly into circle join or 18+ adult onboarding.
  - **Ohio & Federal Legal Hub (`/#/legal`)** — Adults 18+ gate (ORC § 1349.09), FTC COPPA 2026 written retention schedule, Ohio Child-Care Licensing Exemption & Liability Release (ORC Ch. 5104), Ohio CSPA/OAC 109:4-3-02(D) ad exclusions, and Ohio Data Protection Act WISP summary (ORC Ch. 1354).
  - **Admin & Moderation Console (`/#/admin`)** — Safety Report Triage Queue (<24h SLA), Ad Report Queue, Live ZIP Sponsor CRUD, School-Zone Density Tracker (40 verified families/zone), Sponsor Leads inbox, and Immutable Audit Logs.

## Six Server-Enforced Security Invariants (Automated CI Suite)

Run `npm test` to verify all six invariants (`tests/invariants.test.ts`):

1. **INV-01 · Circle Gate** — Pending and non-member households receive zero rows from a circle.
2. **INV-02 · Per-Child Filter** — Per-child circle locks filter kids server-side and drop empty free windows entirely.
3. **INV-03 · Address Vault** — Street addresses unlock only on accepted plans within window + 2h when both families are Level 3 verified.
4. **INV-04 · Host ID Gate** — Level 1/2 users receive `403 VERIFICATION_REQUIRED` when attempting to host or accept a home-hosted plan.
5. **INV-05 · Two-Way Block** — Atomically cancels pending plans, silently hides mutual visibility, and rejects requests with `403`.
6. **INV-06 · Child-Data Ad Firewall** — Sponsor endpoints read only 5-digit ZIP + placement + ad reports; zero child metadata ever leaks.

## Architecture & Deployment ($0 Free-Tier Stack)

- **Hosting & Serverless API:** Cloudflare Pages (`dist/` + `functions/api/[[path]].ts` + `public/_headers`), with parity adapters for local Express (`server/index.ts`) and Netlify Functions (`netlify/functions/api.mts`), plus static prototype fallback on GitHub Pages.
- **Managed Postgres:** `@neondatabase/serverless` (`shared/pg-store.ts`) with optimistic versioned concurrency and live SQL inspection views (`v_households`, `v_sponsors`, `v_advertiser_leads`, `v_audit_logs`, `v_school_zone_density`).
- **Parent Auth:** Firebase Auth (`client/src/lib/firebase.ts` + edge Web Crypto RS256 verification in `shared/firebase-verify.ts`) supporting Phone SMS OTP, Spark `$0` Email sign-in, and returning-parent multi-device session resolution (`POST /api/auth/session`).
- **Launch Demo Controls:** Toggle sample Dublin 43017 demo families & sample sponsors on/off (`POST /api/admin/demo/mode`) or permanently purge all sample demo data (`POST /api/admin/demo/purge`) from `/#/admin` while preserving 100% of real families, real circles, real sponsors, and advertiser leads.
- See `.env.example` for all production environment variables (never commit real secrets).

```bash
npm install
npm test          # Run all 6 mandatory security invariants + Phase 3 auth/demo tests
npm run build     # Type-check & build production bundle to dist/
npm run dev       # Local Vite dev server
npm start         # Local Express API + built SPA on http://localhost:4173
```
