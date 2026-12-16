# Priority 1 security and data-integrity work

**Status:** Code-level PIN rate-limit hardening, seven-day retention and route regression tests are committed in this draft. Typecheck, unit tests and build passed for code commit `35d858c`; staging and production verification remain pending. No remote database, secret, deployment or Worker configuration was changed.

## Scope

This work closes the Priority 1 findings from the nine-phase audit:

1. Measure profile PIN hashing and verification under the deployed Cloudflare Worker CPU budget.
2. Verify that every Movies/TV library and progress operation is constrained by both the authenticated account and active viewing profile.
3. Exercise cross-account and cross-profile authorization failures against a real isolated D1 database.
4. Establish a production D1 backup, migration preflight, postflight, and recovery procedure for migration 0017.

## Initial source findings

- `worker/auth/profile-pin.ts` uses PBKDF2-HMAC-SHA-256 with 100,000 iterations and a 16-byte random salt. The cost is fixed in the encoded verifier and verification rejects other iteration counts.
- `worker/auth/profiles.ts` scopes profile lookup by `user_id` and `id`, and scopes session profile changes by token hash and user ID. PIN attempts use hashed profile and valid-IP buckets with atomic upserts; successful verification clears only the profile counter, missing/malformed IP metadata falls back to profile-only limiting, and valid IPv6 addresses are canonicalized before hashing.
- `worker/auth/session.ts` resolves the active profile through a join requiring both `sessions.user_id` and `sessions.active_profile_id`.
- `migrations/0017_viewing_profiles.sql` rebuilds the sessions, unified library, Movie progress, and TV episode progress tables. It copies legacy rows into each account's default profile and preserves the staging-specific `access_email` and `access_subject` session columns.
- The PIN unit tests verify correct/wrong PINs, salt uniqueness, and malformed input. They do not measure Worker CPU or end-to-end request latency.
- The profile route tests now cover successful-PIN counter retention, wrong/malformed PIN attempts, absent and malformed client IPs, atomic UPSERT SQL and canonical IPv6 bucket hashing. `worker/media/profileIsolation.test.ts` covers authenticated and unauthenticated requests for 14 unified/legacy Movie-TV library and progress routes, asserting that server-session account/profile IDs are used and client-supplied IDs are ignored. These tests use a D1 mock and do not constitute real D1 concurrency or full cross-account data-isolation tests.

## Code-level remediation in this branch

- Preserve the existing PBKDF2 verifier format and 100,000-iteration setting; no KDF parameter was changed without Worker-runtime CPU measurements.
- Retain the IP-wide attempt counter after a successful PIN check; only the profile-specific bucket is cleared.
- Use profile-only rate limiting when the Cloudflare client IP header is absent or malformed, avoiding a shared `unknown` bucket; canonicalize valid IPv6 before hashing to prevent alternate textual representations from creating separate IP buckets.
- Add migration `0018_auth_rate_limit_retention.sql`, which prunes records older than seven days on migration and after every rate-limit INSERT or UPDATE. The longest current bucket window is 24 hours.
- Typecheck, unit tests and build passed for code commit `35d858c`. Migration 0018 still requires isolated-D1/staging application and verification; production remains untouched.

## Workstream A — PIN CPU and abuse resistance

### Required measurements

Run on the actual deployed Worker compatibility date/runtime and plan, not only Node/Vitest:

- Hash one PIN and verify one correct PIN.
- Verify one incorrect PIN.
- Record Worker CPU time separately from wall-clock time.
- Repeat under realistic concurrent requests and near the account/IP rate limits.
- Confirm the request remains within the configured Worker CPU limit with headroom.
- Record runtime, compatibility date, plan/CPU limit, sample count, p50/p95/max CPU and wall-clock latency.

Do not lower or raise the iteration count based solely on local benchmark results. Any KDF change requires a versioned verifier format, compatibility tests, and an explicit migration/re-hash strategy. A PIN has low entropy; rate limiting and strong server-side controls remain mandatory.

### Abuse tests

- Concurrent failed attempts cannot exceed the configured profile/IP allowance due to a lost-update race.
- A successful verification clears only the intended buckets.
- Malformed PIN input is counted consistently with the documented policy.
- Rate-limit storage has a bounded retention/cleanup strategy.
- Missing/invalid client IP metadata does not accidentally create an unbounded bypass or shared global lockout.
- PIN hashes and raw PINs never appear in API responses or logs.

## Workstream B — account/profile authorization matrix

Exercise every Movies and TV library/progress route for these cases:

| Session | Requested data | Expected result |
|---|---|---|
| Account A / Profile A1 | A1 data | Allowed |
| Account A / Profile A1 | A2 data | Not visible or mutable |
| Account A / Profile A1 | Account B data | Not visible or mutable |
| Account B / Profile B1 | Account A data | Not visible or mutable |
| Expired/revoked session | Any private data | 401 |
| No session | Any private data | 401 |

For each list/read/write/delete route, verify SQL predicates include the server-derived `user_id` and `profile_id`. Never accept either identity from a request body, query parameter, or client-controlled header.

Also test profile deletion while sessions are active, profile switching, parallel requests during switching, and account sign-out. Verify that the session's profile is always resolved from the same authenticated session row.

## Workstream C — isolated D1 integration tests

Build a disposable local D1 fixture with at least two accounts, two profiles per account, overlapping Movie/TV external IDs, active and expired sessions, library records, Movie progress, and TV episode progress.

Verify:

- Correct account/profile read and write isolation.
- Cross-account composite foreign-key rejection.
- Cross-profile record isolation even within one account.
- Profile deletion cascades only that profile's records.
- Active sessions are moved to the default profile before a non-default profile is deleted.
- Profile limit and case-insensitive name uniqueness under concurrent creation.
- No migration or test operation touches staging or production.

## Workstream D — production migration safety

Migration 0017 is a table-rebuild migration. Before production execution:

1. Identify the exact production D1 database/resource ID from the approved deployment configuration; do not infer it from staging.
2. Capture the migration journal and schema for every affected table.
3. Take and retain a restorable production D1 backup using the supported Cloudflare backup/export mechanism.
4. Record pre-migration row counts and key aggregates for accounts, sessions, viewing profiles (if any), Movie/TV library rows, and Movie/TV progress.
5. Verify that the deployed schema matches the migration's assumptions, including all session metadata columns and the TV progress column names.
6. Run the migration against a production-like disposable database restored from the backup.
7. Verify row counts, default-profile backfill, account/profile ownership, preserved session metadata, indexes, and `PRAGMA foreign_key_check`.
8. Document the tested recovery path and expected session invalidation/continuity behavior.
9. Obtain explicit production approval before applying any production migration.

A D1 backup is not considered valid until a restore has been tested. Do not attempt an improvised reverse SQL migration after destructive table rebuilds.

## Acceptance criteria

- [ ] Worker-runtime PIN CPU benchmark recorded with adequate headroom.
- [x] Route-level mocked-D1 tests cover 14 unified and legacy Movie/TV library/progress operations, including unauthenticated access and server-derived account/profile binding.
- [x] PIN regression tests cover successful/failed/malformed attempts, invalid IP fallback, IPv6 canonicalization and the atomic UPSERT statement.
- [x] Typecheck, unit tests and build pass for code commit `35d858c`.
- [ ] Migration 0018 applied and verified on staging after review/merge.
- [ ] Concurrent rate-limit tests pass and retention is bounded.
- [ ] Every Movies/TV private route passes the account/profile authorization matrix.
- [ ] Isolated D1 integration suite passes, including concurrency and cascades.
- [ ] Production D1 schema and migration journal inspected read-only.
- [ ] Production backup restore tested on an isolated database.
- [ ] Migration 0017 preflight and postflight evidence attached.
- [ ] No production migration or deployment performed without explicit approval.

## Safety boundary

This branch is limited to tests, evidence, and documented remediation. It does not apply migration 0017 to production, modify production data, rotate secrets, change deployment settings, or deploy a Worker. Staging must also remain unchanged until the relevant test plan and execution target are explicitly confirmed.
