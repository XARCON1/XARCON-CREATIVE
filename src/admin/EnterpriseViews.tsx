import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { membershipAccess, modules, type Membership, type Module } from "./access";
import { divisionMeta, formatMoney, type Currency, type Division } from "./data";
import { downloadDocument, uploadDocument } from "./documentFiles";
import { moneyCents, today } from "./finance";
import { ViewHeader, Action, choices, Field, optionsFor, RecordLink, RecordList, SaveForm, value } from "./RecordEditor";
import { commanderOperations, type BusinessDocument, type CatalogItem, type Notice, type Quote, type Ticket, type Milestone, type Approval } from "./records";
import type { ReturnTypeWorkspace as Workspace } from "./workspaceTypes";

type Props = { workspace: Workspace };

export const divisions = Object.entries(divisionMeta).map(([value, item]) => ({ value, label: item.label }));
export const currencies = choices(["USD", "NIO"]);
const clientOptions = (workspace: Workspace) => optionsFor(workspace.clients, (item) => item.name);
const projectOptions = (workspace: Workspace) => optionsFor(workspace.projects, (item) => item.name);

export function QuotesView({ workspace }: Props) {
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState("");
  const product = workspace.catalog.find((item) => item.id === catalog);
  return <div className="hq-view">
    <ViewHeader kicker="VENTAS" title="Cotizaciones y propuestas" description="Vincula una propuesta al cliente y convierte las aceptadas en proyectos." />
    <RecordList<Quote> title="Propuestas" createLabel="Nueva cotización" records={workspace.quotes}
      canWrite={workspace.canWrite} connection={workspace.connection}
      label={(item) => item.title}
      details={(item) => <>
        <RecordLink type="clients" id={item.clientId}>{workspace.clients.find((client) => client.id === item.clientId)?.name ?? "Cliente"}</RecordLink>
        <span>{formatMoney(item.total, item.currency)}</span><span>{item.status} · hasta {item.validUntil}</span><span>{item.scope}</span>
      </>}
      actions={(item) => {
        const project = workspace.projects.find((entry) => entry.quoteId === item.id);
        return project ? <RecordLink type="projects" id={project.id}>Abrir proyecto</RecordLink> :
          !item.archived && item.status === "Aceptada" && workspace.allowsWrite("projects") ?
            <Action run={async () => navigate(`/admin/projects?focus=${await workspace.convertQuote(item.id)}`)}>Crear proyecto</Action> : null;
      }}
      archive={(item, archived) => workspace.updateRecord("quotes", item.id, { archived })}
      fields={(item) => <>
        <Field name="clientId" label="Cliente" options={clientOptions(workspace)} initial={item?.clientId} />
        <Field name="opportunityId" label="Oportunidad" options={optionsFor(workspace.opportunities, (entry) => entry.clientName + " · " + entry.service)} initial={item?.opportunityId} optional />
        <label><span>Producto o servicio del catálogo</span><select name="catalogId" defaultValue={item?.catalogId ?? ""}
          onChange={(event) => setCatalog(event.target.value)}><option value="">Personalizado</option>
          {workspace.catalog.filter((entry) => !entry.archived || item?.catalogId === entry.id).map((entry) => <option value={entry.id} key={entry.id}>{entry.title}</option>)}
        </select></label>
        <Field key={product?.id ?? item?.id ?? "title"} name="title" label="Título" initial={item?.title ?? product?.title} />
        <Field name="scope" label="Alcance y condiciones" type="textarea" max={5000} initial={item?.scope} />
        <Field name="division" label="División" options={divisions} initial={item?.division ?? "creative"} />
        <Field key={product?.id ?? "total"} name="total" label="Total" type="number" max={1e9} initial={item?.total ?? product?.price} />
        <Field key={product?.id ?? "currency"} name="currency" label="Moneda" options={currencies} initial={item?.currency ?? product?.currency ?? "USD"} />
        <Field name="validUntil" label="Vigencia" type="date" initial={item?.validUntil ?? today()} />
        <Field name="status" label="Estado" options={choices(["Borrador", "Enviada", "Aceptada", "Rechazada"])} initial={item?.status ?? "Borrador"} />
      </>}
      save={(form, item) => {
        const record: Omit<Quote, "id"> = {
          title: value(form, "title"), clientId: value(form, "clientId"), opportunityId: value(form, "opportunityId"),
          catalogId: value(form, "catalogId"), scope: value(form, "scope"), division: value(form, "division") as Division,
          total: moneyCents(Number(value(form, "total"))) / 100, currency: value(form, "currency") as Currency,
          validUntil: value(form, "validUntil"), status: value(form, "status") as Quote["status"],
        };
        return item ? workspace.updateRecord("quotes", item.id, record) : workspace.createRecord("quotes", record);
      }} />
  </div>;
}

export function DocumentsView({ workspace }: Props) {
  return <div className="hq-view">
    <ViewHeader kicker="ARCHIVOS" title="Documentación empresarial" description="Guarda contratos, propuestas, comprobantes y entregables con acceso controlado." />
    <RecordList<BusinessDocument> title="Archivos" createLabel="Subir archivo" records={workspace.documents}
      canWrite={workspace.canWrite} canEdit={false} connection={workspace.connection}
      label={(item) => item.title}
      details={(item) => <><span>{item.type} · {item.date}</span><RecordLink type="projects" id={item.projectId}>Proyecto</RecordLink><RecordLink type="clients" id={item.clientId}>Cliente</RecordLink></>}
      actions={(item) => <Action run={() => downloadDocument(item)} done="Descarga iniciada.">Descargar</Action>}
      archive={(item, archived) => workspace.updateRecord("documents", item.id, { archived })}
      fields={() => <>
        <Field name="title" label="Título" />
        <Field name="type" label="Tipo" options={choices(["Contrato", "Factura", "Recibo", "Propuesta", "Entregable", "Otro"])} />
        <Field name="clientId" label="Cliente" options={clientOptions(workspace)} optional />
        <Field name="projectId" label="Proyecto" options={projectOptions(workspace)} optional />
        <label><span>Archivo de hasta 10 MB</span><input name="file" type="file" accept=".pdf,.jpeg,.jpg,.png,.webp,.docx,.xlsx" required /></label>
      </>}
      save={async (form) => {
        const file = form.get("file");
        const clientId = value(form, "clientId");
        const projectId = value(form, "projectId");
        const project = workspace.projects.find((item) => item.id === projectId);
        if (clientId && project && project.clientId !== clientId) throw new Error("Selecciona el cliente del proyecto.");
        if (!(file instanceof File)) throw new Error("Selecciona un archivo.");
        await uploadDocument(file, { title: value(form, "title"), type: value(form, "type") as BusinessDocument["type"], clientId, projectId, date: today() });
      }} />
  </div>;
}

export function CatalogView({ workspace }: Props) {
  return <div className="hq-view">
    <ViewHeader kicker="COMERCIAL" title="Productos, servicios y membresías" description="Mantén precios y periodicidades disponibles para cotizaciones y suscripciones." />
    <RecordList<CatalogItem> title="Catálogo" createLabel="Agregar al catálogo" records={workspace.catalog}
      canWrite={workspace.canWrite} connection={workspace.connection}
      label={(item) => item.title}
      details={(item) => <><span>{item.type} · {item.interval} · {formatMoney(item.price, item.currency)}</span><span>{item.description}</span></>}
      archive={(item, archived) => workspace.updateRecord("catalog", item.id, { archived })}
      fields={(item) => <>
        <Field name="title" label="Nombre" initial={item?.title} />
        <Field name="type" label="Tipo" options={choices(["Producto", "Servicio", "Membresía"])} initial={item?.type} />
        <Field name="interval" label="Periodicidad" options={choices(["Único", "Mensual", "Anual"])} initial={item?.interval ?? "Único"} />
        <Field name="currency" label="Moneda" options={currencies} initial={item?.currency ?? "USD"} />
        <Field name="price" label="Precio" initial={item?.price} type="number" max={1e9} />
        <Field name="description" label="Descripción" initial={item?.description} type="textarea" max={3000} optional />
      </>}
      save={(form, item) => {
        const type = value(form, "type") as CatalogItem["type"];
        const interval = value(form, "interval") as CatalogItem["interval"];
        if (type === "Membresía" && interval === "Único") throw new Error("Selecciona cobro mensual o anual para una membresía.");
        const record = {
          title: value(form, "title"), description: value(form, "description"), type,
          interval: type === "Membresía" ? interval : "Único" as const,
          price: moneyCents(Number(value(form, "price"))) / 100, currency: value(form, "currency") as Currency,
        };
        return item ? workspace.updateRecord("catalog", item.id, record) : workspace.createRecord("catalog", record);
      }} />
  </div>;
}

export function TeamView({ workspace }: Props) {
  const [editing, setEditing] = useState<Membership | "new" | null>(null);
  const member = editing === "new" ? undefined : editing ?? undefined;
  const [role, setRole] = useState<Membership["role"]>("staff");
  const [saved, setSaved] = useState("");
  return <div className="hq-view">
    <ViewHeader kicker="ADMINISTRACIÓN" title="Equipo y permisos" description="Administra el acceso por correo verificado, departamento y módulo." />
    <section className="hq-record-panel">
      <div className="hq-section-title"><h2>Colaboradores</h2><button type="button" className="hq-primary-button"
        onClick={() => { setRole("staff"); setEditing("new"); setSaved(""); }}>Agregar acceso</button></div>
      {editing && <SaveForm key={member?.id ?? "new"} cancel={() => setEditing(null)} run={async (form) => {
        const email = member?.id ?? value(form, "email").toLowerCase();
        if (!member && workspace.members.some((item) => item.id === email)) throw new Error("Ese correo ya tiene acceso registrado. Edita su registro.");
        await workspace.saveMember(email, {
          name: value(form, "name"), department: value(form, "department"), role,
          active: value(form, "active") === "Sí", read: form.getAll("read") as Module[],
          write: role === "staff" ? form.getAll("write") as Module[] : [],
        });
        setEditing(null);
        setSaved("Acceso actualizado.");
      }}>
        {!member && <Field name="email" label="Correo de Google" type="email" max={200} />}
        <Field name="name" label="Nombre" initial={member?.name ?? member?.id} max={120} />
        <Field name="department" label="Departamento" initial={member?.department} max={100} />
        <label><span>Rol</span><select value={role} onChange={(event) => setRole(event.target.value as Membership["role"])}>
          <option value="staff">Colaborador</option><option value="viewer">Consulta</option>
        </select></label>
        <Field name="active" label="Acceso habilitado" options={choices(["Sí", "No"])} initial={member?.active === false ? "No" : "Sí"} />
        <div className="hq-permission-list">
          <strong>Módulo</strong><strong>Lectura</strong><strong>Edición</strong>
          {Object.entries(modules).map(([key, label]) => {
            const access = member ? membershipAccess(member) : { read: [], write: [] };
            const module = key as Module;
            return <PermissionRow key={module} label={label} module={module} read={access.read.includes(module)} write={access.write.includes(module)} readOnly={role === "viewer"} />;
          })}
        </div>
      </SaveForm>}
      {saved && <p role="status">{saved}</p>}
      <article className="hq-record-row"><strong>{workspace.identity?.displayName}</strong><span>Propietario · acceso integral</span></article>
      {workspace.members.map((item) => <article className="hq-record-row" key={item.id}>
        <div><strong>{item.name || item.id}</strong><div className="hq-record-detail">
          <span>{item.name ? item.id : ""}</span><span>{item.department || "Sin departamento"}</span>
          <span>{item.active === false ? "Revocado" : item.role === "viewer" ? "Consulta" : "Colaborador"}</span>
        </div></div>
        <button type="button" className="hq-quiet-button" onClick={() => { setRole(item.role); setEditing(item); setSaved(""); }}>Editar permisos</button>
      </article>)}
    </section>
  </div>;
}

function PermissionRow({ label, module, read, write, readOnly }: { label: string; module: Module; read: boolean; write: boolean; readOnly: boolean }) {
  return <>
    <span>{label}</span>
    <input type="checkbox" aria-label={`Leer ${label}`} name="read" value={module} defaultChecked={read} />
    <input type="checkbox" aria-label={`Editar ${label}`} name="write" value={module} defaultChecked={write} disabled={readOnly || module === "audit"} />
  </>;
}

export function MilestonesView({ workspace, projectId }: Props & { projectId: string }) {
  return <RecordList<Milestone> title="Etapas y entregas" createLabel="Agregar etapa"
    records={workspace.milestones.filter((item) => item.projectId === projectId)} canWrite={workspace.canWrite}
    connection={workspace.connection} label={(item) => item.title} details={(item) => <span>{item.date} · {item.status}</span>}
    archive={(item, archived) => workspace.updateRecord("milestones", item.id, { archived })}
    fields={(item) => <>
      <Field name="title" label="Etapa o entrega" initial={item?.title} />
      <Field name="date" label="Fecha" type="date" initial={item?.date ?? today()} />
      <Field name="status" label="Estado" options={choices(["Pendiente", "En curso", "Entregada"])} initial={item?.status ?? "Pendiente"} />
    </>}
    save={(form, item) => {
      const record = { projectId, title: value(form, "title"), date: value(form, "date"), status: value(form, "status") as Milestone["status"] };
      return item ? workspace.updateRecord("milestones", item.id, record) : workspace.createRecord("milestones", record);
    }} />;
}

export function SupportView({ workspace }: Props) {
  return <div className="hq-view">
    <ViewHeader kicker="SERVICIO" title="Solicitudes de soporte" description="Registra cada solicitud y dale seguimiento por cliente, proyecto y responsable." />
    <RecordList<Ticket> title="Solicitudes" createLabel="Nueva solicitud" records={workspace.tickets}
      canWrite={workspace.canWrite} connection={workspace.connection} label={(item) => item.title}
      details={(item) => <><span>{item.status} · {item.priority} · {item.owner || "Sin asignar"}</span><span>{item.description}</span>
        <RecordLink type="clients" id={item.clientId}>Cliente</RecordLink><RecordLink type="projects" id={item.projectId}>Proyecto</RecordLink></>}
      archive={(item, archived) => workspace.updateRecord("tickets", item.id, { archived })}
      fields={(item) => <>
        <Field name="title" label="Asunto" initial={item?.title} />
        <Field name="clientId" label="Cliente" options={clientOptions(workspace)} initial={item?.clientId} optional />
        <Field name="projectId" label="Proyecto" options={projectOptions(workspace)} initial={item?.projectId} optional />
        <Field name="owner" label="Responsable" initial={item?.owner} optional />
        <Field name="priority" label="Prioridad" options={choices(["Normal", "Alta", "Urgente"])} initial={item?.priority ?? "Normal"} />
        <Field name="status" label="Estado" options={choices(["Abierta", "En curso", "Resuelta"])} initial={item?.status ?? "Abierta"} />
        <Field name="description" label="Descripción" type="textarea" max={4000} initial={item?.description} />
      </>}
      save={(form, item) => {
        const record: Omit<Ticket, "id"> = {
          title: value(form, "title"), clientId: value(form, "clientId"), projectId: value(form, "projectId"),
          owner: value(form, "owner"), description: value(form, "description"),
          priority: value(form, "priority") as Ticket["priority"], status: value(form, "status") as Ticket["status"],
        };
        return item ? workspace.updateRecord("tickets", item.id, record) : workspace.createRecord("tickets", record);
      }} />
  </div>;
}

export function NoticesView({ workspace }: Props) {
  return <div className="hq-view">
    <ViewHeader kicker="EQUIPO" title="Avisos internos" description="Publica comunicados para los colaboradores con acceso a este módulo." />
    <RecordList<Notice> title="Comunicados" createLabel="Publicar aviso"
      records={[...workspace.notices].sort((a, b) => b.date.localeCompare(a.date))} canWrite={workspace.canWrite}
      connection={workspace.connection} label={(item) => item.title} details={(item) => <><span>{item.date}</span><span>{item.detail}</span></>}
      archive={(item, archived) => workspace.updateRecord("notices", item.id, { archived })}
      fields={(item) => <><Field name="title" label="Título" initial={item?.title} /><Field name="detail" label="Mensaje" type="textarea" max={4000} initial={item?.detail} /></>}
      save={(form, item) => {
        const record = { title: value(form, "title"), detail: value(form, "detail") };
        return item ? workspace.updateRecord("notices", item.id, record) : workspace.createRecord("notices", { ...record, date: today() });
      }} />
  </div>;
}

export function AuditView({ workspace }: Props) {
  return <div className="hq-view">
    <ViewHeader kicker="AUDITORÍA" title="Historial de operaciones" description="Últimos 100 cambios confirmados, con fecha del servidor e identidad del operador." />
    <section className="hq-record-panel">
      {!workspace.audit.length && <p className="hq-empty-state">Sin operaciones registradas.</p>}
      {workspace.audit.map((item) => <article className="hq-record-row" key={item.id}>
        <div><strong>{item.action}</strong><div className="hq-record-detail"><span>{item.target} · {item.recordId}</span><span>Usuario {item.uid}</span></div></div>
        <time>{item.at?.toDate().toLocaleString("es-NI", { timeZone: "America/Managua" })}</time>
      </article>)}
    </section>
  </div>;
}

export function ApprovalsView({ workspace }: Props) {
  const [formOpen, setOpen] = useState(false);
  return <div className="hq-view">
    <ViewHeader kicker="COMMANDER" title="Revisiones operativas" description="Solicita aprobación humana para entregas, propuestas y pagos. La decisión queda registrada en el historial." />
    <section className="hq-record-panel">
      <div className="hq-section-title"><h2>Solicitudes de aprobación</h2>
        {workspace.allowsWrite("commander") && <button type="button" className="hq-primary-button" onClick={() => setOpen(true)}>Solicitar revisión</button>}
      </div>
      {formOpen && <SaveForm cancel={() => setOpen(false)} run={async (form) => {
        await workspace.requestApproval(value(form, "projectId"), value(form, "operation") as Approval["operation"], value(form, "detail"));
        setOpen(false);
      }}>
        <Field name="projectId" label="Proyecto" options={projectOptions(workspace)} />
        <Field name="operation" label="Operación" options={Object.entries(commanderOperations).map(([value, label]) => ({ value, label }))} />
        <Field name="detail" label="Detalle para revisión" type="textarea" max={4000} />
      </SaveForm>}
      {workspace.approvals.length === 0 && <p className="hq-empty-state">Sin solicitudes de revisión.</p>}
      {[...workspace.approvals].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)).map((item) => <article className="hq-record-row" key={item.id}>
        <div><strong>{commanderOperations[item.operation]} · {item.status}</strong><div className="hq-record-detail">
          <RecordLink type="projects" id={item.projectId}>{workspace.projects.find((project) => project.id === item.projectId)?.name ?? "Proyecto"}</RecordLink>
          <span>{item.detail}</span><span>Solicitante {item.requestedBy}</span>
          {item.decidedBy && <span>Revisor {item.decidedBy}</span>}
        </div></div>
        {workspace.allowsWrite("approvals") && item.status === "Pendiente" && workspace.identity?.uid !== item.requestedBy && <div className="hq-record-actions">
          <Action run={() => workspace.decideApproval(item.id, true)}>Aprobar</Action>
          <Action run={() => workspace.decideApproval(item.id, false)}>Rechazar</Action>
        </div>}
      </article>)}
    </section>
  </div>;
}
