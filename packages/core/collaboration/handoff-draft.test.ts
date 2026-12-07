// @vitest-environment node
import { expect, it } from "vitest";
import type { StorageAdapter } from "../types/storage";
import { newCollaborationDeliveryForm, readCollaborationDeliveryRecords, saveCollaborationDeliveryRecord } from "./delivery-draft";
import { appendMemoryWorkTransfer } from "./handoff-draft";
import { prepareMemoryWorkTransfer, readMemoryWorkTransfers } from "./personal-work-draft";
const id = "00000000-0000-4000-8000-000000000001";
const scope = { server: "test", userId: id, issueId: id };
const deliveryScope = { server: "test", userId: id, context: { kind: "issue" as const, issueId: id, sourceWorkspaceId: id } };
function memory(): StorageAdapter { const values = new Map<string, string>(); return { getItem: key => values.get(key) ?? null, setItem: (key,value) => { values.set(key,value); }, removeItem: key => { values.delete(key); }, keys: () => [...values.keys()] }; }
it.each(["", "Human result"])("appends selected notes to result and basis without replacing %s", (content) => {
  const storage = memory(), form = { ...newCollaborationDeliveryForm(deliveryScope,"result"), content, basis: "Human basis" };
  saveCollaborationDeliveryRecord(form,storage);
  const proposal = prepareMemoryWorkTransfer(scope,"9007199254740993",{ result: "Selected outcome", basis: "Selected evidence" },storage);
  expect(appendMemoryWorkTransfer(proposal,form,storage).form).toMatchObject({ content: content ? `${content}\n\nSelected outcome` : "Selected outcome", basis: "Human basis\n\nSelected evidence", personalWorkTransferIds: [proposal.transferId] });
  expect(readMemoryWorkTransfers(scope,storage)).toEqual([]);
});
it("requires a fresh preview after another tab edits the target", () => {
  const storage=memory(),form=newCollaborationDeliveryForm(deliveryScope,"result");
  const proposal=prepareMemoryWorkTransfer(scope,"1",{result:"Selected",basis:""},storage);
  saveCollaborationDeliveryRecord({...form,content:"Other tab"},storage);
  const changed=appendMemoryWorkTransfer(proposal,form,storage);
  expect(changed.state).toBe("changed");expect(changed.form.content).toBe("Other tab");
  expect(readMemoryWorkTransfers(scope,storage)).toHaveLength(1);
  expect(appendMemoryWorkTransfer(proposal,changed.form,storage).form.content).toBe("Other tab\n\nSelected");
});
it("recovers retirement failure without appending twice and rejects another identity", () => {
  const storage=memory(),form=newCollaborationDeliveryForm(deliveryScope,"result");saveCollaborationDeliveryRecord(form,storage);
  const proposal=prepareMemoryWorkTransfer(scope,"1",{result:"Selected",basis:""},storage);
  expect(()=>appendMemoryWorkTransfer(proposal,form,{...storage,removeItem:()=>{throw Error("offline storage");}})).toThrow();
  const saved=readCollaborationDeliveryRecords(deliveryScope,storage).find((entry)=>entry.kind==="form")!;
  expect(saved).toMatchObject({content:"Selected",personalWorkTransferIds:[proposal.transferId]});
  expect(()=>appendMemoryWorkTransfer({...proposal,scope:{...scope,server:"other"}},form,storage)).toThrow();
  expect(appendMemoryWorkTransfer(proposal,saved,storage).form.content).toBe("Selected");
  expect(readMemoryWorkTransfers(scope,storage)).toHaveLength(0);
});
it("does not retire a proposal when destination persistence fails",()=>{
  const storage=memory(),form=newCollaborationDeliveryForm(deliveryScope,"result");
  const proposal=prepareMemoryWorkTransfer(scope,"1",{result:"Selected",basis:""},storage);
  expect(()=>appendMemoryWorkTransfer(proposal,form,{...storage,setItem:()=>{throw Error("full");}})).toThrow();
  expect(readCollaborationDeliveryRecords(deliveryScope,storage)).toEqual([]);expect(readMemoryWorkTransfers(scope,storage)).toHaveLength(1);
});
