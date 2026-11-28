# Firestore Security Specification — Chess বাংলা

## 1. Data Invariants
1. **Identity Integrity**: A document at `/users/{userId}` can only be created or updated by the verified authenticated user whose `request.auth.uid == userId` and `incoming().uid == userId`.
2. **PII Isolation (Split Collection)**: User email addresses are never stored on `/users/{userId}`. They reside strictly in `/users/{userId}/private/{infoId}`, readable only by the document owner or a verified admin (`email_verified == true`).
3. **No Self-Assigned Privileges**: `/admins/{userId}` is read/write denied to all client writes; role claims cannot be set or modified from `/users/{userId}`.
4. **Immutable Creation Metadata & Temporal Integrity**: `uid` and `createdAt` cannot be modified after creation, and `createdAt` / `updatedAt` must equal `request.time`.
5. **Bounded Strings & Strict Keys**: Every write validates `keys().hasAll(...)` and `keys().hasOnly(...)` as well as strict `.size()` limits and HTTPS validation on `photoURL`.
6. **Zero List Scraping**: `allow list` is explicitly `false` on `/users` and `/users/{userId}/private` so no user can enumerate other players or harvest emails.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Shadow/Ghost Field Injection**: `POST /users/{uid}` with extra field `{ isAdmin: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing**: `POST /users/{otherUid}` or `{ uid: "otherUid" }` -> Blocked by `isOwner(userId)` and `data.uid == userId`.
3. **Unverified Email Bypass**: Request with `email: "amranul653@gmail.com"` and `email_verified: false` -> Blocked by `isVerifiedUser()`.
4. **PII Cross-User Read**: Signed-in User B reading `/users/{userA}/private/info` -> Blocked by `isOwner(userId) || isAdmin()`.
5. **Client Timestamp Forgery**: Creating `/users/{uid}` with `createdAt: "1999-01-01T00:00:00Z"` -> Blocked by `data.createdAt == request.time`.
6. **Immortal Field Mutation**: Updating `/users/{uid}` changing `createdAt` or `uid` -> Blocked by immutability & `affectedKeys().hasOnly(['displayName', 'photoURL', 'updatedAt'])`.
7. **ID Poisoning**: Writing `/users/../../../../etc/passwd` or 500-char ID -> Blocked by `isValidId(userId)`.
8. **Payload Size Exhaustion**: Writing `displayName` with 2,000 characters or `photoURL` with 5,000 characters -> Blocked by `.size()` guards.
9. **XSS Scheme Injection in Avatar**: Writing `photoURL: "javascript:alert(1)"` -> Blocked by `(data.photoURL == '' || data.photoURL.matches('^https://.*'))`.
10. **Collection Enumeration Scraping**: `list` query on `/users` or `/users/{uid}/private` -> Blocked by `allow list: if false;`.
11. **Admin Document Forgery**: Client writing `/admins/{uid}` -> Blocked by `allow write: if false;`.
12. **Startup Probe Tampering**: Client writing `/test/connection` -> Blocked by `allow write: if false;`.
