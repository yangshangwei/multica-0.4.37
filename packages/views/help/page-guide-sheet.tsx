"use client";

import { lazy, Suspense, Component, useEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, BookOpen, X } from "lucide-react";
import { Button } from "@multica/ui/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@multica/ui/components/ui/sheet";
import { SHORTCUT_ACTIONS, getShortcut, shortcutMatchesEvent } from "@multica/core/shortcuts";
import { isImeComposing } from "@multica/core/utils";
import { AppLink } from "../navigation";
import { useT } from "../i18n";
import { useGuideSummary } from "./content-summary";
import type { PageGuideContext } from "./page-guide-catalog";
import { usePageGuideSession } from "./use-page-guide-session";

const loadBody = () => import("./content-body");
const InitialBody = lazy(loadBody);

class GuideContentBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Stop only configured in-app commands; browser and OS keys keep their behavior. */
export function containGuideShortcuts(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || isImeComposing(event.nativeEvent)) return;
  if (SHORTCUT_ACTIONS.some(({ id }) => shortcutMatchesEvent(getShortcut(id), event.nativeEvent))) {
    event.preventDefault();
    event.stopPropagation();
  }
}

export function PageGuideDocsLink({ href, onClick }: { href: string; onClick?: () => void }) {
  const { t } = useT("layout");
  const className = "inline-flex min-h-9 items-center gap-1.5 text-caption text-muted-foreground underline decoration-muted-foreground/30 underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-lg:min-h-11 pointer-coarse:min-h-11";
  const content = <>{t(($) => $.help.read_documentation)}<ArrowRight aria-hidden className="size-3.5" /></>;
  return href.startsWith("/")
    ? <AppLink href={href} className={className} onClick={onClick}>{content}</AppLink>
    : <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={onClick}>{content}</a>;
}

interface PageGuideSheetProps {
  context: PageGuideContext;
  open: boolean;
  onClose: () => void;
  finalFocus?: ComponentProps<typeof SheetContent>["finalFocus"];
}

/** A read-only overlay leaves the page, its editors and the business modal slot intact. */
export function PageGuideSheet({ context, open, onClose, finalFocus }: PageGuideSheetProps) {
  const { t } = useT("layout");
  const summary = useGuideSummary(context);
  const session = usePageGuideSession(context);
  const [origin, setOrigin] = useState(session.identity);
  const previousOpen = useRef(open);
  if (open && !previousOpen.current) setOrigin(session.identity);
  previousOpen.current = open;
  const current = origin === session.identity && !session.blocked;
  const closeRef = useRef<HTMLButtonElement>(null);
  const [content, setContent] = useState({ Body: InitialBody, generation: 0 });
  const Body = content.Body;
  useEffect(() => { if (open && !current) onClose(); }, [current, open, onClose]);
  const retry = () => setContent(({ generation }) => ({ Body: lazy(loadBody), generation: generation + 1 }));

  return <Sheet open={open && current} onOpenChange={(next) => { if (!next) onClose(); }}>
    <SheetContent
      data-page-guide={context.id} data-guide-presentation="full"
      className="w-full! max-w-[30rem]! gap-0 overflow-hidden"
      showCloseButton={false} showMaximizeButton={false}
      initialFocus={closeRef} finalFocus={current ? finalFocus : false}
      aria-describedby={undefined} onKeyDown={containGuideShortcuts}
    >
      <SheetHeader className="border-b border-surface-border">
        <div className="flex min-w-0 items-center gap-2">
          <BookOpen aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <SheetTitle className="min-w-0 flex-1 text-body [overflow-wrap:anywhere]">{t(($) => $.help.guide_title, { name: summary.title })}</SheetTitle>
          <Button ref={closeRef} type="button" variant="ghost" size="icon" className="size-9 shrink-0 max-lg:size-11 pointer-coarse:size-11" aria-label={t(($) => $.help.close_introduction)} onClick={onClose}><X aria-hidden className="size-4" /></Button>
        </div>
      </SheetHeader>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
        {open && current && <GuideContentBoundary key={content.generation} fallback={<div role="alert" className="space-y-3"><p>{t(($) => $.help.load_failed)}</p><Button type="button" variant="outline" onClick={retry}>{t(($) => $.help.retry_introduction)}</Button></div>}>
          <Suspense fallback={<p role="status" className="text-body text-muted-foreground">{t(($) => $.help.loading_introduction)}</p>}><Body context={context} /></Suspense>
        </GuideContentBoundary>}
      </div>
      <SheetFooter className="flex-row items-center justify-between gap-3 border-t border-surface-border">
        {context.docsHref ? <PageGuideDocsLink href={context.docsHref} onClick={onClose} /> : <span />}
        <Button type="button" variant="outline" className="shrink-0 max-lg:min-h-11 pointer-coarse:min-h-11" onClick={onClose}>{t(($) => $.help.back_to_work)}</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>;
}
