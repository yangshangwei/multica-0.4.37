import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '../../../packages/core/i18n/react';
import { ApiClient, setApiInstance } from '../../../packages/core/api';
import { createAuthStore, registerAuthStore } from '../../../packages/core/auth';
import { defaultStorage } from '../../../packages/core/platform/storage';
import { collaborationScope } from '../../../packages/core/collaboration';
import { NavigationProvider } from '../../../packages/views/navigation/context';
import { RESOURCES } from '../../../packages/views/locales';
import { CollaborationConversionEntry } from '../../../packages/views/collaboration/conversion-form';
import { actor, source, issue, prep, identity, totals, options, prepared } from './fixture';
import '../../../apps/web/app/globals.css';
const query = new URLSearchParams(location.search);
const locale = query.get('locale') ?? 'zh-Hans';
const en = locale === 'en';
const populated = query.has('populated');
const title = en ? 'Improve the first-use experience for the collaboration dispatch dialog' : '优化协作派发弹窗的首次使用体验';
const longTitle = query.has('long') ? `${title} — ${title} — ${title}` : title;
if (query.get('theme') === 'dark') document.documentElement.classList.add('dark');
document.documentElement.lang = en ? 'en' : 'zh-CN';
document.documentElement.style.setProperty('--font-inter', 'Arial');
document.body.className = 'bg-page-canvas font-sans text-foreground';
const project = '00000000-0000-4000-8000-000000000006';
const label = '00000000-0000-4000-8000-000000000007';
const recipient = { user_id: '00000000-0000-4000-8000-000000000008', name: en ? 'Lin Yan' : '林研', avatar_url: '', external: false };
const triageOptions = { ...options, source: { id: source, slug: 'product', name: en ? 'Product team' : '产品团队' }, original_creator: { ...options.original_creator, name: en ? 'Chen Yu' : '陈雨' }, initiator: { ...options.initiator, name: en ? 'Wang Lin' : '王林' }, admission_status: 'pending', mode: 'accept_and_convert', material_totals: { ...totals, comments: populated ? 2 : 0 }, acceptance_context: {
 settings: { supported: true, enabled: true, acceptance_status: 'todo', require_priority: true, responsibility_mode: 'anyone', responsibility_member_id: null, revision: 1 },
 fields: { default_status: 'todo', statuses: [{ key: 'todo', name: 'To Do', category: 'todo' }, { key: 'backlog', name: 'Backlog', category: 'backlog' }], labels: [{ id: label, name: en ? 'User experience' : '用户体验', color: '#3b82f6' }], properties: [], source_options: { projects: [{ id: project, name: en ? 'Product experience' : '产品体验改进' }], parents: [], parents_truncated: false, iterations: [], iterations_enabled: false } },
 defaults: { status: 'todo', priority: 'medium', project_id: project, label_ids: [], start_date: null, due_date: null, current_iteration_id: null },
} };
window.__qa = { calls: [], denied: false, stale: false };
const json = (value, status=200) => new Response(JSON.stringify(value), { status, headers: {'Content-Type':'application/json'} });
window.fetch = async (input, init={}) => {
 const url = new URL(String(input)); const path = url.pathname;
 window.__qa.calls.push({path, method:init.method ?? 'GET', body:init.body});
 const requestId = new Headers(init.headers).get('Idempotency-Key');
 if (path.endsWith('/api/collaboration/creation-options')) return json({ human_delivery_version:1 });
 if (path.endsWith('/recipients/search')) return json({ issue_id:null, source_workspace_id:source, scope:'directory', source_member:true, recent:[], recipients:[recipient], next_cursor:null });
 if (path.endsWith('/options')) return window.__qa.denied ? json({code:'authorization_changed'},403) : json({...triageOptions, expected_issue_revision:window.__qa.stale?'2':'1', source_structure:{...triageOptions.source_structure,issue_revision:window.__qa.stale?'2':'1'}});
 if (path.endsWith('/materials')) {
  const section = url.searchParams.get('section');
  const comments = [1,2].map(i => ({id:`00000000-0000-4000-8000-00000000001${i}`, revision:'1', author:options.original_creator, content: en ? `Review note ${i}: Keep the task context visible while checking who receives it.` : `评审记录 ${i}：核对接收人和共享材料时，任务上下文需要始终可见。`, type:'comment',parent_id:null,created_at:'2026-12-06T02:00:00Z',updated_at:'2026-12-06T02:00:00Z',attachment_ids:[]}));
  const items = section==='description' ? [{issue_id:issue,title:longTitle,description:en ? 'Make the recipient and whole-task sharing scope easy to review together. Keep preparation separate from the final dispatch confirmation.' : '让接收人和整份任务的共享范围更容易同时核对。材料准备完成后，再由发起人确认派发。'}] : section==='comments' && populated ? comments : [];
  return json({...identity,snapshot_token:url.searchParams.get('snapshot_token'), section,total:items.length,items,next_cursor:null,complete:true});
 }
 if(path.endsWith('/preparations') && init.method==='POST') return json({...identity,request_id:requestId,operation_kind:'preparation_create',outcome:'preparation_created',code:'preparation_created',preparation_id:prep,preparation_revision:'1',preparation_state:'ready'},201);
 if(path.endsWith(`/preparations/${prep}`)) return json({...prepared,material_totals:triageOptions.material_totals});
 if(path.endsWith('/collaboration-conversion') && init.method==='POST') return json({...identity,request_id:requestId,operation_kind:'conversion_commit',outcome:'converted',code:'issue_converted',mode:'accept_and_convert',preparation_id:prep,event_id:prep,event_seq:'1',issue_revision:'2',collaboration_revision:'1'});
 throw new Error(`Unexpected fixture request: ${path}`);
};
const client = new ApiClient('https://conversion-fixture.invalid'); setApiInstance(client);
const auth = createAuthStore({api:client,storage:defaultStorage}); registerAuthStore(auth);
auth.setState({user:{id:actor,name:en?'Wang Lin':'王林',email:'qa@example.test'},status:'authenticated'});
const qc = new QueryClient({defaultOptions:{queries:{retry:false}}});
window.__qa.client=qc;
function Host(){const [open,setOpen]=useState(true); return <><button onClick={()=>setOpen(true)}>Reopen</button><CollaborationConversionEntry scope={collaborationScope(actor)} sourceId={source} issueId={issue} open={open} onOpenChange={setOpen}/></>;}
createRoot(document.getElementById('root')).render(<QueryClientProvider client={qc}><I18nProvider locale={locale} resources={RESOURCES}><NavigationProvider value={{push(){},replace(){},back(){},pathname:'/product/triage',searchParams:new URLSearchParams(),hash:'',getShareableUrl:path=>path}}><Host/></NavigationProvider></I18nProvider></QueryClientProvider>);
