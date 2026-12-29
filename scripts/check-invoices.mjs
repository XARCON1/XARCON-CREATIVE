import test from "node:test";
import assert from "node:assert/strict";
import { blank, calculate, spelled } from "../src/admin/billing/invoice.ts";

const payment = {
  ...blank("Emisor"),
  number: "XT-2026-002",
  client: "Cliente",
  title: "Servicio",
  previous: "600",
  total: "2480",
  payment: "200",
};
test("Los abonos previos se descuentan una sola vez", () => {
  const { paid, balance, error } = calculate(payment);
  assert.equal(error, "");
  assert.equal(paid, 80000);
  assert.equal(balance, 168000);
  assert.equal(calculate({ ...payment, payment: "1880,00" }).balance, 0);
  for (const amount of ["0", "-1", "1.001", "1880.01", "1e2"])
    assert.ok(calculate({ ...payment, payment: amount }).error);
});
test("La transferencia requiere banco y referencia", () => {
  const d = { ...payment, method: "Transferencia" };
  assert.ok(calculate(d).error);
  assert.equal(calculate({ ...d, bank: "Banco", reference: "0123" }).error, "");
});
test("Importes en letras con centavos", () => {
  assert.equal(spelled(20000), "doscientos dólares estadounidenses");
  assert.equal(
    spelled(2101),
    "veintiún dólares estadounidenses con un centavo",
  );
  assert.equal(spelled(100000000), "un millón de dólares estadounidenses");
});
