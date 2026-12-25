import { useEffect, useState } from "react";
import type { AdminIdentity } from "./firebaseAuth";
import type { CrmConversation, Client, Project, Receivable, Task } from "./data";
import { accountStatus, today } from "./finance";
import {
  addConversationNote, chargeSubscription, convertQuote, createClientFromConversation, createRecord, decideApproval, emptyWorkspace,
  markConversationRead, registerPayment, requestApproval, saveMember, updateConversation,
  updateRecord, watchWorkspace, type WorkspaceConnection,
} from "./firebaseWorkspace";

export function useWorkspace(identity: AdminIdentity | null) {
  const [payload, setPayload] = useState(() => ({ signature: "", state: emptyWorkspace() }));
  const [connection, setConnection] = useState<WorkspaceConnection>("idle");
  const [error, setError] = useState<string | null>(null);
  const signature = identity ? JSON.stringify([identity.uid, identity.role, identity.read]) : "";

  const state = payload.signature === signature ? payload.state : emptyWorkspace();

  useEffect(() => {
    setPayload({ signature, state: emptyWorkspace() });
    setError(null);
    if (!identity) {
      setConnection("idle");
      return;
    }
    setConnection("connecting");
    return watchWorkspace(identity, (data, ready) => {
      setPayload({ signature, state: data });
      setConnection(ready ? "live" : "connecting");
      setError(null);
    }, (cause) => {
      setConnection("error");
      setError(cause.message);
    });
  }, [signature]);

  const addClient = (input: Omit<Client, "id" | "joinedAt" | "billed" | "pending" | "notes">) =>
    createRecord("clients", { ...input, joinedAt: today(), billed: 0, pending: 0, notes: "" });

  const addProject = (input: Omit<Project, "id" | "collaborators" | "advance" | "pending" | "startedAt"> & { advance?: number }) =>
    createRecord("projects", { ...input, collaborators: [], advance: 0, pending: input.contracted, startedAt: today() });

  const addReceivable = (input: Omit<Receivable, "id" | "status" | "payments">) =>
    createRecord("receivables", {
      ...input,
      status: accountStatus(input),
      payments: input.paid ? [{ id: "opening", date: today(), amount: input.paid, note: "Saldo inicial" }] : [],
    });

  const toggleTask = async (id: string) => {
    const item = state.tasks.find((task) => task.id === id);
    if (item) await updateRecord("tasks", id, { status: item.status === "Terminada" ? "Pendiente" : "Terminada" });
  };

  return {
    ...state,
    clients: [...state.clients].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)),
    projects: [...state.projects].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    tasks: [...state.tasks].sort((a, b) => a.deadline.localeCompare(b.deadline)),
    movements: [...state.movements].sort((a, b) => b.date.localeCompare(a.date)),
    conversations: [...state.conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    connection: payload.signature === signature ? connection : "connecting" as const, error, canWrite: false,
    canRead: (module: import("./access").Module) => Boolean(identity?.read.includes(module)),
    allowsWrite: (module: import("./access").Module) => Boolean(identity?.write.includes(module)),
    identity,
    createRecord, createClientFromConversation, updateRecord, updateConversation, addConversationNote, markConversationRead, registerPayment,
    saveMember, chargeSubscription, convertQuote, requestApproval, decideApproval,
    addClient, addProject, addReceivable, toggleTask,
    addTask: (input: Omit<Task, "id">) => createRecord("tasks", input),
    addOpportunity: (input: Omit<import("./data").Opportunity, "id">) => createRecord("opportunities", input),
    addMovement: (input: Omit<import("./data").FinanceMovement, "id">) => createRecord("movements", input),
    addPayment: (id: string, amount: number, note = "") => registerPayment("receivables", id, amount, note),
    moveOpportunity: (id: string, stage: import("./data").Opportunity["stage"]) => updateRecord("opportunities", id, { stage }),
    linkConversationToClient: (id: string, clientId: string) => updateConversation(id, { clientId }),
    setConversationStatus: (id: string, status: CrmConversation["status"]) => updateConversation(id, { status }),
  };
}
