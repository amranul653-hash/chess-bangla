# Chess বাংলা — System Architecture

## Overview
Chess বাংলা is structured around strict separation between pure chess domain logic, local/cloud storage repositories, peer-to-peer LAN transport, and server-authoritative multiplayer & billing endpoints.

## Module Layers

1. **Pure Domain Layer (`src/lib/chess/*`)**
   - `rules.ts`: Move validation helpers, castling/capture detection, material count, PGN/FEN reconstruction using `chess.js`.
   - `clock.ts`: Pure elapsed-time deduction, increment handling, and `MM:SS` formatting.
   - `rating.ts`: Provisional (`K=32`, <30 games) and established (`K=16`) Elo delta updates.
   - `entitlements.ts`: Free / Pro / Master feature gating and daily puzzle & review quota helpers.
   - `puzzles.ts`: Date-keyed deterministic Daily Puzzle selection and multi-move continuation verifier.
   - `review.ts`: Sequential post-game move evaluation, centipawn swing classification (`best`, `good`, `inaccuracy`, `mistake`, `blunder`, `forced`), accuracy calculation, and practice theme detection.

2. **Offline Chess Engine (`src/lib/chess/stockfish/*`)**
   - `engine.worker.ts`: Pure-TypeScript Web Worker implementing negamax alpha-beta search, quiescence capture search, move ordering (MVV-LVA), and piece-square positional tables.
   - `engineService.ts`: Promise-queued singleton worker client with automatic main-thread fallback when Web Workers are unavailable.

3. **Offline LAN P2P Layer (`src/lib/lan/*`, `src/hooks/useLanGame.ts`)**
   - `lan-message-schema.ts`: Versioned (`version: 1`) Zod schemas for `hello`, `move`, `sync_state`, `clock_sync`, `heartbeat`, `resign`, `draw_offer`, `draw_response`, `abort`, `rematch_offer`, and `rematch_accept`.
   - `webrtc-peer.ts`: Zero-STUN `RTCPeerConnection` wrapper (`iceServers: []`) generating compact JSON SDP payloads suitable for QR codes and manual copy/paste.

4. **Repository & Persistence Layer (`src/lib/repositories/*`)**
   - `localRepositories.ts`: Zod-validated `localStorage` persistence for settings, progress, game history, active match recovery, and explicit guest migration export (`exportGuestDataForMigration()`).

5. **Express Backend (`server.ts`, `src/lib/server/*`)**
   - `HttpOnly` HMAC-signed session cookies + `crypto.scryptSync` salted password hashing.
   - Rate-limited auth & matchmaking endpoints.
   - Server-authoritative `chess.js` move execution, SSE live game broadcast, Stripe checkout/portal/webhook (with raw body verification and idempotency), and admin moderation routes.
