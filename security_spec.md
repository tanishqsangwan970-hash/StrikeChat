# StrikeChat Security Specification

## 1. Data Invariants
1. Public user profiles (`/users/{userId}`) never contain PII (`email`, `phone`); PII lives strictly inside `/users/{userId}/private/info` readable only by the owner or verified admin.
2. Users cannot self-assign `isOwner`, `isPlayer`, or arbitrary Sparks on signup; only verified admins can modify `isOwner`, `isPlayer`, or grant Sparks to others.
3. Server messages (`/servers/{serverId}/messages/{messageId}`) require the caller to be a member of the parent server (or official server) and match `authorId == request.auth.uid`.
4. DM threads (`/dmThreads/{threadId}`) always contain strictly 2 participants; messages and thread reads/writes are restricted strictly to those 2 participants.
5. Friend requests (`/friendRequests/{requestId}`) are readable and updatable only by the 2 participants listed in `participantIds`.
6. Document IDs are hardened (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and all strings/arrays have explicit max sizes.
7. Server timestamps (`request.time`) are enforced on `createdAt` and `updatedAt`.
8. Initial database seed documents (`shopItems`, `quests`, `giveaways`, official `srv_strike_hq`) can only be seeded once in an atomic batch with `/meta/seed`.
9. Contact inquiries (`/inquiries/{inquiryId}`) accept validated public creates but are readable/deletable only by verified admins.
10. Ended giveaways (`status == 'ended'`) are locked from further non-admin updates.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/users/u1`**: No auth token -> denied.
2. **PII snooping `/users/u1/private/info` by `u2`**: Not owner or admin -> denied.
3. **Self-promotion to owner**: `POST /users/u2` with `isOwner: true` -> denied.
4. **Shadow field injection**: `PATCH /users/u1` with extra ghost field `isVerified: true` -> denied by `affectedKeys().hasOnly(...)` and `isValidPublicUser`.
5. **Email spoofing admin**: Auth token with `email == 'coralcove156@gmail.com'` and `email_verified: false` -> denied.
6. **Spoofed message author**: `POST /servers/s1/messages/m1` with `authorId: 'someone_else'` -> denied.
7. **Unauthorized DM read**: `GET /dmThreads/dm1/messages` by non-participant `u3` -> denied.
8. **ID poisoning**: `POST /servers/s1/messages/` with 500-char or invalid ID `../evil` -> denied by `isValidId`.
9. **Oversized message content**: `content` > 4000 chars -> denied by schema size check.
10. **Forged client timestamp**: `POST /servers/s1/messages/m2` with backdated `createdAt` != `request.time` -> denied.
11. **Entering ended giveaway**: `PATCH /giveaways/g1` adding UID when `status == 'ended'` -> denied.
12. **Reading admin inquiries**: `GET /inquiries` as non-admin user -> denied.
