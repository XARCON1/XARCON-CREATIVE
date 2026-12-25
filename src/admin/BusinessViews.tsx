import { useState, type DragEvent, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, CircleDollarSign, Link2, Plus, Settings2, SlidersHorizontal, UsersRound, X } from "lucide-react";
import { divisionMeta, formatMoney, type Division, type Opportunity } from "./data";
import type { ReturnTypeWorkspace } from "./workspaceTypes";
import { ViewHeader, guardedSubmit, writeError } from "./RecordEditor";

const stages: Opportunity["stage"][] = ["Lead", "Contactado", "Reunión", "Propuesta", "Negociación", "Ganado", "Perdido"];

export function SalesView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const move = (id: string, stage: Opportunity["stage"]) => workspace.moveOpportunity(id, stage).catch((cause) => setError(writeError(cause)));

  const drop = (event: DragEvent<HTMLDivElement>, stage: Opportunity["stage"]) => {
    event.preventDefault();
    if (workspace.canWrite && dragging) void move(dragging, stage);
    setDragging(null);
  };

  const createOpportunity = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const clientId = String(form.get("clientId") || "") || undefined;
    const client = workspace.clients.find((item) => item.id === clientId);
    const clientName = client?.name || String(form.get("clientName") || "").trim();
    const service = String(form.get("service") || "").trim();
    if (!clientName || !service) throw new Error("Completa el cliente o prospecto y el servicio.");

    await workspace.addOpportunity({
      clientId,
      clientName,
      service,
      division: String(form.get("division") || "creative") as Division,
      value: Math.max(0, Number(form.get("value") || 0)),
      owner: String(form.get("owner") || "Norvin").trim() || "Norvin",
      source: String(form.get("source") || "Directo").trim(),
      nextAction: String(form.get("nextAction") || "Definir próxima acción").trim(),
      date: String(form.get("date") || new Date().toISOString().slice(0, 10)),
      stage: String(form.get("stage") || "Lead") as Opportunity["stage"],
    });
    setCreating(false);
  };

  return (
    <div className="hq-view">
      {error && <p role="alert" className="hq-danger-text">{error}</p>}
      <ViewHeader
        kicker="SALES PIPELINE"
        title="Del interés al cierre, sin perder seguimiento."
        description="Pipeline comercial persistente por etapa, valor estimado, fuente y siguiente acción."
        action={<button className="hq-primary-button" disabled={!workspace.canWrite} onClick={() => setCreating(true)}><Plus size={16} /> Nueva oportunidad</button>}
      />
      <section className="hq-pipeline" aria-label="Pipeline comercial">
        {stages.map((stage) => {
          const items = workspace.opportunities.filter((item) => item.stage === stage);
          const total = items.reduce((sum, item) => sum + item.value, 0);
          return (
            <div
              key={stage}
              className="hq-pipeline-column"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => drop(event, stage)}
            >
              <header><span>{stage}</span><b>{items.length}</b><small>{formatMoney(total)}</small></header>
              <div className="hq-pipeline-stack">
                {items.map((item) => (
                  <article
                    draggable={workspace.canWrite}
                    onDragStart={() => setDragging(item.id)}
                    onDragEnd={() => setDragging(null)}
                    className={dragging === item.id ? "dragging" : ""}
                    key={item.id}
                  >
                    <span className={`hq-division-tag ${item.division}`}>{divisionMeta[item.division].short}</span>
                    <strong>{item.clientName}</strong>
                    <p>{item.service}</p>
                    <b>{formatMoney(item.value)}</b>
                    <small>{item.nextAction} · {item.date}</small>
                  {workspace.canWrite && <label className="hq-inline-field">
                      <span>Etapa</span>
                      <select aria-label={`Etapa de ${item.clientName}`} value={item.stage} onChange={(event) => void move(item.id, event.target.value as Opportunity["stage"])}>
                        {stages.map((stage) => <option key={stage}>{stage}</option>)}
                      </select>
                    </label>}
                  </article>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {workspace.canWrite && creating && (
        <div className="hq-modal-layer" onMouseDown={() => setCreating(false)}>
          <form className="hq-modal compact" onSubmit={(event) => void guardedSubmit(event, () => createOpportunity(event), setError)} onMouseDown={(event) => event.stopPropagation()}>
            <div className="hq-modal-head">
              <div><span className="hq-kicker">PIPELINE</span><h2>Nueva oportunidad</h2></div>
              <button type="button" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="hq-form-grid">
              <label><span>Cliente existente</span><select name="clientId" defaultValue=""><option value="">Prospecto nuevo</option>{workspace.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label><span>Nombre si es prospecto</span><input name="clientName" /></label>
              <label className="wide"><span>Servicio / oportunidad</span><input name="service" required /></label>
              <label><span>Valor USD</span><input name="value" type="number" min="0" step="0.01" defaultValue="0" /></label>
              <label><span>División</span><select name="division"><option value="creative">Tech</option><option value="realty">Realty</option><option value="construction">Construcciones</option></select></label>
              <label><span>Etapa</span><select name="stage">{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
              <label><span>Responsable</span><input name="owner" defaultValue="Norvin" /></label>
              <label><span>Fuente</span><input name="source" defaultValue="Directo" /></label>
              <label><span>Fecha</span><input name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></label>
              <label className="wide"><span>Próxima acción</span><input name="nextAction" defaultValue="Definir próxima acción" /></label>
            </div>
            <div className="hq-modal-actions">
              <button type="button" className="hq-quiet-button" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="hq-primary-button">Guardar oportunidad</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CalendarView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("es-NI", { month: "long", year: "numeric" }).format(today).toUpperCase();

  const entries = [
    ...workspace.tasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title,
      date: task.deadline,
      kind: "tarea",
      division: task.division,
    })),
    ...workspace.receivables.map((item) => {
      const project = workspace.projects.find((candidate) => candidate.id === item.projectId);
      return {
        id: `receivable-${item.id}`,
        title: `Vencimiento · ${project?.name || "Cuenta por cobrar"}`,
        date: item.dueDate,
        kind: "pago",
        division: project?.division || ("creative" as Division),
      };
    }),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="hq-view">
      <ViewHeader
        kicker="CALENDARIO OPERATIVO"
        title="Fechas que afectan la operación."
        description="Vista generada desde deadlines de tareas y vencimientos de cuentas por cobrar reales."
      />
      <section className="hq-calendar-grid">
        <div className="hq-calendar-month">
          <header><span>{monthLabel}</span><b>{String(today.getDate()).padStart(2, "0")}—{daysInMonth}</b></header>
          <div className="hq-calendar-days">
            {Array.from({ length: daysInMonth }, (_, index) => index + 1).map((day) => {
              const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const events = entries.filter((item) => item.date === date);
              return (
                <article key={day} className={day === today.getDate() ? "today" : ""}>
                  <span>{day}</span>
                  {events.map((item) => <b key={item.id} title={item.title}>{item.kind}</b>)}
                </article>
              );
            })}
          </div>
        </div>
        <aside className="hq-calendar-agenda">
          <span className="hq-kicker">PRÓXIMO</span>
          {entries.length === 0 && <p className="hq-empty-state">Sin fechas operativas registradas.</p>}
          {entries.slice(0, 10).map((item) => (
            <article key={item.id}>
              <CalendarDays size={16} />
              <div><strong>{item.title}</strong><small>{item.date} · {divisionMeta[item.division].short}</small></div>
              <b>{item.kind}</b>
            </article>
          ))}
        </aside>
      </section>
    </div>
  );
}

export function SettingsView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const live = workspace.connection === "live";
  const items = [
    ["Datos", "Registros operativos en Firestore.", live ? "Activa" : "Conectando"],
    ["Acceso", "Google y permisos aplicados por módulo.", "Activa"],
    ["Archivos", "Contratos y entregables con acceso de Firebase Storage.", "Configuración de Firebase"],
    ["Commander", "Solicitudes y decisiones humanas registradas.", "Activa"],
  ];

  return (
    <div className="hq-view">
      <ViewHeader
        kicker="SYSTEM SETTINGS"
        title="Arquitectura preparada para crecer."
        description="Configuración, integraciones y estado técnico de XARCON HQ."
      />
      <section className="hq-settings-layout">
        <div className="hq-settings-list">
          {items.map(([name, description, state]) => (
            <article key={name}>
              <Settings2 size={18} />
              <div><strong>{name}</strong><small>{description}</small></div>
              <span className={state === "Activa" ? "ready" : ""}>{state}</span>
            </article>
          ))}
        </div>
        <aside className="hq-system-panel">
          <span className="hq-kicker">LIVE WORKSPACE</span>
          <h3>{live ? "Datos sincronizados" : "Conectando con Firestore"}</h3>
          <p>
            {workspace.error
              ? `Firestore reportó: ${workspace.error}`
              : "Clientes, proyectos, tareas, finanzas, cobros y pipeline usan persistencia remota en el proyecto Firebase XARCON."}
          </p>
          <div className="hq-system-meta">
            <span><SlidersHorizontal size={14} /> Firestore como fuente de verdad</span>
            <span><Link2 size={14} /> Integraciones desacopladas</span>
            <span><UsersRound size={14} /> RBAC extensible</span>
            <span><CircleDollarSign size={14} /> Finanzas empresariales aisladas</span>
          </div>
        </aside>
      </section>
    </div>
  );
}
