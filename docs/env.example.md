# Variables de entorno (copiá a `.env` en la raíz)

Solo **una** base de datos: Prisma + SQLite.

```env
# Rutas relativas se resuelven desde `prisma/` (comportamiento de Prisma).
DATABASE_URL="file:../.data/citaciones.db"
CITACIONES_SESSION_SECRET=
APP_ORIGIN=http://localhost:3000
NODE_ENV=development
```

Reset de datos en desarrollo (detené `next dev` antes, si está corriendo):

```bash
npm run db:reset
```
