-- The local database is reset to the new schema. Preserve the original initial migration
-- as historical record; this migration upgrades an existing database while backfilling
-- required actor IDs from the associated owner/user.

-- AlterTable: usuarios — enum values are stored as strings in SQLite.
CREATE TABLE "new_usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "hash_contrasena" TEXT NOT NULL,
    "rol" TEXT NOT NULL DEFAULT 'admin',
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL
);
INSERT INTO "new_usuarios" ("id", "email", "nombre", "hash_contrasena", "rol", "estado", "creado_en", "actualizado_en")
SELECT "id", "email", "nombre", "hash_contrasena", "rol",
       CASE WHEN lower("estado") = 'activo' THEN 'ACTIVO' ELSE 'INACTIVO' END,
       "creado_en", "actualizado_en"
FROM "usuarios";
DROP TABLE "usuarios";
ALTER TABLE "new_usuarios" RENAME TO "usuarios";
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- Plantillas: replace legacy active/deleted flags with a reusable state and audit actor fields.
CREATE TABLE "new_plantillas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "citaciones_por_pagina" INTEGER NOT NULL DEFAULT 1,
    "tamano_pagina" TEXT NOT NULL DEFAULT 'A4',
    "orientacion" TEXT NOT NULL DEFAULT 'vertical',
    "version_actual" INTEGER NOT NULL DEFAULT 0,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL,
    "usuario_creacion_id" TEXT NOT NULL,
    "usuario_modificacion_id" TEXT,
    CONSTRAINT "plantillas_usuario_creacion_id_fkey" FOREIGN KEY ("usuario_creacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "plantillas_usuario_modificacion_id_fkey" FOREIGN KEY ("usuario_modificacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_plantillas" ("id", "nombre", "descripcion", "estado", "citaciones_por_pagina", "tamano_pagina", "orientacion", "version_actual", "creado_en", "actualizado_en", "usuario_creacion_id")
SELECT p."id", p."nombre", p."descripcion",
       CASE WHEN p."activa" = 1 AND p."eliminada_en" IS NULL THEN 'ACTIVO' ELSE 'INACTIVO' END,
       p."citaciones_por_pagina", p."tamano_pagina", p."orientacion", p."version_actual",
       p."creado_en", p."actualizado_en",
       COALESCE((SELECT g."usuario_id" FROM "generaciones" g WHERE g."plantilla_id" = p."id" ORDER BY g."creado_en" LIMIT 1), (SELECT u."id" FROM "usuarios" u ORDER BY u."creado_en" LIMIT 1))
FROM "plantillas" p;
DROP TABLE "plantillas";
ALTER TABLE "new_plantillas" RENAME TO "plantillas";

-- Add version creation actor; versions inherit the creator of their template.
CREATE TABLE "new_plantillas_versiones" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "plantilla_id" TEXT NOT NULL,
    "numero_version" INTEGER NOT NULL,
    "proyecto_grapes" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "css" TEXT NOT NULL,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_creacion_id" TEXT NOT NULL,
    CONSTRAINT "plantillas_versiones_plantilla_id_fkey" FOREIGN KEY ("plantilla_id") REFERENCES "plantillas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "plantillas_versiones_usuario_creacion_id_fkey" FOREIGN KEY ("usuario_creacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_plantillas_versiones" ("id", "plantilla_id", "numero_version", "proyecto_grapes", "html", "css", "creado_en", "usuario_creacion_id")
SELECT v."id", v."plantilla_id", v."numero_version", v."proyecto_grapes", v."html", v."css", v."creado_en", p."usuario_creacion_id"
FROM "plantillas_versiones" v JOIN "plantillas" p ON p."id" = v."plantilla_id";
DROP TABLE "plantillas_versiones";
ALTER TABLE "new_plantillas_versiones" RENAME TO "plantillas_versiones";
CREATE UNIQUE INDEX "plantillas_versiones_plantilla_id_numero_version_key" ON "plantillas_versiones"("plantilla_id", "numero_version");

-- Generations gain logical state and creator/modifier tracking.
CREATE TABLE "new_generaciones" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "plantilla_id" TEXT NOT NULL,
    "plantilla_version_id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "cantidad_estudiantes" INTEGER NOT NULL DEFAULT 0,
    "datos_generales_json" TEXT NOT NULL DEFAULT '{}',
    "ruta_pdf_combinado" TEXT,
    "ruta_zip_individual" TEXT,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL,
    "usuario_creacion_id" TEXT NOT NULL,
    "usuario_modificacion_id" TEXT,
    CONSTRAINT "generaciones_plantilla_id_fkey" FOREIGN KEY ("plantilla_id") REFERENCES "plantillas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_plantilla_version_id_fkey" FOREIGN KEY ("plantilla_version_id") REFERENCES "plantillas_versiones" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_usuario_creacion_id_fkey" FOREIGN KEY ("usuario_creacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_usuario_modificacion_id_fkey" FOREIGN KEY ("usuario_modificacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_generaciones" ("id", "nombre", "plantilla_id", "plantilla_version_id", "usuario_id", "estado", "cantidad_estudiantes", "datos_generales_json", "ruta_pdf_combinado", "ruta_zip_individual", "creado_en", "actualizado_en", "usuario_creacion_id")
SELECT g."id", g."nombre", g."plantilla_id", g."plantilla_version_id", g."usuario_id", 'ACTIVO', g."cantidad_estudiantes", g."datos_generales_json", g."ruta_pdf_combinado", g."ruta_zip_individual", g."creado_en", g."creado_en", g."usuario_id"
FROM "generaciones" g;
DROP TABLE "generaciones";
ALTER TABLE "new_generaciones" RENAME TO "generaciones";
CREATE INDEX "generaciones_plantilla_id_idx" ON "generaciones"("plantilla_id");
CREATE INDEX "generaciones_usuario_id_idx" ON "generaciones"("usuario_id");
CREATE INDEX "generaciones_creado_en_idx" ON "generaciones"("creado_en");

-- Recipient audit fields inherit their actor from the parent generation.
CREATE TABLE "new_generaciones_destinatarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "generacion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL,
    "usuario_creacion_id" TEXT NOT NULL,
    "usuario_modificacion_id" TEXT,
    "datos_json" TEXT NOT NULL DEFAULT '{}',
    "ruta_pdf_individual" TEXT,
    CONSTRAINT "generaciones_destinatarios_generacion_id_fkey" FOREIGN KEY ("generacion_id") REFERENCES "generaciones" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generaciones_destinatarios_usuario_creacion_id_fkey" FOREIGN KEY ("usuario_creacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_destinatarios_usuario_modificacion_id_fkey" FOREIGN KEY ("usuario_modificacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_generaciones_destinatarios" ("id", "generacion_id", "orden", "estado", "creado_en", "actualizado_en", "usuario_creacion_id", "datos_json", "ruta_pdf_individual")
SELECT d."id", d."generacion_id", d."orden", 'ACTIVO', g."creado_en", g."creado_en", g."usuario_id", d."datos_json", d."ruta_pdf_individual"
FROM "generaciones_destinatarios" d JOIN "generaciones" g ON g."id" = d."generacion_id";
DROP TABLE "generaciones_destinatarios";
ALTER TABLE "new_generaciones_destinatarios" RENAME TO "generaciones_destinatarios";
CREATE UNIQUE INDEX "generaciones_destinatarios_generacion_id_orden_key" ON "generaciones_destinatarios"("generacion_id", "orden");

-- Configurations gain actor metadata; existing keys are attributed to the first user.
CREATE TABLE "new_configuraciones" (
    "clave" TEXT NOT NULL PRIMARY KEY,
    "valor" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "usuario_creacion_id" TEXT NOT NULL,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL,
    "usuario_modificacion_id" TEXT,
    CONSTRAINT "configuraciones_usuario_creacion_id_fkey" FOREIGN KEY ("usuario_creacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "configuraciones_usuario_modificacion_id_fkey" FOREIGN KEY ("usuario_modificacion_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_configuraciones" ("clave", "valor", "estado", "usuario_creacion_id", "creado_en", "actualizado_en")
SELECT c."clave", c."valor", 'ACTIVO', u."id", c."actualizado_en", c."actualizado_en"
FROM "configuraciones" c CROSS JOIN (SELECT "id" FROM "usuarios" ORDER BY "creado_en" LIMIT 1) u;
DROP TABLE "configuraciones";
ALTER TABLE "new_configuraciones" RENAME TO "configuraciones";

-- Recreate indexes that reference renamed timestamp columns.
CREATE INDEX "generaciones_fecha_creacion_idx" ON "generaciones"("creado_en");
