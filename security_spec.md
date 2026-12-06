# Firestore Security Specification — Chess বাংলা

## 1. Data Invariants
1. **Identity Integrity**: A document at `/users/{userId}` can only be created or updated by the verified authenticated user whose `request.auth.uid == userId` and `incoming().uid == userId`.
2. **PII Isolation (Split Collection)**: User email addresses are never stored on `/users/{userId}`. They reside strictly in `/users/{userId}/private/{infoId}`, readable only by the document owner or a verified admin (`email_verified == true`).
3. **No Self-Assigned Privileges**: `/admins/{userId}` is read/write denied to all client writes; role claims cannot be set or modified from `/users/{userId}`.
4. **Immutable Creation Metadata & Temporal Integrity**: `uid`, `createdAt`, `whiteUserId`, `blackUserId`, and `creatorUserId` cannot be modified after creation, and `createdAt` / `updatedAt` must equal `request.time`.
5. **Bounded Strings & Strict Keys**: Every write validates `keys().hasAll(...)` and `keys().hasOnly(...)` as well as strict `.size()` limits, bounded lists (`moves.size() <= 500`, `participants.size() == 2`), and HTTPS validation on `photoURL`.
6. **Zero List Scraping**: `allow list` is `false` on `/users`, `/users/{userId}/private`, `/online_invites`, and `/lan_rooms`. All permitted `list` queries (`/online_queue`, `/online_games`, `/online_games/{gameId}/chat`) strictly validate `resource.data` without `get()` or `exists()`.
7. **Atomic Match Pairing (`existsAfter`)**: Transitioning `/online_queue/{userId}` to `'matched'` or `/online_invites/{code}` to `'accepted'` is only permitted when the referenced `/online_games/{gameId}` document exists in the same atomic transaction/batch (`existsAfter`).
8. **Terminal State Locking & Master Gate**: Once `/online_games/{gameId}` leaves `'active'`, moves, draws, resignations, and aborts are permanently rejected; only participants (`whiteUserId` or `blackUserId`) can request/accept a rematch or create messages in `/online_games/{gameId}/chat/{messageId}` verified via parent `get()`.
9. **4-Digit Room Relay Isolation (`/lan_rooms/{roomCode}`)**: Only verified users can `get` or `create` a 4-digit numeric room (`^[0-9]{4}$`), only one guest can claim an open `'hosting'` room (`blackUserId == ''` -> `request.auth.uid`, `whitePeerId != blackPeerId`), and only room participants (`whiteUserId` or `blackUserId`) can submit moves, chat, draw offers, resignations, or rematches while preserving immutable host/creation fields.
10. **bKash / Nagad Payment & Entitlement Isolation (`/payment_requests/{requestId}`, `/subscriptions/{userId}`)**: Verified users may only submit `'pending'` payment requests for themselves matching exact BDT plan pricing (`149`/`1490`/`299`/`2990`, or `20`/`50` on Monthly with single-use `FRIENDCHESS` coupon) and merchant wallet `01880951223`, cannot reuse `FRIENDCHESS` once redeemed in `/subscriptions/{userId}.redeemedCoupons`, cannot list other users' payment requests, cannot approve/modify requests, and cannot write to `/subscriptions/{userId}`—only verified Admins (`isAdmin()`) may approve/reject pending requests (with terminal state lock) or write active subscriptions with `planType`, `billingCycle`, `couponUsed`, `redeemedCoupons`, `expiresAtMs`, and `expiresAt`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Shadow/Ghost Field Injection**: `POST /users/{uid}` or `/online_games/{id}` with extra field `{ isAdmin: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing**: Creating `/online_queue/{otherUid}` or `/online_games/{id}/chat/{msg}` with `senderId != request.auth.uid` -> Blocked by `isOwner` / `senderId == request.auth.uid`.
3. **Unverified Email Bypass**: Write request with `email_verified: false` -> Blocked by `isVerifiedUser()`.
4. **PII Cross-User Read**: Signed-in User B reading `/users/{userA}/private/info` -> Blocked by `isOwner(userId) || isAdmin()`.
5. **Client Timestamp Forgery**: Creating `/online_queue/{uid}` or `/online_games/{id}` with forged `updatedAt` -> Blocked by `incoming().updatedAt == request.time`.
6. **Immortal Field Mutation**: Updating `/online_games/{id}` changing `whiteUserId`, `blackUserId`, or `createdAt` -> Blocked by immutability checks.
7. **ID Poisoning**: Writing `/online_games/../../../../etc/passwd` or 500-char ID -> Blocked by `isValidId()`.
8. **Payload Size Exhaustion**: Writing `displayName` > 80 chars, `fen` > 150 chars, or `text` > 300 chars -> Blocked by `.size()` guards.
9. **XSS Scheme Injection in Avatar**: Writing `photoURL: "javascript:alert(1)"` -> Blocked by `isValidPhotoUrl()`.
10. **Invite Scraping / Collection Enumeration**: `list` query on `/online_invites` or `/users` -> Blocked by `allow list: if false;`.
11. **Terminal State Replay / Post-Game Move Tampering**: Submitting a move (`affectedKeys` including `fen`/`moves`) when `existing().status != 'active'` -> Blocked by `existing().status == 'active'`.
12. **Orphaned Queue/Invite Match Spoofing**: Marking `/online_invites/{code}` as `'accepted'` with a non-existent `gameId` -> Blocked by `existsAfter(/databases/$(database)/documents/online_games/$(incoming().gameId))`.
