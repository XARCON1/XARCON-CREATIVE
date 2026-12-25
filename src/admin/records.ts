import type { Timestamp } from "firebase/firestore";
import type { Currency, Division, Receivable } from "./data";

type RecordBase = {
  id: string;
  archived?: boolean;
};

export type Quote = RecordBase & {
  clientId: string;
  opportunityId: string;
  catalogId: string;
  title: string;
  scope: string;
  division: Division;
  total: number;
  currency: Currency;
  validUntil: string;
  status: "Borrador" | "Enviada" | "Aceptada" | "Rechazada";
};

export type BusinessDocument = RecordBase & {
  title: string;
  type: "Contrato" | "Factura" | "Recibo" | "Propuesta" | "Entregable" | "Otro";
  clientId: string;
  projectId: string;
  fileName: string;
  storagePath: string;
  date: string;
};

export type CatalogItem = RecordBase & {
  title: string;
  description: string;
  type: "Producto" | "Servicio" | "Membresía";
  price: number;
  currency: Currency;
  interval: "Único" | "Mensual" | "Anual";
};

export type Subscription = RecordBase & {
  clientId: string;
  catalogId: string;
  projectId: string;
  price: number;
  currency: Currency;
  interval: "Mensual" | "Anual";
  nextDue: string;
};

export type Payable = Omit<Receivable, "clientId" | "subscriptionId"> & {
  vendor: string;
  label: string;
  currency: Currency;
  division: Division;
};

export type Milestone = RecordBase & {
  projectId: string;
  title: string;
  date: string;
  status: "Pendiente" | "En curso" | "Entregada";
};

export type Ticket = RecordBase & {
  title: string;
  clientId: string;
  projectId: string;
  owner: string;
  description: string;
  priority: "Normal" | "Alta" | "Urgente";
  status: "Abierta" | "En curso" | "Resuelta";
};

export type Notice = RecordBase & {
  title: string;
  detail: string;
  date: string;
};

export const commanderOperations = {
  review_delivery: "Revisar entrega",
  review_quote: "Revisar propuesta comercial",
  review_payment: "Revisar pago",
} as const;

export type Approval = {
  id: string;
  projectId: string;
  operation: keyof typeof commanderOperations;
  detail: string;
  status: "Pendiente" | "Aprobada" | "Rechazada";
  requestedBy: string;
  decidedBy: string;
  createdAt: Timestamp;
  decidedAt: Timestamp | null;
};

export type AuditEntry = {
  id: string;
  target: string;
  recordId: string;
  action: string;
  uid: string;
  at: Timestamp;
};
