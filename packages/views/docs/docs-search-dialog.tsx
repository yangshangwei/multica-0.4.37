"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Command as CommandPrimitive } from "cmdk";
import { FileText, Hash, Loader2, SearchIcon, X } from "lucide-react";
import { ApiError } from "@multica/core/api";
import {
  docsSearchIndexOptions,
  manifestToSearchEntries,
  searchDocsIndex,
  type DocsManifest,
  type DocsPage,
} from "@multica/core/docs";
import { useWorkspacePaths } from "@multica/core/paths";
import { createShortcutChord } from "@multica/core/shortcuts";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@multica/ui/components/ui/dialog";
import { ShortcutKeycaps } from "../common/shortcut-keycaps";
import { matchesPinyin } from "../editor/extensions/pinyin-match";
import { useT } from "../i18n";
import {
  resolveClickIntent,
  useIntentNavigate,
  type LinkClickIntent,
} from "../navigation";
import { HighlightText } from "../search/highlight-text";

const GROUP_CLASS =
  "p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground";

export function DocsSearchDialog({
  open,
  onOpenChange,
  initialQuery = "",
  manifest,
  currentPage,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery?: string;
  manifest?: DocsManifest;
  currentPage?: DocsPage;
}) {
  const { t } = useT("docs");
  const paths = useWorkspacePaths();
  const intentNavigate = useIntentNavigate();
  const [query, setQuery] = useState(initialQuery);

  const searchIndexQuery = useQuery(docsSearchIndexOptions(open));

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
    } else {
      setQuery("");
    }
  }, [open, initialQuery]);

  // Capture activation modifiers (cmd/ctrl+click or cmd/ctrl+Enter) because
  // cmdk's onSelect does not forward the DOM event.
  const pendingIntentRef = useRef<LinkClickIntent>("push");
  const recordIntent = useCallback(
    (e: Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey">) => {
      pendingIntentRef.current = resolveClickIntent(e);
    },
    [],
  );
  const consumeIntent = useCallback(() => {
    const intent = pendingIntentRef.current;
    pendingIntentRef.current = "push";
    return intent;
  }, []);

  const isTitleOnlyFallback =
    searchIndexQuery.error instanceof ApiError && searchIndexQuery.error.status === 404;

  const entries = useMemo(() => {
    if (searchIndexQuery.data && searchIndexQuery.data.entries.length > 0) {
      return searchIndexQuery.data.entries;
    }
    return manifestToSearchEntries(manifest);
  }, [searchIndexQuery.data, manifest]);

  const allMatches = useMemo(() => {
    if (!query.trim()) return [];
    return searchDocsIndex(entries, query, { matchesPinyin });
  }, [entries, query]);

  const results = useMemo(() => allMatches.slice(0, 30), [allMatches]);

  const navigateTo = useCallback(
    (slug: string, anchor?: string | null) => {
      onOpenChange(false);
      intentNavigate(paths.docsPage(slug, anchor ?? undefined), consumeIntent());
    },
    [onOpenChange, intentNavigate, paths, consumeIntent],
  );

  const hasQuery = query.trim().length > 0;
  const currentSections = currentPage?.slug ? currentPage.toc : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        finalFocus={false}
        className="top-[18%] translate-y-0 overflow-hidden rounded-xl! p-0 sm:max-w-xl!"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{t(($) => $.search.dialog_title)}</DialogTitle>
          <DialogDescription>{t(($) => $.search.dialog_description)}</DialogDescription>
        </DialogHeader>
        <CommandPrimitive
          shouldFilter={false}
          onPointerDownCapture={recordIntent}
          onClickCapture={recordIntent}
          onKeyDownCapture={(e) => {
            if (e.key === "Enter") {
              recordIntent({
                button: 0,
                metaKey: e.metaKey,
                ctrlKey: e.ctrlKey,
                shiftKey: e.shiftKey,
              });
            }
          }}
          className="flex size-full flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground"
        >
          <div className="flex shrink-0 items-center gap-2.5 border-b px-4 py-3">
            <SearchIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <CommandPrimitive.Input
              placeholder={t(($) => $.search.placeholder)}
              value={query}
              onValueChange={setQuery}
              onKeyDown={(e) => {
                if (e.key === "Home" || e.key === "End") {
                  e.stopPropagation();
                }
              }}
              className="flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground"
            />
            {searchIndexQuery.isFetching ? (
              <Loader2
                aria-hidden="true"
                className="size-4 shrink-0 animate-spin text-muted-foreground"
              />
            ) : null}
            {hasQuery ? (
              <button
                type="button"
                aria-label={t(($) => $.search.clear)}
                onClick={() => setQuery("")}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            ) : null}
            <ShortcutKeycaps
              shortcut={createShortcutChord("Escape")}
              className="hidden shrink-0 sm:inline-flex"
            />
          </div>

          {isTitleOnlyFallback ? (
            <div className="border-b bg-muted/40 px-4 py-1.5 text-caption text-muted-foreground">
              {t(($) => $.search.title_only_fallback)}
            </div>
          ) : null}

          <CommandPrimitive.List className="min-h-0 max-h-[min(420px,55vh)] overflow-y-auto overflow-x-hidden">
            {!hasQuery ? (
              currentSections.length > 0 && currentPage ? (
                <CommandPrimitive.Group
                  heading={t(($) => $.search.current_page_sections)}
                  className={GROUP_CLASS}
                >
                  {currentSections.map((item) => (
                    <CommandPrimitive.Item
                      key={`${currentPage.slug}#${item.id}`}
                      value={`${currentPage.slug}#${item.id}`}
                      onSelect={() => navigateTo(currentPage.slug, item.id)}
                      className="flex cursor-default select-none items-center gap-2.5 rounded-lg px-3 py-2 text-body outline-none data-selected:bg-accent"
                    >
                      <Hash
                        aria-hidden="true"
                        className="size-3.5 shrink-0 text-muted-foreground"
                      />
                      <span
                        className={
                          item.depth >= 3
                            ? "min-w-0 flex-1 truncate pl-3 text-muted-foreground"
                            : "min-w-0 flex-1 truncate"
                        }
                      >
                        {item.title}
                      </span>
                    </CommandPrimitive.Item>
                  ))}
                </CommandPrimitive.Group>
              ) : (
                <div className="px-5 py-8 text-center text-caption text-muted-foreground">
                  {t(($) => $.search.type_to_search)}
                </div>
              )
            ) : results.length === 0 ? (
              searchIndexQuery.isPending ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <CommandPrimitive.Empty className="py-10 text-center text-body text-muted-foreground">
                  {t(($) => $.search.empty)}
                </CommandPrimitive.Empty>
              )
            ) : (
              <CommandPrimitive.Group
                heading={`${t(($) => $.search.results_heading)} · ${t(($) => $.search.results_count, { count: allMatches.length })}`}
                className={GROUP_CLASS}
              >
                {results.map((result) => {
                  const { entry, snippet, highlightQuery } = result;
                  const value = entry.anchor
                    ? `${entry.slug}#${entry.anchor}`
                    : entry.slug;
                  return (
                    <CommandPrimitive.Item
                      key={value}
                      value={value}
                      onSelect={() => navigateTo(entry.slug, entry.anchor)}
                      className="flex cursor-default select-none flex-col gap-1 rounded-lg px-3 py-2.5 text-body outline-none data-selected:bg-accent"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {entry.anchor ? (
                          <Hash
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                        ) : (
                          <FileText
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate font-medium">
                          <HighlightText text={entry.title} query={highlightQuery} />
                          {entry.section ? (
                            <>
                              <span className="font-normal text-muted-foreground">
                                {" › "}
                              </span>
                              <HighlightText
                                text={entry.section}
                                query={highlightQuery}
                              />
                            </>
                          ) : null}
                        </span>
                        {entry.group ? (
                          <span className="ml-auto shrink-0 text-caption text-muted-foreground">
                            {entry.group}
                          </span>
                        ) : null}
                      </div>
                      {snippet ? (
                        <p className="line-clamp-2 pl-[22px] text-caption text-muted-foreground">
                          <HighlightText text={snippet} query={highlightQuery} />
                        </p>
                      ) : null}
                    </CommandPrimitive.Item>
                  );
                })}
              </CommandPrimitive.Group>
            )}
          </CommandPrimitive.List>
        </CommandPrimitive>
      </DialogContent>
    </Dialog>
  );
}
