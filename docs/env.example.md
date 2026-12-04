# Variables de entorno (copiá a `.env` en la raíz)

Solo **una** base de datos: Prisma + SQLite.

```env
# Rutas relativas se resuelven desde `prisma/` (comportamiento de Prisma).
DATABASE_URL="file:../.data/citaciones.db"
CITACIONES_SESSION_SECRET=
APP_ORIGIN=http://localhost:3000
NODE_ENV=development
```

## Railway production

- Mount a persistent volume at `/data` and keep a single replica. The image defaults to `DATABASE_URL=file:/data/citaciones.db`. If this service already has a database, keep its existing persistent path; do not switch to a fresh SQLite file. Back up the existing volume before applying migrations.
- The image runs as `nextjs` (`1001:1001`). Ensure that user can write to the mounted directory and the existing SQLite files. A mount can hide the directory permissions set when building the image. If Railway mounts the volume as root, provision writable ownership before deploying with the non-root image; do not assume the Dockerfile's `chown` applies to the mount.
- Set `CITACIONES_SESSION_SECRET` (a stable, random secret of at least 32 bytes) and `APP_ORIGIN` (the full public HTTPS origin). Do not put credentials in source control.
- Leave Railway's custom start command unset so it uses the image `CMD`. This runs `npm run prisma:deploy` before `node server.js`. The server does not start if migrations fail.
- In staging, verify the health endpoint, login, creation and PDF download, the public logo, and data persistence after restarting with the same volume. Do not infer that migrations or authentication work solely from `/api/health`.

## Reset local data

Detené `next dev` antes, si está corriendo:

```bash
npm run db:reset
```
