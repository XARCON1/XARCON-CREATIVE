import { useRef, useState, type FormEvent } from "react";
import { Download, Files, Upload, X } from "lucide-react";
import { uploadDocument, downloadDocument } from "../documentFiles";
import type { BusinessDocument } from "../records";
import type { ReturnTypeWorkspace } from "../workspaceTypes";
import type { Invoice } from "./invoice";
import "./archive.css";

type Props = { workspace: ReturnTypeWorkspace; invoice: Invoice };

function key(name: string) {
  return name
    .trim()
    .normalize("NFC")
    .toLowerCase()
    .replace(/\.pdf$/, "")
    .replace(/\s*\(\d+\)$/, "")
    .replace(/^xarcon_factura_/, "");
}

export default function InvoiceArchive({ workspace: w, invoice }: Props) {
  const [panel, open] = useState<"upload" | "files" | null>(null);
  const [query, search] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, say] = useState("");
  const [error, fail] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const input = useRef<HTMLInputElement>(null);
  if (!w.canRead("documents"))
    return (
      <p className="xt-no-files">
        Para consultar las facturas guardadas necesitás acceso a Documentos.
      </p>
    );
  const invoices = w.documents
    .filter(
      (d) => d.type === "Factura" && !d.archived && /\.pdf$/i.test(d.fileName),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.title.localeCompare(a.title, "es", { numeric: true }),
    );
  const clientName = (id: string) => {
    const c = w.clients.find((c) => c.id === id);
    return c?.company || c?.name || "";
  };
  const results = invoices.filter((d) =>
    [d.title, d.fileName, d.date, clientName(d.clientId)]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  function toggle(next: typeof panel) {
    open(next === panel ? null : next);
    fail("");
    say("");
    search("");
    setTitle("");
    setDate("");
  }
  function selectFile() {
    fail("");
    say("");
    const file = input.current?.files?.[0];
    const number =
      file?.name.replace(/\.pdf$/i, "").replace(/^XARCON_Factura_/i, "") || "";
    setTitle(number.slice(0, 160));
    setDate(
      number && key(number) === key(invoice.number) ? invoice.date : "",
    );
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = input.current?.files?.[0];
    if (busy || !file || !w.allowsWrite("documents")) return;
    const fields = new FormData(event.currentTarget);
    say("");
    fail("");
    if (!title.trim()) return fail("Indicá el número o título de la factura.");
    if (
      !/\.pdf$/i.test(file.name) ||
      file.size > 10 * 1024 * 1024 ||
      file.name.length > 180 ||
      !file.size
    )
      return fail(
        "Seleccioná un PDF de hasta 10 MB con un nombre de hasta 180 caracteres.",
      );
    if (
      invoices.some(
        (d) =>
          key(d.fileName) === key(file.name) || key(d.title) === key(title),
      )
    )
      return fail(
        "Ya existe una factura con ese nombre o número. Revisá las facturas guardadas.",
      );
    setBusy(true);
    try {
      if (
        (await file.slice(0, 5).text()) !== "%PDF-" ||
        !(await file.slice(-2048).text()).includes("%%EOF")
      )
        return fail(
          "El archivo no parece un PDF completo. Volvé a descargarlo.",
        );
      const pdf =
        file.type === "application/pdf"
          ? file
          : new File([file], file.name, { type: "application/pdf" });
      await uploadDocument(pdf, {
        title: title.trim(),
        date,
        type: "Factura",
        clientId: String(fields.get("clientId") || ""),
        projectId: "",
      });
      search("");
      open("files");
      say("Factura guardada en Documentos.");
    } catch (e) {
      fail(
        e instanceof Error && !e.message.includes("Firebase")
          ? e.message
          : "No se pudo guardar la factura. Revisá tu conexión y los permisos de Documentos.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function download(d: BusinessDocument) {
    setBusy(true);
    fail("");
    say("");
    try {
      await downloadDocument(d);
      say("Descarga iniciada.");
    } catch {
      fail(
        "No se pudo descargar el PDF. Revisá tu conexión y el acceso a Documentos.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="xt-archive" aria-label="Archivo de facturas">
      <div className="xt-file-actions">
        <button
          type="button"
          disabled={busy}
          aria-expanded={panel === "files"}
          onClick={() => toggle("files")}
        >
          <Files size={17} />
          Facturas guardadas ({invoices.length})
        </button>
        {w.allowsWrite("documents") ? (
          <button
            type="button"
            disabled={busy}
            aria-expanded={panel === "upload"}
            onClick={() => toggle("upload")}
          >
            <Upload size={16} />
            Subir factura
          </button>
        ) : (
          <small>
            Necesitás permiso de escritura en Documentos para subir facturas.
          </small>
        )}
        {panel && (
          <button
            type="button"
            disabled={busy}
            aria-label="Cerrar archivo"
            onClick={() => toggle(null)}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {panel === "upload" && (
        <form onSubmit={upload}>
          <small>
            Elegí el PDF descargado y verificá la fecha de emisión. Será visible
            para quienes tengan acceso a Documentos.
          </small>
          <fieldset disabled={busy}>
            <label>
              PDF de hasta 10 MB
              <input
                required
                type="file"
                accept="application/pdf,.pdf"
                ref={input}
                onChange={selectFile}
              />
            </label>
            <label>
              N.º o título
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Fecha de factura
              <input
                type="date"
                value={date}
                required
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {!!w.clients.length && (
              <label>
                Cliente (opcional)
                <select name="clientId">
                  <option value="">Sin vincular</option>
                  {w.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company || c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button type="submit" disabled={w.connection !== "live"}>
              {busy ? "Guardando…" : "Guardar factura"}
            </button>
          </fieldset>
          {w.connection !== "live" && (
            <small>Se necesita conexión con el panel para guardar.</small>
          )}
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {panel === "files" && (
        <div className="xt-history">
          <input
            type="search"
            placeholder="Buscar por número, cliente o fecha"
            aria-label="Buscar facturas"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {w.connection !== "live" && (
            <small>El archivo todavía no está sincronizado.</small>
          )}
          {results.length === 0 && w.connection === "live" && (
            <small>
              {query
                ? "No hay coincidencias."
                : "Todavía no hay facturas en PDF. Usá «Subir factura» para guardar la primera."}
            </small>
          )}
          <ul>
            {results.map((d) => (
              <li key={d.id}>
                <div>
                  <strong>{d.title}</strong>
                  <small>
                    {[
                      d.date.split("-").reverse().join("/"),
                      clientName(d.clientId),
                      d.fileName,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => download(d)}
                >
                  <Download size={15} /> Descargar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
