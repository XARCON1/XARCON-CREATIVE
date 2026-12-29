import InvoiceArchive from "./InvoiceArchive";
import { useState, useRef, useEffect } from "react";
import { Download, Plus, Maximize2 } from "lucide-react";
import type { ReturnTypeWorkspace } from "../workspaceTypes";
import { ViewHeader } from "../RecordEditor";
import { blank, calculate, format, type Invoice } from "./invoice";
import { ready, render } from "./render";
import "./billing.css";

function sequence(uid: string, year: string, current?: string) {
  const prefix = "XT-" + year + "-",
    key = "xt-invoice:" + uid + ":" + year;
  let next = year === "2026" ? 3 : 1;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isSafeInteger(saved) && saved > next) next = saved;
    if (
      current?.startsWith(prefix) &&
      /^\d{1,9}$/.test(current.slice(prefix.length))
    ) {
      next = Math.max(next, Number(current.slice(prefix.length)) + 1);
      localStorage.setItem(key, String(next));
    }
  } catch {
    /* Number remains editable if browser storage is unavailable. */
  }
  return prefix + String(next).padStart(3, "0");
}

export default function Billing({
  workspace: w,
}: {
  workspace: ReturnTypeWorkspace;
}) {
  const uid = w.identity?.uid ?? "";
  function fresh() {
    const d = blank(w.identity?.displayName || "");
    d.number = sequence(uid, d.date.slice(0, 4));
    return d;
  }
  const [d, set] = useState(fresh);
  const [assets, load] = useState<Awaited<ReturnType<typeof ready>>>();
  const [problem, fail] = useState(""),
    [warning, warn] = useState(""),
    [saved, mark] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const big = useRef<HTMLCanvasElement>(null);
  const { transfer, error, paid, balance } = calculate(d);
  useEffect(() => {
    ready()
      .then(load)
      .catch(() => fail("No se pudo cargar el formato. Recargá la página."));
  }, []);
  useEffect(() => {
    if (assets && canvas.current) warn(render(canvas.current, assets, d));
  }, [assets, d]);
  function update(patch: Partial<Invoice>) {
    mark(false);
    set({ ...d, ...patch });
  }
  function field(
    k: keyof Invoice,
    label: string,
    placeholder = "",
    wide = false,
    optional = false,
  ) {
    const cash = ["previous", "total", "payment"].includes(k);
    return (
      <label className={wide ? "full" : ""}>
        {label}
        <input
          name={k}
          value={d[k]}
          placeholder={placeholder}
          required={!optional}
          maxLength={
            cash ? 12 : k === "description" ? 150 : k === "number" ? 24 : 70
          }
          inputMode={cash ? "decimal" : undefined}
          type={k === "date" ? "date" : "text"}
          onChange={(e) => {
            const value = e.target.value;
            const patch: Partial<Invoice> = { [k]: value };
            if (
              k === "date" &&
              value &&
              d.number === sequence(uid, d.date.slice(0, 4))
            )
              patch.number = sequence(uid, value.slice(0, 4));
            update(patch);
          }}
        />
      </label>
    );
  }
  function download() {
    if (!assets || !canvas.current || error || !w.canWrite) return;
    try {
      const issue = render(canvas.current, assets, d, true);
      if (issue) {
        warn(issue);
        return;
      }
      sequence(uid, d.date.slice(0, 4), d.number);
      mark(true);
    } catch {
      fail("No se pudo generar el PDF. Revisá los datos e intentá de nuevo.");
    }
  }
  return (
    <div className="hq-view">
      <ViewHeader
        kicker="Negocio / Finanzas"
        title="Facturación"
        description="Factura comercial en dólares · Carta horizontal"
        action={
          <button
            className="xt-new"
            onClick={() => {
              if (
                saved ||
                window.confirm("¿Descartar los datos de esta factura?")
              ) {
                set(fresh());
                mark(false);
                fail("");
              }
            }}
          >
            <Plus size={16} /> Nueva factura
          </button>
        }
      />
      <InvoiceArchive workspace={w} invoice={d} />
      <div className="xt-bill">
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            download();
          }}
          id="xt-invoice"
        >
          <fieldset>
            <legend>Datos de la factura</legend>
            {field("number", "N.º de factura")}
            {field("date", "Fecha del pago")}
            <small className="full">
              El número se sugiere en este navegador. Verificá la serie antes de
              emitir.
            </small>
            {w.projects.some((p) => (p.currency ?? "USD") === "USD") && (
              <label className="full">
                Completar desde un proyecto
                <select
                  value=""
                  onChange={(e) => {
                    const p = w.projects.find((p) => p.id === e.target.value);
                    if (!p) return;
                    const c = w.clients.find((c) => c.id === p.clientId);
                    update({
                      client: c?.company || c?.name || "",
                      contact: c?.company ? c.name : "",
                      title: p.name,
                      total: String(p.contracted),
                      description: "",
                      payment: "",
                      previous: "",
                      previousId: "",
                      account: "",
                      bank: "",
                      reference: "",
                      payer: "",
                    });
                  }}
                >
                  <option value="">Seleccionar proyecto en USD</option>
                  {w.projects
                    .filter((p) => (p.currency ?? "USD") === "USD")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {field("client", "Cliente", "Nombre o empresa", true)}
            {field(
              "contact",
              "Atención a (opcional)",
              "Persona de contacto",
              true,
              true,
            )}
            {field("title", "Servicio", "Desarrollo de sistema", true)}
            {field(
              "description",
              "Descripción (opcional)",
              "Concepto del abono",
              true,
              true,
            )}
          </fieldset>
          <fieldset>
            <legend>Detalle del pago</legend>
            {field("total", "Precio total (USD)", "0.00")}
            {field("payment", "Este pago (USD)", "0.00")}
            {field("previous", "Abonos previos (USD)", "0.00", false, true)}
            {!transfer &&
              field(
                "previousId",
                "Factura previa (opcional)",
                "XT-AAAA-000",
                false,
                true,
              )}
            <label className="full">
              Forma de pago
              <select
                name="method"
                value={d.method}
                onChange={(e) => update({ method: e.target.value })}
              >
                <option>Efectivo</option>
                <option>Transferencia</option>
              </select>
            </label>
            {field("receiver", "Recibido por", "Nombre completo", true)}
            {transfer && (
              <>
                {field("bank", "Banco")}
                {field("reference", "Referencia")}
                {field("payer", "Ordenante (opcional)", "", true, true)}
                {field(
                  "account",
                  "Cuenta de destino (opcional)",
                  "",
                  true,
                  true,
                )}
              </>
            )}
          </fieldset>
        </form>
        <aside>
          <header>
            Vista previa
            <button
              type="button"
              disabled={!assets}
              onClick={() => {
                big.current?.getContext("2d")?.drawImage(canvas.current!, 0, 0);
                dialog.current?.showModal();
              }}
            >
              <Maximize2 size={15} /> Ampliar
            </button>
          </header>
          <canvas
            ref={canvas}
            width="1584"
            height="1224"
            aria-label="Vista previa de la factura"
          />
          <div className="totals">
            {[
              ["Total abonado", paid],
              ["Saldo pendiente", balance],
            ].map(([label, value]) => (
              <div key={label}>
                {label}
                <strong>
                  {Number.isFinite(value)
                    ? "USD " + format(Number(value))
                    : "—"}
                </strong>
              </div>
            ))}
          </div>
          <button
            className="download"
            form="xt-invoice"
            disabled={!assets || !!error || !!warning || !w.canWrite}
          >
            <Download size={18} />
            Descargar PDF
          </button>
          <small role="status">
            {problem ||
              warning ||
              error ||
              (saved
                ? "Descarga iniciada. Para archivarla, usá «Subir factura»."
                : "Descargar no registra ingresos. Para guardar una copia, usá «Subir factura».")}
          </small>
        </aside>
        <dialog ref={dialog}>
          <button onClick={() => dialog.current?.close()}>
            Cerrar vista previa
          </button>
          <canvas ref={big} width="1584" height="1224" />
        </dialog>
      </div>
    </div>
  );
}
