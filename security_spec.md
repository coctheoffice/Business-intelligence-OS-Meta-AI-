# Security Specification — Meridian Business OS

## 1. Data Invariants
1. **Owner Isolation**: Every `customers`, `workflows`, `tasks`, and `communications` document must carry `ownerId == request.auth.uid` on creation and never change `ownerId` on update.
2. **Private Profile Boundary**: `users/{userId}` contains PII (`email`, `displayName`) and is readable/writable strictly by `request.auth.uid == userId`. List queries on `/users` are denied.
3. **Immutable Audit Timestamps**: `createdAt` must equal `request.time` at creation and remain immutable on update; `updatedAt` must equal `request.time` on every write.
4. **Strict Schema & Bounds**: All strings enforce `.size()` upper bounds, numeric counters/durations are bounded, and unknown/shadow keys are rejected via `hasOnly()`.
5. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-Tenant Read**: User B attempts `get` on User A's `customers/{id}` -> `PERMISSION_DENIED`.
2. **Unscoped List Scrape**: User attempts `list` on `/tasks` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User A creates task with `ownerId: "user_b"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates customer with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Immutable Owner Tamper**: User A updates task `ownerId` to `"user_b"` -> `PERMISSION_DENIED`.
6. **Timestamp Forgery**: User A creates workflow with backdated `createdAt` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A writes to `/tasks/` with 200-char ID or invalid characters (`../x`) -> `PERMISSION_DENIED`.
8. **Role Escalation**: User A creates `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
9. **Oversized Payload (Denial of Wallet)**: User A writes 10KB string to `task.title` -> `PERMISSION_DENIED`.
10. **Enum Bypass**: User A updates `task.status` to `"hacked_state"` -> `PERMISSION_DENIED`.
11. **Unverified Email Write**: Unverified auth token attempts `create` on `/workflows/{id}` -> `PERMISSION_DENIED`.
12. **User Directory Enumeration**: Authenticated user attempts `list` on `/users` -> `PERMISSION_DENIED`.
