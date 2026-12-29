import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ArrowRight, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Symbol } from "../components/Logo";
import "./admin.css";
import AdminShell from "./AdminShell";
import DashboardView from "./DashboardView";
import ConversationsView from "./ConversationsView";
import { ClientsView, ProjectsView, TasksView } from "./OperationsViews";
import { CalendarView, SalesView, SettingsView } from "./BusinessViews";
import { AccountsView, FinanceView, SubscriptionsView } from "./FinancialViews";
import { ApprovalsView, AuditView, CatalogView, DocumentsView, NoticesView, QuotesView, SupportView, TeamView } from "./EnterpriseViews";
import type { Module } from "./access";
import type { ReturnTypeWorkspace } from "./workspaceTypes";
import {
  observeAdminAuth,
  signInAdminWithGoogle,
  signOutAdmin,
  type AdminIdentity,
} from "./firebaseAuth";
import { useWorkspace } from "./useWorkspace";
import AdminBackdrop from "./AdminBackdrop";

const Billing = lazy(() => import("./billing/Billing"));
const Commander = lazy(() => import("./commander/CommanderRoutes"));

type AuthState = "checking" | "authenticated" | "unauthenticated" | "unconfigured" | "signing-in";

export default function AdminApp() {
  const { pathname } = useLocation();
  const [auth, setAuth] = useState<AuthState>("checking");
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [error, setError] = useState("");
  const workspace = useWorkspace(auth === "authenticated" ? identity : null);

  useEffect(() => {
    let active = true;
    let unsubscribe: () => void = () => undefined;

    void observeAdminAuth((snapshot) => {
      if (!active) return;

      if (snapshot.status === "unconfigured") {
        setIdentity(null);
        setAuth("unconfigured");
        return;
      }

      if (snapshot.status === "authorized") {
        setError("");
        setIdentity(snapshot.user);
        setAuth("authenticated");
        return;
      }

      if (snapshot.status === "forbidden") {
        setIdentity(null);
        setError("Esta cuenta de Google no está autorizada para XARCON HQ.");
        setAuth("unauthenticated");
        return;
      }

      setIdentity(null);
      setAuth("unauthenticated");
    })
      .then((cleanup) => {
        if (!active) {
          cleanup();
          return;
        }
        unsubscribe = cleanup;
      })
      .catch(() => {
        if (!active) return;
        setIdentity(null);
        setAuth("unconfigured");
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const login = async () => {
    setError("");
    setAuth("signing-in");

    try {
      await signInAdminWithGoogle();
    } catch (loginError) {
      const code =
        typeof loginError === "object" && loginError && "code" in loginError
          ? String((loginError as { code?: unknown }).code)
          : "";

      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setError("Inicio de sesión cancelado.");
      } else if (loginError instanceof Error && loginError.message === "access-forbidden") {
        setError("Esta cuenta de Google no está autorizada para XARCON HQ.");
      } else if (loginError instanceof Error && loginError.message === "firebase-unconfigured") {
        setAuth("unconfigured");
        return;
      } else {
        setError("No fue posible completar el acceso con Google.");
      }

      setAuth("unauthenticated");
    }
  };

  const logout = async () => {
    await signOutAdmin();
    setIdentity(null);
    setAuth("unauthenticated");
  };

  if (auth === "checking") {
    return (
      <div className="hq-auth-screen">
        <AdminBackdrop />
        <div className="hq-auth-loading">
          <span className="hq-mark"><Symbol /></span>
          <LoaderCircle className="spin" size={22} />
          <p>Validando identidad de Google…</p>
        </div>
      </div>
    );
  }

  if (auth !== "authenticated" || !identity) {
    return (
      <div className="hq-auth-screen">
        <AdminBackdrop />
        <section className="hq-login-panel">
          <div className="hq-login-brand">
            <span className="hq-mark"><Symbol /></span>
            <div><strong>XARCON</strong><span>OPERATIONS SYSTEM</span></div>
          </div>

          <div className="hq-login-copy">
            <span className="hq-kicker">PRIVATE BUSINESS CONTROL</span>
            <h1>Acceso privado<br />mediante Google.</h1>
            <p>La identidad se valida con Firebase Authentication antes de habilitar el centro operativo.</p>
          </div>

          {auth === "unconfigured" ? (
            <div className="hq-auth-warning">
              <ShieldCheck size={20} />
              <div>
                <strong>Firebase todavía no está conectado</strong>
                <p>
                  El flujo de Google ya está implementado, pero el deployment necesita las variables
                  públicas de configuración del proyecto Firebase para activar Authentication.
                </p>
              </div>
            </div>
          ) : (
            <div className="hq-login-form">
              <button
                type="button"
                onClick={() => void login()}
                disabled={auth === "signing-in"}
              >
                <span>{auth === "signing-in" ? "Validando cuenta…" : "Continuar con Google"}</span>
                {auth === "signing-in" ? <LoaderCircle className="spin" size={17} /> : <ArrowRight size={17} />}
              </button>
              {error && <p className="hq-login-error">{error}</p>}
            </div>
          )}

          <div className="hq-login-foot">
            <LockKeyhole size={14} />
            <span>Solo las identidades Google autorizadas pueden abrir XARCON HQ.</span>
          </div>
        </section>
      </div>
    );
  }

  const restricted = <p className="hq-empty-state" role="status">Tu cuenta no tiene acceso a este módulo.</p>;
  const route = (permission: Module, view: (scope: ReturnTypeWorkspace) => ReactNode) =>
    workspace.canRead(permission) ? view({ ...workspace, canWrite: workspace.allowsWrite(permission) }) : restricted;
  const approvals = workspace.canRead("commander") || workspace.canRead("approvals");

  if ((pathname === "/admin/commander" || pathname === "/admin/commander/entorno") && workspace.canRead("commander")) {
    return <Suspense fallback={<div className="hq-auth-screen"><LoaderCircle className="spin" size={26} /></div>}>
      <Commander workspace={{ ...workspace, canWrite: false }} />
    </Suspense>;
  }

  return (
    <AdminShell identity={identity} workspace={workspace} workspaceStatus={workspace.connection} workspaceError={workspace.error} onLogout={logout}>
      <Routes>
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/admin/dashboard" element={<DashboardView workspace={workspace} />} />
        <Route path="/admin/conversations" element={route("crm", (scope) => <ConversationsView workspace={scope} ownerName={identity.displayName} />)} />
        <Route path="/admin/clients/:id?" element={route("crm", (scope) => <ClientsView workspace={scope} />)} />
        <Route path="/admin/projects/:id?" element={route("projects", (scope) => <ProjectsView workspace={scope} />)} />
        <Route path="/admin/finance" element={route("finance", (scope) => <FinanceView workspace={scope} />)} />
        <Route path="/admin/facturacion" element={route("finance", (scope) => scope.canWrite ? <Suspense fallback={<p>Cargando facturación…</p>}><Billing workspace={scope} /></Suspense> : restricted)} />
        <Route path="/admin/receivables" element={route("finance", (scope) => <AccountsView workspace={scope} kind="receivables" />)} />
        <Route path="/admin/payables" element={route("finance", (scope) => <AccountsView workspace={scope} kind="payables" />)} />
        <Route path="/admin/subscriptions" element={route("finance", (scope) => <SubscriptionsView workspace={scope} />)} />
        <Route path="/admin/sales" element={route("sales", (scope) => <SalesView workspace={scope} />)} />
        <Route path="/admin/quotes" element={route("sales", (scope) => <QuotesView workspace={scope} />)} />
        <Route path="/admin/tasks" element={route("tasks", (scope) => <TasksView workspace={scope} />)} />
        <Route path="/admin/calendar" element={<CalendarView workspace={workspace} />} />
        <Route path="/admin/documents" element={route("documents", (scope) => <DocumentsView workspace={scope} />)} />
        <Route path="/admin/catalog" element={route("catalog", (scope) => <CatalogView workspace={scope} />)} />
        <Route path="/admin/support" element={route("support", (scope) => <SupportView workspace={scope} />)} />
        <Route path="/admin/notices" element={route("notifications", (scope) => <NoticesView workspace={scope} />)} />
        <Route path="/admin/audit" element={route("audit", (scope) => <AuditView workspace={scope} />)} />
        <Route path="/admin/approvals" element={approvals ? <ApprovalsView workspace={workspace} /> : restricted} />
        <Route path="/admin/commander/*" element={restricted} />
        <Route path="/admin/team" element={identity.role === "owner" ? <TeamView workspace={workspace} /> : restricted} />
        <Route path="/admin/settings" element={<SettingsView workspace={workspace} />} />
        <Route path="/admin/marketing" element={<Navigate to="/admin/catalog" replace />} />
        <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
      </Routes>
    </AdminShell>
  );
}
