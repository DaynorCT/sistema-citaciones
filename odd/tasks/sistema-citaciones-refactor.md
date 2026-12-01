# Sistema de citaciones — refactor

Refactor del monolito hacia diseño y generación de citaciones. Tablas de BD en español (Prisma @@map). Stack: Next.js, Prisma, SQLite, Zod (fases posteriores: GrapesJS, ExcelJS, Playwright).

## Specs

S1. "si aplquemso y las tablas de bd en español empesemos, ademas ya es sisteam de citaicoens este vamosa reforlar hay"

S2. Objetivo usuario: editor visual, plantillas, variables dinámicas, generación PDF, historial, configuración institucional (spec completa en conversación).

S3. Stack: Next.js App Router, TypeScript, SQLite, Prisma ORM, Zod; sin NestJS/microservicios/IA.

## Tasks

T1 S1-S3 Prisma schema español + migrate + cliente | inline | done (ca85e7f)
T2 S1 Menú citaciones y páginas stub | inline | done (ca85e7f)
T3 S2 Auth sobre tablas `usuarios` (API citaciones auth + login/logout panel) | done
T4 S2 CRUD plantillas y versiones (listar/crear/activar/duplicar/eliminar API+UI) | done
T5 S2 Configuración institucional API+UI | done
T6 S2 Dashboard Prisma | done
T7 S2 GrapesJS diseñador | pending
T6 S2 Generación + Excel + HTML + PDF pdfmake | done (MVP)

## Log

L1. si aplquemso y las tablas de bd en español empesemos, ademas ya es sisteam de citaicoens este vamosa reforlar hay
