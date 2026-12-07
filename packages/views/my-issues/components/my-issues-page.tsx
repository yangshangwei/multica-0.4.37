"use client";

import { PageGuideEntry } from "../../help/page-guide-entry";
import { useStore } from "zustand";
import { ListTodo } from "lucide-react";
import { useAuthStore } from "@multica/core/auth";
import { DOCS_SLUGS } from "@multica/core/docs";
import { useWorkspacePaths } from "@multica/core/paths";
import {
  myIssuesRelationFromScope,
  myIssuesViewStore,
  type MyIssuesScope,
} from "@multica/core/issues/stores/my-issues-view-store";
import { PageHeader } from "../../layout/page-header";
import { IssueSurface } from "../../issues/surface/issue-surface";
import type { IssueSurfaceController } from "../../issues/surface/use-issue-surface-controller";
import { useViewBaseline } from "../../issues/surface/view-baseline-context";
import { useT } from "../../i18n";
import { MyIssuesHeader } from "./my-issues-header";
import { MyIssuesWelcome } from "./my-issues-welcome";

function MyIssuesEmpty({ controller, scope, confirmedEmpty = controller.isEmptyReadSuccessful }: {
  controller: IssueSurfaceController;
  scope: MyIssuesScope;
  confirmedEmpty?: boolean;
}) {
  const { t } = useT("my-issues");
  const paths = useWorkspacePaths();
  const baseline = useViewBaseline();

  if (!baseline && confirmedEmpty) {
    return (
      <MyIssuesWelcome
        scope={scope}
        docsHref={paths.docsPage(DOCS_SLUGS.issues)}
        onCreate={() => controller.openCreateIssue()}
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-2 text-muted-foreground">
      <ListTodo className="h-10 w-10 text-faint-foreground" aria-hidden="true" />
      <p className="text-body">{t(($) => $.page.empty_title)}</p>
      <p className="text-caption">{t(($) => $.page.empty_description)}</p>
    </div>
  );
}

export function MyIssuesPage() {
  const { t } = useT("my-issues");
  const paths = useWorkspacePaths();
  const user = useAuthStore((s) => s.user);
  const scope = useStore(myIssuesViewStore, (s) => s.scope);
  const setScope = useStore(myIssuesViewStore, (s) => s.setScope);

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <PageHeader>
        <ListTodo className="h-4 w-4 text-muted-foreground" />
        <h1 className="text-body font-medium">{t(($) => $.page.breadcrumb)}</h1>
        <PageGuideEntry context={{ id: "my-issues", variant: scope, docsHref: paths.docsPage(DOCS_SLUGS.issues) }} />
      </PageHeader>

      {user ? (
        <IssueSurface
          scope={{
            type: "my",
            userId: user.id,
            relation: myIssuesRelationFromScope(scope),
          }}
          modes={["board", "list", "table", "swimlane"]}
          batchToolbar="list"
          renderHeader={({ controller }) => (
            <MyIssuesHeader
              allIssues={controller.surfaceIssues}
              workingAgents={controller.workingAgents}
              scope={scope}
              onScopeChange={setScope}
              isRefreshing={controller.isRefreshing}
              facetCountsExact={controller.facetCountsExact}
              tableFacetCounts={controller.tableFacetCounts}
              onTableFacetChange={controller.setActiveTableFacet}
            />
          )}
          renderEmpty={({ controller }) => <MyIssuesEmpty controller={controller} scope={scope} />}
          renderTableEmpty={({ controller }) => <MyIssuesEmpty controller={controller} scope={scope} confirmedEmpty />}
        />
      ) : null}
    </div>
  );
}
