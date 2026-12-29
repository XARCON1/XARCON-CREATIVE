import { moneyCents, today } from "../finance.ts";

export function blank(receiver: string) {
  const date = today();
  return {
    number: "XT-" + date.slice(0, 4) + "-",
    date,
    client: "",
    contact: "",
    title: "",
    description: "",
    total: "",
    previous: "",
    previousId: "",
    payment: "",
    method: "Efectivo",
    receiver,
    bank: "",
    reference: "",
    payer: "",
    account: "",
  };
}
export type Invoice = ReturnType<typeof blank>;

const small =
  "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(
    " ",
  );
function words(n: number): string {
  if (n < 30) return small[n];
  const rest = (m: number, join = " ") => (n % m ? join + words(n % m) : "");
  if (n < 100)
    return (
      [
        "",
        "",
        "",
        "treinta",
        "cuarenta",
        "cincuenta",
        "sesenta",
        "setenta",
        "ochenta",
        "noventa",
      ][Math.floor(n / 10)] + rest(10, " y ")
    );
  if (n === 100) return "cien";
  if (n < 1000)
    return (
      [
        "",
        "ciento",
        "doscientos",
        "trescientos",
        "cuatrocientos",
        "quinientos",
        "seiscientos",
        "setecientos",
        "ochocientos",
        "novecientos",
      ][Math.floor(n / 100)] + rest(100)
    );
  if (n < 1e6)
    return (
      (n < 2000 ? "mil" : masculine(Math.floor(n / 1000)) + " mil") + rest(1000)
    );
  return (
    (n < 2e6 ? "un millón" : masculine(Math.floor(n / 1e6)) + " millones") +
    rest(1e6)
  );
}
function masculine(n: number): string {
  return words(n)
    .replace(/veintiuno$/, "veintiún")
    .replace(/uno$/, "un");
}
export function spelled(cents: number) {
  const n = Math.floor(cents / 100),
    fraction = cents % 100;
  return (
    masculine(n) +
    (n > 0 && n % 1e6 === 0 ? " de" : "") +
    (n === 1 ? " dólar estadounidense" : " dólares estadounidenses") +
    (fraction
      ? " con " +
        masculine(fraction) +
        (fraction === 1 ? " centavo" : " centavos")
      : "")
  );
}
export const format = (n: number) =>
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export function calculate(d: Invoice) {
  const cents = (s: string) =>
    /^\d{1,9}([.,]\d{1,2})?$/.test(s)
      ? moneyCents(Number(s.replace(",", ".")))
      : NaN;
  const total = cents(d.total),
    payment = cents(d.payment),
    previous = cents(d.previous || "0");
  const paid = previous + payment,
    balance = total - paid;
  const transfer = d.method === "Transferencia";
  let error = "";
  if (!/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/.test(d.number))
    error = "Completá el número de factura.";
  else if (!d.date || !d.client.trim() || !d.title.trim() || !d.receiver.trim())
    error =
      "Completá la fecha, el cliente, el servicio y quién recibió el pago.";
  else if (transfer && (!d.bank.trim() || !d.reference.trim()))
    error = "Indicá el banco y la referencia de la transferencia.";
  else if (!(total > 0 && payment > 0 && previous >= 0))
    error =
      "Revisá los importes. Usá hasta dos decimales y omití los separadores de miles.";
  else if (balance < 0) error = "Los abonos superan el precio del proyecto.";
  else if (previous && d.previousId.trim() === d.number)
    error = "El número anterior debe ser distinto al actual.";
  return { total, payment, previous, paid, balance, transfer, error };
}
