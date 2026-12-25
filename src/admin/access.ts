export const modules = {
  crm: "Clientes y conversaciones",
  sales: "Pipeline y cotizaciones",
  projects: "Proyectos y entregas",
  tasks: "Tareas",
  finance: "Finanzas y cobros",
  documents: "Documentos",
  catalog: "Catálogo",
  support: "Soporte",
  notifications: "Avisos internos",
  commander: "Commander",
  approvals: "Aprobaciones de Commander",
  audit: "Historial",
} as const;

export type Module = keyof typeof modules;
export type Membership = {
  id: string;
  role: "viewer" | "staff";
  name?: string;
  department?: string;
  active?: boolean;
  read?: Module[];
  write?: Module[];
};

const legacyReads: Module[] = ["crm", "sales", "projects", "tasks", "finance", "commander"];

export function membershipAccess(member: Membership) {
  const read = member.read ?? (member.role === "viewer" ? legacyReads : []);
  const write = member.role === "staff" ? (member.write ?? []) : [];
  return { read: [...new Set([...read, ...write])], write };
}
