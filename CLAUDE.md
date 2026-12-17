# HMM Platform

Healing Minds Matter (HMM) Phase 1: web app (Super Admin + Champion) and
mobile app (Gatekeeper) for managing a network of QPR-certified Gatekeepers
across clubs.

## Stack
- Database/Auth: Supabase (Postgres + Supabase Auth + Row Level Security for RBAC)
- Web: Next.js (App Router), deployed on Vercel
- Mobile: React Native + Expo, built via EAS

## Roles
- Super Admin: system-wide access, web only
- Champion: manages one club, web only
- Gatekeeper: mobile only, onboarded by a Champion

## Source of truth
Requirements and acceptance criteria live in project root ("Phase 1 - Super
Admin User Stories.md"). Always check that file before implementing a feature
— build to the acceptance criteria exactly, including edge cases (e.g. club
deactivation cascading to Champions/Gatekeepers, permission overrides,
password reuse rules).

## Conventions
- One epic/story = one focused set of commits, not everything at once.
- Every new table needs a Row Level Security policy before it ships.
- Run and pass relevant tests before marking a story done.

## Branching & deployments (since 2026-11-18)

**Two lanes — app work and UI-only work are kept separate:**

| Lane | Cut from | PR into | Tested on |
|---|---|---|---|
| App work (features, fixes, logic) | `develop` | `develop` | develop site |
| UI-only work | `preview` | `preview`, then PR `preview` → `develop` once the UI is approved | preview site |

- **Branches live in the team repo**
  (`Healing-Minds-Matter/hmm-platform`, the `origin` remote): cut from it and
  push to it. Don't open PRs from a personal fork (keep one only as a
  backup): Vercel won't build a fork's PR until a Vercel team member
  authorises it.
- **Releases:** PR `develop` → `main` (production releases only — `main` is
  not updated day to day).
- **Keep the UI lane current:** regularly open a PR `develop` → `preview` so
  UI work always sits on top of the latest app changes, and the eventual
  `preview` → `develop` merge stays small. Before cutting a UI branch, make
  sure `preview` has the latest `develop`.
- **Keep your own branch current** by merging its base (`origin/develop` or
  `origin/preview`) into it.
- **Urgent production fix:** branch from `main`, PR into `main`, then bring
  it back down with PRs `main` → `develop` and `develop` → `preview`.
- `develop` is the GitHub default branch (new PRs target it); pick
  `preview` as the base for UI PRs.
- `main`, `develop` and `preview` are protected: changes arrive only through
  pull requests (no direct pushes, admins included; no force-push/delete).
- **Open the PR (a draft is fine) before or right after the first push.**
  Vercel only builds pushes to `main`/`develop`/`preview` and pushes that
  belong to an open PR (Ignored Build Step on `VERCEL_GIT_COMMIT_REF` /
  `VERCEL_GIT_PULL_REQUEST_ID`). A branch pushed before its PR exists is
  skipped, and opening the PR doesn't rebuild it — push again.

| Branch | Vercel | URL |
|---|---|---|
| `main` | Production | https://hmm-platform.vercel.app |
| `develop` | Preview (branch domain) | https://hmm-platform-develop.vercel.app |
| `preview` | Preview (branch domain) | https://hmm-platform-preview.vercel.app |
| PR branches | Preview | per-PR URL |

- Vercel is on the **Hobby** plan, which has no custom environments (and
  Vercel's built-in "Development" environment can't receive deployments), so
  `develop`/`preview` are Preview deployments with their own branch domain
  and branch-scoped env vars (`NEXT_PUBLIC_SITE_URL`, `SENDGRID_API_KEY`,
  `NEXT_PUBLIC_SUPPORT_EMAIL`). PR previews get none of those, so app-sent
  emails (welcome/account-setup/email-change) fail there by design. Hobby
  runs one build at a time.
- Vercel's login wall (Deployment Protection) is **off**: every preview URL,
  PRs included, is public and shows the app's own login page.
- **All environments use the same live Supabase project.** Data created on
  `develop`/`preview`/PR sites is real — use clearly named `ZZ` test
  records. Don't apply a migration ahead of its release to `main` unless it's
  safe for the code currently live. Both new domains are in Supabase Auth's
  redirect allow-list.

## Email delivery — live via SendGrid (switched from Resend 2026-09-16)

Supabase Auth emails (Champion/Gatekeeper invites, password reset, etc.) go
through SendGrid's SMTP relay, sending from a **verified Single Sender**
(`jayani@ensiz.com`) — this is a real, personally-verified address, not a
DNS-verified domain, but SendGrid's Single Sender model allows sending to
**any recipient**, unlike Resend's `onboarding@resend.dev` test sender
(which only delivered to the Resend account owner's own address).

**Confirmed working 2026-09-16**: a real invite was sent to a non-`ensiz.com`
address and confirmed delivered.

**Still worth knowing:**
- SendGrid's free tier caps at 100 emails/day — fine for continued testing
  and low-volume real onboarding, but confirm current SendGrid plan limits
  before any high-volume Champion/Gatekeeper import.
- The sender is a named individual's address (`jayani@ensiz.com`), not a
  generic `noreply@`/`support@` — acceptable for now, but a DNS-verified
  dedicated domain (e.g. `healingmindsmatter.org`, once DNS access exists)
  would be the more standard long-term setup and would also unlock a
  generic sender address instead of a personal one.
- No orphaned-record risk confirmed: when an invite fails for any reason,
  no `auth.users` or `profiles` row is left behind — verified directly via
  DB query after several forced failure tests.

## Decisions and gotchas

- **No hard-coded QPR** (user decision, overrides Story 10.12 Scenario 04):
  QPR is an ordinary certification type; no screen or figure may single it
  out. `lib/no-hardcoded-qpr.test.ts` fails if QPR is named again in web
  code. Stored names are kept because the live site and mobile app share the
  DB (`qpr_session`, `schedule_qpr_sessions`, `qpr_certification_stats()`);
  rename them only after main and mobile have shipped.
- **Agreed spec deviations:** Super Admins can create events (Story 6.1 said
  view-only), and the Super Admin Gatekeepers page has no user story behind
  it. Both were explicit user requests.
- **Session limits** live in `lib/session-policy.ts`; they are enforced in
  the browser and in `middleware.ts`. "Keep me signed in" (7 days, no idle
  sign-out) is for Champions only and tied to one sign-in (HMM-494).
- **Form errors:** `hooks/use-form-errors.tsx` + `components/field-error.tsx`;
  actions return `fieldErrors`. React Compiler lint: destructure
  `{ bindForm, onSubmit }` — never `fe.bindForm` in JSX.
- **`'use server'` files** may only export async functions (the build fails
  otherwise).
- **Server Actions always return HTTP 200**, even when the action returns an
  error — check the action's result, not the Network tab status.
