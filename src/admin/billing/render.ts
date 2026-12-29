import { jsPDF } from "jspdf";
import { calculate, format, spelled, type Invoice } from "./invoice";
import logo from "./assets/xarcon.png";
import heading from "./assets/heading.ttf";
import body from "./assets/body.ttf";
import bold from "./assets/bold.ttf";
import mono from "./assets/mono.ttf";
import amount from "./assets/amount.ttf";

const files = { heading, body, bold, mono, amount };
type Font = keyof typeof files;
async function loadAssets() {
  const image = new Image();
  image.src = logo;
  const fonts = await Promise.all(
    Object.entries(files).map(async ([key, url]) => {
      const res = await fetch(url);
      if (!res.ok) throw Error("Fuente no disponible");
      const bytes = new Uint8Array(await res.arrayBuffer());
      document.fonts.add(await new FontFace("xt" + key, bytes).load());
      let raw = "";
      for (let i = 0; i < bytes.length; i += 8192)
        raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return { key, data: btoa(raw) };
    }),
  );
  await image.decode();
  return { image, fonts };
}
let assets: ReturnType<typeof loadAssets> | undefined;
export const ready = () => (assets ??= loadAssets());

// Letter landscape, in points. One layout drives both the canvas and the selectable PDF.
export function render(
  canvas: HTMLCanvasElement,
  assets: Awaited<ReturnType<typeof ready>>,
  d: Invoice,
  download = false,
) {
  const { total, previous, payment, paid, balance, transfer, error } =
    calculate(d);
  if (download && error) throw Error(error);
  const ctx = canvas.getContext("2d")!;
  const pdf = download
    ? new jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: "letter",
        compress: true,
        putOnlyUsedFonts: true,
      })
    : null;
  if (pdf) {
    pdf.setProperties({
      title: "Factura comercial " + d.number,
      author: "XARCON TECH",
    });
    for (const { key, data } of assets.fonts) {
      pdf.addFileToVFS(key + ".ttf", data);
      pdf.addFont(key + ".ttf", key, "normal");
    }
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const navy = "#071727",
    green = "#41794d",
    gray = "#486070",
    white = "#ffffff";
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    pdf?.setFillColor(color).rect(x, y, w, h, "F");
  }
  let warning = "";
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    font: Font = "body",
    color = navy,
    width = 720,
    right = false,
  ) {
    const s = value.trim().normalize("NFC").replace(/\s+/g, " ");
    if (!s) return;
    if (/[^\x20-\x7e\u00a0-\u017f–—‘’“”…€−]/u.test(s))
      warning = "Usá texto sin emojis ni símbolos especiales.";
    ctx.font = size + "px xt" + font;
    ctx.fontKerning = "none";
    const fit = Math.min(1, width / Math.max(ctx.measureText(s).width, 1));
    if (fit < 0.68)
      warning =
        "Acortá el texto que excede el espacio de la factura: " +
        s.slice(0, 30) +
        "…";
    ctx.font = size * fit + "px xt" + font;
    ctx.textAlign = right ? "right" : "left";
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
    pdf
      ?.setFont(font, "normal")
      .setFontSize(size * fit)
      .setTextColor(color)
      .text(s, x, y, { align: right ? "right" : "left" });
  }
  const usd = (n: number) => (Number.isFinite(n) ? "USD " + format(n) : "—");
  rect(0, 0, 792, 612, white);
  ctx.drawImage(assets.image, 43.45, 42.85, 192, 50.15);
  pdf?.addImage(assets.image, "PNG", 43.45, 42.85, 192, 50.15);
  text("FACTURA COMERCIAL", 750.5, 74.8, 30, "heading", navy, 410, true);
  text("N.º " + d.number, 750.5, 97, 13, "amount", green, 400, true);
  rect(36, 105, 720, 1.85, navy);
  const date = d.date
    ? new Date(d.date + "T12:00:00").toLocaleDateString("es-NI", {
        dateStyle: "long",
      })
    : "—";
  function column(
    x: number,
    w: number,
    key: string,
    name: string,
    note: string,
  ) {
    text(key, x, 139.9, 12, "heading", green, w);
    text(name, x, 159.1, 13, "bold", navy, w);
    text(note, x, 174, 10.5, "body", gray, w);
  }
  column(41.5, 218, "EMISOR", "XARCON TECH", "Matagalpa, Nicaragua");
  column(
    273.5,
    243,
    "CLIENTE",
    d.client || "Nombre del cliente",
    d.contact ? "Atención a " + d.contact : "",
  );
  column(
    529.5,
    221,
    "FECHA DE FACTURA Y PAGO",
    date,
    "Dólares estadounidenses (USD)",
  );
  rect(36, 196.9, 720, 28, navy);
  text("N.º", 46.5, 215.2, 11, "heading", white);
  text("DESCRIPCIÓN DEL SERVICIO", 96.4, 215.2, 11, "heading", white);
  text("IMPORTE  (USD)", 745.5, 215.2, 11, "heading", white, 135, true);
  text("01", 41.5, 259.2, 11, "mono", gray);
  text(d.title || "Servicio", 96.4, 251.5, 13, "bold", navy, 509);
  text(d.description, 96.4, 269.4, 10.5, "body", gray, 509);
  text(
    payment ? format(payment) : "—",
    750.5,
    260.5,
    14,
    "amount",
    navy,
    138,
    true,
  );
  rect(36, 284.9, 720, 1.1, navy);
  text(
    transfer ? "DATOS DE LA TRANSFERENCIA" : "DETALLE DEL PAGO",
    41.5,
    325.6,
    14,
    "heading",
    green,
  );
  text("RESUMEN DEL PROYECTO", 472.5, 325.6, 14, "heading", green);
  const rule = (x: number, y: number, w: number) =>
    rect(x, y, w, 0.75, "#c9d2d1");
  rule(36, 333.5, 393);
  rule(467, 333.5, 289);
  rule(467, 387.6, 289);
  rule(467, 414.6, 289);
  const details = transfer
    ? [
        ["Banco", d.bank],
        ["Referencia", d.reference],
        ["Ordenante", d.payer || "—"],
        ["Beneficiario", d.receiver],
        ["Cuenta de destino", d.account || "—"],
      ]
    : [
        ["Forma de pago", d.method],
        ["Recibido por", d.receiver],
        [
          d.previousId && previous ? "Abono anterior" : "Abonos previos",
          usd(previous) +
            (previous && d.previousId ? "  ·  Factura " + d.previousId : ""),
        ],
        ["Abono actual", usd(payment) + "  ·  Factura " + d.number],
        ["Total abonado", usd(paid)],
      ];
  details.forEach(([k, v], i) => {
    const y = [352.2, 378.9, 406.2, 433.2, 462.5][i];
    text(k, 41.5, y, 10.5, "body", gray, 101);
    text(
      v,
      147.4,
      y,
      11,
      i === 0
        ? "bold"
        : (transfer ? i === 1 || i === 4 : i >= 2)
          ? "mono"
          : "body",
      navy,
      276,
    );
  });
  ["Precio del sistema", "Total abonado", "Saldo pendiente"].forEach(
    (label, i) => {
      const y = [352.2, 378.9, 406.2][i];
      text(label, 472.5, y, 11, i === 2 ? "bold" : "body");
      text(
        [usd(total), "− " + usd(paid), usd(balance)][i],
        750.5,
        y + 0.3,
        11.5,
        i === 2 ? "amount" : "mono",
        navy,
        152,
        true,
      );
    },
  );
  text("RECIBIDO EN ESTE PAGO", 750.5, 433.6, 12, "heading", green, 280, true);
  text(usd(payment), 750.5, 467.9, 24, "amount", green, 280, true);
  const letters =
    "Importe en letras: " + (payment ? spelled(payment) + "." : "—");
  ctx.font = "10.5px xtbody";
  const lines = [""];
  for (const word of letters.split(" ")) {
    const line = lines.at(-1)!;
    if (ctx.measureText(line + " " + word).width > 475) lines.push(word);
    else lines[lines.length - 1] = (line + " " + word).trim();
  }
  lines.forEach((s, i) =>
    text(s, 41.5, 512.5 - 12 * (lines.length - 1 - i), 10.5, "body", gray, 475),
  );
  text(
    transfer ? "PAGO RECIBIDO POR TRANSFERENCIA" : "PAGO RECIBIDO EN EFECTIVO",
    750.5,
    512.8,
    11,
    "heading",
    green,
    212,
    true,
  );
  rect(36, 519, 720, 1.25, navy);
  text(
    "Documento comercial sin validez fiscal ante la DGI.",
    41.5,
    542,
    10,
    "bold",
    gray,
  );
  text("xarcontech.com", 750.5, 542.4, 11, "bold", navy, 165, true);
  if (!warning) pdf?.save("XARCON_Factura_" + d.number + ".pdf");
  return warning;
}
