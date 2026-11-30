import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '../../../packages/core/i18n/react';
import { RESOURCES } from '../../../packages/views/locales';
import { ApiClient, ApiError, setApiInstance } from '../../../packages/core/api';
import { createAuthStore, registerAuthStore } from '../../../packages/core/auth';
import { createChatStore, registerChatStore } from '../../../packages/core/chat';
import { WorkspaceSlugProvider } from '../../../packages/core/paths';
import { WSProvider } from '../../../packages/core/realtime';
import { NavigationProvider } from '../../../packages/views/navigation';
import { AppSidebar } from '../../../packages/views/layout/app-sidebar';
import { SearchCommand, SearchTrigger } from '../../../packages/views/search';
import { SidebarProvider, SidebarTrigger, SidebarInset } from '../../../packages/ui/components/ui/sidebar';
import { TooltipProvider } from '../../../packages/ui/components/ui/tooltip';
import { pinKeys } from '../../../packages/core/pins/queries';
import { issueKeys } from '../../../packages/core/issues/queries';
import { projectKeys } from '../../../packages/core/projects/queries';
import { issueViewKeys } from '../../../packages/core/issue-views/queries';
import { useSidebarPreferences } from '../../../packages/core/navigation';
import '@fontsource-variable/inter';
import '../../../apps/desktop/src/renderer/src/globals.css';

// Actual shared sidebar and CSS; all identities and responses are in memory.
const flags = new URLSearchParams(location.search);
const locale = flags.get('lang') === 'zh-Hans' ? 'zh-Hans' : 'en';
const dark = flags.get('theme') === 'dark';
document.documentElement.classList.toggle('dark', dark);
document.documentElement.lang = locale;
const wsId = '11111111-1111-4111-8111-111111111111';
const viewerId = '22222222-2222-4222-8222-222222222222';
const workspace = { id: wsId, slug: 'sidebar-audit', name: locale === 'en' ? 'Product delivery and shared planning workspace' : '产品交付与跨团队协作工作空间', issue_prefix: 'AUD', role: 'owner', avatar_url: null };
const user = { id: viewerId, name: locale === 'en' ? 'Alex Yang' : '杨尚伟', email: 'audit@example.invalid' };
const storage = { getItem: (_key: string) => null, setItem: () => {}, removeItem: () => {} };
const issueTitles = locale === 'en' ? ['Review the sidebar navigation and keyboard access across every supported layout', 'Confirm release checklist', 'Follow up on customer feedback'] : ['核对所有布局下的左侧导航与键盘操作，保留较长的任务标题检查截断效果', '确认发布清单', '跟进用户反馈'];
const issues = issueTitles.map((title, index) => ({ id: `issue-${index + 1}`, workspace_id: wsId, identifier: `AUD-${index + 1}`, title, status: 'todo', status_category: 'unstarted', priority: 'none' }));
const project = { id: 'project-1', workspace_id: wsId, title: locale === 'en' ? 'November delivery' : '十一月交付', icon: null, color: null };
const view = { id: 'view-1', workspace_id: wsId, name: locale === 'en' ? 'My open reviews' : '待我审核', scope_type: 'my', scope_id: null };
const initialPins = [...issues.slice(0, 2).map((issue, index) => ({ id: `pin-${index + 1}`, workspace_id: wsId, user_id: viewerId, item_type: 'issue', item_id: issue.id, position: index, created_at: '2026-11-30T00:00:00Z' })), { id: 'pin-3', workspace_id: wsId, user_id: viewerId, item_type: 'project', item_id: project.id, position: 2, created_at: '2026-11-30T00:00:00Z' }, { id: 'pin-4', workspace_id: wsId, user_id: viewerId, item_type: 'view', item_id: view.id, position: 3, created_at: '2026-11-30T00:00:00Z' }];
let pins = [...initialPins];
const failures = new Map<string, number>();
const calls: Array<{ method: string; data?: unknown }> = [];
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnWindowFocus: false }, mutations: { retry: false } } });
function read<T>(id: string, value: T): Promise<T> {
  calls.push({ method: 'read', data: id });
  const status = failures.get(id);
  return status ? Promise.reject(new ApiError('Synthetic fixture failure', status, status === 403 ? 'Forbidden' : 'Unavailable')) : Promise.resolve(value);
}
const api = new ApiClient('http://127.0.0.1:1');
Object.assign(api, {
  listWorkspaces: async () => [workspace], listMyInvitations: async () => [],
  getIterationCapabilities: async () => ({ supported: true, manual: true, enabled: true, workspace_id: wsId }),
  getTriageSettings: async () => ({ supported: true, enabled: true }),
  listTriageItems: async () => ({ items: [], counts: { ready: 3, pending: 3, snoozed: 0 }, total: 3 }),
  listInbox: async () => [], getInboxUnreadSummary: async () => [],
  listChatSessions: async () => [], getCollaborationNotifications: async () => ({ notifications: [], unread_count: 2, next_cursor: null }),
  listPins: async () => [...pins],
  getIssue: (id: string) => read(id, issues.find((issue) => issue.id === id)),
  getProject: (id: string) => read(id, project), getIssueView: (id: string) => read(id, view),
  getCollaborationCreationOptions: async () => null,
  listIssueStatuses: async () => ({ statuses: [] }), listMembers: async () => [], listAgents: async () => [], listSquads: async () => [], listProjects: async () => ({ projects: [] }), listLabels: async () => [],
  searchIssues: async ({ q }: { q: string }) => { calls.push({ method: 'searchIssues', data: q }); return { issues: [] }; },
  searchProjects: async ({ q }: { q: string }) => { calls.push({ method: 'searchProjects', data: q }); return { projects: [] }; },
  deletePin: async (itemType: string, itemId: string) => { calls.push({ method: 'deletePin', data: { itemType, itemId } }); pins = pins.filter((pin) => pin.item_type !== itemType || pin.item_id !== itemId); },
  reorderPins: async ({ items }: { items: Array<{ id: string; position: number }> }) => { calls.push({ method: 'reorderPins', data: items }); pins = items.map((item) => ({ ...pins.find((pin) => pin.id === item.id)!, position: item.position })); },
});
setApiInstance(api);
const auth = createAuthStore({ api, storage });
auth.setState({ user, status: 'authenticated', isLoading: false });
registerAuthStore(auth);
registerChatStore(createChatStore({ storage }));
client.setQueryData(['workspaces', 'list'], [workspace]);
client.setQueryData(pinKeys.list(wsId, viewerId), [...pins]);
useSidebarPreferences.setState({ groups: { work: true, ai: true, collaboration: true, resources: true } });
function key(id: string) { return id.startsWith('project') ? projectKeys.detail(wsId, id) : id.startsWith('view') ? issueViewKeys.detail(wsId, id) : issueKeys.detail(wsId, id); }
window.__sidebarFixture = {
  calls,
  state: () => ({ pins: pins.map((pin) => pin.id), calls: [...calls], errors: [...failures] }),
  publishPins: (ids: string[]) => { pins = ids.map((id) => ({ ...initialPins.find((pin) => pin.id === id)! })); client.setQueryData(pinKeys.list(wsId, viewerId), [...pins]); },
  fail: async (id: string, status = 500, cold = false) => {
    failures.set(id, status);
    if (cold) client.getQueryCache().find({ queryKey: key(id), exact: true })?.setData(undefined, { manual: true, updatedAt: 0 });
    await client.invalidateQueries({ queryKey: key(id), exact: true });
  },
  recover: (id: string) => { failures.delete(id); },
  refetch: (id: string) => client.invalidateQueries({ queryKey: key(id), exact: true }),
};
function Fixture() {
  const [path, setPath] = useState('/sidebar-audit/issues');
  const parsed = new URL(path, location.origin);
  const navigation = useMemo(() => ({ pathname: parsed.pathname, searchParams: parsed.searchParams, hash: parsed.hash,
    push: (next: string) => { calls.push({ method: 'navigate', data: next }); setPath(next); }, replace: setPath, back: () => {}, getShareableUrl: (next: string) => new URL(next, location.origin).href,
  }), [path]);
  return <QueryClientProvider client={client}><I18nProvider locale={locale} resources={RESOURCES}><WorkspaceSlugProvider slug={workspace.slug}><WSProvider wsUrl="ws://127.0.0.1:1" authStore={auth} storage={storage}><NavigationProvider value={navigation}><TooltipProvider><SidebarProvider className="h-dvh min-h-0 overflow-hidden" defaultOpen={!flags.has('collapsed')}>
    <AppSidebar searchSlot={flags.has('search') ? <SearchTrigger /> : undefined} /><SidebarInset className="min-w-0"><header className="flex h-14 items-center gap-3 border-b px-4"><SidebarTrigger className="lg:hidden"/><span className="text-body font-medium">{locale === 'en' ? 'Workspace issues' : '任务'}</span></header><div className="p-6"><h1 className="text-title">{locale === 'en' ? 'Sidebar interaction review' : '左侧菜单交互检查'}</h1><p className="mt-3 text-body text-muted-foreground">{path}</p><p className="mt-3 max-w-xl text-body text-muted-foreground">{locale === 'en' ? 'Synthetic local fixture. Sidebar components, styles, keyboard and pointer behavior are the product implementation.' : '本地模拟数据。左侧菜单组件、样式、键盘与指针交互均使用产品实现。'}</p></div></SidebarInset>
    {flags.has('search') && <SearchCommand />}
  </SidebarProvider></TooltipProvider></NavigationProvider></WSProvider></WorkspaceSlugProvider></I18nProvider></QueryClientProvider>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
