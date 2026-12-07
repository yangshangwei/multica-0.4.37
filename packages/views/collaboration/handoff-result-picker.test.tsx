import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiClient, ApiError, setApiInstance } from "@multica/core/api";
import { collaborationScope, newCollaborationDeliveryForm, parseCollaborationIssue, parseCollaborationMemory, parseCollaborationMemoryVersion, readCollaborationDeliveryRecords,
  readMemoryWorkTransfers, saveCollaborationDeliveryRecord } from "@multica/core/collaboration";
import { collaborationIssueFixture } from "@multica/core/collaboration/test-fixtures";
import { renderWithI18n } from "../test/i18n";
import { HandoffResultPicker } from "./handoff-result-picker";
const userId="00000000-0000-4000-8000-000000000001";
vi.mock("@multica/core/auth",()=>({useAuthStore:{getState:()=>({user:{id:"00000000-0000-4000-8000-000000000001"}})}}));
const issue=parseCollaborationIssue(collaborationIssueFixture)!;
const author={kind:"member",member:issue.creator,agent:null,resource_owner:null};
const body="Verified result\nUnconfirmed question";
let api:ApiClient,client:QueryClient,scope:ReturnType<typeof collaborationScope>;
const deliveryScope={server:"https://handoff.example",userId,context:{kind:"issue" as const,issueId:issue.id,sourceWorkspaceId:issue.source_workspace.id}};
beforeEach(()=>{
  localStorage.clear();Object.defineProperty(globalThis.crypto,"subtle",{configurable:true,value:webcrypto.subtle});
  api=new ApiClient(deliveryScope.server);setApiInstance(api);scope=collaborationScope(userId);client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  const meta={version:"7",bytes:body.length,author,created_at:"2026-12-07T00:00:00Z",restored_from_version:null,purged:false,purged_at:null,purged_by:null,purged_by_admin:false};
  vi.spyOn(api,"getCollaborationMemory").mockResolvedValue(parseCollaborationMemory({...meta,issue_id:issue.id,content:body,max_bytes:131072,can_edit:true,can_purge:false})!);
  vi.spyOn(api,"getCollaborationMemoryVersion").mockResolvedValue(parseCollaborationMemoryVersion({...meta,issue_id:issue.id,current_version:"7",max_bytes:131072,content:body})!);
});
afterEach(()=>{client.clear();localStorage.clear();vi.restoreAllMocks();});
function mount(){const form={...newCollaborationDeliveryForm(deliveryScope,"result"),content:"Existing",basis:"Earlier evidence"};saveCollaborationDeliveryRecord(form);renderWithI18n(<QueryClientProvider client={client}><HandoffResultPicker scope={scope} issue={issue} form={form} disabled={false}/></QueryClientProvider>);return form;}
async function select(){await userEvent.click(screen.getByRole("button",{name:"Select from handoff notes"}));const text=await screen.findByRole("textbox");fireEvent.select(text,{target:{selectionStart:0,selectionEnd:15}});await waitFor(()=>expect(screen.getByRole("button",{name:"Preview merged draft"})).toBeEnabled());}
it("copies only selected text after showing a complete merge and allows cancel without saving",async()=>{
  mount();await select();await userEvent.click(screen.getByRole("button",{name:"Preview merged draft"}));
  expect(screen.getByText("Existing Verified result",{exact:false,selector:"pre"})).toBeVisible();
  expect(readMemoryWorkTransfers({...scope,issueId:issue.id})).toEqual([]);
  await userEvent.click(screen.getByRole("button",{name:"Cancel"}));expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({content:"Existing"});
  await select();await userEvent.click(screen.getByRole("button",{name:"Preview merged draft"}));await userEvent.click(screen.getByRole("button",{name:"Confirm and append to draft"}));
  await waitFor(()=>expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({content:"Existing\n\nVerified result",basis:"Earlier evidence"}));
  expect(readMemoryWorkTransfers({...scope,issueId:issue.id})).toEqual([]);
});
it("rechecks the exact source before copying and refuses a revoked version",async()=>{
  mount();await select();await userEvent.click(screen.getByRole("button",{name:"Preview merged draft"}));
  vi.mocked(api.getCollaborationMemoryVersion).mockRejectedValue(new ApiError("revoked",403,"Forbidden"));
  await userEvent.click(screen.getByRole("button",{name:"Confirm and append to draft"}));
  await screen.findByRole("alert");expect(readCollaborationDeliveryRecords(deliveryScope)).toEqual([]);expect(readMemoryWorkTransfers({...scope,issueId:issue.id})).toEqual([]);
});
it("appends only to basis and re-previews a changed persisted destination",async()=>{
  const form=mount();await select();
  await userEvent.click(screen.getByRole("combobox",{name:"Append to"}));await userEvent.click(await screen.findByRole("option",{name:"Basis"}));
  await userEvent.click(screen.getByRole("button",{name:"Preview merged draft"}));
  saveCollaborationDeliveryRecord({...form,basis:"Other tab evidence"});
  await userEvent.click(screen.getByRole("button",{name:"Confirm and append to draft"}));
  await screen.findByRole("region",{name:"Resume selected notes"});
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({content:"Existing",basis:"Other tab evidence"});
  await userEvent.click(screen.getByRole("button",{name:"Confirm and append to draft"}));
  expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({content:"Existing",basis:"Other tab evidence"});
  expect(screen.getByText(/The draft changed after preview/)).toBeVisible();
  await userEvent.click(screen.getByRole("button",{name:"Confirm and append to draft"}));
  await waitFor(()=>expect(readCollaborationDeliveryRecords(deliveryScope)[0]).toMatchObject({content:"Existing",basis:"Other tab evidence\n\nVerified result"}));
});
