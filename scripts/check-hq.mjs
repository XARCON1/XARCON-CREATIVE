import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { getBytes, ref as storageRef, uploadBytes } from "firebase/storage";
import { initializeApp as initializeAdmin, deleteApp } from "firebase-admin/app";
import { getFirestore as adminFirestore } from "firebase-admin/firestore";
import { accountStatus, advanceBillingDate, balance, moneyCents, report } from "../src/admin/finance.ts";
import handler from "../api/inquiry.ts";

const pid = "demo-xarcon";
const wp = "workspaces/xarcon/";
const ownerEmail = "norvingarcia220@gmail.com";
const memberEmail = "staff@example.test";
const viewerEmail = "viewer@example.test";
let env;
let owner;
let staff;
let viewer;
let guest;
let signedOut;
let ownerApp;
let staffApp;
let guestApp;

function actor(uid, email, provider = "google.com") {
  return env.authenticatedContext(uid, { email, email_verified: true, firebase: { sign_in_provider: provider } });
}

function record(db, key, id) {
  return doc(db, wp + key, id);
}

async function commit(db, uid, operations) {
  const batch = writeBatch(db);
  const audit = doc(collection(db, wp + "audit"));
  const targets = {};
  for (const { ref, data, update } of operations) {
    targets[ref.parent.id] = ref.id;
    if (update) batch.update(ref, data);
    else batch.set(ref, data);
  }
  const [target, recordId] = Object.entries(targets)[0];
  batch.set(audit, { target, recordId, targets, uid, action: "editar", at: serverTimestamp() });
  batch.set(record(db, "writeLimits", uid), { at: serverTimestamp(), auditId: audit.id });
  return batch.commit();
}

const seedClient = {
  name: "Cliente de prueba", division: "creative", joinedAt: "2026-12-01", type: "Empresa",
  email: "cliente@example.test", phone: "12345678", location: "", billed: 0, pending: 0, nextAction: "", notes: "", status: "Prospecto",
};
const seedProject = {
  name: "Proyecto de prueba", clientId: "existing-client", owner: "Responsable", division: "creative",
  startedAt: "2026-12-01", targetAt: "", description: "", collaborators: [], contracted: 100,
  advance: 0, pending: 100, progress: 0, priority: "medium", status: "Activo", technologies: [],
};
const task = {
  title: "Prueba de tarea", projectId: "existing-project", division: "creative", owner: "Responsable",
  deadline: "2026-12-30", description: "", priority: "medium", status: "Pendiente",
};

before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
    throw new Error("Ejecuta el test con Firebase Emulator Suite en el proyecto demo-xarcon.");
  }
  env = await initializeTestEnvironment({
    projectId: pid,
    firestore: { rules: await readFile("firestore.rules", "utf8") },
    storage: { rules: await readFile("storage.rules", "utf8") },
  });
  await env.clearFirestore();
  ownerApp = actor("owner", ownerEmail);
  staffApp = actor("staff", memberEmail);
  guestApp = actor("other", "other@example.test");
  owner = ownerApp.firestore();
  staff = staffApp.firestore();
  viewer = actor("viewer", viewerEmail).firestore();
  guest = guestApp.firestore();
  signedOut = env.unauthenticatedContext().firestore();

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, "adminMembers", viewerEmail), { role: "viewer" }),
      setDoc(doc(db, "adminMembers", memberEmail), {
        role: "staff", active: true, read: ["projects", "documents"], write: ["tasks", "approvals", "documents"],
      }),
      setDoc(record(db, "clients", "existing-client"), seedClient),
      setDoc(record(db, "projects", "existing-project"), seedProject),
      setDoc(record(db, "receivables", "existing-account"), {
        clientId: "existing-client", projectId: "existing-project", total: 100, paid: 20,
        status: "parcialmente pagado", dueDate: "2026-12-30", payments: [],
      }),
    ]);
  });
});

after(async () => { await env?.cleanup(); });

test("roles existentes, lectura granular, identidad verificada y escritura auditada", async () => {
  await assertSucceeds(getDoc(record(owner, "clients", "existing-client")));
  await assertSucceeds(getDoc(record(viewer, "clients", "existing-client")));
  await assertFails(getDoc(record(guest, "clients", "existing-client")));
  await assertFails(getDoc(record(signedOut, "clients", "existing-client")));
  await assertFails(getDoc(record(actor("wrong-provider", ownerEmail, "password").firestore(), "clients", "existing-client")));
  await assertFails(getDoc(record(staff, "clients", "existing-client")));
  await assertSucceeds(getDoc(doc(staff, "adminMembers", memberEmail)));
  await assertFails(setDoc(doc(staff, "adminMembers", memberEmail), { role: "staff", write: ["finance"] }));
  await assertFails(setDoc(record(staff, "tasks", "unaudited"), task));
  await assertFails(commit(viewer, "viewer", [{ ref: record(viewer, "tasks", "viewer-task"), data: task }]));
  const taskRef = record(staff, "tasks", "staff-task");
  await assertSucceeds(commit(staff, "staff", [{ ref: taskRef, data: task }]));
  await assertFails(commit(staff, "staff", [{ ref: taskRef, update: true, data: { status: "Inexistente" } }]));
  await pause(290);
  await assertSucceeds(commit(staff, "staff", [{ ref: taskRef, update: true, data: { status: "Terminada" } }]));
  assert.equal((await getDoc(taskRef)).data().status, "Terminada");
  await assertFails(deleteDoc(taskRef));
  await assertFails(getDocs(collection(staff, wp + "audit")));
  await assertSucceeds(getDocs(query(collection(owner, wp + "audit"), limit(100))));
});

test("abono atómico en cuenta histórica, monto y moneda", async () => {
  const account = record(owner, "receivables", "existing-account");
  const movement = record(owner, "movements", "unused");
  const confirmed = record(owner, "financeMovements", "settlement-1");
  const day = "2026-12-24";
  const update = {
    paid: 50, status: "parcialmente pagado", lastMovementId: confirmed.id,
    payments: [{ id: confirmed.id, amount: 30, date: day, note: "Transferencia" }],
  };
  const cash = {
    kind: "income", label: "Primera cuota", amount: 30, currency: "USD", division: "creative",
    projectId: "existing-project", clientId: "existing-client", date: day, category: "Cobro", method: "Transferencia",
    settlement: "receivables", accountId: account.id,
  };
  await assertFails(setDoc(movement, cash));
  await assertFails(commit(owner, "owner", [{ ref: account, data: update, update: true }]));
  await assertFails(commit(owner, "owner", [{ ref: account, data: update, update: true }, { ref: confirmed, data: { ...cash, amount: 29 } }]));
  await assertSucceeds(commit(owner, "owner", [{ ref: account, data: update, update: true }, { ref: confirmed, data: cash }]));
  assert.equal((await getDoc(account)).data().paid, 50);
  assert.equal((await getDoc(confirmed)).data().amount, 30);
  await assertFails(updateDoc(confirmed, { amount: 99 }));
});

test("cotización, membresía, soporte, avisos, etapas y archivo con referencias", async () => {
  const rows = [
    ["catalog", "membership", { title: "Plan", description: "", type: "Membresía", price: 20, currency: "USD", interval: "Mensual" }],
    ["quotes", "proposal", { clientId: "existing-client", opportunityId: "", catalogId: "membership", title: "Propuesta", scope: "Alcance", division: "creative", total: 100, currency: "USD", validUntil: "2026-12-31", status: "Aceptada" }],
    ["projects", "quote_proposal", { ...seedProject, quoteId: "proposal", status: "Aprobado" }],
    ["subscriptions", "subscription", { clientId: "existing-client", projectId: "existing-project", catalogId: "membership", price: 20, currency: "USD", interval: "Mensual", nextDue: "2026-12-24" }],
    ["milestones", "delivery", { projectId: "existing-project", title: "Primera entrega", date: "2026-12-30", status: "Pendiente" }],
    ["tickets", "ticket", { clientId: "existing-client", projectId: "existing-project", title: "Solicitud", owner: "", description: "Seguimiento", priority: "Alta", status: "Abierta" }],
    ["notices", "notice", { title: "Aviso interno", detail: "Asunto operativo", date: "2026-12-24" }],
    ["documents", "file1", { title: "Contrato", type: "Contrato", clientId: "existing-client", projectId: "existing-project", fileName: "test.pdf", storagePath: "hq-files/owner/file1", date: "2026-12-24" }],
    ["payables", "vendor", { vendor: "Proveedor", label: "Gasto operativo", projectId: "", currency: "USD", division: "creative", total: 40, paid: 0, dueDate: "2026-12-30", status: "pendiente", payments: [] }],
  ];
  for (const [name, id, data] of rows) {
    await pause(290);
    await assertSucceeds(commit(owner, "owner", [{ ref: record(owner, name, id), data }]));
    assert.equal((await getDoc(record(owner, name, id))).exists(), true);
  }
  await pause(290);
  await assertSucceeds(commit(owner, "owner", [
    { ref: record(owner, "notices", "notice"), data: { archived: true }, update: true },
  ]));
  await assertFails(deleteDoc(record(owner, "notices", "notice")));
});

test("Commander exige una segunda identidad humana y roles revocables", async () => {
  const approval = record(owner, "approvals", "approval");
  await pause(290);
  await assertSucceeds(commit(owner, "owner", [{ ref: approval, data: {
    projectId: "existing-project", operation: "review_payment", detail: "Revisar referencia del pago", status: "Pendiente",
    requestedBy: "owner", decidedBy: "", createdAt: serverTimestamp(), decidedAt: null,
  } }]));
  await pause(290);
  await assertFails(commit(owner, "owner", [{ ref: approval, data: {
    status: "Aprobada", decidedBy: "owner", decidedAt: serverTimestamp(),
  }, update: true }]));
  await assertSucceeds(commit(staff, "staff", [{ ref: record(staff, "approvals", "approval"), data: {
    status: "Aprobada", decidedBy: "staff", decidedAt: serverTimestamp(),
  }, update: true }]));
  await assertSucceeds(commit(owner, "owner", [{
    ref: doc(owner, "adminMembers", memberEmail),
    data: { active: false, role: "staff", name: "Colaborador", department: "Operaciones", read: [], write: [] },
  }]));
  await assertFails(getDoc(record(staff, "tasks", "staff-task")));
});

test("Storage limita escrituras y descargas a identidades autorizadas", async () => {
  const ownerFiles = ownerApp.storage(`gs://${pid}.appspot.com`);
  const guestFiles = guestApp.storage(`gs://${pid}.appspot.com`);
  const staffFiles = staffApp.storage(`gs://${pid}.appspot.com`);
  const key = "hq-files/owner/file1";
  await assertFails(uploadBytes(storageRef(guestFiles, key), new Uint8Array([37, 80]), { contentType: "application/pdf" }));
  await assertFails(uploadBytes(storageRef(ownerFiles, "hq-files/owner/file2"), new Uint8Array([60, 62]), { contentType: "text/html" }));
  await assertSucceeds(uploadBytes(storageRef(ownerFiles, key), new Uint8Array([37, 80]), { contentType: "application/pdf" }));
  await assertSucceeds(getBytes(storageRef(ownerFiles, key)));
  await assertFails(getBytes(storageRef(guestFiles, key)));
  await assertFails(getBytes(storageRef(staffFiles, key)));
});

test("API pública valida el formulario y sostiene la cuota entre solicitudes", async () => {
  const app = initializeAdmin({ projectId: pid }, "xarcon-inquiry");
  process.env.XARCON_INQUIRY_RATE_SECRET = "secret-only-for-firebase-emulator-tests";
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/inquiry`;
  const inquiry = { name: "Cliente QA", email: "cliente@example.test", phone: "55555555", need: "Prueba", message: "Envío de prueba en emulador." };
  const request = (body, origin = "https://www.xarcontech.com") => fetch(url, { method: "POST",
    headers: { origin, "content-type": "application/json", "x-vercel-forwarded-for": "192.0.2.1" }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(url)).status, 405);
    assert.equal((await request(inquiry, "https://example.test")).status, 403);
    assert.equal((await request({ ...inquiry, website: "https://example.test" })).status, 400);
    await assertFails(setDoc(doc(signedOut, "crmConversations", "direct"), inquiry));
    const results = await Promise.all(Array.from({ length: 5 }, () => request(inquiry)));
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 201, 201, 201, 429]);
    const inbox = await adminFirestore(app).collection("crmConversations").get();
    assert.equal(inbox.size, 4);
    assert(inbox.docs.every((item) => item.data().channel === "web_form"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await deleteApp(app);
  }
});

test("saldo, fecha recurrente y margen sin mezclar moneda", () => {
  assert.equal(balance({ total: 31.2, paid: 20.1 }), 11.1);
  assert.equal(accountStatus({ total: 50, paid: 20, dueDate: "2026-12-20" }, "2026-12-24"), "vencido");
  assert.throws(() => moneyCents(5.123));
  assert.equal(advanceBillingDate("2027-01-31", "Mensual"), "2027-02-28");
  assert.equal(advanceBillingDate("2028-02-29", "Anual"), "2029-02-28");
  const day = "2026-12-24";
  const book = [
    { kind: "income", amount: 100, currency: "USD", date: day },
    { kind: "expense", amount: 65, currency: "USD", date: day },
    { kind: "income", amount: 3000, currency: "NIO", date: day },
  ];
  assert.deepEqual(report(book, "USD", "2026-12-01", "2026-12-31"), { revenue: 100, cost: 65, profit: 35, margin: 35 });
  assert.equal(report(book, "USD", "2027-01-01").margin, null);
});
