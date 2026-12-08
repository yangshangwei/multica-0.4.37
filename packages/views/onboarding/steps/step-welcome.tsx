"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  Code2,
  Download,
  FileText,
  GitBranch,
  Inbox,
  Layers,
  LayoutGrid,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useConfigStore } from "@multica/core/config";
import { Button, buttonVariants } from "@multica/ui/components/ui/button";
import { MulticaIcon } from "@multica/ui/components/common/multica-icon";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@multica/ui/components/ui/tabs";
import { cn } from "@multica/ui/lib/utils";
import { DragStrip } from "@multica/views/platform";
import { useLocale, useT } from "../../i18n";
import styles from "./step-welcome.module.css";

// Illustrative roster from builtin_squad_templates.go. The live catalog requires
// workspace membership, so this pre-workspace introduction performs no reads.
const SQUADS = [
  {
    key: "feature_delivery",
    roles: ["product_analyst", "architect", "implementer", "qa_engineer", "code_reviewer"],
  },
  {
    key: "bug_fix",
    roles: ["product_analyst", "qa_engineer", "diagnostician", "implementer"],
  },
  { key: "discovery", roles: ["product_analyst", "architect"] },
] as const;

const ROLE_ICONS = {
  product_analyst: FileText,
  architect: Layers,
  implementer: Code2,
  qa_engineer: Check,
  code_reviewer: ShieldCheck,
  diagnostician: Search,
} satisfies Record<string, LucideIcon>;

const WORKFLOW = [
  { key: "triage", Icon: Inbox },
  { key: "iterations", Icon: RefreshCw },
  { key: "collaboration", Icon: Users },
  { key: "market", Icon: LayoutGrid },
] as const;
const MARKET_CATEGORIES = ["mcp", "skills", "squads", "agents"] as const;

/** Shared one-shot introduction; the platform owns setup, skip and cancellation. */
export function StepWelcome({
  onNext,
  onSkip,
  onCancel,
  headerTrailing,
  isWeb = false,
}: {
  onNext: () => void | Promise<void>;
  onSkip?: () => void | Promise<void>;
  onCancel?: () => void;
  headerTrailing?: ReactNode;
  isWeb?: boolean;
}) {
  const { t } = useT("onboarding");
  const locale = useLocale();
  const downloadUrl = useConfigStore((s) => s.desktopDownloadUrl);
  const previewTitleId = useId();
  const marketId = useId();
  const marketTitleId = useId();
  const marketHeadingRef = useRef<HTMLHeadingElement>(null);
  const marketOpenerRef = useRef<HTMLButtonElement>(null);
  const [marketOpen, setMarketOpen] = useState(false);
  const [pending, setPending] = useState<"next" | "skip" | null>(null);

  useEffect(() => {
    // Explicit discovery also brings the overview into view on narrow screens.
    if (marketOpen) marketHeadingRef.current?.focus();
  }, [marketOpen]);

  const toggleMarket = (opener: HTMLButtonElement) => {
    marketOpenerRef.current = opener;
    setMarketOpen(!marketOpen);
  };

  const closeMarket = () => {
    setMarketOpen(false);
    marketOpenerRef.current?.focus();
  };

  const handleNext = async () => {
    if (pending) return;
    setPending("next");
    try {
      await onNext();
    } finally {
      setPending(null);
    }
  };

  const handleSkip = async () => {
    if (pending || !onSkip) return;
    setPending("skip");
    try {
      await onSkip();
    } finally {
      setPending(null);
    }
  };

  return (
    <div lang={locale} className={cn("animate-onboarding-enter", styles.welcome)}>
      <DragStrip />
      <header className={styles.header}>
        <div className={styles.brand} role="img" aria-label={`${t(($) => $.welcome.wordmark)}+`}>
          <MulticaIcon className="size-7" noSpin />
          <span className={styles.wordmark} aria-hidden="true">
            <span>{t(($) => $.welcome.wordmark)}</span>
            <svg className={styles.brandPlus} viewBox="0 0 20 20" aria-hidden="true">
              <path d="M8.4 2h3.2v6.4H18v3.2h-6.4V18H8.4v-6.4H2V8.4h6.4Z" />
            </svg>
          </span>
        </div>
        <p className={styles.headerNote}>{t(($) => $.welcome.header_note)}</p>
        <div className={styles.headerActions}>
          {onCancel && (
            <Button variant="ghost" className={styles.cancel} onClick={onCancel} disabled={pending !== null}>
              {t(($) => $.common.cancel)}
              <X className="size-4" aria-hidden />
            </Button>
          )}
          {headerTrailing}
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.hero}>
          <div className={styles.intro}>
            <h1 className={styles.headline}>
              {t(($) => $.welcome.headline_line1)}
              <br />
              {t(($) => $.welcome.headline_line2)}
              <em>{t(($) => $.welcome.headline_emphasis)}</em>
            </h1>
            <p className={styles.lede}>{t(($) => $.welcome.lede)}</p>
            <div className={styles.actions}>
              {isWeb && downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ size: "lg" }), styles.setupButton)}
                >
                  <Download className="size-4" aria-hidden />
                  {t(($) => $.welcome.download_desktop)}
                </a>
              )}
              <Button
                size="lg"
                className={styles.setupButton}
                variant={isWeb && downloadUrl ? "outline" : "default"}
                onClick={handleNext}
                disabled={pending !== null}
              >
                {pending === "next" && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {isWeb ? t(($) => $.welcome.continue_on_web) : t(($) => $.welcome.start_setup)}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
              <Button
                variant="ghost"
                className={styles.marketAction}
                aria-expanded={marketOpen}
                aria-controls={marketId}
                onClick={(event) => toggleMarket(event.currentTarget)}
              >
                {t(($) => $.welcome.explore_market)}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
            <p className={styles.setupNote}>
              {!isWeb
                ? t(($) => $.welcome.lede_desktop)
                : downloadUrl
                  ? t(($) => $.welcome.lede_web)
                  : t(($) => $.welcome.lede_web_no_desktop)}
            </p>
            {onSkip && (
              <Button variant="ghost" className={styles.skip} onClick={handleSkip} disabled={pending !== null}>
                {pending === "skip" && <Loader2 className="size-4 animate-spin" aria-hidden />}
                {t(($) => $.welcome.skip_existing)}
              </Button>
            )}
            <div className={styles.proof}>
              <Check className="size-4" aria-hidden />
              <span>{t(($) => $.welcome.role_proof)}</span>
              <span>{t(($) => $.welcome.squad_proof)}</span>
            </div>
          </div>

          <section className={styles.teamStage} aria-labelledby={previewTitleId}>
            <div className={styles.sectionHeading}>
              <h2 id={previewTitleId}>{t(($) => $.welcome.preview_title)}</h2>
              <p>{t(($) => $.welcome.preview_label)}</p>
            </div>
            <Tabs defaultValue="feature_delivery" className={styles.tabs}>
              <TabsList variant="line" activateOnFocus={false} className={styles.tabList} aria-labelledby={previewTitleId}>
                {SQUADS.map(({ key }) => (
                  <TabsTrigger key={key} value={key} className={styles.tab}>
                    {t(($) => $.welcome.squads[key].title)}
                  </TabsTrigger>
                ))}
              </TabsList>
              {SQUADS.map(({ key, roles }) => (
                <TabsContent key={key} value={key} className={styles.panel}>
                  <div className={styles.leader}>
                    <span className={cn(styles.roleIcon, styles.leaderIcon)} aria-hidden><GitBranch /></span>
                    <div>
                      <div className={styles.leaderTitle}>
                        <h3>{t(($) => $.welcome.squads[key].leader)}</h3>
                        <span className={styles.coordinator}>{t(($) => $.welcome.coordinator)}</span>
                      </div>
                      <p>{t(($) => $.welcome.squads[key].description)}</p>
                    </div>
                  </div>
                  <div className={styles.connector} aria-hidden />
                  <ul className={styles.members}>
                    {roles.map((role) => {
                      const Icon = ROLE_ICONS[role];
                      return (
                        <li key={role} className={styles.member}>
                          <span className={styles.roleIcon} data-role={role} aria-hidden><Icon /></span>
                          <div>
                            <strong>{t(($) => $.welcome.roles[role].title)}</strong>
                            <p>{t(($) => $.welcome.roles[role].description)}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </TabsContent>
              ))}
            </Tabs>
            <p className={styles.teamNote}>
              <Link2 className="size-4" aria-hidden />
              {t(($) => $.welcome.team_note)}
            </p>
            <Button
              variant="ghost"
              className={styles.marketStrip}
              aria-expanded={marketOpen}
              aria-controls={marketId}
              onClick={(event) => toggleMarket(event.currentTarget)}
            >
              <span className={styles.marketIcon} aria-hidden><Package className="size-6" /></span>
              <span className={styles.marketCopy}>
                <strong>{t(($) => $.welcome.market_title)}</strong>
                <span>{t(($) => $.welcome.market_description)}</span>
              </span>
              <ArrowRight className="size-4" aria-hidden />
            </Button>
            <section id={marketId} aria-labelledby={marketTitleId} hidden={!marketOpen} className={styles.marketDetails}>
              <div className={styles.sectionHeading}>
                <h3 id={marketTitleId} ref={marketHeadingRef} tabIndex={-1}>
                  {t(($) => $.welcome.market_overview_title)}
                </h3>
                <Button variant="ghost" className="h-11" onClick={closeMarket}>
                  {t(($) => $.common.close)}
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
              <p>{t(($) => $.welcome.market_overview_note)}</p>
              <div className={styles.marketCategories}>
                {MARKET_CATEGORIES.map((category) => (
                  <div key={category}>
                    <h4>{t(($) => $.welcome.market_categories[category].title)}</h4>
                    <p>{t(($) => $.welcome.market_categories[category].description)}</p>
                  </div>
                ))}
              </div>
            </section>
          </section>
        </div>

        <section className={styles.workflow}>
          <div className={styles.workflowIntro}>
            <h2>{t(($) => $.welcome.workflow_title)}</h2>
            <p>{t(($) => $.welcome.workflow_description)}</p>
          </div>
          <div className={styles.workflowItems}>
            {WORKFLOW.map(({ key, Icon }) => (
              <div key={key} className={styles.workflowItem}>
                <Icon className="size-5" aria-hidden />
                <div>
                  <h3>{t(($) => $.welcome.workflow[key].title)}</h3>
                  <p>{t(($) => $.welcome.workflow[key].description)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
        <footer className={styles.footer}>
          <p>{t(($) => $.welcome.helper_note)}</p>
          <p>{t(($) => $.welcome.example_note)}</p>
        </footer>
      </main>
    </div>
  );
}
