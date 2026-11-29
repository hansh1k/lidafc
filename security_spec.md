# Security Specification — FC Lida Portal

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unmapped path is denied (`allow read, write: if false`).
2. **Verified Identity**: All writes and PII reads require `request.auth != null && request.auth.token.email_verified == true`.
3. **RBAC Admin Control**: Only bootstrapped admin (`feschaaa@gmail.com` with verified email) or users listed in `/admins/{uid}` may mutate public club content (`players`, `news`, `matchCenter/*`, `fixtures`, `storeKits`, `siteConfig`) or manage admin accounts.
4. **PII Isolation**: `/storeOrders/{orderId}` and `/admins/{adminUid}` cannot be read or listed by non-owner/non-admin users. List queries on `storeOrders` enforce `resource.data.userId == request.auth.uid` (or `isAdmin()`).
5. **Immutable Ownership & Timestamps**: `storeOrders.userId`, `storeOrders.userEmail`, and `storeOrders.createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Once a `storeOrders` document reaches `completed` or `cancelled`, non-admin owners can no longer modify it.
7. **Volumetric & URL Guards**: Every string and list has explicit upper bounds; URLs and image sources strictly allow `https://`, `http://`, relative `/...`, or `data:image/(png|jpeg|jpg|webp);base64,...` (never `javascript:` or SVG scripts).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Token claims `email: 'feschaaa@gmail.com'` with `email_verified: false` attempting `POST /players/p1`.
2. **Self-Assigned Admin Escalation**: Regular verified user attempting to create `/admins/{ownUid}` with `role: 'admin'`.
3. **Shadow Ghost Field Injection**: Admin updating `/players/p1` with an undeclared field `isSuperUser: true`.
4. **Path ID Poisoning**: Creating `/news/../../etc/passwd` or 300-character document ID.
5. **XSS URL Scheme Injection**: Admin writing `imageSrc: "javascript:alert(1)"` in `/news/n1`.
6. **Oversized Array Exhaustion**: Writing 250 items in `/storeOrders/o1.items` or 100 rows in `/matchCenter/standings.rows`.
7. **Order Owner Spoofing**: Verified user A creating `/storeOrders/o2` with `userId: 'userB'`.
8. **Order Status Privilege Escalation**: Order owner updating their own order from `new` to `completed` (owner may only cancel from `new`).
9. **Terminal State Violation**: Order owner attempting to re-open a `cancelled` or `completed` order.
10. **PII Cross-User Read**: Verified user A attempting `get` or `list` on user B's `/storeOrders/{orderId}`.
11. **Forged Timestamp**: Creating `/storeOrders/o3` with client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
12. **Admin Self-Lockout Deletion**: Admin attempting to delete their own `/admins/{selfUid}` record.
