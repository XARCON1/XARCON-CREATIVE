import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";

export function ViewHeader({
  kicker,
  title,
  description,
  action,
}: {
  kicker: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="hq-module-head">
      <div>
        <span className="hq-kicker">{kicker}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="hq-module-action">{action}</div>}
    </header>
  );
}

export type Option = { value: string; label: string };
export const choices = (values: string[]): Option[] => values.map((value) => ({ value, label: value }));
export const optionsFor = <T extends { id: string }>(records: T[], label: (item: T) => string): Option[] =>
  records.map((item) => ({ value: item.id, label: label(item) }));

export function value(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function Field({ name, label, options, type = "text", initial, optional = false, max = 160, disabled = false }: {
  name: string; label: string; options?: Option[]; type?: string; initial?: string | number; optional?: boolean; max?: number; disabled?: boolean;
}) {
  return <label><span>{label}</span>
    {options ? <select name={name} aria-label={label} defaultValue={initial ?? ""} required={!optional} disabled={disabled}>
      <option value="">{optional ? "Sin asignar" : "Selecciona"}</option>
      {options.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
    </select> : type === "textarea" ?
      <textarea name={name} defaultValue={initial} required={!optional} maxLength={max} rows={3} disabled={disabled} /> :
      <input name={name} type={type} defaultValue={initial} required={!optional} maxLength={max}
        min={type === "number" ? 0 : undefined} max={type === "number" ? max : undefined}
        step={type === "number" ? "0.01" : undefined} disabled={disabled} />}
  </label>;
}

export function Action({ children, run, done = "Guardado.", className = "hq-quiet-button" }: {
  children: ReactNode; run: () => Promise<unknown>; done?: string; className?: string;
}) {
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  return <span className="hq-record-action">
    <button type="button" className={className} disabled={busy} onClick={async () => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setFeedback("");
      try {
        await run();
        setFailed(false);
        setFeedback(done);
      } catch (error) {
        setFailed(true);
        setFeedback(writeError(error));
      } finally {
        running.current = false;
        setBusy(false);
      }
    }}>{busy ? "Procesando…" : children}</button>
    {feedback && <small role={failed ? "alert" : "status"}>{feedback}</small>}
  </span>;
}

export async function guardedSubmit(
  event: FormEvent<HTMLFormElement>,
  run: () => Promise<void>,
  onError: (message: string) => void,
) {
  event.preventDefault();
  const button = event.currentTarget.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!button || button.disabled) return;
  button.disabled = true;
  try {
    await run();
  } catch (error) {
    onError(writeError(error));
  } finally {
    button.disabled = false;
  }
}

export function writeError(error: unknown) {
  const code = (error as { code?: string } | undefined)?.code;
  if (code === "permission-denied" || code === "storage/unauthorized") return "La operación no cumple los permisos o reglas de guardado. Revisa los datos y espera un momento antes de reintentar.";
  if (code === "unavailable") return "Firestore no está disponible. Verifica tu conexión e intenta de nuevo.";
  return error instanceof Error && error.message ? error.message : "No se pudo guardar. Intenta de nuevo.";
}

export function SaveForm({ children, run, cancel, action = "Guardar", className = "hq-record-form" }: {
  children: ReactNode; run: (form: FormData) => Promise<unknown>; cancel?: () => void; action?: string; className?: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await run(new FormData(event.currentTarget));
    } catch (cause) {
      setError(writeError(cause));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return <form className={className} onSubmit={(event) => void submit(event)}>
    <fieldset disabled={busy} className="hq-form-grid">{children}</fieldset>
    {error && <p role="alert" className="hq-danger-text">{error}</p>}
    <div className="hq-modal-actions">
      {cancel && <button type="button" onClick={cancel} className="hq-quiet-button" disabled={busy}>Cancelar</button>}
      <button type="submit" className="hq-primary-button" disabled={busy}>{busy ? "Guardando…" : action}</button>
    </div>
  </form>;
}

export function RecordList<T extends { id: string; archived?: boolean }>({
  title, createLabel, records, canWrite, fields, save, label, details, archive, actions, connection, canEdit = true,
}: {
  title: string; createLabel: string; records: T[]; canWrite: boolean;
  fields: (item?: T) => ReactNode; save: (form: FormData, item?: T) => Promise<unknown>;
  label: (item: T) => string; details: (item: T) => ReactNode;
  archive?: (item: T, archived: boolean) => Promise<unknown>; actions?: (item: T) => ReactNode;
  connection: string; canEdit?: boolean;
}) {
  const [editor, setEditor] = useState<T | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [feedback, setFeedback] = useState("");
  const selected = editor === "new" ? undefined : editor ?? undefined;
  const visible = records.filter((item) => Boolean(item.archived) === showArchived);
  return <section className="hq-record-panel">
    <div className="hq-section-title">
      <h2>{title}</h2>
      <div className="hq-record-actions">
        {archive && <button type="button" className="hq-quiet-button" aria-pressed={showArchived}
          onClick={() => setShowArchived((prior) => !prior)}>{showArchived ? "Ver activos" : "Ver archivados"}</button>}
        {canWrite && <button type="button" className="hq-primary-button" onClick={() => { setFeedback(""); setEditor("new"); }}>{createLabel}</button>}
      </div>
    </div>
    {editor && <SaveForm key={selected?.id ?? "new"} cancel={() => setEditor(null)} run={async (form) => {
      await save(form, selected);
      setEditor(null);
      setFeedback("Guardado en el registro.");
    }}>{fields(selected)}</SaveForm>}
    {feedback && <p role="status">{feedback}</p>}
    {visible.length === 0 && <p className="hq-empty-state">{connection === "live" ? "Sin registros en esta vista." : "Cargando registros…"}</p>}
    {visible.map((item) => <article key={item.id} className="hq-record-row">
      <div><strong>{label(item)}</strong><div className="hq-record-detail">{details(item)}</div></div>
      <div className="hq-record-actions">
        {actions?.(item)}
        {canWrite && canEdit && !showArchived &&
          <button type="button" className="hq-quiet-button" onClick={() => { setFeedback(""); setEditor(item); }}>Editar</button>}
        {canWrite && archive && <Action run={() => archive(item, !showArchived)}>{showArchived ? "Restaurar" : "Archivar"}</Action>}
      </div>
    </article>)}
  </section>;
}

export function RecordLink({ type, id, children }: { type: "projects" | "clients"; id: string; children: ReactNode }) {
  return id ? <Link to={`/admin/${type}?focus=${encodeURIComponent(id)}`}>{children}</Link> : null;
}
