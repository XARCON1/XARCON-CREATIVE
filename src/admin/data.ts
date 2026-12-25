export type Division = "creative" | "realty" | "construction";
export type Priority = "low" | "medium" | "high" | "critical";

export type CrmChannel = "web_form" | "whatsapp" | "email" | "internal";
export type CrmConversationStatus = "new" | "open" | "pending" | "resolved" | "archived";

export interface CrmConversation {
  id: string;
  source: "website" | "whatsapp" | "manual";
  channel: CrmChannel;
  status: CrmConversationStatus;
  contactName: string;
  email: string;
  phone?: string;
  company?: string;
  clientId?: string;
  subject: string;
  initialMessage: string;
  preview: string;
  budget?: string;
  assignedTo: string;
  unreadCount: number;
  automationEligible: boolean;
  externalConversationId?: string;
  externalContactId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmMessage {
  id: string;
  conversationId: string;
  direction: "inbound" | "outbound" | "internal";
  channel: CrmChannel;
  body: string;
  authorName: string;
  deliveryStatus: "received" | "draft" | "sent" | "failed" | "internal";
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  company?: string;
  phone: string;
  whatsapp?: string;
  email: string;
  location: string;
  division: Division;
  type: "Empresa" | "Particular" | "Aliado";
  joinedAt: string;
  status: "Activo" | "Prospecto" | "Pausado";
  billed: number;
  pending: number;
  nextAction: string;
  notes: string;
}

export interface Project {
  id: string;
  name: string;
  clientId: string;
  division: Division;
  description: string;
  owner: string;
  collaborators: string[];
  contracted: number;
  currency?: Currency;
  budget?: number;
  quoteId?: string;
  advance: number;
  pending: number;
  startedAt: string;
  targetAt: string;
  progress: number;
  priority: Priority;
  status:
    | "Prospecto"
    | "Propuesta"
    | "Aprobado"
    | "Activo"
    | "En pausa"
    | "En revisión"
    | "Terminado"
    | "Entregado"
    | "Cancelado";
  technologies: string[];
  githubUrl?: string;
  productionUrl?: string;
}

export type Currency = "USD" | "NIO";
export type Payment = { id: string; date: string; amount: number; note?: string };

export interface FinanceMovement {
  id: string;
  kind: "income" | "expense";
  label: string;
  amount: number;
  currency: Currency;
  settlement?: "receivables" | "payables";
  accountId?: string;
  division: Division;
  projectId?: string;
  clientId?: string;
  method: string;
  date: string;
  category: string;
}

export interface Receivable {
  id: string;
  clientId: string;
  projectId: string;
  currency?: Currency;
  label?: string;
  subscriptionId?: string;
  lastMovementId?: string;
  total: number;
  paid: number;
  dueDate: string;
  status: "al día" | "pendiente" | "vencido" | "parcialmente pagado";
  payments: Payment[];
}

export interface Task {
  id: string;
  title: string;
  projectId?: string;
  division: Division;
  owner: string;
  priority: Priority;
  status: "Pendiente" | "En curso" | "Bloqueada" | "En revisión" | "Terminada";
  deadline: string;
  description: string;
}

export interface Opportunity {
  id: string;
  clientId?: string;
  clientName: string;
  service: string;
  division: Division;
  value: number;
  owner: string;
  source: string;
  nextAction: string;
  date: string;
  stage: "Lead" | "Contactado" | "Reunión" | "Propuesta" | "Negociación" | "Ganado" | "Perdido";
}

export const divisionMeta: Record<Division, { label: string; short: string }> = {
  creative: { label: "XARCON TECH", short: "Tech" },
  realty: { label: "XARCON Realty", short: "Realty" },
  construction: { label: "XARCON Construcciones", short: "Construcciones" },
};

export const formatMoney = (value: number, currency = "USD") =>
  new Intl.NumberFormat("es-NI", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);

export const daysFrom = (date: string) => {
  const diff = Date.now() - new Date(date + "T12:00:00").getTime();
  return Math.max(0, Math.floor(diff / 86400000));
};
