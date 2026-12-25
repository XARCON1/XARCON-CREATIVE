import type { Currency, FinanceMovement, Project, Receivable } from "./data";

export const marginGoal = 40;

export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Managua" }).format(new Date());
}

export function moneyCents(amount: number) {
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents < 0 || cents > 100_000_000_000 || Math.abs(cents / 100 - amount) > 1e-8) {
    throw new Error("Ingresa un monto válido con hasta dos decimales.");
  }
  return cents;
}

export function balance(account: Pick<Receivable, "total" | "paid">) {
  return Math.max(0, moneyCents(account.total) - moneyCents(account.paid)) / 100;
}

export function accountStatus(account: Pick<Receivable, "total" | "paid" | "dueDate">, date = today()): Receivable["status"] {
  if (!balance(account)) return "al día";
  if (account.dueDate < date) return "vencido";
  return account.paid > 0 ? "parcialmente pagado" : "pendiente";
}

export function report(movements: FinanceMovement[], currency: Currency, from = "", until = "") {
  let revenue = 0;
  let cost = 0;
  for (const item of movements) {
    if (item.currency !== currency || (from && item.date < from) || (until && item.date > until)) continue;
    const cents = moneyCents(item.amount);
    if (item.kind === "income") revenue += cents;
    else cost += cents;
  }
  return { revenue: revenue / 100, cost: cost / 100, profit: (revenue - cost) / 100, margin: revenue ? (revenue - cost) * 100 / revenue : null };
}

export function projectReport(project: Project, movements: FinanceMovement[]) {
  const currency = project.currency ?? "USD";
  return { currency, ...report(movements.filter((item) => item.projectId === project.id), currency) };
}

export function advanceBillingDate(date: string, interval: "Mensual" | "Anual") {
  const [year, month, day] = date.split("-").map(Number);
  const shift = interval === "Anual" ? 12 : 1;
  const end = new Date(Date.UTC(year, month - 1 + shift + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + shift, Math.min(day, end))).toISOString().slice(0, 10);
}
