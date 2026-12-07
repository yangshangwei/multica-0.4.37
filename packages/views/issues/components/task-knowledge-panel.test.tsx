import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { TaskKnowledgePreparationView } from "@multica/core/issues";
import { renderWithI18n } from "../../test/i18n";
import { TaskKnowledgePanel } from "./task-knowledge-panel";
const state=vi.hoisted(()=>({value:undefined as TaskKnowledgePreparationView|undefined,enabled:false}));
vi.mock("@multica/core/collaboration",()=>({useCollaborationScope:()=>({server:"s",apiScope:"s",userId:"u"})}));
vi.mock("@multica/core/issues",()=>({useTaskKnowledgePreparation:(_scope:unknown,_ws:string,_issue:string,_task:string,enabled:boolean)=>{state.enabled=enabled;return{data:state.value?{value:state.value}:undefined,isError:false,isPending:false};}}));
vi.mock("../../navigation",()=>({AppLink:({children,href}:{children:React.ReactNode;href:string})=><a href={href}>{children}</a>}));
afterEach(()=>{cleanup();state.value=undefined;state.enabled=false;});
function open(){const details=screen.getByText("Knowledge prepared for this run").closest("details")!;details.open=true;fireEvent(details,new Event("toggle"));}
it("only reads when expanded and stops reading on collapse",()=>{
 renderWithI18n(<TaskKnowledgePanel workspaceId="ws" issueId="issue" taskId="task"/>);expect(state.enabled).toBe(false);open();expect(state.enabled).toBe(true);
 const details=screen.getByText("Knowledge prepared for this run").closest("details")!;details.open=false;fireEvent(details,new Event("toggle"));expect(state.enabled).toBe(false);
});
it("keeps preparation, execution facts and restricted material distinct",()=>{
 state.value={projection_version:1,task_id:"task",projection_checked_at:"2026-12-07T00:00:00Z",valid_until:"2026-12-07T00:00:30Z",next_expiry_at:null,record_state:"recorded",preparations:[{claim_generation:"1",state:"prepared",prepared_at:"2026-12-06T00:00:00Z",entries_access:"restricted",entries:[],attempts:[{sequence:1,authorized:true,process_started:true,session_observed:true,outcome:"open"}]}]};
 renderWithI18n(<TaskKnowledgePanel workspaceId="ws" issueId="issue" taskId="task"/>);open();
 expect(screen.getByText("Reference material cannot currently be viewed.")).toBeTruthy();expect(screen.getByText("Process started")).toBeTruthy();expect(screen.getByText("Session confirmed")).toBeTruthy();expect(screen.queryByText("No available knowledge was prepared.")).toBeNull();
 expect(screen.getByText(/does not prove that a model received/)).toBeTruthy();
});
