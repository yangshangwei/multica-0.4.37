import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClient, setApiInstance } from '@preview-repo/packages/core/api';
import { createAuthStore, registerAuthStore } from '@preview-repo/packages/core/auth';
import { collaborationScope } from '@preview-repo/packages/core/collaboration';
import { withHumanDeliveryContract } from '@preview-repo/packages/core/collaboration/test-server';
import { I18nProvider } from '@preview-repo/packages/core/i18n/react';
import { NavigationProvider } from '@preview-repo/packages/views/navigation';
import { RESOURCES } from '@preview-repo/packages/views/locales';
import { CollaborationActivity } from '@preview-repo/packages/views/collaboration/activity';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@preview-repo/packages/ui/components/ui/dialog';
import { Button } from '@preview-repo/packages/ui/components/ui/button';
import '@preview-repo/apps/desktop/src/renderer/src/globals.css';

const params = new URLSearchParams(location.search);
const locale = params.get('locale') === 'en' ? 'en' : 'zh-Hans';
const long = params.has('long');
document.documentElement.classList.toggle('dark', params.get('theme') === 'dark');
document.documentElement.dataset.desktopSkin = params.get('skin') || 'paper';
const id = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';
const person = (name: string, user_id = id) => ({ user_id, name, avatar_url: '', external: false });
const yang = person(long ? '杨尚伟—跨部门协作负责人—' + 'VeryLongUnbrokenAccountName'.repeat(3) : '杨尚伟');
const developer = person('yanfa1', secondId);
const raw = [
  { time:'21:25:27', kind:'comment_created', actor:yang, comment_id:secondId },
  { time:'21:24:32', kind:'completed', actor:yang, changes:[{field:'status', before:'in_review', after:'done'}] },
  { time:'21:23:48', kind:'acceptance_submitted', actor:developer, handoff:{id:secondId,purpose:'acceptance',from:developer,to:yang,note:long ? '**完成说明**\n\n' + '已补充登录二次验证的说明，请确认。'.repeat(12) + '\n\n' + 'unbroken'.repeat(60) : 'sdfdf'} },
  { time:'13:12:54', kind:'information_returned', actor:yang, handoff:{id:secondId,purpose:'information_return',from:yang,to:developer,note:'确定'} },
  { time:'13:12:16', kind:'information_requested', actor:developer, handoff:{id:secondId,purpose:'information',from:developer,to:yang,note:'第二次确认 哈'} },
  { time:'12:01:27', kind:'discussion_comment_resolve', actor:yang, comment_id:secondId },
  { time:'12:01:25', kind:'discussion_comment_add_reaction', actor:yang, comment_id:secondId, emoji:'❤️' },
  { time:'10:44:32', kind:'comment_created', actor:yang, comment_id:secondId },
  { time:'10:33:41', kind:'status_changed', actor:yang, changes:[{field:'status',before:'todo',after:'in_progress'}] },
];
const items = raw.map((value,index) => ({ id:`00000000-0000-4000-8000-${String(index+10).padStart(12,'0')}`,issue_id:id,event_seq:String(100-index),created_at:`2026-12-04T${value.time}+08:00`,details_available:true,target:null,handoff:null,comment_id:null,changes:[],...value }));
const older = [{...items[8],id:'00000000-0000-4000-8000-000000000030',event_seq:'80',created_at:'2026-12-03T10:10:00+08:00',actor:developer}];
const transport = window.fetch.bind(window);
window.fetch = withHumanDeliveryContract(async (input,init) => {
  const url = new URL(input,location.href);
  if(url.pathname.endsWith('/activity'))return new Response(JSON.stringify({issue_id:id,items:url.searchParams.has('cursor')?older:items,next_cursor:url.searchParams.has('cursor')?null:'older'}));
  if(url.pathname.endsWith('/information-history'))return new Response(JSON.stringify({issue_id:id,items:[],next_cursor:null}));
  return transport(input,init);
});
const api = new ApiClient(location.origin);
setApiInstance(api);
const storage = {getItem:()=>null,setItem:()=>{},removeItem:()=>{}};
const auth = createAuthStore({api,storage});
registerAuthStore(auth);
auth.getState().setUser({id,name:'Preview',email:'preview@example.invalid',avatar_url:null,onboarded_at:null,onboarding_questionnaire:{},starter_content_state:null,language:locale,profile_description:'',timezone:null,created_at:'2026-12-04T00:00:00Z',updated_at:'2026-12-04T00:00:00Z'});
const scope = collaborationScope(id);
const queryClient = new QueryClient({defaultOptions:{queries:{retry:false}}});
function Preview(){
  const [open,setOpen]=useState(true);
  const [destination,setDestination]=useState('');
  return <I18nProvider locale={locale} resources={RESOURCES}><QueryClientProvider client={queryClient}><NavigationProvider value={{pathname:'/account',searchParams:new URLSearchParams(),hash:'',push:setDestination,replace:setDestination,back:()=>{},getShareableUrl:path=>path}}>
    <main className="min-h-dvh bg-app-shell p-8"><h1 className="text-title">Activity component verification</h1><p className="text-caption text-muted-foreground">Synthetic read-only transport · shared component and Dialog · no production API</p><Button onClick={()=>setOpen(true)}>Open activity</Button><output data-navigation-result>{destination}</output></main>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent keepMounted showMaximizeButton={false} className="top-0 right-0 left-auto flex h-dvh w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-[44rem] data-open:zoom-in-100 data-closed:zoom-out-100">
      <div className="shrink-0 space-y-3 border-b border-border px-5 pt-5 pb-3 sm:px-6"><DialogTitle className="text-title font-semibold">{locale==='en'?'Activity':'操作记录'}</DialogTitle><DialogDescription className="text-caption">增加登录的二次验证</DialogDescription><nav className="flex flex-wrap gap-5 py-2 text-caption text-muted-foreground"><span>{locale==='en'?'Issue information':'任务信息'}</span><span>{locale==='en'?'Attachments 1':'附件 1'}</span><span>{locale==='en'?'Shared context':'协作上下文'}</span><span>{locale==='en'?'Knowledge candidates':'知识候选'}</span><span>{locale==='en'?'Sub-issues 0':'子任务 0'}</span><span className="font-semibold text-foreground">{locale==='en'?'Activity':'操作记录'}</span></nav></div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 [&>section>h3]:sr-only" data-collaboration-drawer-scroll><CollaborationActivity scope={scope} destination={{view:'participating',issueId:id,commentId:null}} active={open}/></div>
    </DialogContent></Dialog>
  </NavigationProvider></QueryClientProvider></I18nProvider>;
}
createRoot(document.getElementById('root')!).render(<Preview/>);
