# Security Specification — Al-Fewz Daily Deen Growth Tracker

## 1. Data Invariants
1. All reads and writes to user data require `request.auth != null && request.auth.token.email_verified == true`.
2. A student profile at `/students/{studentId}` can only be created, read, or updated by `request.auth.uid == studentId` (or read by a verified admin), and `role` must always be `'student'`.
3. A daily log at `/dailyLogs/{logId}` must have `logId == request.auth.uid + '_' + incoming().day`, guaranteeing each student has at most one log per date and cannot overwrite another user's log.
4. `uid`, `day`, and `createdAt` on `/dailyLogs/{logId}` are immutable after creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
5. A referral at `/referrals/{referralId}` belongs strictly to `incoming().uid == request.auth.uid` on create with `status == 'submitted'`. Only verified admins can update `status` to `'verified'`.
6. Admin access is restricted to verified `alfewz18@gmail.com` or an explicit document in `/admins/{request.auth.uid}`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Read `/dailyLogs` or write `/students/uid1` with `auth == null`.
2. **Unverified email write**: Create `/dailyLogs/u1_2026-12-07` with `email_verified: false`.
3. **Email spoofing admin**: Read `/dailyLogs` with `token.email == 'alfewz18@gmail.com'` and `email_verified: false`.
4. **Cross-user profile read (PII leak)**: User B attempts `get` on `/students/userA`.
5. **Self-assigned admin escalation**: User A creates `/students/userA` with `role: 'admin'` or writes `/admins/userA`.
6. **Log ID spoofing / cross-user overwrite**: User A writes `/dailyLogs/userB_2026-12-07` with `uid: 'userA'`.
7. **Shadow field injection**: User A creates `/dailyLogs/userA_2026-12-07` with extra field `isApproved: true`.
8. **Client timestamp forgery**: User A sends `createdAt: new Date(0)` instead of `serverTimestamp()`.
9. **Immutable field mutation**: User A updates `/dailyLogs/userA_2026-12-07` changing `day` or `uid` or `createdAt`.
10. **Resource exhaustion / oversized string**: User A sets `note` to 1,000 chars (> 400) or `logId` > 128 chars.
11. **Referral self-verification**: Student creates `/referrals/ref1` with `status: 'verified'` or updates `status` from `'submitted'` to `'verified'`.
12. **Blanket list scraping**: Student B executes `list` on `/dailyLogs` or `/referrals` without scoping to `uid == request.auth.uid`.
