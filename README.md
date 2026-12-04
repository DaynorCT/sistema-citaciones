# SIDN Admin Web

Full-stack Next.js foundation for the SIDN licensing platform. The application owns its server-side API routes and uses one central SQLite database. The existing Expo application under `../app` is independent and is not modified by this workspace.

## Requirements

- Node.js 20.9 or newer
- npm 10 or newer

## Local setup

```bash
npm install
cp .env.example .env.local
npm run db:migrate
npm run admin:bootstrap
npm run dev
```

Set `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD` in the environment before running the bootstrap command. There is deliberately no default administrator password. The bootstrap command refuses to replace an existing administrator.

The development database defaults to `admin-web/.data/sidn.db`. Set `DATABASE_PATH` to use another location. In production, the default is `/data/sidn.db`.

The local database can be reset to a clean state when the panel is full of test data. Stop the dev server first, because it keeps the file open:

```bash
pkill -f "next dev"
rm -f .data/sidn.db .data/sidn.db-wal .data/sidn.db-shm
set -a; . ./.env.local; set +a
npm run db:migrate      # recreates the seven tables
npm run db:seed         # bootstraps the first administrator again
npm run dev
```

That rebuilds the database file from scratch: the schema comes back with the migrations and the administrator comes back with the credentials of `.env.local`, and every teacher, license, activation code, activation, session and audit row is gone. To keep the database file and only drop the data, delete the rows instead, in this order because of the foreign keys:

```bash
sqlite3 .data/sidn.db "
 DELETE FROM activations;
  DELETE FROM activation_codes;
  DELETE FROM licenses;
  DELETE FROM teachers;
  DELETE FROM audit_logs;
  DELETE FROM admin_sessions;
"
```

A local signing key is needed before the mobile API can answer a redemption. The private key never leaves the server and the public one travels in the APK build:

```bash
openssl genpkey -algorithm ed25519 -out ~/.sidn/licenses-dev.pem
# put the PEM in SIDN_LICENSE_PRIVATE_KEY inside .env.local
SIDN_LICENSE_PRIVATE_KEY="$(cat ~/.sidn/licenses-dev.pem)" npm run license:public-key
```

The printed value is the `EXPO_PUBLIC_SIDN_LICENSE_PUBLIC_KEY` of the APK build. A development key and a production key are different keys: changing one requires reinstalling the APK, because the public key travels inside the bundle.

## Licensing secrets and APK public key

The server requires two deployment secrets:

- `SIDN_LICENSE_PRIVATE_KEY`: a PKCS#8 PEM Ed25519 private key used only to sign entitlements.
- `SIDN_LICENSE_HASH_SECRET`: a random secret of at least 32 bytes used for keyed hashes of activation codes, bearer tokens, and installation identifiers.

The admin API requires one more deployment secret:

- `SIDN_ADMIN_SESSION_SECRET`: a random secret of at least 32 bytes used for the keyed hash of the administrator session tokens.

Keep every value in the deployment secret manager, never in source control. `.env.example` contains only blank placeholders.

Derive the public verification value with:

```bash
npm run license:public-key
```

The command prints one base64url value and never prints the private key. Copy that value into the APK build environment as `EXPO_PUBLIC_SIDN_LICENSE_PUBLIC_KEY`. The Expo build receives the public key only; the server private key must not be exposed to the APK or its build environment.

## Mobile licensing API

The server exposes exactly these mobile endpoints:

- `POST /api/v1/mobile/activations/redeem` redeems a one-time code and returns the opaque activation token, signed entitlement, teacher identity, and license metadata.
- `POST /api/v1/mobile/activations/recover` proves that a code belongs to the license an installation already holds and returns a fresh signed entitlement. It never creates an activation, never consumes the code and never rotates the activation token, so a teacher who lost the local password restores the access without losing a single academic record. A code of another license answers `ACTIVATION_NOT_FOUND` without touching anything.
- `GET /api/v1/mobile/activations/status` reads status by `Authorization: Bearer <activationToken>`.

Activation codes and bearer tokens are stored only as keyed hashes. Redemption and every license or device transition run in one SQLite transaction and increment the monotonic license version. The recovery reissues the entitlement of the activation that the device already has: it keeps the license version, leaves the stored token untouched and records an `activation.entitlement_reissued` audit event.

### Mobile rate limiting

The public endpoints apply fixed-window buckets in memory, which fits the single-replica deployment:

| Bucket | Identity | Limit | Window |
| --- | --- | --- | --- |
| Redemption (global) | none, it ignores the client | 120 attempts | 1 minute |
| Redemption (per code) | the keyed hash of the code | 10 attempts | 15 minutes |
| Redemption (per installation) | the keyed hash of the installation id | 10 attempts | 1 minute |
| Recovery (global) | none, it ignores the client | 60 attempts | 1 minute |
| Recovery (per code) | the keyed hash of the code | 10 attempts | 15 minutes |
| Recovery (per installation) | the keyed hash of the installation id | 10 attempts | 1 minute |
| Status (global) | none, it ignores the client | 600 calls | 1 minute |
| Status (per token) | the keyed hash of the activation token | 120 calls | 1 minute |

- The client address is never used as an identity. `X-Forwarded-For` and `X-Real-IP` are spoofable, so a bucket keyed by address could be rotated at will. The global buckets are the backstop that no rotation empties, and the per-code and per-token buckets protect one code and one activation.
- The identity buckets are bounded: the expired windows are removed and the oldest bucket is evicted when the process holds 10 000 of them. The global buckets are never evicted.
- A limited call answers with `RATE_LIMITED` and a `retry-after` header, the same machine code the APK already handles.

## Administrative panel

The private panel lives under `/admin` and uses the same-origin API described below. Its routes are:

| Route | Purpose |
| --- | --- |
| `/admin/login` | Sign in with the revocable HttpOnly session cookie. |
| `/admin` | Operational dashboard with license, code, device and audit totals. |
| `/admin/docentes` | Register, edit, suspend and reactivate teacher identities. |
| `/admin/licencias` | List and create licenses; open `/admin/licencias/:id` for policy and state transitions. |
| `/admin/codigos` | Create one-time activation codes, reveal the plaintext once and revoke available codes. |
| `/admin/dispositivos` | Inspect device activations and revoke or release a device slot. |
| `/admin/auditoria` | Filter and paginate the administrator audit history. |
| `/admin/administradores` | Manage administrator accounts; visible only to `SUPER_ADMIN`. |

The panel follows the shared SIDN visual tokens in `../app/design/system.md`. Its radius scale is the documented exception: the panel uses a denser and less rounded scale (6/8/10 px) than the mobile theme, with the same token names and no additional token. It uses real API data only; there are no mock records in production paths.

## Importar estudiantes para citaciones

En **Citación**, subí un archivo `.xlsx` con los encabezados **RUDE**, **Estudiante**, **Curso** y **Materia** en la primera fila de la primera hoja. Formateá la columna RUDE como texto antes de ingresar los códigos para conservar los ceros iniciales. Usá letras y dígitos, sin símbolos ni espacios internos.

Dejá **Materia** en blanco para estudiantes que no querés citar. Para citar por más de una materia, usá una fila por materia con el mismo RUDE, estudiante y curso. El sistema reúne las materias distintas de ese RUDE en una sola citación; dos RUDE distintos no se mezclan aunque coincidan el nombre y el curso.

Si una fila con materia tiene un RUDE faltante o inválido, no indica estudiante o curso, o el mismo RUDE tiene distinto estudiante o curso, se rechaza todo el archivo. Corregí las filas indicadas y volvé a subirlo. El RUDE se usa solo durante la importación: no se guarda, no aparece en la vista previa y no se imprime en el PDF.

## Admin API

The admin API is rooted at `/api/v1/admin`. It authenticates with a revocable, server-side session carried in an HttpOnly cookie and authorizes every request with the permission matrix. Authorization is enforced in the API handlers, never only in the browser.

### Route inventory

| Method | Route | Purpose | Capability |
| --- | --- | --- | --- |
| `POST` | `/api/v1/admin/auth/login` | Creates the administrator session and sets the session cookie. | public, rate limited |
| `POST` | `/api/v1/admin/auth/logout` | Revokes the session of the caller and clears the cookie. | session |
| `GET` | `/api/v1/admin/auth/me` | Returns the administrator, its capabilities and the session expiry. | session |
| `GET` | `/api/v1/admin/teachers` | Lists teachers with filters and bounded pagination. | `teachers:read` |
| `POST` | `/api/v1/admin/teachers` | Creates a teacher identity. | `teachers:write` |
| `PATCH` | `/api/v1/admin/teachers` | Updates a teacher; the teacher id travels in the body. | `teachers:write` |
| `PATCH` | `/api/v1/admin/teachers/:id` | Updates a teacher. Suspending it requires `confirm: true`. | `teachers:write` |
| `GET` | `/api/v1/admin/licenses` | Lists licenses with filters and bounded pagination. | `licenses:read` |
| `POST` | `/api/v1/admin/licenses` | Creates a license for a teacher. | `licenses:write` |
| `GET` | `/api/v1/admin/licenses/:id` | Reads a license with its teacher. | `licenses:read` |
| `PATCH` | `/api/v1/admin/licenses/:id` | Updates the device policy and the offline grace. | `licenses:write` |
| `POST` | `/api/v1/admin/licenses/:id/suspend` | Suspends a license. Requires `confirm: true`. | `licenses:write` |
| `POST` | `/api/v1/admin/licenses/:id/reactivate` | Reactivates a suspended license. | `licenses:write` |
| `POST` | `/api/v1/admin/licenses/:id/revoke` | Revokes a license. Requires `confirm: true`. | `licenses:write` |
| `POST` | `/api/v1/admin/licenses/:id/extend` | Extends the validity of a license. | `licenses:write` |
| `GET` | `/api/v1/admin/codes` | Lists activation codes without their plaintext. | `codes:read` |
| `POST` | `/api/v1/admin/codes` | Creates a code; the plaintext is returned once. | `codes:write` |
| `POST` | `/api/v1/admin/codes/:id/revoke` | Revokes an available code. Requires `confirm: true`. | `codes:write` |
| `GET` | `/api/v1/admin/activations` | Lists device activations without hashes or raw tokens. | `activations:read` |
| `POST` | `/api/v1/admin/activations/:id/revoke` | Revokes a device. Requires `confirm: true`. | `activations:write` |
| `POST` | `/api/v1/admin/activations/:id/release` | Releases a device so it can be linked again. Requires `confirm: true`. | `activations:write` |
| `GET` | `/api/v1/admin/audit-logs` | Reads the filtered and paginated audit history. | `audit:read` |
| `GET` | `/api/v1/admin/dashboard` | Returns the aggregate counters of the panel. | `dashboard:read` |
| `GET` | `/api/v1/admin/administrators` | Lists the administrators. | `administrators:read` |
| `POST` | `/api/v1/admin/administrators` | Creates an administrator with an Argon2id hash. | `administrators:write` |
| `PATCH` | `/api/v1/admin/administrators/:id` | Updates name, role, status or password. Suspending it requires `confirm: true`; a password reset revokes every session of the account. | `administrators:write` |
| `POST` | `/api/v1/admin/administrators/:id/suspend` | Suspends an administrator and revokes its sessions. Requires `confirm: true`. | `administrators:write` |
| `POST` | `/api/v1/admin/administrators/:id/revoke` | Revokes every session of an administrator. Requires `confirm: true`. | `administrators:write` |

Administrator management exists because the role matrix grants that capability to the super administrator only. An administrator can never reach those routes, can never manage a super administrator, can never manage their own account, and can never remove the last active super administrator.

An administrator can never change its own account: the rule is evaluated before the super administrator invariant, so the answer is always `CANNOT_MODIFY_SELF` and never depends on how many super administrators exist.

The creation and the reset of an administrator share the validation contract of the login: the email must be a well formed address and the password must have between 12 and 1024 characters. An invalid value answers with `VALIDATION_ERROR` before Argon2 runs and before anything is written, so a rejected request never reaches the database. The password is used verbatim and is never trimmed.

### Role matrix

| Capability | `super_admin` | `admin` | `auditor` |
| --- | --- | --- | --- |
| Read teachers, licenses, codes, devices, audit and dashboard | yes | yes | yes |
| Manage teachers, licenses, codes and devices | yes | yes | no |
| List and manage administrators | yes | no | no |
| Manage a super administrator | yes | no | no |
| Manage their own account | no | no | no |

### Session and cookie behavior

- Login issues an opaque token with 256 bits of entropy. The database stores only its keyed HMAC hash, so a database disclosure does not expose usable sessions.
- The plaintext token travels only in the `sidn_admin_session` cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain` attribute, and `Secure` when `NODE_ENV=production`.
- The session lifetime is fixed at eight hours and it is not renewed on use. Expired, revoked and suspended accounts get no access.
- Every login issues a new token and replaces the previous sessions of the same account.
- Logout revokes the session on the server and clears the cookie. The administrator routes can also revoke every session of an account.
- A password reset revokes every active session of the administrator in the same transaction that updates the password, so a stolen session never survives a reset.
- There is no bearer token for administrators, no client side session storage and no readable CSRF token.
- Login answers with the same generic `INVALID_CREDENTIALS` error for an unknown email, a wrong password and a suspended account. Successful and failed logins are audited without the password or the token.
- The rotation of the credential, the creation of the session and the audit event of a successful login are one SQLite transaction. The revocation of a session and the audit event of a logout are one transaction too. A failure rolls the whole operation back, so a session is never created or revoked without its audit trail.
- The credential is re-read under the write lock right before the session is created and compared with the hash that was actually verified. A password reset that commits while the verification is running invalidates the pending login: it answers with the same generic `INVALID_CREDENTIALS`, creates no session and records no successful login.

### Server side session resolution

The panel resolves the administrator session on the server directly against the local SQLite session service, with the cookie of the request and `SIDN_ADMIN_SESSION_SECRET`.

- No HTTP request is made to resolve a session, so the panel never forwards the session cookie to another origin.
- The target host is never derived from the request headers. `Host` and the forwarded host headers are attacker controlled, so trusting them would turn the panel into an SSRF vector and into a cookie exfiltration path.
- A missing cookie, a missing secret, an expired or revoked session and any unexpected failure answer with an anonymous visitor, so the panel fails closed.

### Login rate limiting

The login endpoint applies two fixed-window buckets in memory, which fits the single-replica deployment:

| Bucket | Identity | Limit | Window |
| --- | --- | --- | --- |
| Global | none, it ignores the client | 200 attempts | 15 minutes |
| Per account | the normalized email | 5 failed attempts | 15 minutes |
| Audit of a rate limited attempt (global) | none, it ignores the client | 20 persisted events | 15 minutes |
| Audit of a rate limited attempt (per account) | the normalized email | 3 persisted events | 15 minutes |

- The client address is never used as an identity. `X-Forwarded-For` and `X-Real-IP` are spoofable, so a bucket keyed by address could be rotated at will. The global bucket is the backstop that no rotation empties, and the per-account bucket protects one account from a distributed guessing.
- The per-account budget counts the failed attempts only. A successful sign in never spends it and clears the previous failures, so an administrator is never locked out of its own account by its own successful logins. The budget is read before the password verification, so a blocked account never reaches the hash.
- The identity buckets are bounded: the expired windows are removed and the oldest bucket is evicted when the process holds 10 000 of them, so the memory of the limiter cannot grow forever. The global bucket is never evicted.
- A limited login answers with `RATE_LIMITED` and a `retry-after` header.
- The audit of a rate limited attempt is bounded too, so an unauthenticated attacker cannot grow the `audit_logs` table: at most 20 events are persisted per window for the whole panel and at most 3 per account. The further rejected attempts are answered but not persisted.
- A normal invalid password attempt is always audited, with the reason of the failure. The global login bucket bounds how many attempts reach that point in a window.

### Same-origin and request safety

- Cookie authenticated mutations are accepted only from the configured origin. `APP_ORIGIN` holds the public origin of the panel and accepts a comma separated list; `PUBLIC_ORIGIN` adds an optional second published origin.
- In production the public origin is required: without `APP_ORIGIN` or `PUBLIC_ORIGIN` there is no trusted authority and every cookie authenticated mutation is rejected with `CROSS_SITE_REQUEST`.
- The `Host` header is never the authority of a mutation. It is used only as a fallback of an explicit local development, and only when the host is a loopback address.
- A request that declares a foreign `Origin`, a foreign `Referer` or cross-site fetch metadata is rejected with `CROSS_SITE_REQUEST`.
- Mutation bodies must be JSON (`UNSUPPORTED_MEDIA_TYPE` otherwise) and are bounded to 16 KiB (`PAYLOAD_TOO_LARGE` otherwise). A cross-site HTML form can therefore never produce an accepted mutation.
- Every response sets `cache-control: no-store`, `x-content-type-options: nosniff`, `x-frame-options: DENY`, `referrer-policy: no-referrer` and a restrictive content security policy.

### Responses and errors

Every list is bounded to 100 rows per page with a 10 000 row offset ceiling, and answers with `{ "items": [...], "page": { "limit", "offset", "count", "hasMore" } }`.

Every error answers with the same envelope and a stable machine code:

```json
{
  "error": {
    "code": "CONFIRMATION_REQUIRED",
    "message": "Esta operación requiere confirmación explícita."
  }
}
```

The envelope never contains a stack trace, SQL text, a password, a hash, a plaintext code, a private key or a session token. Destructive transitions (revoke a license, revoke a code, revoke or release a device, revoke the sessions of an administrator) and the suspensions (suspend a license, suspend an administrator, change a teacher to `suspended`) require `"confirm": true` in the body and answer with `CONFIRMATION_REQUIRED` otherwise.

The reactivation of a license, of a teacher and of an administrator, the extension of a license, the revocation of the sessions of an account and the ordinary edits never require a confirmation. The browser client carries the confirmation in its types: `suspendLicense` and `suspendAdministrator` demand a `{ confirm: true }` argument and `updateTeacher` accepts an optional `confirm: true` that only a suspension sends. The panel asks for it with the shared confirmation dialog.

### Admin environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `SIDN_ADMIN_SESSION_SECRET` | yes | Keyed hash of the administrator session tokens, at least 32 bytes. |
| `SIDN_LICENSE_HASH_SECRET` | yes | Keyed hash of the activation codes created by the panel. |
| `APP_ORIGIN` | required in production | Public origin of the admin panel; comma separated list allowed. |
| `PUBLIC_ORIGIN` | no | Additional published origin of the panel. |
| `NODE_ENV` | no | `production` adds the `Secure` attribute to the session cookie. |
| `DATABASE_PATH` | no | SQLite location; `/data/sidn.db` in production. |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create the production Next.js build. |
| `npm run start` | Start a local production build. |
| `npm run typecheck` | Check the TypeScript project without emitting files. |
| `npm test` | Run the focused Vitest suite once. |
| `npm run db:migrate` | Apply pending SQL migrations. |
| `npm run admin:bootstrap` | Create the first administrator from environment variables. |
| `npm run db:seed` | Explicit alias for the administrator bootstrap command; it never creates a default account. |
| `npm run license:public-key` | Print the APK-safe Ed25519 public key derived from `SIDN_LICENSE_PRIVATE_KEY`; it never prints the private key. |

## Persistence contract

`src/db/client.ts` opens SQLite with foreign keys enabled, a five-second busy timeout, and WAL journaling for file-backed databases. Relative paths are resolved from the application working directory. The production default is `/data/sidn.db`, which must be backed by a persistent Railway volume.

Migrations are deterministic SQL files under `src/db/migrations/` and are applied through Drizzle's migration runner. The initial schema provides:

- `administrators` and revocable `admin_sessions`
- `teachers` and `licenses` (including `version` and bounded `offline_grace_hours`)
- hashed `activation_codes` and `activations` (including verification and device metadata)
- append-only `audit_logs`

Foreign keys, unique identities, lookup indexes, timestamps, and status checks are enforced in SQLite. Activation codes retain `available`, `redeemed`, `revoked`, and `expired` state plus `redeemed_at`; a unique activation-code reference makes redemption single-use. Activation status distinguishes `revoked` from `released` and retains `last_verified_at`, `app_version`, and `device_name` metadata. Passwords, session tokens, activation codes, access tokens, and device identifiers are represented by hash columns so later domain work does not introduce plaintext persistence.

## Health endpoint

`GET /api/health` returns HTTP 200 with `{ "status": "ok" }` when the SQLite connection and initial migration are available. It returns HTTP 503 with `{ "status": "unhealthy" }` without exposing database details.

## Railway deployment

The included `Dockerfile` and `railway.json` deploy the Next.js standalone server as a single-replica service. Before the first deployment:

1. Create and mount a Railway persistent volume at `/data`.
2. Set `DATABASE_PATH=/data/sidn.db`.
3. Set `APP_ORIGIN` to the public origin of the panel. Without it the panel has no trusted authority and rejects every cookie authenticated mutation.
4. Set the bootstrap environment variables for a one-time `npm run admin:bootstrap` operation.
5. Deploy with the included start command, which applies migrations before starting the server.

Do not place administrator passwords or other secrets in the repository, Docker image, or Railway configuration. Use Railway environment variables or another secret manager.

### Deployment checklist

| Item | Value | Why |
| --- | --- | --- |
| Replicas | exactly 1 | SQLite is a single file and the rate limiter lives in the process memory. A second replica would fork the limiter and write the same database from two processes. |
| Volume | `/data`, persistent | The SQLite database and its WAL files must survive a redeploy. |
| `DATABASE_PATH` | `/data/sidn.db` | The only writable path of the container image. |
| `APP_ORIGIN` | the public origin of the panel | Required in production; without it every cookie authenticated mutation fails closed with `CROSS_SITE_REQUEST`. |
| `SIDN_LICENSE_PRIVATE_KEY` | PKCS#8 PEM Ed25519 | Signs the entitlements. Rotating it invalidates every entitlement already stored on a device. |
| `SIDN_LICENSE_HASH_SECRET` | 32 bytes or more | Keyed hash of codes, tokens and installation identifiers. Rotating it invalidates every stored activation. |
| `SIDN_ADMIN_SESSION_SECRET` | 32 bytes or more | Keyed hash of the session tokens. Rotating it signs out every administrator. |
| `EXPO_PUBLIC_SIDN_LICENSE_PUBLIC_KEY` | APK build environment | The public key derived from the private key with `npm run license:public-key`. |

The service answers `GET /api/health` with `200` when the database is reachable and migrated, and with `503` otherwise. The Railway health check uses that route, so a failed migration keeps the deployment out of rotation.

### Backups and restore

SQLite in WAL mode keeps three files (`sidn.db`, `sidn.db-wal`, `sidn.db-shm`). Copying `sidn.db` alone can produce an inconsistent backup, so the backup must use the SQLite backup API from inside the container:

```bash
railway run bash -lc 'sqlite3 /data/sidn.db ".backup /data/backup-$(date +%Y%m%d-%H%M).db"'
```

Then download the copy out of the volume and store it outside the container. Recommended cadence: one copy per day, keep seven daily copies and four weekly copies. The backup contains personal data of the administrators, so it must be stored with the same care as the database itself.

Restore procedure, in this order:

1. Stop the service, so nothing writes while the file is replaced.
2. Replace `/data/sidn.db` with the chosen copy and delete the stale `-wal` and `-shm` files.
3. Start the service; the start command applies the pending migrations before the server listens.
4. Verify `GET /api/health` answers `200` and that the audit history is the expected one.

Migrations are forward-only: there are no down migrations. A release that migrates the schema forward is therefore not rolled back by redeploying the previous image; the restore from the backup is the way back.

### Operational runbook

1. **First administrator.** Set `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_PASSWORD` and run `npm run admin:bootstrap` once. The command refuses to replace an existing administrator and never creates a default password.
2. **Teacher.** Create the teacher in `/admin/docentes` with the name and the email the teacher will use.
3. **License.** Create the license in `/admin/licencias` for that teacher. The defaults are one year of validity, 30 days to redeem a code, one device and 72 hours of offline grace; every value is editable per license.
4. **Activation code.** Create the code in `/admin/codigos`. The plaintext is revealed once, at creation. Deliver it to the teacher out of band; the code is single use and it is the credential that activates the device. Its format is `SIDN-` plus four groups of four characters, drawn from an alphabet without the ambiguous `I`, `O`, `0` and `1`.
5. **Activation.** The teacher enters the code in the APK. The device stores the signed entitlement in the secure store and keeps working offline until the license expires. The redemption also returns the name and the email of the teacher, so the APK opens the registration form with that identity prefilled.
6. **Lost password.** The teacher taps **¿Olvidaste tu contraseña?**, enters the code and, when the server confirms that the code belongs to the license already active on that phone, writes the new password twice. The credential of the device is rotated and nothing else changes: the account, the courses, the students, the grades and the OMR exams stay exactly as they were. The recovery does not consume the code, so the same code can still activate another device later.
7. **Revocation.** Suspending or revoking a license, revoking a code or revoking a device block the APK on its next status call. The revocation is durable: only a strictly newer signed entitlement lifts it.
8. **Audit.** `/admin/auditoria` records every administrative mutation and every activation event.

Never delete a license to block a teacher: revoke it. The reactivation path keeps the same license identity, and the teacher recovers the access with the same code when the license allows a new device.

