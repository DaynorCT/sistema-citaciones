"use client";

import { FormDialog } from "@/components/form-dialog";
import {
  AULA_ABIERTA_VARIABLES,
  PLANTILLA_AULA_ABIERTA_PDF,
} from "@/citaciones/plantilla-aula-abierta-kit";

export function PlantillaCreateDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement) => void | Promise<void>;
}) {
  function tryClose() {
    if (pending) return;
    onClose();
  }

  const d = PLANTILLA_AULA_ABIERTA_PDF;

  return (
    <FormDialog
      open={open}
      size="wide"
      title="Nueva plantilla"
      description="Elegí nombre y revisá los textos del PDF. Los datos del colegio, fechas y estudiantes se completan al generar (Configuración, Nueva citación, Excel)."
      onClose={tryClose}
      busy={pending}
    >
      <form
        className="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit(event.currentTarget);
        }}
        aria-busy={pending}
      >
        <div className="field">
          <label htmlFor="plantilla-nombre">Nombre</label>
          <input
            id="plantilla-nombre"
            name="nombre"
            required
            maxLength={200}
            disabled={pending}
            placeholder='Ej. Citación aula abierta — Lenguas'
          />
        </div>
        <div className="field">
          <label htmlFor="plantilla-motor">Formato PDF</label>
          <select
            id="plantilla-motor"
            name="motorPdf"
            defaultValue="aula_abierta"
            disabled={pending}
          >
            <option value="aula_abierta">
              Aula abierta (troquel, marca de agua, casillas ×)
            </option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="plantilla-descripcion">Descripción (opcional)</label>
          <textarea
            id="plantilla-descripcion"
            name="descripcion"
            rows={2}
            maxLength={2000}
            disabled={pending}
          />
        </div>

        <fieldset className="fieldset">
          <legend>Textos del PDF (se guardan en la plantilla)</legend>
          <p className="cell-muted">
            Al crear se registran también las{" "}
            <strong>{AULA_ABIERTA_VARIABLES.length}</strong> variables (nombre, curso,
            materia, fechas, temas…). Los valores vienen al generar la citación.
          </p>
          <div className="field">
            <label htmlFor="plantilla-nueva-titulo">Título base</label>
            <input
              id="plantilla-nueva-titulo"
              name="citacion_titulo"
              maxLength={500}
              defaultValue={d.citacion_titulo}
              disabled={pending}
            />
          </div>
          <div className="field">
            <label htmlFor="plantilla-nueva-etiq-nombre">Etiqueta nombre</label>
            <input
              id="plantilla-nueva-etiq-nombre"
              name="etiqueta_nombre"
              maxLength={200}
              defaultValue={d.etiqueta_nombre}
              disabled={pending}
            />
          </div>
          <div className="field">
            <label htmlFor="plantilla-nueva-etiq-curso">Etiqueta curso</label>
            <input
              id="plantilla-nueva-etiq-curso"
              name="etiqueta_curso"
              maxLength={200}
              defaultValue={d.etiqueta_curso}
              disabled={pending}
            />
          </div>
          <div className="field">
            <label htmlFor="plantilla-nueva-invitacion">
              Párrafo de invitación ({"{{institucion}}"}, {"{{fecha_reunion}}"},{" "}
              {"{{hora}}"})
            </label>
            <textarea
              id="plantilla-nueva-invitacion"
              name="texto_invitacion"
              rows={4}
              maxLength={3000}
              defaultValue={d.texto_invitacion}
              disabled={pending}
              spellCheck={false}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="plantilla-nueva-fin-con">Fin si hay temas</label>
              <input
                id="plantilla-nueva-fin-con"
                name="texto_fin_con_temas"
                maxLength={200}
                defaultValue={d.texto_fin_con_temas}
                disabled={pending}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-nueva-fin-sin">Fin si no hay temas</label>
              <input
                id="plantilla-nueva-fin-sin"
                name="texto_fin_sin_temas"
                maxLength={100}
                defaultValue={d.texto_fin_sin_temas}
                disabled={pending}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="plantilla-nueva-simbolo">Símbolo si se marca en citación</label>
            <input
              id="plantilla-nueva-simbolo"
              name="simbolo_tema"
              maxLength={10}
              defaultValue={d.simbolo_tema}
              disabled={pending}
            />
          </div>
          <p className="cell-muted">
            Los tres temas se eligen al generar la citación; aquí definís el texto
            que sale con el símbolo (ej. × RENDIMIENTO).
          </p>
          <div className="field-row">
            <div className="field">
              <label htmlFor="plantilla-nueva-tema-r">Tema 1</label>
              <input
                id="plantilla-nueva-tema-r"
                name="etiqueta_tema_rendimiento"
                maxLength={200}
                defaultValue={d.etiqueta_tema_rendimiento}
                disabled={pending}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-nueva-tema-c">Tema 2</label>
              <input
                id="plantilla-nueva-tema-c"
                name="etiqueta_tema_comportamiento"
                maxLength={200}
                defaultValue={d.etiqueta_tema_comportamiento}
                disabled={pending}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-nueva-tema-o">Tema 3</label>
              <input
                id="plantilla-nueva-tema-o"
                name="etiqueta_tema_otros"
                maxLength={200}
                defaultValue={d.etiqueta_tema_otros}
                disabled={pending}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="plantilla-nueva-cierre">Cierre / firma</label>
            <input
              id="plantilla-nueva-cierre"
              name="texto_cierre"
              maxLength={500}
              defaultValue={d.texto_cierre}
              disabled={pending}
            />
          </div>
        </fieldset>

        <p className="cell-muted">
          La materia del título (ej. ÁREA LENGUAS EXTRANJERAS) viene del Excel. El
          colegio y la ciudad, de Configuración.
        </p>

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={tryClose}
            disabled={pending}
          >
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={pending}>
            Crear plantilla
          </button>
        </div>
      </form>
    </FormDialog>
  );
}