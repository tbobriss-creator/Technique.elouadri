# Security Specification & Threat Invariants

## 1. Data Invariants
1. **Manager Authority**: Only the verified Manager account (`email_verified == true && email == 'tbobriss@gmail.com'`) can create/edit/delete `team_accounts`, `team_roster`, `equipment`, `tasks`, `team_config`, and `manager_settings`, or delete/close (`status == 'completed'`) any `intervention` or modify `occurredAt` / `managerComment`.
2. **Worker Isolation**: Workers cannot read `manager_settings` (CAREL configuration / AI settings) and cannot read other workers' `team_accounts` PII (`email`, `phone`).
3. **Allowlist-Based List Queries**: All `allow list` rules on `team_roster`, `equipment`, `tasks`, and `interventions` validate `request.auth.token.email in resource.data.allowedEmails` without `get()` or `exists()` calls inside `list`.
4. **Immutable Ownership & Temporal Integrity**: `createdByUid` must equal `request.auth.uid` on creation and cannot change on update; `createdAt` must equal `request.time` on create and remain immutable; `updatedAt` must equal `request.time` on create and update.
5. **Terminal State Locking**: Once an `intervention` or `task` reaches `status == 'completed'`, workers cannot modify it; only the Manager can reopen or amend it.
6. **Strict Schema Enforcement**: Every `create` and `update` invokes `isValid*` helpers checking required keys (`hasAll`), allowed keys (`hasOnly`), types, and strict string/array size limits.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/interventions/i1`.
2. Signed-in user with `email_verified == false` attempting to read `/team_config/access`.
3. Non-team Google user reading `/equipment` list or `/interventions` list.
4. Worker attempting to read `/manager_settings/default` (CAREL readiness / AI settings).
5. Worker attempting to list all `/team_accounts` without filtering to their own email.
6. Worker attempting to create or delete `/equipment/eq1`.
7. Worker creating an intervention with `createdByUid` spoofed to another user's UID.
8. Worker creating an intervention with `status: 'completed'` (bypassing Manager closure review).
9. Worker updating an already-completed intervention (`existing().status == 'completed'`).
10. Worker updating `occurredAt` or `managerComment` on an intervention.
11. Shadow update injecting ghost field `isAdmin: true` or `extraField: 1` on `/interventions/i1` or `/tasks/t1`.
12. Resource exhaustion payload with oversized document ID (>128 chars) or oversized `problem` (>1500 chars) or client-forged `createdAt` not matching `request.time`.
