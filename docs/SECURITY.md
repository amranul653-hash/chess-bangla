# Security & Privacy Model — Chess বাংলা

## Authentication & Sessions
- **Password Hashing**: Salted `crypto.scryptSync` (`64`-byte derived key) verified with `crypto.timingSafeEqual`.
- **Session Cookies**: HMAC-SHA256 signed payload stored in `HttpOnly` cookie (`SameSite=None; Secure; Partitioned` over HTTPS/iframe, `SameSite=Lax` on local HTTP).
- **Rate Limiting**: Per-IP and per-player throttling on `/api/auth/login`, `/api/auth/signup`, and `/api/online/queue/join`.

## Authorization & Data Isolation
- **Server-Side Validation**: Every online move is validated by `chess.js` on the server; client turn spoofing or illegal moves are rejected with `400`/`403`/`409`.
- **Admin Routes**: All `/api/admin/*` routes enforce `requireAdmin` (never trusting client flags).
- **Public Profile Sanitization**: `/api/profiles/:username` returns only public fields (`username`, `displayName`, `bio`, `ratings`, `createdAt`), omitting email, billing status, and role.
- **Supabase RLS**: `supabase/migrations/002_rls_policies.sql` enforces row-level isolation when connected to Postgres.

## Billing Integrity
- Paid plans (`pro`, `master`) are only upgraded server-side inside `/api/billing/webhook` after verifying `stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)`.
- Duplicate Stripe event IDs are ignored via idempotency tracking (`processedStripeEvents`).

## LAN & Client Storage Safety
- All incoming WebRTC DataChannel JSON payloads are validated with Zod (`lanMessageSchema`) before mutating board or clock state.
- `localStorage` reads use `safeStorage.ts` schema validation and safely recover from corrupted JSON without crashing the UI.
