"use client";

import { useEffect, useState } from "react";

import { FormDialog } from "@/components/form-dialog";
import { InlineNotice } from "@/components/states";
import type { Generacion } from "@/lib/citaciones-api";
import { useAdminAction } from "@/components/use-admin-action";

export function GeneracionEditDialog({
  item,
  onClose,
  onSave,
}: {
  item: Generacion | null;
  onClose: () => void;
  onSave: (
    item: Generacion,
    datos: Partial<NonNullable<Generacion["datosGenerales"]>>,
  ) => Promise<void>;
}) {
  const action = useAdminAction();
  const [fechaEmision, setFechaEmision] = useState("");
  const [fechaReunion, setFechaReunion] = useState("");
  const [horaReunion, setHoraReunion] = useState("");
  const [lugarReunion, setLugarReunion] = useState("");
  const [temaRendimiento, setTemaRendimiento] = useState(false);
  const [temaComportamiento, setTemaComportamiento] = useState(false);
  const [temaOtros, setTemaOtros] = useState(false);
  const [textoOtros, setTextoOtros] = useState("");

  useEffect(() => {
    if (!item?.datosGenerales) return;
    setFechaEmision(item.datosGenerales.fechaEmision ?? "");
    setFechaReunion(item.datosGenerales.fechaReunion ?? "");
    setHoraReunion(item.datosGenerales.horaReunion ?? "");
    setLugarReunion(item.datosGenerales.lugarReunion ?? "");
    setTemaRendimiento(item.datosGenerales.temaRendimiento ?? false);
    setTemaComportamiento(item.datosGenerales.temaComportamiento ?? false);
    setTemaOtros(item.datosGenerales.temaOtros ?? false);
    setTextoOtros(item.datosGenerales.textoOtros ?? "");
  }, [item]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    await action.run(async () => {
      const actuales: Partial<NonNullable<Generacion["datosGenerales"]>> = item.datosGenerales ?? {};
      const nuevos: Partial<NonNullable<Generacion["datosGenerales"]>> = {};
      if (fechaEmision !== (actuales.fechaEmision ?? "")) nuevos.fechaEmision = fechaEmision;
      if (fechaReunion !== (actuales.fechaReunion ?? "")) nuevos.fechaReunion = fechaReunion;
      if (horaReunion !== (actuales.horaReunion ?? "")) nuevos.horaReunion = horaReunion;
      if (lugarReunion.trim() !== (actuales.lugarReunion ?? "")) {
        nuevos.lugarReunion = lugarReunion.trim();
      }
      if (temaRendimiento !== (actuales.temaRendimiento ?? false)) nuevos.temaRendimiento = temaRendimiento;
      if (temaComportamiento !== (actuales.temaComportamiento ?? false)) nuevos.temaComportamiento = temaComportamiento;
      if (temaOtros !== (actuales.temaOtros ?? false)) nuevos.temaOtros = temaOtros;
      if (textoOtros.trim() !== (actuales.textoOtros ?? "")) nuevos.textoOtros = textoOtros.trim();
      if (Object.keys(nuevos).length === 0) {
        onClose();
        return "No había cambios para guardar.";
      }
      await onSave(item, nuevos);
      onClose();
      return "Se actualizaron los datos de la citación.";
    });
  }

  return (
    <FormDialog
      open={item !== null}
      title="Editar datos de la citación"
      onClose={onClose}
      busy={action.pending}
    >
      {action.notice ? (
        <InlineNotice tone={action.notice.tone} message={action.notice.message} />
      ) : null}
      <form className="dialog-form" onSubmit={submit}>
        <div className="citacion-form-grid">
          <label className="field">
            <span className="field-label">Fecha de emisión</span>
            <input type="date" value={fechaEmision} onChange={(e) => setFechaEmision(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Fecha de reunión</span>
            <input type="date" value={fechaReunion} onChange={(e) => setFechaReunion(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Hora (24 h, Bolivia)</span>
            <input type="time" value={horaReunion} onChange={(e) => setHoraReunion(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Lugar (opcional)</span>
            <input value={lugarReunion} onChange={(e) => setLugarReunion(e.target.value)} maxLength={200} />
          </label>
        </div>

        <fieldset className="field citacion-topics">
          <legend className="field-label">Temas a tratar</legend>
          <div className="citacion-topics__options">
            <label className="check-row">
              <input type="checkbox" checked={temaRendimiento} onChange={(e) => setTemaRendimiento(e.target.checked)} />
              Rendimiento
            </label>
            <label className="check-row">
              <input type="checkbox" checked={temaComportamiento} onChange={(e) => setTemaComportamiento(e.target.checked)} />
              Comportamiento
            </label>
            <label className="check-row">
              <input type="checkbox" checked={temaOtros} onChange={(e) => setTemaOtros(e.target.checked)} />
              Otros
            </label>
          </div>
          {temaOtros ? (
            <input
              type="text"
              className="citacion-topics__other"
              placeholder="Detalle del tema «Otros»"
              value={textoOtros}
              onChange={(e) => setTextoOtros(e.target.value)}
              maxLength={500}
            />
          ) : null}
        </fieldset>

        <div className="dialog-actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={action.pending}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primary" disabled={action.pending}>
            {action.pending ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>
    </FormDialog>
  );
}
