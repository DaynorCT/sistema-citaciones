/** Formato PDF actual (troquel, logo, casillas). Referencia para seed y plantillas nuevas. */

export const PDF_MOTOR_AULA_ABIERTA = "aula_abierta" as const;

export type PlantillaVariableDef = {
  nombreInterno: string;
  etiqueta: string;
  tipo: string;
  alcance: string;
  obligatorio: boolean;
  orden: number;
  descripcion?: string;
};

/** Textos y motor del PDF; se guardan en `proyecto_grapes.pdf`. */
/** Párrafo de invitación: {{institucion}}, {{fecha_reunion}}, {{hora}} (negrita con **). */
export const TEXTO_INVITACION_AULA_ABIERTA =
  "Se solicita a los padres o tutores del estudiante asistir a la jornada de aula abierta en la **{{institucion}}** el **{{fecha_reunion}}**, a partir de las **{{hora}} HORAS**";

export const PLANTILLA_AULA_ABIERTA_PDF = {
  motor: PDF_MOTOR_AULA_ABIERTA,
  citacion_titulo: "CITACIÓN AULA ABIERTA",
  texto_cierre: "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA",
  etiqueta_nombre: "Estudiante:",
  etiqueta_curso: "Curso:",
  texto_invitacion: TEXTO_INVITACION_AULA_ABIERTA,
  texto_fin_sin_temas: ".",
  texto_fin_con_temas: ", para conversar sobre:",
  simbolo_tema: "×",
  etiqueta_tema_rendimiento: "RENDIMIENTO",
  etiqueta_tema_comportamiento: "COMPORTAMIENTO",
  etiqueta_tema_otros: "OTROS",
} as const;

export function proyectoGrapesAulaAbierta(): string {
  return JSON.stringify({ pdf: PLANTILLA_AULA_ABIERTA_PDF });
}

export const AULA_ABIERTA_HTML = `
<header class="bloque">
  <h1>CITACIÓN AULA ABIERTA</h1>
  <p class="meta"><strong>{{institucion_nombre}}</strong><br />{{institucion_ciudad}}</p>
  <p class="meta">Fecha de emisión: <strong>{{fecha_emision}}</strong></p>
</header>

<section class="bloque">
  <p><strong>{{nombre}}</strong> — {{referencia}}</p>
  <p>{{parrafo_invitacion}}</p>
  <p>Se solicita la asistencia de padres, madres o tutores.</p>
</section>

<section class="bloque temas">
  <p><strong>Temas a tratar:</strong></p>
  <ul>
    {{#if tema_rendimiento}}<li>Rendimiento académico</li>{{/if}}
    {{#if tema_comportamiento}}<li>Comportamiento y convivencia</li>{{/if}}
    {{#if tema_otros}}<li>Otros: {{texto_otros}}</li>{{/if}}
  </ul>
</section>

<section class="bloque">
  <p><strong>Fecha de la reunión:</strong> {{fecha_reunion}}</p>
  <p><strong>Hora:</strong> {{hora_reunion}}</p>
  {{#if lugar_reunion}}
  <p><strong>Lugar:</strong> {{lugar_reunion}}</p>
  {{/if}}
</section>

<section class="bloque">
  <p>{{institucion_datos}}</p>
</section>

<footer class="firma">
  <div class="firma-linea">Firma autoridad / docente</div>
</footer>
`.trim();

export const AULA_ABIERTA_CSS = `
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: "Segoe UI", system-ui, sans-serif;
  color: #1a1a1a;
  font-size: 11pt;
  line-height: 1.45;
}
.pagina {
  max-width: 210mm;
  margin: 0 auto;
  padding: 14mm 16mm;
}
.citacion {
  position: relative;
  width: 210mm;
  max-width: 100%;
  min-height: 297mm;
  margin: 0 auto 8mm;
  padding: 0;
  border: none;
  background-color: #fff;
  background-image: url("{{fondo_citacion}}");
  background-repeat: no-repeat;
  background-position: center top;
  background-size: 100% 100%;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.citacion-contenido {
  position: relative;
  z-index: 1;
  padding: 12mm 14mm;
  min-height: inherit;
  box-sizing: border-box;
}
.citacion h1 {
  text-align: center;
  font-size: 14pt;
  letter-spacing: 0.04em;
  margin: 0 0 6mm;
}
.meta {
  text-align: center;
  margin-bottom: 8mm;
  font-size: 10pt;
}
.bloque {
  margin: 5mm 0;
}
.temas ul {
  margin: 2mm 0 0 1.2em;
  padding: 0;
}
.firma {
  margin-top: 12mm;
  text-align: center;
}
.firma-linea {
  border-top: 1px solid #333;
  width: 55%;
  margin: 0 auto 2mm;
  padding-top: 2mm;
}
@media print {
  .salto-pagina { break-after: page; page-break-after: always; }
}
`.trim();

export const AULA_ABIERTA_VARIABLES: PlantillaVariableDef[] = [
  {
    nombreInterno: "institucion_nombre",
    etiqueta: "Institución",
    tipo: "texto",
    alcance: "general",
    obligatorio: true,
    orden: 0,
  },
  {
    nombreInterno: "institucion_ciudad",
    etiqueta: "Ciudad",
    tipo: "texto",
    alcance: "general",
    obligatorio: false,
    orden: 1,
  },
  {
    nombreInterno: "institucion_datos",
    etiqueta: "Datos institución",
    tipo: "texto",
    alcance: "general",
    obligatorio: false,
    orden: 2,
  },
  {
    nombreInterno: "fecha_emision",
    etiqueta: "Fecha emisión",
    tipo: "fecha",
    alcance: "general",
    obligatorio: true,
    orden: 3,
  },
  {
    nombreInterno: "fecha_reunion",
    etiqueta: "Fecha reunión",
    tipo: "fecha",
    alcance: "general",
    obligatorio: true,
    orden: 4,
  },
  {
    nombreInterno: "hora_reunion",
    etiqueta: "Hora reunión",
    tipo: "texto",
    alcance: "general",
    obligatorio: true,
    orden: 5,
  },
  {
    nombreInterno: "lugar_reunion",
    etiqueta: "Lugar",
    tipo: "texto",
    alcance: "general",
    obligatorio: false,
    orden: 6,
  },
  {
    nombreInterno: "tema_rendimiento",
    etiqueta: "Tema rendimiento",
    tipo: "booleano",
    alcance: "general",
    obligatorio: false,
    orden: 7,
  },
  {
    nombreInterno: "tema_comportamiento",
    etiqueta: "Tema comportamiento",
    tipo: "booleano",
    alcance: "general",
    obligatorio: false,
    orden: 8,
  },
  {
    nombreInterno: "tema_otros",
    etiqueta: "Tema otros",
    tipo: "booleano",
    alcance: "general",
    obligatorio: false,
    orden: 9,
  },
  {
    nombreInterno: "texto_otros",
    etiqueta: "Detalle otros",
    tipo: "texto",
    alcance: "general",
    obligatorio: false,
    orden: 10,
  },
  {
    nombreInterno: "nombre",
    etiqueta: "Nombre estudiante",
    tipo: "texto",
    alcance: "destinatario",
    obligatorio: true,
    orden: 20,
  },
  {
    nombreInterno: "referencia",
    etiqueta: "Curso / referencia",
    tipo: "texto",
    alcance: "destinatario",
    obligatorio: true,
    orden: 21,
  },
  {
    nombreInterno: "materia",
    etiqueta: "Materia",
    tipo: "texto",
    alcance: "destinatario",
    obligatorio: false,
    orden: 22,
    descripcion: "Opcional",
  },
];