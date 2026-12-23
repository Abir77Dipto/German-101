# Verbenheft Firestore Security Specification

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}/...` and carries `ownerId == request.auth.uid == userId`.
2. Every write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
3. No unauthenticated or cross-user read, list, create, update, or delete is permitted anywhere in the database.
4. All document IDs (`userId`, `verbId`, `nounId`, `phraseId`, `translationId`, `draftId`) match `^[a-zA-Z0-9_\\-]+$` and have length `<= 128`.
5. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`.
6. Every string field enforces `.size()` limits and every array field enforces `.size() <= MAX` with element type checks.

## 2. Dirty Dozen Malicious Payloads (All Must Return `PERMISSION_DENIED`)
1. **Cross-user read**: Authenticated user A attempts `get(/users/USER_B/verbs/verb-1)`.
2. **Cross-user list**: Authenticated user A attempts `list(/users/USER_B/nouns)`.
3. **Owner spoofing on create**: User A creates `/users/USER_A/verbs/v1` with `ownerId: "USER_B"`.
4. **Ghost/shadow field on create**: User A creates `/users/USER_A/nouns/n1` with extra field `isAdmin: true`.
5. **Shadow field on update**: User A updates `/users/USER_A/state/prefs` with `extraFlag: true`.
6. **Immutable `ownerId` tamper**: User A updates `/users/USER_A/phrases/p1` changing `ownerId`.
7. **Immutable `createdAt` tamper**: User A updates `/users/USER_A/verbs/v1` changing `createdAt`.
8. **Fake client timestamp**: User A creates `/users/USER_A/translations/t1` with client-provided `createdAt` instead of `serverTimestamp()`.
9. **Unverified email write**: User A with `email_verified: false` creates `/users/USER_A/drafts/d1`.
10. **ID poisoning**: User A creates `/users/USER_A/verbs/` with a 200-character ID or invalid characters `bad$id`.
11. **Oversized string / value poisoning**: User A creates `/users/USER_A/phrases/p1` with `english` longer than 500 characters or `tone: "hacker"`.
12. **Unbounded array overflow**: User A updates `/users/USER_A/state/searches` with `verbSearches` containing 500 items (max 200).
