import { deleteObject, getBlob, getStorage, ref, uploadBytes } from "firebase/storage";
import { auth, firebaseApp } from "./firebase";
import { indexDocument } from "./firebaseWorkspace";
import type { BusinessDocument } from "./records";

const allowedTypes = [
  "application/pdf", "image/jpeg", "image/png", "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export async function uploadDocument(file: File, details: Omit<BusinessDocument, "id" | "fileName" | "storagePath">) {
  const user = auth.currentUser;
  if (!user) throw new Error("Vuelve a iniciar sesión.");
  if (!allowedTypes.includes(file.type) || !file.size || file.size > 10 * 1024 * 1024 || file.name.length > 180) {
    throw new Error("Selecciona un PDF, imagen, DOCX o XLSX de hasta 10 MB.");
  }
  const id = crypto.randomUUID();
  const storagePath = `hq-files/${user.uid}/${id}`;
  const object = ref(getStorage(firebaseApp), storagePath);
  await uploadBytes(object, file, { contentType: file.type, cacheControl: "private, no-store" });
  try {
    await indexDocument(id, { ...details, fileName: file.name, storagePath });
  } catch (cause) {
    try {
      await deleteObject(object);
    } catch {
      throw new Error(`Revisa el índice del archivo antes de reintentar. Identificador: ${id}.`);
    }
    throw cause;
  }
}

export async function downloadDocument(item: BusinessDocument) {
  const blob = await getBlob(ref(getStorage(firebaseApp), item.storagePath), 10 * 1024 * 1024);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = item.fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
