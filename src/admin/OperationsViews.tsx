import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock3,
  Filter,
  Mail,
  MapPin,
  Plus,
  Search,
  UserRound,
  X,
} from "lucide-react";
import {
  divisionMeta,
  formatMoney,
  type Client,
  type Currency,
  type Division,
  type Priority,
  type Project,
  type Task,
} from "./data";
import type { ReturnTypeWorkspace } from "./workspaceTypes";

import { MilestonesView } from "./EnterpriseViews";
import { balance, moneyCents, today } from "./finance";
import { choices, Field, guardedSubmit, SaveForm, value, ViewHeader, writeError } from "./RecordEditor";

const projectStatuses = choices(["Prospecto", "Propuesta", "Aprobado", "Activo", "En pausa", "En revisión", "Terminado", "Entregado", "Cancelado"]);
const taskStatuses = choices(["Pendiente", "En curso", "Bloqueada", "En revisión", "Terminada"]);
const priorities = ["low", "medium", "high", "critical"].map((value, index) => ({ value, label: ["Baja", "Media", "Alta", "Crítica"][index] }));

function httpsUrl(url?: string) {
  try { return url && new URL(url).protocol === "https:" ? url : undefined; }
  catch { return undefined; }
}

export function ClientsView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const focus = params.get("focus");
  const [selectedId, setSelectedId] = useState(focus || workspace.clients[0]?.id || "");
  const selected = workspace.clients.find((item) => item.id === (focus || selectedId)) ?? workspace.clients[0];

  const usdAccounts = workspace.receivables.filter((item) => (item.currency ?? "USD") === "USD");
  const invoiced = (id: string) => usdAccounts.filter((item) => item.clientId === id).reduce((total, item) => total + item.total, 0);
  const pending = (id: string) => usdAccounts.filter((item) => item.clientId === id).reduce((total, item) => total + balance(item), 0);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return workspace.clients;
    return workspace.clients.filter((item) =>
      `${item.name} ${item.company ?? ""} ${item.email} ${divisionMeta[item.division].label}`
        .toLowerCase()
        .includes(needle),
    );
  }, [query, workspace.clients]);

  const createClient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();
    if (!name || !email) throw new Error("Completa el nombre y el correo.");

    const client = await workspace.addClient({
      name,
      company: String(form.get("company") || "").trim() || undefined,
      phone: String(form.get("phone") || "—"),
      whatsapp: String(form.get("whatsapp") || "").trim() || undefined,
      email,
      location: String(form.get("location") || "Nicaragua"),
      division: String(form.get("division") || "creative") as Division,
      type: "Empresa",
      status: String(form.get("status") || "Prospecto") as Client["status"],
      nextAction: String(form.get("nextAction") || "Definir próxima acción"),
    });

    setSelectedId(client.id);
    setCreating(false);
    setParams({ focus: client.id });
  };

  return (
    <div className="hq-view">
      {error && <p role="alert" className="hq-danger-text">{error}</p>}
      <ViewHeader
        kicker="CRM / CLIENTES"
        title="Expedientes que mantienen contexto."
        description="Relaciones, proyectos, valor histórico, saldo y próxima acción sincronizados con Firestore."
        action={
          <button className="hq-primary-button" disabled={!workspace.canWrite} onClick={() => setCreating(true)}>
            <Plus size={16} /> Nuevo cliente
          </button>
        }
      />

      <section className="hq-workspace-split">
        <div className="hq-list-pane">
          <div className="hq-list-tools">
            <label className="hq-inline-search">
              <Search size={15} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar cliente…" />
            </label>
            <button className="hq-quiet-button"><Filter size={15} /> Filtros</button>
          </div>

          <div className="hq-data-header clients">
            <span>Cliente</span><span>División</span><span>Facturado</span><span>Saldo</span><span>Estado</span>
          </div>
          <div className="hq-data-list">
            {filtered.length === 0 && <p className="hq-empty-state">Todavía no hay clientes registrados en XARCON.</p>}
            {filtered.map((client) => (
              <button
                key={client.id}
                onClick={() => {
                  setSelectedId(client.id);
                  setParams({ focus: client.id });
                }}
                className={`hq-data-row clients ${selected?.id === client.id ? "selected" : ""}`}
              >
                <span className="hq-client-cell">
                  <i>{client.name.slice(0, 2).toUpperCase()}</i>
                  <span><strong>{client.name}</strong><small>{client.company || client.type}</small></span>
                </span>
                <span>{divisionMeta[client.division].short}</span>
                <span>{formatMoney(invoiced(client.id))}</span>
                <span className={pending(client.id) > 0 ? "hq-danger-text" : ""}>{formatMoney(pending(client.id))}</span>
                <span><b className={`hq-status-pill ${client.status.toLowerCase()}`}>{client.status}</b></span>
              </button>
            ))}
          </div>
        </div>

        {selected ? (
          <aside className="hq-record-panel">
            <div className="hq-record-identity">
              <span className="hq-record-avatar">{selected.name.slice(0, 2).toUpperCase()}</span>
              <div>
                <small>CLIENTE · {divisionMeta[selected.division].short.toUpperCase()}</small>
                <h2>{selected.name}</h2>
                <p>{selected.company || selected.type}</p>
              </div>
            </div>
            <div className="hq-record-meta">
              <span><Mail size={15} /> {selected.email}</span>
              <span><MapPin size={15} /> {selected.location}</span>
              <span><UserRound size={15} /> {selected.type}</span>
            </div>
            <div className="hq-record-financial">
              <article><span>Cartera total USD</span><strong>{formatMoney(invoiced(selected.id))}</strong></article>
              <article><span>Pendiente</span><strong>{formatMoney(pending(selected.id))}</strong></article>
            </div>
            <div className="hq-next-action">
              <span>PRÓXIMA ACCIÓN</span>
              <strong>{selected.nextAction}</strong>
              <small>El siguiente paso debe quedar visible, no enterrado en notas.</small>
            </div>
            {workspace.canWrite && <button type="button" className="hq-quiet-button" onClick={() => setEditing(selected.id)}>Editar cliente</button>}
            {workspace.canWrite && editing === selected.id && <SaveForm key={selected.id} cancel={() => setEditing("")} run={async (form) => {
              await workspace.updateRecord("clients", selected.id, {
                name: value(form, "name"), company: value(form, "company"), email: value(form, "email").toLowerCase(),
                phone: value(form, "phone"), whatsapp: value(form, "whatsapp"), location: value(form, "location"),
                status: value(form, "status") as Client["status"], type: value(form, "type") as Client["type"],
                nextAction: value(form, "nextAction"), notes: value(form, "notes"),
              });
              setEditing("");
            }}>
              <Field name="name" label="Nombre" max={120} initial={selected.name} />
              <Field name="company" label="Empresa" max={150} optional initial={selected.company} />
              <Field name="email" label="Correo" type="email" max={200} initial={selected.email} />
              <Field name="phone" label="Teléfono" max={40} optional initial={selected.phone} />
              <Field name="whatsapp" label="WhatsApp" max={40} optional initial={selected.whatsapp} />
              <Field name="location" label="Ubicación" max={150} optional initial={selected.location} />
              <Field name="status" label="Estado" options={choices(["Activo", "Prospecto", "Pausado"])} initial={selected.status} />
              <Field name="type" label="Tipo" options={choices(["Empresa", "Particular", "Aliado"])} initial={selected.type} />
              <Field name="nextAction" label="Próxima acción" max={500} optional initial={selected.nextAction} />
              <Field name="notes" label="Notas" type="textarea" max={4000} optional initial={selected.notes} />
            </SaveForm>}
            <div className="hq-record-note">
              <span className="hq-record-label">NOTA INTERNA</span>
              <p>{selected.notes}</p>
            </div>
          </aside>
        ) : (
          <aside className="hq-record-panel"><p className="hq-empty-state">Creá el primer cliente para iniciar el CRM.</p></aside>
        )}
      </section>

      {workspace.canWrite && creating && (
        <div className="hq-modal-layer" onMouseDown={() => setCreating(false)}>
          <form className="hq-modal" onSubmit={(event) => void guardedSubmit(event, () => createClient(event), setError)} onMouseDown={(event) => event.stopPropagation()}>
            <div className="hq-modal-head">
              <div><span className="hq-kicker">NUEVO REGISTRO</span><h2>Crear cliente</h2></div>
              <button type="button" onClick={() => setCreating(false)} aria-label="Cerrar"><X size={18} /></button>
            </div>
            <div className="hq-form-grid">
              {error && <p role="alert" className="hq-danger-text">{error}</p>}
              <label><span>Nombre</span><input name="name" required autoFocus /></label>
              <label><span>Empresa</span><input name="company" /></label>
              <label><span>Correo</span><input name="email" type="email" required /></label>
              <label><span>Teléfono</span><input name="phone" /></label>
              <label><span>WhatsApp</span><input name="whatsapp" /></label>
              <label><span>Ubicación</span><input name="location" defaultValue="Nicaragua" /></label>
              <label><span>División</span>
                <select name="division" defaultValue="creative">
                  <option value="creative">Tech</option>
                  <option value="realty">Realty</option>
                  <option value="construction">Construcciones</option>
                </select>
              </label>
              <Field name="status" label="Estado" options={choices(["Prospecto", "Activo", "Pausado"])} initial="Prospecto" />
              <label className="wide"><span>Próxima acción</span><input name="nextAction" defaultValue="Definir próxima acción" /></label>
            </div>
            <div className="hq-modal-actions">
              <button type="button" className="hq-quiet-button" onClick={() => setCreating(false)}>Cancelar</button>
              <button className="hq-primary-button" type="submit">Guardar en Firestore</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function ProjectsView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const focus = params.get("focus");
  const [selectedId, setSelectedId] = useState(focus || workspace.projects[0]?.id || "");
  const selected = workspace.projects.find((item) => item.id === (focus || selectedId)) ?? workspace.projects[0];
  const client = workspace.clients.find((item) => item.id === selected?.clientId);

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") || "").trim();
    if (!name) throw new Error("Escribe el nombre del proyecto.");

    const contracted = moneyCents(Number(form.get("contracted") || 0)) / 100;
    const budget = value(form, "budget");
    const progress = Math.min(100, Math.max(0, Number(form.get("progress") || 0)));
    const technologies = String(form.get("technologies") || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const project = await workspace.addProject({
      name,
      clientId: String(form.get("clientId") || ""),
      division: String(form.get("division") || "creative") as Division,
      description: String(form.get("description") || "").trim(),
      owner: String(form.get("owner") || "Norvin").trim() || "Norvin",
      contracted: Number.isFinite(contracted) ? contracted : 0,
      currency: value(form, "currency") as Currency,
      budget: budget ? moneyCents(Number(budget)) / 100 : undefined,
      targetAt: String(form.get("targetAt") || today()),
      progress,
      priority: String(form.get("priority") || "medium") as Priority,
      status: String(form.get("status") || "Activo") as Project["status"],
      technologies,
      githubUrl: String(form.get("githubUrl") || "").trim() || undefined,
      productionUrl: String(form.get("productionUrl") || "").trim() || undefined,
    });

    setSelectedId(project.id);
    setCreating(false);
    setParams({ focus: project.id });
  };

  return (
    <div className="hq-view">
      {error && <p role="alert" className="hq-danger-text">{error}</p>}
      <ViewHeader
        kicker="PROJECT CONTROL"
        title="Proyectos como unidades de negocio."
        description="Alcance, cliente, avance, dinero, responsables y enlaces técnicos sincronizados en tiempo real."
        action={<button className="hq-primary-button" disabled={!workspace.canWrite} onClick={() => setCreating(true)}><Plus size={16} /> Nuevo proyecto</button>}
      />
      <section className="hq-project-board">
        <div className="hq-project-index">
          {workspace.projects.length === 0 && <p className="hq-empty-state">No hay proyectos registrados todavía.</p>}
          {workspace.projects.map((project) => (
            <button
              key={project.id}
              onClick={() => {
                setSelectedId(project.id);
                setParams({ focus: project.id });
              }}
              className={selected?.id === project.id ? "selected" : ""}
            >
              <span className={`hq-division-tag ${project.division}`}>{divisionMeta[project.division].short}</span>
              <strong>{project.name}</strong>
              <small>{project.status} · {project.owner}</small>
              <div className="hq-project-mini-progress"><i style={{ width: `${project.progress}%` }} /></div>
              <b>{project.progress}%</b>
            </button>
          ))}
        </div>
        {selected ? (
          <div className="hq-project-detail">
            <div className="hq-project-detail-head">
              <div>
                <span className="hq-kicker">{divisionMeta[selected.division].label.toUpperCase()}</span>
                <h2>{selected.name}</h2>
                <p>{selected.description}</p>
              </div>
              <span className={`hq-priority ${selected.priority}`}>{selected.priority}</span>
            </div>
            <div className="hq-project-metrics">
              <article><span>Contratado</span><strong>{formatMoney(selected.contracted, selected.currency)}</strong></article>
              <article><span>Presupuesto de costos</span><strong>{selected.budget === undefined ? "Sin definir" : formatMoney(selected.budget, selected.currency)}</strong></article>
              <article><span>Cartera pendiente</span><strong>{workspace.canRead("finance") ? formatMoney(workspace.receivables.filter((item) => item.projectId === selected.id && (item.currency ?? "USD") === (selected.currency ?? "USD")).reduce((sum, item) => sum + balance(item), 0), selected.currency) : "Acceso restringido"}</strong></article>
              <article><span>Avance</span><strong>{selected.progress}%</strong></article>
            </div>
            <div className="hq-project-progress-large">
              <span><b>PROGRESO GENERAL</b><small>{selected.status}</small></span>
              <div><i style={{ width: `${selected.progress}%` }} /></div>
            </div>
            <div className="hq-project-grid">
              <div><span>Cliente</span><strong>{client?.name || "Interno XARCON"}</strong></div>
              <div><span>Responsable</span><strong>{selected.owner}</strong></div>
              <div><span>Inicio</span><strong>{selected.startedAt}</strong></div>
              <div><span>Fecha objetivo</span><strong>{selected.targetAt}</strong></div>
            </div>
            <div className="hq-tech-stack">
              <span>TECNOLOGÍAS / SISTEMAS</span>
              <div>{selected.technologies.map((tech) => <b key={tech}>{tech}</b>)}</div>
            </div>
            {(selected.githubUrl || selected.productionUrl) && (
              <div className="hq-project-links">
                {httpsUrl(selected.githubUrl) && <a href={httpsUrl(selected.githubUrl)} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={14} /></a>}
                {httpsUrl(selected.productionUrl) && <a href={httpsUrl(selected.productionUrl)} target="_blank" rel="noreferrer">Producción <ArrowUpRight size={14} /></a>}
              </div>
            )}
            {workspace.canWrite && <button type="button" className="hq-quiet-button" onClick={() => setEditing(selected.id)}>Actualizar proyecto</button>}
            {workspace.canWrite && editing === selected.id && <SaveForm key={selected.id} cancel={() => setEditing("")} run={async (form) => {
              const progress = Number(value(form, "progress"));
              if (!Number.isInteger(progress) || progress > 100) throw new Error("El avance debe ser un entero entre 0 y 100.");
              const budget = value(form, "budget");
              await workspace.updateRecord("projects", selected.id, {
                name: value(form, "name"), description: value(form, "description"), owner: value(form, "owner"),
                targetAt: value(form, "targetAt"), status: value(form, "status") as Project["status"], progress,
                priority: value(form, "priority") as Priority,
                ...(budget ? { budget: moneyCents(Number(budget)) / 100 } : {}),
              });
              setEditing("");
            }}>
              <Field name="name" label="Proyecto" initial={selected.name} />
              <Field name="description" label="Descripción" type="textarea" max={5000} optional initial={selected.description} />
              <Field name="owner" label="Responsable" initial={selected.owner} />
              <Field name="targetAt" label="Fecha objetivo" type="date" optional initial={selected.targetAt} />
              <Field name="status" label="Estado" options={projectStatuses} initial={selected.status} />
              <Field name="priority" label="Prioridad" options={priorities} initial={selected.priority} />
              <Field name="progress" label="Avance (%)" type="number" max={100} initial={selected.progress} />
              <Field name="budget" label="Presupuesto de costos" type="number" max={1e9} optional initial={selected.budget} />
            </SaveForm>}
            <MilestonesView workspace={workspace} projectId={selected.id} />
          </div>
        ) : (
          <div className="hq-project-detail"><p className="hq-empty-state">Creá el primer proyecto para iniciar el control operativo.</p></div>
        )}
      </section>

      {workspace.canWrite && creating && (
        <div className="hq-modal-layer" onMouseDown={() => setCreating(false)}>
          <form className="hq-modal" onSubmit={(event) => void guardedSubmit(event, () => createProject(event), setError)} onMouseDown={(event) => event.stopPropagation()}>
            <div className="hq-modal-head">
              <div><span className="hq-kicker">NUEVO PROYECTO</span><h2>Registrar proyecto</h2></div>
              <button type="button" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="hq-form-grid">
              {error && <p role="alert" className="hq-danger-text">{error}</p>}
              <label className="wide"><span>Nombre</span><input name="name" required autoFocus /></label>
              <label><span>Cliente</span>
                <select name="clientId" defaultValue="">
                  <option value="">Interno XARCON</option>
                  {workspace.clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label><span>División</span><select name="division"><option value="creative">Tech</option><option value="realty">Realty</option><option value="construction">Construcciones</option></select></label>
              <label><span>Responsable</span><input name="owner" defaultValue="Norvin" /></label>
              <label><span>Estado</span><select name="status" defaultValue="Activo"><option>Prospecto</option><option>Propuesta</option><option>Aprobado</option><option>Activo</option><option>En pausa</option><option>En revisión</option><option>Terminado</option><option>Entregado</option><option>Cancelado</option></select></label>
              <label><span>Prioridad</span><select name="priority" defaultValue="medium"><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option><option value="critical">Crítica</option></select></label>
              <label><span>Fecha objetivo</span><input name="targetAt" type="date" required /></label>
              <label><span>Contratado</span><input name="contracted" type="number" min="0" step="0.01" defaultValue="0" /></label>
              <Field name="currency" label="Moneda" options={choices(["USD", "NIO"])} initial="USD" />
              <Field name="budget" label="Presupuesto de costos" type="number" max={1e9} optional />
              <label><span>Avance %</span><input name="progress" type="number" min="0" max="100" defaultValue="0" /></label>
              <label className="wide"><span>Descripción</span><input name="description" /></label>
              <label className="wide"><span>Tecnologías, separadas por coma</span><input name="technologies" placeholder="React, Firebase, Vercel" /></label>
              <label><span>GitHub</span><input name="githubUrl" type="url" /></label>
              <label><span>Producción</span><input name="productionUrl" type="url" /></label>
            </div>
            <div className="hq-modal-actions">
              <button type="button" className="hq-quiet-button" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="hq-primary-button">Guardar proyecto</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function TasksView({ workspace }: { workspace: ReturnTypeWorkspace }) {
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const [scope, setScope] = useState<"all" | "open" | "critical">("open");
  const [creating, setCreating] = useState(params.get("new") === "1");

  const visible = workspace.tasks.filter((task) => {
    if (scope === "open") return task.status !== "Terminada";
    if (scope === "critical") return task.priority === "critical" && task.status !== "Terminada";
    return true;
  });

  const createTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") || "").trim();
    if (!title) throw new Error("Escribe el nombre de la tarea.");

    await workspace.addTask({
      title,
      projectId: String(form.get("projectId") || "") || undefined,
      division: String(form.get("division") || "creative") as Division,
      owner: String(form.get("owner") || "Norvin").trim() || "Norvin",
      priority: String(form.get("priority") || "medium") as Priority,
      status: String(form.get("status") || "Pendiente") as Task["status"],
      deadline: String(form.get("deadline") || today()),
      description: String(form.get("description") || "").trim(),
    });

    setCreating(false);
    setParams({});
  };

  return (
    <div className="hq-view">
      {error && <p role="alert" className="hq-danger-text">{error}</p>}
      <ViewHeader
        kicker="TASK SYSTEM"
        title="Prioridad antes que volumen."
        description="Trabajo operativo real conectado a proyecto, división, responsable, estado y deadline."
        action={<button className="hq-primary-button" disabled={!workspace.canWrite} onClick={() => setCreating(true)}><Plus size={16} /> Nueva tarea</button>}
      />
      <div className="hq-segmented" role="tablist" aria-label="Filtro de tareas">
        {([["open", "Abiertas"], ["critical", "Críticas"], ["all", "Todas"]] as const).map(([value, label]) => (
          <button key={value} className={scope === value ? "active" : ""} onClick={() => setScope(value)}>{label}</button>
        ))}
      </div>
      <section className="hq-task-stack">
        {visible.length === 0 && <p className="hq-empty-state">No hay tareas en este filtro.</p>}
        {visible.map((task) => {
          const project = workspace.projects.find((item) => item.id === task.projectId);
          return (
            <article className={`hq-task-row ${task.status === "Terminada" ? "done" : ""}`} key={task.id}>
              <button className="hq-task-check" disabled={!workspace.canWrite} onClick={() => void workspace.toggleTask(task.id).catch((cause) => setError(writeError(cause)))} aria-label="Cambiar estado de tarea">
                {task.status === "Terminada" ? <CheckCircle2 size={20} /> : <Circle size={20} />}
              </button>
              <div className="hq-task-copy">
                <span className={`hq-priority ${task.priority}`}>{task.priority}</span>
                <strong>{task.title}</strong>
                <small>{project?.name || "Operación interna"} · {divisionMeta[task.division].short}</small>
              </div>
              <div className="hq-task-owner"><span>RESPONSABLE</span><b>{task.owner}</b></div>
              <div className="hq-task-date"><Clock3 size={14} /><span>{task.deadline}</span></div>
              <span className={`hq-status-pill ${task.status.toLowerCase().replaceAll(" ", "-")}`}>{task.status}</span>
              {workspace.canWrite && <button type="button" className="hq-quiet-button" onClick={() => setEditing(task.id)}>Editar tarea</button>}
              {workspace.canWrite && editing === task.id && <SaveForm cancel={() => setEditing("")} run={async (form) => {
                await workspace.updateRecord("tasks", task.id, {
                  title: value(form, "title"), owner: value(form, "owner"), deadline: value(form, "deadline"),
                  description: value(form, "description"), status: value(form, "status") as Task["status"],
                  priority: value(form, "priority") as Priority,
                });
                setEditing("");
              }}>
                <Field name="title" label="Tarea" initial={task.title} /><Field name="owner" label="Responsable" initial={task.owner} />
                <Field name="deadline" label="Fecha límite" type="date" initial={task.deadline} />
                <Field name="status" label="Estado" initial={task.status} options={taskStatuses} />
                <Field name="priority" label="Prioridad" initial={task.priority} options={priorities} />
                <Field name="description" label="Descripción" initial={task.description} type="textarea" max={4000} optional />
              </SaveForm>}
            </article>
          );
        })}
      </section>

      {workspace.canWrite && creating && (
        <div className="hq-modal-layer" onMouseDown={() => setCreating(false)}>
          <form className="hq-modal compact" onSubmit={(event) => void guardedSubmit(event, () => createTask(event), setError)} onMouseDown={(event) => event.stopPropagation()}>
            <div className="hq-modal-head">
              <div><span className="hq-kicker">NUEVA TAREA</span><h2>Registrar trabajo</h2></div>
              <button type="button" onClick={() => setCreating(false)}><X size={18} /></button>
            </div>
            <div className="hq-form-grid">
              {error && <p role="alert" className="hq-danger-text">{error}</p>}
              <label className="wide"><span>Tarea</span><input name="title" required autoFocus /></label>
              <label><span>Proyecto</span><select name="projectId" defaultValue=""><option value="">Operación interna</option>{workspace.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label><span>División</span><select name="division"><option value="creative">Tech</option><option value="realty">Realty</option><option value="construction">Construcciones</option></select></label>
              <label><span>Responsable</span><input name="owner" defaultValue="Norvin" /></label>
              <label><span>Prioridad</span><select name="priority" defaultValue="medium"><option value="low">Baja</option><option value="medium">Media</option><option value="high">Alta</option><option value="critical">Crítica</option></select></label>
              <label><span>Estado</span><select name="status" defaultValue="Pendiente"><option>Pendiente</option><option>En curso</option><option>Bloqueada</option><option>En revisión</option><option>Terminada</option></select></label>
              <label><span>Deadline</span><input name="deadline" type="date" required /></label>
              <label className="wide"><span>Descripción</span><input name="description" /></label>
            </div>
            <div className="hq-modal-actions">
              <button type="button" className="hq-quiet-button" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="hq-primary-button">Guardar tarea</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
