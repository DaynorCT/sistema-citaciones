"use client";

import { useEffect, useMemo, useState } from "react";

import { FormDialog } from "@/components/form-dialog";
import { ErrorState, LoadingState } from "@/components/states";
import { TEXTO_INVITACION_AULA_ABIERTA } from "@/citaciones/plantilla-aula-abierta-kit";
import { pdfCamposDesdePlantilla } from "@/citaciones/plantilla-pdf-meta";
import {
  createCitacionesApiClient,
  type ActualizarPlantillaInput,
  type PlantillaDetalle,
} from "@/lib/citaciones-api";
import { describeError } from "@/lib/admin-ui";

export function PlantillaEditDialog({
  plantillaId,
  open,
  canWrite,
  pending,
  onClose,
  onSubmit,
}: {
  plantillaId: string | null;
  open: boolean;
  canWrite: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (
    id: string,
    input: ActualizarPlantillaInput,
  ) => void | Promise<void>;
}) {
  const api = useMemo(() => createCitacionesApiClient(), []);
  const [showAvanzado, setShowAvanzado] = useState(false);
  const [item, setItem] = useState<PlantillaDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowAvanzado(false);
      setItem(null);
      setError(null);
      return;
    }
    if (!plantillaId) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    void api.getPlantilla(plantillaId).then(
      (data) => {
        if (cancelled) return;
        setItem(data);
        setLoading(false);
      },
      (err: unknown) => {
        if (cancelled) return;
        setItem(null);
        setError(describeError(err));
        setLoading(false);
      },
    );

    return () => {
      cancelled = true;
    };
  }, [api, open, plantillaId]);

  function reload() {
    if (!plantillaId || !open) return;
    setLoading(true);
    setError(null);
    void api.getPlantilla(plantillaId).then(
      (data) => {
        setItem(data);
        setLoading(false);
      },
      (err: unknown) => {
        setItem(null);
        setError(describeError(err));
        setLoading(false);
      },
    );
  }

  function tryClose() {
    if (pending) return;
    onClose();
  }

  const pdfDefaults = item
    ? pdfCamposDesdePlantilla(item.version.proyectoGrapes)
    : {};

  return (
    <FormDialog
      open={open}
      size="wide"
      title={item ? item.nombre : "Plantilla"}
      description={
        canWrite
          ? "Revisá y editá los datos. Al cambiar contenido se crea una nueva versión (el historial conserva la anterior)."
          : "Solo lectura: datos y variables de la versión actual."
      }
      onClose={tryClose}
      busy={pending}
    >
      {loading && !item ? <LoadingState label="Cargando plantilla…" /> : null}
      {error ? (
        <ErrorState
          message={describeError(error)}
          action={
            <button type="button" className="btn btn--secondary" onClick={reload}>
              Reintentar
            </button>
          }
        />
      ) : null}

      {item ? (
        <form
          key={`${item.id}-v${item.version.numeroVersion}`}
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canWrite || !plantillaId) return;
            const form = event.currentTarget;
            const fd = new FormData(form);
            const body: ActualizarPlantillaInput = {
              nombre: String(fd.get("nombre") ?? "").trim(),
              descripcion:
                String(fd.get("descripcion") ?? "").trim() || null,
              estado: fd.get("estado") === "on" ? "ACTIVO" : "INACTIVO",
              tamanoPagina: String(fd.get("tamanoPagina") ?? "A4") as
                | "A4"
                | "carta",
              orientacion: String(fd.get("orientacion") ?? "vertical") as
                | "vertical"
                | "horizontal",
              contenido: {
                pdf: {
                  citacion_titulo: String(
                    fd.get("citacion_titulo") ?? "",
                  ).trim(),
                  texto_cierre: String(fd.get("texto_cierre") ?? "").trim(),
                  etiqueta_nombre: String(fd.get("etiqueta_nombre") ?? "").trim(),
                  etiqueta_curso: String(fd.get("etiqueta_curso") ?? "").trim(),
                  texto_invitacion: String(
                    fd.get("texto_invitacion") ?? "",
                  ).trim(),
                  texto_fin_con_temas: String(
                    fd.get("texto_fin_con_temas") ?? "",
                  ).trim(),
                  texto_fin_sin_temas: String(
                    fd.get("texto_fin_sin_temas") ?? "",
                  ).trim(),
                  simbolo_tema: String(fd.get("simbolo_tema") ?? "").trim(),
                  etiqueta_tema_rendimiento: String(
                    fd.get("etiqueta_tema_rendimiento") ?? "",
                  ).trim(),
                  etiqueta_tema_comportamiento: String(
                    fd.get("etiqueta_tema_comportamiento") ?? "",
                  ).trim(),
                  etiqueta_tema_otros: String(
                    fd.get("etiqueta_tema_otros") ?? "",
                  ).trim(),
                },
              },
            };
            if (showAvanzado) {
              body.contenido = {
                ...body.contenido,
                html: String(fd.get("html") ?? ""),
                css: String(fd.get("css") ?? ""),
                proyectoGrapes: String(fd.get("proyectoGrapes") ?? "").trim(),
              };
            }
            void onSubmit(plantillaId, body);
          }}
          aria-busy={pending}
        >
          <p className="cell-muted">
            Versión actual: <strong>{item.version.numeroVersion}</strong>
            {" · Formato PDF: "}
            <strong>{pdfDefaults.motor ?? "aula_abierta"}</strong>
            {item.tieneGeneraciones
              ? " · Tiene generaciones en historial (las antiguas siguen ligadas a su versión)."
              : null}
          </p>

          <div className="field">
            <label htmlFor="plantilla-edit-nombre">Nombre</label>
            <input
              id="plantilla-edit-nombre"
              name="nombre"
              required
              maxLength={200}
              defaultValue={item.nombre}
              disabled={pending || !canWrite}
            />
          </div>

          <div className="field">
            <label htmlFor="plantilla-edit-descripcion">Descripción</label>
            <textarea
              id="plantilla-edit-descripcion"
              name="descripcion"
              rows={2}
              maxLength={2000}
              defaultValue={item.descripcion ?? ""}
              disabled={pending || !canWrite}
            />
          </div>

          <label className="field field--checkbox">
            <input
              type="checkbox"
              name="estado"
              defaultChecked={item.estado === "ACTIVO"}
              disabled={pending || !canWrite}
            />
            <span>Plantilla activa (aparece en nuevas citaciones)</span>
          </label>

          <div className="field-row">
            <div className="field">
              <label htmlFor="plantilla-edit-tamano">Tamaño</label>
              <select
                id="plantilla-edit-tamano"
                name="tamanoPagina"
                defaultValue={item.tamanoPagina}
                disabled={pending || !canWrite}
              >
                <option value="A4">A4</option>
                <option value="carta">Carta</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-orientacion">Orientación</label>
              <select
                id="plantilla-edit-orientacion"
                name="orientacion"
                defaultValue={item.orientacion}
                disabled={pending || !canWrite}
              >
                <option value="vertical">Vertical</option>
                <option value="horizontal">Horizontal</option>
              </select>
            </div>
          </div>

          <fieldset className="fieldset">
            <legend>Textos del PDF (proyecto_grapes.pdf)</legend>
            <div className="field">
              <label htmlFor="plantilla-edit-titulo">Título base</label>
              <input
                id="plantilla-edit-titulo"
                name="citacion_titulo"
                maxLength={500}
                defaultValue={
                  pdfDefaults.citacion_titulo ?? "CITACIÓN AULA ABIERTA"
                }
                disabled={pending || !canWrite}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-cierre">Cierre / firma</label>
              <input
                id="plantilla-edit-cierre"
                name="texto_cierre"
                maxLength={500}
                defaultValue={
                  pdfDefaults.texto_cierre ??
                  "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA"
                }
                disabled={pending || !canWrite}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-etiq-nombre">
                Etiqueta del nombre (texto claro para padres)
              </label>
              <input
                id="plantilla-edit-etiq-nombre"
                name="etiqueta_nombre"
                maxLength={200}
                defaultValue={pdfDefaults.etiqueta_nombre ?? "Estudiante:"}
                disabled={pending || !canWrite}
              />
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-invitacion">
                Párrafo de invitación (use {"{{institucion}}"}, {"{{fecha_reunion}}"}{" "}
                y {"{{hora}}"}; negrita con **texto**)
              </label>
              <textarea
                id="plantilla-edit-invitacion"
                name="texto_invitacion"
                rows={4}
                maxLength={3000}
                defaultValue={
                  pdfDefaults.texto_invitacion ?? TEXTO_INVITACION_AULA_ABIERTA
                }
                disabled={pending || !canWrite}
                spellCheck={false}
              />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="plantilla-edit-fin-con">
                  Si hay temas marcados, termina con
                </label>
                <input
                  id="plantilla-edit-fin-con"
                  name="texto_fin_con_temas"
                  maxLength={200}
                  defaultValue={
                    pdfDefaults.texto_fin_con_temas ??
                    ", para conversar sobre:"
                  }
                  disabled={pending || !canWrite}
                />
              </div>
              <div className="field">
                <label htmlFor="plantilla-edit-fin-sin">
                  Si no hay temas, termina con
                </label>
                <input
                  id="plantilla-edit-fin-sin"
                  name="texto_fin_sin_temas"
                  maxLength={100}
                  defaultValue={pdfDefaults.texto_fin_sin_temas ?? "."}
                  disabled={pending || !canWrite}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-simbolo">
                Símbolo si se marca en citación
              </label>
              <input
                id="plantilla-edit-simbolo"
                name="simbolo_tema"
                maxLength={10}
                defaultValue={pdfDefaults.simbolo_tema ?? "×"}
                disabled={pending || !canWrite}
              />
            </div>
            <p className="cell-muted">
              En Nueva citación marcás cuáles aplican; en el PDF sale símbolo + texto
              de cada tema.
            </p>
            <div className="field-row">
              <div className="field">
                <label htmlFor="plantilla-edit-tema-r">Tema 1 (checkbox)</label>
                <input
                  id="plantilla-edit-tema-r"
                  name="etiqueta_tema_rendimiento"
                  maxLength={200}
                  defaultValue={
                    pdfDefaults.etiqueta_tema_rendimiento ?? "RENDIMIENTO"
                  }
                  disabled={pending || !canWrite}
                />
              </div>
              <div className="field">
                <label htmlFor="plantilla-edit-tema-c">Tema 2</label>
                <input
                  id="plantilla-edit-tema-c"
                  name="etiqueta_tema_comportamiento"
                  maxLength={200}
                  defaultValue={
                    pdfDefaults.etiqueta_tema_comportamiento ?? "COMPORTAMIENTO"
                  }
                  disabled={pending || !canWrite}
                />
              </div>
              <div className="field">
                <label htmlFor="plantilla-edit-tema-o">Tema 3</label>
                <input
                  id="plantilla-edit-tema-o"
                  name="etiqueta_tema_otros"
                  maxLength={200}
                  defaultValue={pdfDefaults.etiqueta_tema_otros ?? "OTROS"}
                  disabled={pending || !canWrite}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="plantilla-edit-etiq-curso">Etiqueta del curso</label>
              <input
                id="plantilla-edit-etiq-curso"
                name="etiqueta_curso"
                maxLength={200}
                defaultValue={pdfDefaults.etiqueta_curso ?? "Curso:"}
                disabled={pending || !canWrite}
              />
            </div>
          </fieldset>

          <fieldset className="fieldset">
            <legend>Variables de la plantilla (versión {item.version.numeroVersion})</legend>
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th scope="col">Campo</th>
                    <th scope="col">Etiqueta</th>
                    <th scope="col">Alcance</th>
                    <th scope="col">Tipo</th>
                  </tr>
                </thead>
                <tbody>
                  {item.version.variables.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <code>{v.nombreInterno}</code>
                      </td>
                      <td>{v.etiqueta}</td>
                      <td>{v.alcance}</td>
                      <td>{v.tipo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </fieldset>

          <p className="cell-muted">
            El diseño (márgenes, troquel, logo) sigue el formato elegido al crear
            la plantilla; los textos de arriba se guardan aquí y se aplican al PDF.
          </p>

          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setShowAvanzado((v) => !v)}
          >
            {showAvanzado ? "Ocultar HTML / CSS" : "Mostrar HTML / CSS / JSON"}
          </button>

          {showAvanzado ? (
            <>
              <div className="field">
                <label htmlFor="plantilla-edit-html">HTML (referencia / futuro GrapesJS)</label>
                <textarea
                  id="plantilla-edit-html"
                  name="html"
                  rows={8}
                  defaultValue={item.version.html}
                  disabled={pending || !canWrite}
                  spellCheck={false}
                />
              </div>
              <div className="field">
                <label htmlFor="plantilla-edit-css">CSS</label>
                <textarea
                  id="plantilla-edit-css"
                  name="css"
                  rows={6}
                  defaultValue={item.version.css}
                  disabled={pending || !canWrite}
                  spellCheck={false}
                />
              </div>
              <div className="field">
                <label htmlFor="plantilla-edit-proyecto">proyecto_grapes (JSON)</label>
                <textarea
                  id="plantilla-edit-proyecto"
                  name="proyectoGrapes"
                  rows={4}
                  defaultValue={item.version.proyectoGrapes}
                  disabled={pending || !canWrite}
                  spellCheck={false}
                />
              </div>
            </>
          ) : null}

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={tryClose}
              disabled={pending}
            >
              Cerrar
            </button>
            {canWrite ? (
              <button type="submit" className="btn btn--primary" disabled={pending}>
                Guardar cambios
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </FormDialog>
  );
}