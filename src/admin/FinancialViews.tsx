import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { formatMoney, type Currency, type Division, type FinanceMovement, type Receivable } from "./data";
import { currencies, divisions } from "./EnterpriseViews";
import { accountStatus, balance, marginGoal, moneyCents, projectReport, report, today } from "./finance";
import { ViewHeader, Action, Field, optionsFor, RecordLink, RecordList, SaveForm, value } from "./RecordEditor";
import type { Payable, Subscription } from "./records";
import type { ReturnTypeWorkspace as Workspace } from "./workspaceTypes";

type Props = { workspace: Workspace };

export function FinanceView({ workspace }: Props) {
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(params.get("new") === "income");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const summary = report(workspace.movements, currency, from, until);
  const movements = workspace.movements.filter((item) => item.currency === currency && (!from || item.date >= from) && (!until || item.date <= until));
  const totalBalance = (accounts: (Receivable | Payable)[]) =>
    accounts.filter((item) => (item.currency ?? "USD") === currency).reduce((sum, item) => sum + balance(item), 0);

  return <div className="hq-view">
    <ViewHeader kicker="CAJA Y RENTABILIDAD" title="Finanzas de XARCON" description="Consulta ingresos cobrados, egresos pagados y utilidad de caja por moneda y período."
      action={workspace.canWrite && <button className="hq-primary-button" onClick={() => setCreating(true)}>Registrar movimiento</button>} />
    {workspace.canWrite && creating && <SaveForm cancel={() => setCreating(false)} run={async (form) => {
      const amount = moneyCents(Number(value(form, "amount"))) / 100;
      if (amount <= 0) throw new Error("El movimiento debe ser mayor que cero.");
      const project = workspace.projects.find((item) => item.id === value(form, "projectId"));
      const selectedCurrency = value(form, "currency") as Currency;
      if (project && (project.currency ?? "USD") !== selectedCurrency) throw new Error("Usa la moneda del proyecto.");
      await workspace.addMovement({
        kind: value(form, "kind") as FinanceMovement["kind"], label: value(form, "label"), amount,
        currency: selectedCurrency, division: project?.division ?? value(form, "division") as Division,
        projectId: project?.id ?? "", clientId: project?.clientId ?? "", method: value(form, "method"),
        date: value(form, "date"), category: value(form, "category"),
      });
      setCreating(false);
      setParams({});
    }}>
      <Field name="label" label="Concepto" /><Field name="kind" label="Tipo" options={[{ value: "income", label: "Ingreso" }, { value: "expense", label: "Egreso" }]} initial="income" />
      <Field name="amount" label="Monto" type="number" max={1e9} /><Field name="currency" label="Moneda" options={currencies} initial={currency} />
      <Field name="division" label="División" options={divisions} initial="creative" />
      <Field name="projectId" label="Proyecto" options={optionsFor(workspace.projects, (item) => item.name)} optional />
      <Field name="method" label="Método" initial="Transferencia" /><Field name="category" label="Categoría" max={120} />
      <Field name="date" label="Fecha" type="date" initial={today()} />
    </SaveForm>}
    <section className="hq-record-panel">
      <div className="hq-finance-filters hq-form-grid">
        <label><span>Moneda</span><select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}><option>USD</option><option>NIO</option></select></label>
        <label><span>Desde</span><input type="date" value={from} max={until || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
        <label><span>Hasta</span><input type="date" value={until} min={from || undefined} onChange={(event) => setUntil(event.target.value)} /></label>
      </div>
      <div className="hq-finance-summary">
        <article><span>INGRESOS</span><strong>{formatMoney(summary.revenue, currency)}</strong></article>
        <article><span>EGRESOS</span><strong>{formatMoney(summary.cost, currency)}</strong></article>
        <article className="accent"><span>UTILIDAD DE CAJA</span><strong>{formatMoney(summary.profit, currency)}</strong>
          <small>{summary.margin === null ? "Sin ingresos para calcular margen" : `Margen ${summary.margin.toFixed(1)}% · meta ${marginGoal}%`}</small></article>
        <article><span>SALDOS ACTUALES</span><small>Por cobrar {formatMoney(totalBalance(workspace.receivables), currency)}</small>
          <small>Por pagar {formatMoney(totalBalance(workspace.payables), currency)}</small></article>
      </div>
      <div className="hq-section-title"><h2>Movimientos del período</h2></div>
      {!movements.length && <p className="hq-empty-state">Sin movimientos para el período seleccionado.</p>}
      {movements.map((item) => <article className="hq-record-row" key={item.id}>
        <div><strong>{item.label}</strong><div className="hq-record-detail">
          <span>{item.date} · {item.category} · {item.method}</span><RecordLink type="projects" id={item.projectId ?? ""}>Proyecto</RecordLink>
        </div></div>
        <strong className={item.kind === "income" ? "hq-positive-text" : "hq-danger-text"}>{item.kind === "expense" ? "−" : "+"}{formatMoney(item.amount, currency)}</strong>
      </article>)}
    </section>
    <section className="hq-record-panel">
      <div className="hq-section-title"><h2>Rentabilidad acumulada por proyecto</h2></div>
      {workspace.projects.filter((project) => (project.currency ?? "USD") === currency).map((project) => {
        const metrics = projectReport(project, workspace.movements);
        return <article className="hq-record-row" key={project.id}>
          <div><strong><RecordLink type="projects" id={project.id}>{project.name}</RecordLink></strong>
            <div className="hq-record-detail"><span>Cobrado {formatMoney(metrics.revenue, currency)}</span><span>Costo pagado {formatMoney(metrics.cost, currency)}</span>
              <span>Presupuesto de costo {project.budget === undefined ? "Sin definir" : formatMoney(project.budget, currency)}</span></div>
          </div>
          <div><strong>{formatMoney(metrics.profit, currency)}</strong><div className="hq-record-detail">
            {metrics.margin === null ? "Sin ingresos" : <span className={metrics.margin < marginGoal ? "hq-danger-text" : "hq-positive-text"}>
              {metrics.margin.toFixed(1)}%{metrics.margin < marginGoal ? " · debajo de la meta" : " · meta alcanzada"}</span>}
          </div></div>
        </article>;
      })}
    </section>
  </div>;
}

export function AccountsView({ workspace, kind }: Props & { kind: "receivables" | "payables" }) {
  const [paying, setPaying] = useState("");
  const incoming = kind === "receivables";
  const records = incoming ? workspace.receivables : workspace.payables;
  return <div className="hq-view">
    <ViewHeader kicker="FINANZAS" title={incoming ? "Cuentas por cobrar" : "Cuentas por pagar"}
      description="Registra obligaciones y abonos. Cada pago confirmado actualiza el saldo y el libro de caja en la misma operación." />
    <RecordList<Receivable | Payable> title={incoming ? "Cartera" : "Proveedores"} createLabel="Nueva cuenta"
      records={[...records].sort((a, b) => a.dueDate.localeCompare(b.dueDate))}
      canWrite={workspace.canWrite} canEdit={false} connection={workspace.connection}
      label={(item) => item.label || ("vendor" in item ? item.vendor : workspace.clients.find((client) => client.id === item.clientId)?.name ?? "Cuenta")}
      details={(item) => <>
        {"vendor" in item && <span>{item.vendor}</span>}
        <span>{accountStatus(item)} · vence {item.dueDate}</span>
        <span>Saldo {formatMoney(balance(item), item.currency)} de {formatMoney(item.total, item.currency)}</span>
        <RecordLink type="projects" id={item.projectId}>Proyecto</RecordLink>
        {item.payments?.length > 0 && <details><summary>Historial de abonos</summary>
          {item.payments.map((payment) => <div key={payment.id}>{payment.date} · {formatMoney(payment.amount, item.currency)} · {payment.note}</div>)}
        </details>}
      </>}
      actions={(item) => workspace.canWrite && balance(item) > 0 && (paying === item.id ?
        <SaveForm action="Confirmar abono" cancel={() => setPaying("")} run={async (form) => {
          await workspace.registerPayment(kind, item.id, Number(value(form, "amount")), value(form, "note"));
          setPaying("");
        }}><Field name="amount" label="Monto del abono" type="number" max={balance(item)} />
          <Field name="note" label="Método o referencia" /></SaveForm> :
        <button type="button" className="hq-quiet-button" onClick={() => setPaying(item.id)}>Registrar abono</button>)}
      fields={() => <>
        <Field name="label" label="Concepto" />
        {incoming ? <Field name="clientId" label="Cliente" options={optionsFor(workspace.clients, (item) => item.name)} /> :
          <><Field name="vendor" label="Proveedor" /><Field name="division" label="División" options={divisions} initial="creative" /></>}
        <Field name="projectId" label="Proyecto" options={optionsFor(workspace.projects, (item) => item.name)} optional />
        <Field name="total" label="Monto total" type="number" max={1e9} />
        <Field name="paid" label="Pagado antes del alta (saldo histórico)" type="number" max={1e9} initial={0} />
        <Field name="currency" label="Moneda" options={currencies} initial="USD" />
        <Field name="dueDate" label="Vencimiento" type="date" initial={today()} />
      </>}
      save={async (form) => {
        const total = moneyCents(Number(value(form, "total"))) / 100;
        const paid = moneyCents(Number(value(form, "paid"))) / 100;
        if (total === 0 || paid > total) throw new Error("El monto debe ser positivo y el saldo inicial no puede superar el total.");
        const common = { label: value(form, "label"), projectId: value(form, "projectId"), total, paid, currency: value(form, "currency") as Currency, dueDate: value(form, "dueDate") };
        if (incoming) await workspace.addReceivable({ ...common, clientId: value(form, "clientId") });
        else await workspace.createRecord("payables", {
          ...common, vendor: value(form, "vendor"), division: value(form, "division") as Division,
          status: accountStatus(common), payments: paid ? [{ id: "opening", date: today(), amount: paid, note: "Saldo inicial" }] : [],
        });
      }} />
  </div>;
}

export function SubscriptionsView({ workspace }: Props) {
  const memberships = workspace.catalog.filter((item) => item.type === "Membresía" && !item.archived);
  return <div className="hq-view">
    <ViewHeader kicker="FINANZAS" title="Suscripciones y cuotas" description="Asigna membresías del catálogo y emite la siguiente cuenta por cobrar de forma manual." />
    <RecordList<Subscription> title="Membresías contratadas" createLabel="Nueva suscripción"
      records={workspace.subscriptions} canWrite={workspace.canWrite} canEdit={false} connection={workspace.connection}
      label={(item) => workspace.catalog.find((entry) => entry.id === item.catalogId)?.title ?? "Membresía"}
      details={(item) => <>
        <RecordLink type="clients" id={item.clientId}>{workspace.clients.find((client) => client.id === item.clientId)?.name ?? "Cliente"}</RecordLink>
        <span>{formatMoney(item.price, item.currency)} · {item.interval} · próximo vencimiento {item.nextDue}</span>
      </>}
      archive={(item, archived) => workspace.updateRecord("subscriptions", item.id, { archived })}
      actions={(item) => workspace.canWrite && !item.archived && item.nextDue <= today() &&
        <Action key={item.nextDue} run={() => workspace.chargeSubscription(item.id, item.nextDue)}>Emitir cuenta por cobrar</Action>}
      fields={() => <>
        <Field name="clientId" label="Cliente" options={optionsFor(workspace.clients, (item) => item.name)} />
        <Field name="catalogId" label="Membresía" options={optionsFor(memberships, (item) => item.title)} />
        <Field name="projectId" label="Proyecto" options={optionsFor(workspace.projects, (item) => item.name)} optional />
        <Field name="nextDue" label="Primer vencimiento" type="date" initial={today()} />
      </>}
      save={(form) => {
        const selected = memberships.find((item) => item.id === value(form, "catalogId"));
        if (!selected || selected.interval === "Único" || !selected.price) throw new Error("Elige una membresía con precio y frecuencia definidos.");
        return workspace.createRecord("subscriptions", {
          clientId: value(form, "clientId"), catalogId: selected.id, projectId: value(form, "projectId"),
          price: selected.price, currency: selected.currency, interval: selected.interval, nextDue: value(form, "nextDue"),
        });
      }} />
  </div>;
}
