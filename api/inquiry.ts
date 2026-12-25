import { createHmac } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isIP } from "node:net";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const maxBodyBytes = 12_000;
const windowMs = 10 * 60 * 1000;
const acceptedOrigins = new Set(["https://xarcontech.com", "https://www.xarcontech.com"]);

class RequestError extends Error {
  readonly status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
}

function firestore() {
  const existing = getApps().find((item) => item.name === "xarcon-inquiry");
  if (existing) return getFirestore(existing);
  const json = process.env.XARCON_FIREBASE_SERVICE_ACCOUNT;
  if (!json) throw new RequestError(503, "inquiry-unavailable");
  const account = JSON.parse(json);
  if (account.project_id !== "xarcon") throw new RequestError(503, "inquiry-unavailable");
  return getFirestore(initializeApp({ credential: cert(account), projectId: "xarcon" }, "xarcon-inquiry"));
}

type Request = IncomingMessage & { body?: unknown };

async function parseBody(req: Request): Promise<Record<string, unknown>> {
  if (Number(req.headers["content-length"]) > maxBodyBytes) throw new RequestError(413, "body-too-large");
  let body: unknown = req.body;
  if (body === undefined) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += part.length;
      if (size > maxBodyBytes) throw new RequestError(413, "body-too-large");
      chunks.push(part);
    }
    body = Buffer.concat(chunks).toString("utf8");
  }
  if (typeof body === "string") {
    try { body = JSON.parse(body); }
    catch { throw new RequestError(400, "invalid-body"); }
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || Buffer.byteLength(JSON.stringify(body)) > maxBodyBytes) {
    throw new RequestError(400, "invalid-body");
  }
  return body as Record<string, unknown>;
}

function validate(body: Record<string, unknown>) {
  const read = (key: string, min: number, max: number) => {
    const field = body[key] ?? "";
    if (typeof field !== "string") throw new RequestError(400, "invalid-input");
    const cleaned = field.trim();
    if (cleaned.length < min || cleaned.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(cleaned)) {
      throw new RequestError(400, "invalid-input");
    }
    return cleaned;
  };
  const email = read("email", 5, 200).toLowerCase();
  const phone = read("phone", 7, 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || phone.replace(/\D/g, "").length < 7 || read("website", 0, 0)) {
    throw new RequestError(400, "invalid-input");
  }
  const message = read("message", 10, 4000);
  const now = new Date().toISOString();
  return {
    contactName: read("name", 2, 100), email, phone, company: read("company", 0, 150),
    subject: read("need", 2, 120), initialMessage: message, preview: message.slice(0, 180), budget: read("budget", 0, 100),
    source: "website", channel: "web_form", status: "new", clientId: "", assignedTo: "",
    unreadCount: 1, automationEligible: false, externalConversationId: "", externalContactId: "",
    createdAt: now, updatedAt: now,
  };
}

function send(res: ServerResponse, status: number, value: object) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

export default async function handler(req: Request, res: ServerResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      throw new RequestError(405, "method-not-allowed");
    }
    const origin = req.headers.origin;
    const previewHost = process.env.VERCEL_ENV === "preview" ? process.env.VERCEL_URL : undefined;
    if (!origin || (!acceptedOrigins.has(origin) && (!previewHost || origin !== `https://${previewHost}`))) {
      throw new RequestError(403, "forbidden-origin");
    }
    if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") throw new RequestError(415, "unsupported-content-type");
    const ip = req.headers["x-vercel-forwarded-for"];
    const salt = process.env.XARCON_INQUIRY_RATE_SECRET;
    if (typeof ip !== "string" || !isIP(ip) || !salt || salt.length < 32) throw new RequestError(503, "inquiry-unavailable");
    const data = validate(await parseBody(req));
    const db = firestore();
    const rateKey = createHmac("sha256", salt).update(ip).digest("hex");
    const rate = db.collection("publicInquiryLimits").doc(rateKey);
    const target = db.collection("crmConversations").doc();
    await db.runTransaction(async (transaction) => {
      const previous = (await transaction.get(rate)).data();
      const now = Date.now();
      const sameWindow = previous && now - previous.start < windowMs;
      if (sameWindow && previous.count >= 4) throw new RequestError(429, "submission-rate-limited");
      transaction.set(rate, { start: sameWindow ? previous.start : now, count: sameWindow ? previous.count + 1 : 1 });
      transaction.create(target, data);
    });
    send(res, 201, { id: target.id });
  } catch (error) {
    if (error instanceof RequestError) {
      if (error.status === 429) res.setHeader("Retry-After", "600");
      send(res, error.status, { error: error.message });
    } else {
      console.error("xarcon-inquiry-write-failed");
      send(res, 503, { error: "inquiry-unavailable" });
    }
  }
}
