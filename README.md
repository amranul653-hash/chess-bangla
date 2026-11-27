# Chess বাংলা

**বাংলায় দাবা শিখুন, খেলুন, জিতুন** · *Play, Learn, and Improve in Chess*  
Created by **Amranul Hoque Rana**

Chess বাংলা is an original, bilingual (Bangla-first default `bn` with full `en` switcher), PWA-enabled chess academy and multiplayer platform built with Vite, React 19, TypeScript, Tailwind CSS v4, Express, `chess.js`, and a bundled Web Worker alpha-beta + quiescence chess engine.

---

## Key Capabilities

- **Bilingual Academy (`bn` / `en`)**: Instant header toggle, persistent settings, original Bangla chess terminology, and light/dark/system themes.
- **Play Arena (`/play`)**:
  - **Local 1v1**: Same-device pass-and-play (`Player 1` vs `Player 2`), smooth 210ms piece glide, castling dual-piece animation, capture fade, legal move indicators, promotion modal, clocks, undo, flip, resign/draw confirmations, and automatic localStorage recovery.
  - **Offline LAN 1v1 (`ইন্টারনেট ছাড়া ১ বনাম ১`)**: Zero-internet peer-to-peer multiplayer over WebRTC DataChannels (`iceServers: []`) with QR code pairing (`qrcode` + `jsqr` camera scanner + manual copy/paste fallback), Zod-validated protocol, host-authoritative clocks, heartbeat disconnect detection, abort (<2 moves), and rematch.
  - **Online 1v1**: Server-authoritative `chess.js` move validation, Quick Match queue, Private Room invite codes, Server-Sent Events (SSE) real-time updates, server clocks, and provisional/established Elo calculation.
  - **Vs Computer**: Offline Web Worker alpha-beta + quiescence search (`Easy`, `Medium`, `Hard`; `Expert: Coming Soon`).
  - **Saved Games & Post-Game Review**: Read-only step replay (`first`/`prev`/`next`/`last`), sequential move-by-move engine evaluation, accuracy summary, key moments, and tactical theme suggestions.
- **Learn (`/learn`) & Puzzles (`/puzzles`)**: 26 original bilingual lessons across 4 progressive levels with interactive quizzes + 14 legally verified puzzles (including multi-move lines, Daily Puzzle, hints, and Free 3/day quota).
- **Accounts, Admin & Billing**: `scrypt` password hashing + HMAC `HttpOnly` session cookies, explicit opt-in guest progress import, public profiles (`/u/:username`), protected `/admin` moderation & content console, Supabase SQL schema + RLS migrations, and Stripe Checkout / Customer Portal / Webhook handlers.
- **Silent by Design**: Zero audio playback or sound settings in this release.

---

## Architecture Diagram

```mermaid
flowchart LR
  User["Player Browser / PWA (React 19 + Vite)"] -->|"Local / Computer / Saved"| LocalStore["localStorage Repositories"]
  User -->|"Vs Computer / Game Review"| Worker["Web Worker Alpha-Beta Engine"]
  User <-->|"Offline LAN 1v1 (Same Wi-Fi / Hotspot)"| Peer["Peer Browser (WebRTC DataChannel, iceServers: [])"]
  User <-->|"Auth, Online 1v1, SSE, Billing, Admin"| Server["Express API Server (server.ts + chess.js)"]
  Server <-->|"Optional Persistence"| Supabase["Supabase Postgres + RLS"]
  Server <-->|"Checkout, Portal, Webhook"| Stripe["Stripe Billing"]
```

---

## Local Setup & Development

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment configuration**:
   Copy `.env.example` to `.env` and fill in values as needed (the app runs fully in local/in-memory preview mode without external secrets):
   - `SESSION_SECRET`: Secret for signing `HttpOnly` session cookies.
   - `ADMIN_EMAILS`: Comma-separated admin emails (note: the very first registered user in a fresh session is also granted `admin` role in preview mode).
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Optional Supabase project credentials.
   - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY`, `STRIPE_PRICE_MASTER_MONTHLY`, `STRIPE_PRICE_MASTER_YEARLY`: Optional Stripe test/live credentials.
3. **Run development server** (port `3000`):
   ```bash
   npm run dev
   ```
4. **Run tests, lint, and production build**:
   ```bash
   npm test
   npm run lint
   npm run build
   ```

---

## Supabase Database & RLS Setup

Migrations are located in `supabase/migrations/`:
1. `supabase/migrations/001_initial_schema.sql` — Tables for profiles, ratings, subscriptions, lessons, puzzles, achievements, games, reports, audit logs, and Stripe idempotency.
2. `supabase/migrations/002_rls_policies.sql` — Row Level Security policies across every table.
3. `supabase/seed.sql` — Initial bilingual lessons, puzzles, and achievements seed data.

### RLS Policy Matrix
| Table | Guest / Anon | Authenticated User | Admin |
| :--- | :--- | :--- | :--- |
| `profiles` | Read public profiles only | Read/update own profile | Read/update all (moderation) |
| `ratings` | Read public profile ratings | Read own ratings | Read all; server-role updates |
| `lessons` / `puzzles` | Read published items | Read published items | Full CRUD + publish toggle |
| `games` / `moves` | None | Read/write own matches | Read all for moderation |
| `subscriptions` | None | Read own status | Read all; webhook-only writes |
| `reports` / `audit_logs` | None | Insert report (`reports` only) | Full read & status moderation |

---

## Stripe Billing Testing (Local)

1. Set `STRIPE_SECRET_KEY` and test Price IDs in `.env`.
2. Forward webhook events locally using the Stripe CLI:
   ```bash
   stripe listen --forward-to localhost:3000/api/billing/webhook
   ```
3. Copy the CLI signing secret into `STRIPE_WEBHOOK_SECRET`.

---

## Testing Offline LAN 1v1 on Two Phones (Same Hotspot)

1. Connect **Phone A** and **Phone B** to the same local Wi-Fi or mobile hotspot (mobile data/internet can be turned off once the PWA is cached).
2. On **Phone A**, open `/play` -> **ইন্টারনেট ছাড়া ১ বনাম ১** -> tap **Offline Game তৈরি করুন** (Host). A local Offer QR code appears.
3. On **Phone B**, open `/play` -> **ইন্টারনেট ছাড়া ১ বনাম ১** -> tap **Offline Game-এ যোগ দিন** (Join), scan Phone A's QR code (or paste the offer text), and generate the Answer QR code.
4. On **Phone A**, scan Phone B's Answer QR code (or paste the answer text). The WebRTC DataChannel opens directly between both phones and gameplay starts immediately.
5. **Note on Headless/Restricted Networks**: WebRTC ICE gathering uses zero external STUN servers (`iceServers: []`) and gathers host/mDNS candidates cleanly on local networks.
