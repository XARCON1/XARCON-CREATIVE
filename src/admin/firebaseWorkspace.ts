import { XARCON_FIREBASE_APP_NAME, XARCON_FIREBASE_CONFIG } from "../firebaseConfig";
import type {
  Client,
  CrmConversation,
  CrmConversationStatus,
  CrmMessage,
  FinanceMovement,
  Opportunity,
  Project,
  Receivable,
  Task,
} from "./data";

const FIREBASE_SDK_VERSION = "12.19.0";
const APP_NAME = XARCON_FIREBASE_APP_NAME;
const WORKSPACE_ID = "xarcon";

export type WorkspaceLiveSnapshot = {
  clients: Client[];
  projects: Project[];
  tasks: Task[];
  receivables: Receivable[];
  opportunities: Opportunity[];
  movements: FinanceMovement[];
  conversations: CrmConversation[];
  crmMessages: CrmMessage[];
};

export type WorkspaceConnection = "idle" | "connecting" | "live" | "error";

type FirestoreDoc = {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
};

type FirestoreQuerySnapshot = { docs: FirestoreDoc[] };

type FirestoreDocumentRef = {
  id: string;
  get(): Promise<FirestoreDoc>;
  set(data: Record<string, unknown>): Promise<void>;
  update(data: Record<string, unknown>): Promise<void>;
};

type FirestoreCollectionRef = {
  doc(id?: string): FirestoreDocumentRef;
  onSnapshot(
    next: (snapshot: FirestoreQuerySnapshot) => void,
    error: (error: unknown) => void,
  ): () => void;
};

type FirestoreTransaction = {
  get(ref: FirestoreDocumentRef): Promise<FirestoreDoc>;
  update(ref: FirestoreDocumentRef, data: Record<string, unknown>): void;
};

type FirestoreDb = {
  collection(path: string): FirestoreCollectionRef;
  runTransaction<T>(runner: (transaction: FirestoreTransaction) => Promise<T>): Promise<T>;
};

type FirebaseCompat = {
  apps: Array<{ name: string }>;
  initializeApp(config: Record<string, string>, name?: string): unknown;
  app(name?: string): unknown;
  firestore(app?: unknown): FirestoreDb;
};

let firestorePromise: Promise<FirestoreDb> | null = null;

const emptySnapshot = (): WorkspaceLiveSnapshot => ({
  clients: [],
  projects: [],
  tasks: [],
  receivables: [],
  opportunities: [],
  movements: [],
  conversations: [],
  crmMessages: [],
});

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing?.dataset.loaded === "true") {
      resolve();
      return;
    }
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("firebase-sdk-load-failed")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    }, { once: true });
    script.addEventListener("error", () => reject(new Error("firebase-sdk-load-failed")), { once: true });
    document.head.appendChild(script);
  });
}

async function getFirestore() {
  if (firestorePromise) return firestorePromise;

  firestorePromise = (async () => {
    await loadScript(
      `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app-compat.js`,
    );
    await loadScript(
      `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-firestore-compat.js`,
    );

    const firebase = (window as Window & { firebase?: FirebaseCompat }).firebase;
    if (!firebase) throw new Error("firebase-sdk-unavailable");

    const existingApp = firebase.apps.find((candidate) => candidate.name === APP_NAME);
    const app = existingApp
      ? firebase.app(APP_NAME)
      : firebase.initializeApp(XARCON_FIREBASE_CONFIG, APP_NAME);

    return firebase.firestore(app);
  })();

  return firestorePromise;
}

// Memberships are private records, managed by Owner in Firebase.
export async function isWorkspaceViewer(email: string): Promise<boolean> {
  try {
    const db = await getFirestore();
    const membership = await db.collection("adminMembers").doc(email).get();
    return membership.exists && membership.data()?.role === "viewer";
  } catch {
    return false;
  }
}

function workspacePath(name: string) {
  return `workspaces/${WORKSPACE_ID}/${name}`;
}

function cleanObject<T>(value: T): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
}

function fromDocs<T extends { id: string }>(snapshot: FirestoreQuerySnapshot): T[] {
  return snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() ?? {}) } as T));
}

function sortWorkspace(snapshot: WorkspaceLiveSnapshot): WorkspaceLiveSnapshot {
  return {
    clients: [...snapshot.clients].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)),
    projects: [...snapshot.projects].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    tasks: [...snapshot.tasks].sort((a, b) => a.deadline.localeCompare(b.deadline)),
    receivables: [...snapshot.receivables].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    opportunities: [...snapshot.opportunities].sort((a, b) => a.date.localeCompare(b.date)),
    movements: [...snapshot.movements].sort((a, b) => b.date.localeCompare(a.date)),
    conversations: [...snapshot.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    crmMessages: [...snapshot.crmMessages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  };
}

const collectionPaths: Record<keyof WorkspaceLiveSnapshot, string> = {
  clients: workspacePath("clients"),
  projects: workspacePath("projects"),
  tasks: workspacePath("tasks"),
  receivables: workspacePath("receivables"),
  opportunities: workspacePath("opportunities"),
  movements: workspacePath("financeMovements"),
  conversations: "crmConversations",
  crmMessages: "crmMessages",
};

export async function subscribeWorkspace(
  onData: (snapshot: WorkspaceLiveSnapshot, ready: boolean) => void,
  onError: (error: Error) => void,
) {
  const db = await getFirestore();
  const current = emptySnapshot();
  const readyKeys = new Set<keyof WorkspaceLiveSnapshot>();
  const unsubscribers: Array<() => void> = [];

  const attach = <K extends keyof WorkspaceLiveSnapshot>(key: K) => {
    const unsubscribe = db.collection(collectionPaths[key]).onSnapshot(
      (snapshot) => {
        current[key] = fromDocs<WorkspaceLiveSnapshot[K][number]>(snapshot) as WorkspaceLiveSnapshot[K];
        readyKeys.add(key);
        onData(sortWorkspace(current), readyKeys.size === Object.keys(collectionPaths).length);
      },
      (cause) => {
        onError(cause instanceof Error ? cause : new Error("firestore-listener-error"));
      },
    );
    unsubscribers.push(unsubscribe);
  };

  (Object.keys(collectionPaths) as Array<keyof WorkspaceLiveSnapshot>).forEach(attach);
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}

async function createWorkspaceRecord<T extends { id: string }>(
  collectionName: string,
  input: Omit<T, "id">,
): Promise<T> {
  const db = await getFirestore();
  const ref = db.collection(workspacePath(collectionName)).doc();
  const next = { ...input, id: ref.id } as T;
  await ref.set(cleanObject(input));
  return next;
}

async function createRootRecord<T extends { id: string }>(
  collectionName: string,
  input: Omit<T, "id">,
): Promise<T> {
  const db = await getFirestore();
  const ref = db.collection(collectionName).doc();
  const next = { ...input, id: ref.id } as T;
  await ref.set(cleanObject(input));
  return next;
}

export const createClient = (input: Omit<Client, "id">) =>
  createWorkspaceRecord<Client>("clients", input);
export const createProject = (input: Omit<Project, "id">) =>
  createWorkspaceRecord<Project>("projects", input);
export const createTask = (input: Omit<Task, "id">) =>
  createWorkspaceRecord<Task>("tasks", input);
export const createReceivable = (input: Omit<Receivable, "id">) =>
  createWorkspaceRecord<Receivable>("receivables", input);
export const createOpportunity = (input: Omit<Opportunity, "id">) =>
  createWorkspaceRecord<Opportunity>("opportunities", input);
export const createMovement = (input: Omit<FinanceMovement, "id">) =>
  createWorkspaceRecord<FinanceMovement>("financeMovements", input);
export const createCrmMessage = (input: Omit<CrmMessage, "id">) =>
  createRootRecord<CrmMessage>("crmMessages", input);

export async function updateTaskStatus(id: string, status: Task["status"]) {
  const db = await getFirestore();
  await db.collection(workspacePath("tasks")).doc(id).update({ status });
}

export async function updateOpportunityStage(id: string, stage: Opportunity["stage"]) {
  const db = await getFirestore();
  await db.collection(workspacePath("opportunities")).doc(id).update({ stage });
}

export async function updateConversation(
  id: string,
  patch: Partial<Pick<CrmConversation, "status" | "unreadCount" | "assignedTo" | "clientId" | "preview" | "updatedAt">>,
) {
  const db = await getFirestore();
  await db.collection("crmConversations").doc(id).update(cleanObject(patch));
}

export async function addConversationNote(conversationId: string, body: string, authorName: string) {
  const now = new Date().toISOString();
  const message = await createCrmMessage({
    conversationId,
    direction: "internal",
    channel: "internal",
    body: body.trim(),
    authorName,
    deliveryStatus: "internal",
    createdAt: now,
  });
  await updateConversation(conversationId, {
    preview: body.trim().slice(0, 180),
    updatedAt: now,
  });
  return message;
}

export async function setConversationStatus(id: string, status: CrmConversationStatus) {
  await updateConversation(id, { status, updatedAt: new Date().toISOString() });
}

export async function markConversationRead(id: string) {
  await updateConversation(id, {
    unreadCount: 0,
    status: "open",
    updatedAt: new Date().toISOString(),
  });
}

export async function registerPayment(receivableId: string, amount: number, note = "Abono manual") {
  if (!Number.isFinite(amount) || amount <= 0) return;

  const db = await getFirestore();
  const ref = db.collection(workspacePath("receivables")).doc(receivableId);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new Error("receivable-not-found");

    const item = snapshot.data() as unknown as Receivable;
    const capped = Math.min(amount, Math.max(0, item.total - item.paid));
    const paid = item.paid + capped;
    const remaining = Math.max(0, item.total - paid);
    const payment = {
      id: `pay-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      amount: capped,
      note,
    };

    transaction.update(ref, {
      paid,
      status: remaining === 0 ? "al día" : paid > 0 ? "parcialmente pagado" : "pendiente",
      payments: [...(item.payments ?? []), payment],
    });

    return payment;
  });
}
