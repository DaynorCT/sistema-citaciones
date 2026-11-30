-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "hash_contrasena" TEXT NOT NULL,
    "rol" TEXT NOT NULL DEFAULT 'admin',
    "estado" TEXT NOT NULL DEFAULT 'activo',
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "sesiones_usuario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "usuario_id" TEXT NOT NULL,
    "hash_token" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'activa',
    "expira_en" DATETIME NOT NULL,
    "revocada_en" DATETIME,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL,
    CONSTRAINT "sesiones_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "plantillas" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "citaciones_por_pagina" INTEGER NOT NULL DEFAULT 1,
    "tamano_pagina" TEXT NOT NULL DEFAULT 'A4',
    "orientacion" TEXT NOT NULL DEFAULT 'vertical',
    "version_actual" INTEGER NOT NULL DEFAULT 0,
    "eliminada_en" DATETIME,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "plantillas_versiones" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "plantilla_id" TEXT NOT NULL,
    "numero_version" INTEGER NOT NULL,
    "proyecto_grapes" TEXT NOT NULL,
    "html" TEXT NOT NULL,
    "css" TEXT NOT NULL,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "plantillas_versiones_plantilla_id_fkey" FOREIGN KEY ("plantilla_id") REFERENCES "plantillas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "plantillas_variables" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "plantilla_version_id" TEXT NOT NULL,
    "nombre_interno" TEXT NOT NULL,
    "etiqueta" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "descripcion" TEXT,
    "obligatorio" BOOLEAN NOT NULL DEFAULT false,
    "valor_predeterminado" TEXT,
    "alcance" TEXT NOT NULL DEFAULT 'general',
    "opciones_json" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "plantillas_variables_plantilla_version_id_fkey" FOREIGN KEY ("plantilla_version_id") REFERENCES "plantillas_versiones" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generaciones" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nombre" TEXT NOT NULL,
    "plantilla_id" TEXT NOT NULL,
    "plantilla_version_id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "cantidad_estudiantes" INTEGER NOT NULL DEFAULT 0,
    "datos_generales_json" TEXT NOT NULL DEFAULT '{}',
    "ruta_pdf_combinado" TEXT,
    "ruta_zip_individual" TEXT,
    "creado_en" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "generaciones_plantilla_id_fkey" FOREIGN KEY ("plantilla_id") REFERENCES "plantillas" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_plantilla_version_id_fkey" FOREIGN KEY ("plantilla_version_id") REFERENCES "plantillas_versiones" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generaciones_destinatarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "generacion_id" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "datos_json" TEXT NOT NULL DEFAULT '{}',
    "ruta_pdf_individual" TEXT,
    CONSTRAINT "generaciones_destinatarios_generacion_id_fkey" FOREIGN KEY ("generacion_id") REFERENCES "generaciones" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "configuraciones" (
    "clave" TEXT NOT NULL PRIMARY KEY,
    "valor" TEXT NOT NULL,
    "actualizado_en" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_usuario_hash_token_key" ON "sesiones_usuario"("hash_token");

-- CreateIndex
CREATE INDEX "sesiones_usuario_usuario_id_idx" ON "sesiones_usuario"("usuario_id");

-- CreateIndex
CREATE INDEX "sesiones_usuario_expira_en_idx" ON "sesiones_usuario"("expira_en");

-- CreateIndex
CREATE UNIQUE INDEX "plantillas_versiones_plantilla_id_numero_version_key" ON "plantillas_versiones"("plantilla_id", "numero_version");

-- CreateIndex
CREATE UNIQUE INDEX "plantillas_variables_plantilla_version_id_nombre_interno_key" ON "plantillas_variables"("plantilla_version_id", "nombre_interno");

-- CreateIndex
CREATE INDEX "generaciones_plantilla_id_idx" ON "generaciones"("plantilla_id");

-- CreateIndex
CREATE INDEX "generaciones_usuario_id_idx" ON "generaciones"("usuario_id");

-- CreateIndex
CREATE INDEX "generaciones_creado_en_idx" ON "generaciones"("creado_en");

-- CreateIndex
CREATE UNIQUE INDEX "generaciones_destinatarios_generacion_id_orden_key" ON "generaciones_destinatarios"("generacion_id", "orden");
