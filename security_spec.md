# Security Specification — Sahaj Capital Automobile (Firestore Rules TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every unmatched Firestore path is denied for both read and write (`allow read, write: if false`).
2. **Product Catalog Integrity**: Only verified store admins (`isAdmin()`) may create, update, or delete `/products/{productId}`. Document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars. Strings and arrays (`compatibleBikes <= 50`, `images <= 10`) have strict upper size bounds.
3. **Order PII Isolation**: `/orders/{orderId}` contains customer PII (`fullName`, `phone`, `email`, `street`, `pincode`). Only the verified owning customer (`existing().customerUid == request.auth.uid`) or verified admin may read (`get` / `list`). No `get()` or `exists()` lookups occur inside `allow list`.
4. **Order State & Ownership Integrity**:
   - On `create`, a verified non-admin customer MUST set `customerUid == request.auth.uid`, `orderStatus in ['pending', 'confirmed']`, `createdAt == request.time`, `updatedAt == request.time`, and cannot inject ghost/shadow keys.
   - On `update`, `id`, `customerUid`, and `createdAt` are immutable; `updatedAt == request.time`. Non-admin customers may only cancel (`orderStatus == 'cancelled'`) a non-terminal (`pending` or `confirmed`) order and may only modify `['orderStatus', 'updatedAt']`. Terminal states (`delivered`, `cancelled`) are locked except for `isAdmin()`.
5. **Store Settings Protection**: `/settings/{settingId}` is publicly readable via single-doc `get` (only `settingId == 'store'`), `list` is denied, and writes require `isAdmin()` with strict key allowlists and bounded `categories` array (`<= 50`).
6. **Privilege Escalation Prevention**: Only the sole Super Admin (`vidurtyagi2@gmail.com` with `email_verified == true`) holds Firestore admin privileges; `/admins/{adminId}` can only be created, updated, or deleted by `vidurtyagi2@gmail.com`. Self-assignment of admin privileges is blocked.
7. **Live Visitor Presence Safety (Zero-PII)**: `/liveVisitors/{sessionId}` stores only non-PII presence metadata (`sessionId`, `page`, `region`, `createdAt`, `lastSeenAt`). `sessionId` must be 12–64 chars matching `^[a-zA-Z0-9_\-]+$`, `page` must be in the strict allowlist, `region` must be `<= 60` chars, `createdAt` and `lastSeenAt` must equal `request.time` on create (`createdAt` immutable on update), and shadow/PII fields are strictly rejected.
8. **Walk-In Shop Sales Admin Isolation**: `/walkInSales/{saleId}` contains customer invoice PII (name, phone, address, city, state, pincode, email, optional GSTIN) and billing/GST figures; all reads (`get`/`list`) and writes (`create`/`update`/`delete`) are strictly restricted to verified store admins (`isAdmin()` / `isBootstrappedAdmin()` for list), with strict field allowlists, bounded items (`1..50`), GST rate bounds (`0..50`), and server-enforced timestamps.
9. **Customer Directory Admin-Only PII Isolation**: `/customers/{customerId}` contains admin-managed customer PII (`name`, `email`, `phone`, `address`, `city`, `state`, `pincode`, `bikeModel`, `notes`) and never stores passwords. All `get`, `list`, `create`, `update`, and `delete` operations are restricted exclusively to verified store admins (`isAdmin()` / `isBootstrappedAdmin()` for list), with strict key allowlists and server-enforced timestamps.
10. **Audit Attribution Fields**: Optional bounded `createdBy` (`<= 160` chars) and `createdByEmail` (`<= 160` chars) audit attribution fields are explicitly allowlisted on `/products`, `/orders`, `/walkInSales`, `/customers`, and `/returnRequests`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Product Creation**: Anonymous client tries to create `/products/part-hack`.
2. **Non-Admin Product Update**: Verified customer tries to alter `price` on `/products/part-1`.
3. **Product Shadow Field Injection**: Admin sends extra ghost key `isFeaturedHack: true` on `/products/part-2`.
4. **ID Poisoning Attack**: Client tries to create `/products/` with an invalid 200-char or symbol-injected doc ID `../evil$id`.
5. **Order Identity Spoofing**: Verified customer `uid-A` tries to create an order with `customerUid: "uid-B"`.
6. **Order PII Blanket Read**: Verified customer `uid-A` tries to `get` `/orders/SCA-ORD-9999` owned by `uid-B`.
7. **Order Unfiltered List Scrape**: Verified customer `uid-A` runs unfiltered `list` on `/orders` without matching `customerUid == uid-A`.
8. **Order Payment Status Tampering**: Verified customer `uid-A` tries to update `paymentStatus` from `'pending'` to `'paid'` on their own COD order.
9. **Order Terminal State Mutation**: Verified customer `uid-A` tries to change `orderStatus` on an already `'delivered'` order.
10. **Order Client Timestamp Forgery**: Customer submits a backdated `createdAt` instead of `request.time`.
11. **Admin Email Spoofing (Unverified Email)**: Caller has token email `vidurtyagi2@gmail.com` but `email_verified: false` and attempts to write `/settings/store`.
12. **Self-Assigned Admin Escalation**: Regular verified user tries to create `/admins/{theirUid}` with `{ role: "admin" }`.
13. **LiveVisitor PII/Shadow Injection**: Client tries to write extra fields (`ip`, `phone`, `email`) or an oversized `region` (> 60 chars) or spoofed `lastSeenAt` to `/liveVisitors/{sessionId}`.
14. **Non-Admin Walk-In Sales Read/Write**: Regular customer or anonymous visitor tries to read, list, create, update, or delete `/walkInSales/SCA-SHOP-1001`.
15. **Non-Admin Customer Directory Read/Write or Password Injection**: Non-admin user tries to read/modify `/customers/cust-1`, or any caller attempts to inject a `password` shadow field into `/customers/cust-1`.
