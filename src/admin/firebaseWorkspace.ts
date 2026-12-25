import {
  collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp,
  where, writeBatch, type DocumentData, type DocumentReference,
} from "firebase/firestore";
import type { Membership, Module } from "./access";
import type { Client, CrmConversation, CrmMessage, FinanceMovement, Opportunity, Project, Receivable, Task } from "./data";
import { accountStatus, advanceBillingDate, moneyCents, today } from "./finance";
import { auth, db } from "./firebase";
import type { AdminIdentity } from "./firebaseAuth";
import type {
  Approval, AuditEntry, BusinessDocument, CatalogItem, Milestone, Notice, Payable, Quote, Subscription, Ticket,
} from "./records";

export type WorkspaceConnection = "idle" | "connecting" | "live" | "error";

export type Records = {
  clients: Client;
  projects: Project;
  tasks: Task;
  receivables: Receivable;
  opportunities: Opportunity;
  movements: FinanceMovement;
  conversations: CrmConversation;
  quotes: Quote;
  documents: BusinessDocument;
  catalog: CatalogItem;
  subscriptions: Subscription;
  payables: Payable;
  milestones: Milestone;
  tickets: Ticket;
  notices: Notice;
  approvals: Approval;
  audit: AuditEntry;
  members: Membership;
};

type RecordKey = keyof Records;
type WritableKey = Exclude<RecordKey, "audit" | "members" | "movements" | "receivables" | "payables" | "approvals" | "conversations">;
type CreateKey = Exclude<RecordKey, "audit" | "members" | "approvals">;
type Input<K extends RecordKey> = Omit<Records[K], "id">;

export const recordAccess: Record<RecordKey, Module | "owner"> = {
  clients: "crm", projects: "projects", tasks: "tasks", receivables: "finance",
  opportunities: "sales", movements: "finance", conversations: "crm",
  quotes: "sales", documents: "documents", catalog: "catalog", subscriptions: "finance",
  payables: "finance", milestones: "projects", tickets: "support",
  notices: "notifications", approvals: "commander", audit: "audit", members: "owner",
};

type WorkspaceData = { [K in RecordKey]: Records[K][] };

export const emptyWorkspace = (): WorkspaceData => ({
  clients: [], projects: [], tasks: [], receivables: [], opportunities: [], movements: [], conversations: [],
  quotes: [], documents: [], catalog: [], subscriptions: [], payables: [], milestones: [], tickets: [],
  notices: [], approvals: [], audit: [], members: [],
});

const rootCollections: Partial<Record<RecordKey, string>> = {
  conversations: "crmConversations", members: "adminMembers",
};

const collectionName = (key: RecordKey) => rootCollections[key] ?? (key === "movements" ? "financeMovements" : key);
const workspacePath = (name: string) => `workspaces/xarcon/${name}`;
const path = (key: RecordKey) => rootCollections[key] ?? workspacePath(collectionName(key));
const ref = (key: RecordKey, id?: string) => id === undefined ? doc(collection(db, path(key))) : doc(db, path(key), id);

export function watchWorkspace(identity: AdminIdentity, onData: (data: WorkspaceData, ready: boolean) => void, onError: (error: Error) => void) {
  const current = emptyWorkspace();
  const allowed = (Object.keys(recordAccess) as RecordKey[]).filter((key) => {
    const permission = recordAccess[key];
    return identity.role === "owner" || (permission !== "owner" && identity.read.includes(permission))
      || (key === "approvals" && identity.read.includes("approvals"));
  });
  const pending = new Set(allowed);
  if (!allowed.length) onData(current, true);
  const unsubscribers = allowed.map(<K extends RecordKey>(key: K) => {
    const base = collection(db, path(key));
    const target = key === "audit" ? query(base, orderBy("at", "desc"), limit(100)) : base;
    return onSnapshot(target, { includeMetadataChanges: true }, (snapshot) => {
      if (snapshot.metadata.fromCache) return;
      current[key] = snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id })) as unknown as WorkspaceData[K];
      pending.delete(key);
      onData({ ...current }, pending.size === 0);
    }, onError);
  });
  return () => unsubscribers.forEach((stop) => stop());
}

export function watchMessages(id: string, onData: (items: CrmMessage[]) => void, onError: (error: Error) => void) {
  return onSnapshot(query(collection(db, "crmMessages"), where("conversationId", "==", id)),
    { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        onData(snapshot.docs.map((item) => ({ ...item.data(), id: item.id }) as CrmMessage)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      }
    }, onError);
}

function recorded(
  writer: { set(reference: DocumentReference<DocumentData>, data: DocumentData): unknown },
  action: string, targets: Record<string, string>,
) {
  const user = auth.currentUser;
  if (!user) throw new Error("Tu sesión ha terminado. Vuelve a iniciar sesión.");
  const entry = ref("audit");
  const [target, recordId] = Object.entries(targets)[0];
  writer.set(entry, { target, recordId, targets, action, uid: user.uid, at: serverTimestamp() });
  writer.set(doc(db, workspacePath("writeLimits"), user.uid), { auditId: entry.id, at: serverTimestamp() });
}

function clean<T>(input: T): DocumentData {
  return JSON.parse(JSON.stringify(input));
}

export async function createRecord<K extends CreateKey>(key: K, input: Input<K>) {
  const target = ref(key);
  const batch = writeBatch(db);
  batch.set(target, clean(input));
  recorded(batch, "crear", { [collectionName(key)]: target.id });
  await batch.commit();
  return { ...input, id: target.id } as Records[K];
}

export async function updateRecord<K extends WritableKey>(key: K, id: string, patch: Partial<Input<K>>) {
  const batch = writeBatch(db);
  batch.update(ref(key, id), clean(patch));
  recorded(batch, patch && "archived" in patch && patch.archived ? "archivar" : "editar", { [collectionName(key)]: id });
  await batch.commit();
}

export async function updateConversation(id: string, patch: Partial<Pick<CrmConversation, "status" | "assignedTo" | "clientId">>) {
  const batch = writeBatch(db);
  batch.update(ref("conversations", id), { ...patch, updatedAt: new Date().toISOString() });
  recorded(batch, "editar", { crmConversations: id });
  await batch.commit();
}

export async function markConversationRead(id: string) {
  await runTransaction(db, async (transaction) => {
    const target = ref("conversations", id);
    const snapshot = await transaction.get(target);
    if (!snapshot.exists() || !snapshot.data().unreadCount) return;
    transaction.update(target, { unreadCount: 0, status: snapshot.data().status === "new" ? "open" : snapshot.data().status });
    recorded(transaction, "marcar leída", { crmConversations: id });
  });
}

export async function addConversationNote(conversationId: string, body: string, authorName: string) {
  const batch = writeBatch(db);
  const message = doc(collection(db, "crmMessages"));
  const now = new Date().toISOString();
  batch.set(message, { conversationId, direction: "internal", channel: "internal", body: body.trim(), authorName, deliveryStatus: "internal", createdAt: now });
  batch.update(ref("conversations", conversationId), { preview: body.trim().slice(0, 180), updatedAt: now });
  recorded(batch, "agregar nota", { crmMessages: message.id, crmConversations: conversationId });
  await batch.commit();
}

export async function createClientFromConversation(id: string) {
  const conversation = ref("conversations", id);
  const client = ref("clients", `crm_${id}`);
  await runTransaction(db, async (transaction) => {
    const [thread, existing] = await Promise.all([transaction.get(conversation), transaction.get(client)]);
    const record = thread.data() as CrmConversation | undefined;
    if (!record) throw new Error("La conversación ya no está disponible.");
    if (record.clientId) return;
    if (!existing.exists()) {
      const data: Input<"clients"> = {
        name: record.contactName, company: record.company || "", phone: record.phone || "",
        email: record.email.toLowerCase(), location: "", division: "creative",
        type: record.company ? "Empresa" : "Particular", status: "Prospecto",
        billed: 0, pending: 0, joinedAt: today(), nextAction: "Dar seguimiento a la consulta", notes: "",
      };
      transaction.set(client, data);
    }
    transaction.update(conversation, { clientId: client.id, updatedAt: new Date().toISOString() });
    recorded(transaction, "vincular expediente", { crmConversations: id, ...(!existing.exists() ? { clients: client.id } : {}) });
  });
}

export async function saveMember(email: string, input: Omit<Membership, "id">) {
  const batch = writeBatch(db);
  batch.set(ref("members", email), clean(input));
  recorded(batch, input.active ? "guardar acceso" : "revocar acceso", { adminMembers: email });
  await batch.commit();
}

export async function registerPayment(key: "receivables" | "payables", accountId: string, amount: number, note: string) {
  const cents = moneyCents(amount);
  if (!cents) throw new Error("El abono debe ser mayor que cero.");
  const accountRef = ref(key, accountId);
  const movement = ref("movements");
  const date = today();
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(accountRef);
    if (!snapshot.exists()) throw new Error("La cuenta ya no está disponible.");
    const item = snapshot.data() as Receivable | Payable;
    const paid = moneyCents(item.paid) + cents;
    if (paid > moneyCents(item.total)) throw new Error("El abono supera el saldo pendiente.");
    const project = item.projectId && ("clientId" in item) ? await transaction.get(ref("projects", item.projectId)) : null;
    const finance: Input<"movements"> = {
      kind: key === "receivables" ? "income" : "expense",
      label: item.label || (key === "receivables" ? "Abono de cliente" : "Pago a proveedor"),
      amount, currency: item.currency ?? "USD", division: "division" in item ? item.division : project?.data()?.division ?? "creative",
      projectId: item.projectId || "", clientId: "clientId" in item ? item.clientId : "", date,
      category: key === "receivables" ? "Cobro" : "Proveedor", method: note.trim() || "Registro manual",
      settlement: key, accountId,
    };
    const update = { paid: paid / 100, dueDate: item.dueDate, total: item.total };
    transaction.update(accountRef, {
      paid: update.paid, status: accountStatus(update),
      payments: [...(item.payments ?? []), { id: movement.id, date, amount, note: note.trim() }],
      lastMovementId: movement.id,
    });
    transaction.set(movement, finance);
    recorded(transaction, "registrar abono", { [key]: accountId, financeMovements: movement.id });
  });
}

export async function chargeSubscription(id: string, expectedDue: string) {
  const subscription = ref("subscriptions", id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(subscription);
    const record = snapshot.data() as Subscription | undefined;
    if (!record || record.archived || record.nextDue > today()) throw new Error("Todavía no corresponde emitir este cobro.");
    if (record.nextDue !== expectedDue) throw new Error("Ya se emitió la cuota seleccionada. Actualiza la vista.");
    const accountId = `${id}_${record.nextDue}`;
    const account = ref("receivables", accountId);
    const prior = await transaction.get(account);
    if (prior.exists()) throw new Error("La cuenta de este período ya existe.");
    transaction.set(account, {
      clientId: record.clientId, projectId: record.projectId, subscriptionId: id,
      total: record.price, paid: 0, currency: record.currency, dueDate: record.nextDue,
      label: "Membresía", status: "pendiente", payments: [],
    });
    transaction.update(subscription, { nextDue: advanceBillingDate(record.nextDue, record.interval) });
    recorded(transaction, "emitir cuota", { subscriptions: id, receivables: accountId });
  });
}

export async function convertQuote(id: string) {
  const quoteRef = ref("quotes", id);
  const projectId = `quote_${id}`;
  await runTransaction(db, async (transaction) => {
    const [quoteSnapshot, existing] = await Promise.all([transaction.get(quoteRef), transaction.get(ref("projects", projectId))]);
    if (existing.exists()) return;
    const quote = quoteSnapshot.data() as Quote | undefined;
    if (!quote || quote.archived || quote.status !== "Aceptada") throw new Error("Acepta la cotización antes de crear el proyecto.");
    const project: Input<"projects"> = {
      quoteId: id, name: quote.title, clientId: quote.clientId, division: quote.division, description: quote.scope,
      owner: auth.currentUser?.displayName || auth.currentUser?.email || "", collaborators: [],
      contracted: quote.total, advance: 0, pending: quote.total, currency: quote.currency,
      startedAt: today(), targetAt: "", progress: 0, priority: "medium", status: "Aprobado", technologies: [],
    };
    transaction.set(ref("projects", projectId), project);
    recorded(transaction, "convertir cotización", { projects: projectId });
  });
  return projectId;
}

export async function requestApproval(projectId: string, operation: Approval["operation"], detail: string) {
  const entry = ref("approvals");
  const batch = writeBatch(db);
  batch.set(entry, {
    projectId, operation, detail: detail.trim(), status: "Pendiente", requestedBy: auth.currentUser?.uid,
    decidedBy: "", createdAt: serverTimestamp(), decidedAt: null,
  });
  recorded(batch, "solicitar aprobación", { approvals: entry.id });
  await batch.commit();
}

export async function decideApproval(id: string, approved: boolean) {
  const entry = ref("approvals", id);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(entry);
    if (snapshot.data()?.status !== "Pendiente") throw new Error("La revisión ya fue resuelta.");
    transaction.update(entry, { status: approved ? "Aprobada" : "Rechazada", decidedBy: auth.currentUser?.uid, decidedAt: serverTimestamp() });
    recorded(transaction, approved ? "aprobar" : "rechazar", { approvals: id });
  });
}

export async function indexDocument(id: string, input: Input<"documents">) {
  const batch = writeBatch(db);
  batch.set(ref("documents", id), input);
  recorded(batch, "registrar archivo", { documents: id });
  await batch.commit();
}
