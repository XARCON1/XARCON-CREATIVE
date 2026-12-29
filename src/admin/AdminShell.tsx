import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  BadgeDollarSign,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  Command,
  FileText,
  ReceiptText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Megaphone,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import AdminBackdrop from "./AdminBackdrop";
import { Symbol } from "../components/Logo";
import type { Module } from "./access";
import type { AdminIdentity } from "./firebaseAuth";
import type { ReturnTypeWorkspace } from "./workspaceTypes";

type Props = {
  children: ReactNode;
  identity: AdminIdentity;
  workspace: ReturnTypeWorkspace;
  workspaceStatus: "idle" | "connecting" | "live" | "error";
  workspaceError: string | null;
  onLogout: () => Promise<void>;
};

const navGroups = [
  {
    label: "INTELIGENCIA",
    items: [["/admin/commander", "Commander", Command], ["/admin/approvals", "Aprobaciones", ShieldCheck]],
  },
  {
    label: "OPERACIONES",
    items: [
      ["/admin/dashboard", "Centro", LayoutDashboard],
      ["/admin/conversations", "Conversaciones", MessageSquareText],
      ["/admin/clients", "Clientes", Users],
      ["/admin/projects", "Proyectos", FolderKanban],
      ["/admin/tasks", "Tareas", Activity],
      ["/admin/support", "Soporte", MessageSquareText],
      ["/admin/notices", "Avisos", Activity],
    ],
  },
  {
    label: "NEGOCIO",
    items: [
      ["/admin/finance", "Finanzas", CircleDollarSign],
      ["/admin/facturacion", "Facturación", ReceiptText],
      ["/admin/receivables", "Cobros", BadgeDollarSign],
      ["/admin/payables", "Pagos", WalletCards],
      ["/admin/subscriptions", "Suscripciones", BadgeDollarSign],
      ["/admin/sales", "Pipeline", BriefcaseBusiness],
      ["/admin/quotes", "Cotizaciones", WalletCards],
    ],
  },
  {
    label: "SISTEMA",
    items: [
      ["/admin/calendar", "Calendario", CalendarDays],
      ["/admin/documents", "Documentos", FileText],
      ["/admin/catalog", "Catálogo", Building2],
      ["/admin/audit", "Historial", Activity],
      ["/admin/team", "Equipo", ShieldCheck],
      ["/admin/settings", "Ajustes", Settings],
    ],
  },
] as const;

const navPermission: Record<string, Module> = {
  "/admin/commander": "commander", "/admin/conversations": "crm", "/admin/clients": "crm",
  "/admin/projects": "projects", "/admin/tasks": "tasks", "/admin/support": "support", "/admin/notices": "notifications",
  "/admin/finance": "finance", "/admin/receivables": "finance", "/admin/payables": "finance", "/admin/subscriptions": "finance",
  "/admin/sales": "sales", "/admin/quotes": "sales", "/admin/documents": "documents", "/admin/catalog": "catalog", "/admin/audit": "audit",
};

type SearchItem = {
  id: string;
  title: string;
  meta: string;
  path: string;
};

export default function AdminShell({ children, identity, workspace, workspaceStatus, workspaceError, onLogout }: Props) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const show = (path: string) => {
    if (path === "/admin/facturacion") return workspace.canRead("finance") && workspace.allowsWrite("finance");
    if (path === "/admin/team") return identity.role === "owner";
    if (path === "/admin/approvals") return workspace.canRead("commander") || workspace.canRead("approvals");
    return !navPermission[path] || workspace.canRead(navPermission[path]);
  };
  const groups = navGroups.map((group) => ({ ...group, items: group.items.filter(([to]) => show(to)) })).filter((group) => group.items.length);

  const searchItems = useMemo<SearchItem[]>(
    () => [
      ...(identity.read.includes("commander") ? [{ id: "commander", title: "XARCON Commander", meta: "Centro de inteligencia", path: "/admin/commander" }] : []),
      ...workspace.clients.map((item) => ({
        id: `client-${item.id}`,
        title: item.name,
        meta: `Cliente · ${item.company ?? item.type}`,
        path: `/admin/clients?focus=${item.id}`,
      })),
      ...workspace.projects.map((item) => ({
        id: `project-${item.id}`,
        title: item.name,
        meta: `Proyecto · ${item.status}`,
        path: `/admin/projects?focus=${item.id}`,
      })),
      ...workspace.tasks.map((item) => ({
        id: `task-${item.id}`,
        title: item.title,
        meta: `Tarea · ${item.status}`,
        path: "/admin/tasks",
      })),
      ...workspace.conversations.map((item) => ({
        id: `conversation-${item.id}`,
        title: item.contactName,
        meta: `Conversación · ${item.subject}`,
        path: `/admin/conversations?focus=${item.id}`,
      })),
    ],
    [identity.read, workspace.clients, workspace.projects, workspace.tasks, workspace.conversations],
  );

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return searchItems.slice(0, 8);
    return searchItems
      .filter((item) => `${item.title} ${item.meta}`.toLowerCase().includes(normalized))
      .slice(0, 10);
  }, [query, searchItems]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) window.setTimeout(() => input.current?.focus(), 30);
  }, [paletteOpen]);

  const go = (path: string) => {
    setPaletteOpen(false);
    setMobileOpen(false);
    setQuery("");
    navigate(path);
  };

  return (
    <div className="hq-shell">
      <aside className={`hq-rail ${mobileOpen ? "is-open" : ""}`} aria-label="Navegación XARCON Admin">
        <div className="hq-rail-brand">
          <span className="hq-mark"><Symbol /></span>
          <div>
            <strong>XARCON</strong>
            <span>OPERATIONS SYSTEM</span>
          </div>
          <button className="hq-mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar navegación">
            <X size={18} />
          </button>
        </div>

        <nav className="hq-nav">
          {groups.map((group) => (
            <div className="hq-nav-group" key={group.label}>
              <span className="hq-nav-label">{group.label}</span>
              {group.items.map(([to, label, Icon]) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) => `hq-nav-item ${isActive ? "active" : ""}`}
                >
                  <Icon size={17} strokeWidth={1.7} />
                  <span>{label}</span>
                  {to === "/admin/conversations" && workspace.conversations.reduce((sum, item) => sum + item.unreadCount, 0) > 0 && (
                    <b className="hq-nav-badge">{workspace.conversations.reduce((sum, item) => sum + item.unreadCount, 0)}</b>
                  )}
                  <ChevronRight className="hq-nav-chevron" size={14} />
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="hq-rail-foot">
          <div className="hq-system-status">
            <span className="hq-live-dot" />
            <div><strong>Sistema operativo</strong><small>{workspaceStatus === "live" ? "Firestore · XARCON" : workspaceStatus === "error" ? "Error de datos" : "Sincronizando…"}</small></div>
          </div>
          <button className="hq-logout" onClick={() => void onLogout()}>
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </aside>

      {mobileOpen && <button className="hq-rail-backdrop" aria-label="Cerrar navegación" onClick={() => setMobileOpen(false)} />}

      <section className="hq-stage">
        <AdminBackdrop />
        <header className="hq-topbar">
          <div className="hq-top-left">
            <button className="hq-mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Abrir navegación">
              <Menu size={19} />
            </button>
            <div className="hq-context">
              <span>XARCON HQ</span>
              <b>Centro operativo</b>
            </div>
          </div>
          <div className="hq-top-actions">
            {show("/admin/conversations") && <button className="hq-conversations-top" onClick={() => go("/admin/conversations")}>
              <MessageSquareText size={16} />
              <span>Conversaciones</span>
              {workspace.conversations.reduce((sum, item) => sum + item.unreadCount, 0) > 0 && (
                <b>{workspace.conversations.reduce((sum, item) => sum + item.unreadCount, 0)}</b>
              )}
            </button>}
            <button className="hq-command-trigger" onClick={() => setPaletteOpen(true)}>
              <Search size={16} />
              <span>Buscar o ejecutar</span>
              <kbd>Ctrl K</kbd>
            </button>
            {show("/admin/commander") && <button className="hq-ai-preview" type="button" title="Abrir XARCON Commander" onClick={() => go("/admin/commander")}>
              <Sparkles size={16} /> <span>Commander</span>
            </button>}
            <div className="hq-owner-chip" aria-label={`Sesión ${identity.role} · ${identity.email}`}>
              <span>{identity.displayName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
              <div><strong>{identity.displayName}</strong><small>{identity.role === "owner" ? "Propietario" : identity.role === "viewer" ? "Consulta" : "Colaborador"}</small></div>
            </div>
          </div>
        </header>

        <div className="hq-demo-strip">
          <span>{workspaceStatus === "live" ? "FIRESTORE LIVE" : workspaceStatus === "error" ? "SINCRONIZACIÓN INTERRUMPIDA" : "CONECTANDO"}</span>
          {workspaceStatus === "error"
            ? workspaceError || "No fue posible sincronizar los datos."
            : identity.role === "viewer" ? "Acceso de consulta · solo lectura." : "Workspace empresarial XARCON · cambios sincronizados en tiempo real."}
        </div>

        <main className="hq-main" id="hq-main">
          {children}
        </main>

        <nav className="hq-mobile-dock" aria-label="Accesos principales móvil">
          {navGroups[1].items.filter(([to]) => show(to)).slice(0, 4).map(([to, label, Icon]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "active" : "")}>
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
          <button onClick={() => setPaletteOpen(true)}>
            <Command size={18} />
            <span>Comando</span>
          </button>
        </nav>
      </section>

      {paletteOpen && (
        <div className="hq-palette-layer" role="presentation" onMouseDown={() => setPaletteOpen(false)}>
          <section
            className="hq-palette"
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="hq-palette-input">
              <Search size={18} />
              <input
                ref={input}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Clientes, proyectos, tareas, cotizaciones…"
              />
              <kbd>ESC</kbd>
            </div>
            <div className="hq-palette-quick">
              <button onClick={() => go("/admin/commander")}><Command size={15} /> Abrir Commander</button>
              <button disabled={!workspace.allowsWrite("tasks")} onClick={() => go("/admin/tasks?new=1")}><Activity size={15} /> Crear tarea</button>
              <button disabled={!workspace.allowsWrite("finance")} onClick={() => go("/admin/finance?new=income")}><CircleDollarSign size={15} /> Registrar ingreso</button>
              <button disabled={!workspace.allowsWrite("crm")} onClick={() => go("/admin/clients?new=1")}><Users size={15} /> Crear cliente</button>
            </div>
            <div className="hq-palette-results">
              <span className="hq-palette-heading">RESULTADOS</span>
              {results.length ? results.map((item) => (
                <button key={item.id} onClick={() => go(item.path)}>
                  <span><strong>{item.title}</strong><small>{item.meta}</small></span>
                  <ChevronRight size={15} />
                </button>
              )) : <p>No hay coincidencias.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
