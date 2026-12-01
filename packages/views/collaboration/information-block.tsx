import { useId, useRef, useState } from "react";
import { CollaborationInformationEstimateSchema, collaborationInformationTextValid,
  type CollaborationInformationBlock as InformationBlock, type CollaborationInformationRepairBasis as InformationRepairBasis, type CollaborationInformationRepairContext } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Input } from "@multica/ui/components/ui/input";
import { Textarea } from "@multica/ui/components/ui/textarea";
import { useLocale, useT } from "../i18n";
import { useCollaborationLabels } from "./labels";
import { informationEstimateFromLocal, informationEstimateLocalValue } from "./information-estimate";

export function CollaborationInformationBlock({ block }: { block?: InformationBlock }) {
  const { t } = useT("collaboration"); const locale = useLocale();
  if (block?.state !== "complete") return <p className="text-caption text-muted-foreground">{block === undefined ? t(($) => $.information.metadata.unknown) : block.state === "legacy"
    ? t(($) => $.information.metadata.legacy) : t(($) => $.information.metadata.unavailable)}</p>;
  return <dl className="space-y-3 text-body [overflow-wrap:anywhere]">
    <div><dt className="text-caption text-muted-foreground">{t(($) => $.information.metadata.condition)}</dt><dd className="whitespace-pre-wrap">{block.unblock_condition}</dd></div>
    <div><dt className="text-caption text-muted-foreground">{t(($) => $.information.metadata.estimate)}</dt><dd><time dateTime={block.estimated_resolution_at}>{new Date(block.estimated_resolution_at).toLocaleString(locale)}</time></dd></div>
  </dl>;
}

export function CollaborationInformationFields({ condition, estimate, required, onCondition, onEstimate, onIncomplete, replyTimeOnly = false }: {
  condition: string; estimate: string; required: boolean; onCondition: (value: string) => void; onEstimate: (value: string) => void;
  onIncomplete?: (value: boolean) => void; replyTimeOnly?: boolean;
}) {
  const { t } = useT("collaboration"); const id = useId();
  const [incompleteEstimate, setIncompleteEstimate] = useState(false);
  const [replyTimeOpen, setReplyTimeOpen] = useState(estimate !== "");
  const estimateInput = useRef<HTMLInputElement>(null);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const badCondition = condition !== "" && !collaborationInformationTextValid(condition);
  const badEstimate = incompleteEstimate || estimate !== "" && !CollaborationInformationEstimateSchema.safeParse(estimate).success;
  const timeField = <div className="space-y-2"><label htmlFor={`${id}-estimate`} className="text-body">{replyTimeOnly ? t(($) => $.information.metadata.replyTime) : t(($) => $.information.metadata.estimate)}</label>{required && <span aria-hidden="true" className="ml-1 text-caption text-muted-foreground">{t(($) => $.information.metadata.required)}</span>}
    {/* Native segments stay mounted while the optional time is collapsed. Only
        an actual edit replaces a restored instant, including its precision. */}
    <Input ref={estimateInput} id={`${id}-estimate`} type="datetime-local" step="any" defaultValue={informationEstimateLocalValue(estimate)} required={required} aria-invalid={badEstimate || undefined}
      aria-describedby={`${id}-estimate-hint${badEstimate ? ` ${id}-estimate-error` : ""}`} onInput={(event) => {
        setIncompleteEstimate(event.currentTarget.validity.badInput);
        onIncomplete?.(event.currentTarget.validity.badInput);
      }} onChange={(event) => {
        setIncompleteEstimate(event.target.validity.badInput);
        onIncomplete?.(event.target.validity.badInput);
        onEstimate(informationEstimateFromLocal(event.target.value) ?? event.target.value);
      }} className="min-h-11 min-w-0 [color-scheme:light] dark:[color-scheme:dark]" />
    <p id={`${id}-estimate-hint`} className="text-caption text-muted-foreground">{t(($) => $.information.metadata.estimateHint, { zone })}</p>
    {badEstimate && <p id={`${id}-estimate-error`} role="alert" className="text-caption text-destructive">{t(($) => $.information.metadata.invalidEstimate)}</p>}
    {replyTimeOnly && (estimate !== "" || incompleteEstimate) && <Button type="button" variant="ghost" className="min-h-11" onClick={() => {
      if (estimateInput.current) estimateInput.current.value = "";
      setIncompleteEstimate(false); onIncomplete?.(false); onEstimate("");
    }}>{t(($) => $.information.metadata.clearReplyTime)}</Button>}
  </div>;
  if (replyTimeOnly) return <details open={replyTimeOpen} onToggle={(event) => setReplyTimeOpen(event.currentTarget.open)} className="min-w-0 space-y-3">
    <summary className="cursor-pointer rounded-sm py-2 text-body text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11">{t(($) => $.information.metadata.optionalReplyTime)}</summary>
    {timeField}
  </details>;
  return <>
    <p className="text-caption text-muted-foreground">{required ? t(($) => $.information.metadata.requiredPair) : t(($) => $.information.metadata.optionalPair)}</p>
    <div className="space-y-2"><label htmlFor={`${id}-condition`} className="text-body">{t(($) => $.information.metadata.condition)}</label>{required && <span aria-hidden="true" className="ml-1 text-caption text-muted-foreground">{t(($) => $.information.metadata.required)}</span>}
      <Textarea id={`${id}-condition`} value={condition} required={required} aria-invalid={badCondition || undefined}
        aria-describedby={badCondition ? `${id}-condition-error` : undefined} onChange={(event) => onCondition(event.target.value)} />
      {badCondition && <p id={`${id}-condition-error`} role="alert" className="text-caption text-destructive">{t(($) => $.information.metadata.invalidText)}</p>}
    </div>
    {timeField}
  </>;
}

export function CollaborationInformationRepairBasis({ context, selected, onSelect }: {
  context?: CollaborationInformationRepairContext; selected: InformationRepairBasis | null;
  onSelect: (value: InformationRepairBasis) => void;
}) {
  const { t } = useT("collaboration"); const id = useId(); const labels = useCollaborationLabels();
  if (!context) return null;
  const pending = context.pending_submission, historical = context.historical_origin;
  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-body">{t(($) => $.information.repair.basis)}</legend>
    {pending ? <label className="flex min-h-11 items-start gap-3 py-2 text-body [overflow-wrap:anywhere]">
      <input type="radio" name={id} checked={selected?.kind === "pending_submission" && selected.submission_id === pending.submission_id && selected.submission_event_id === pending.submission_event_id} onChange={() => onSelect({ kind: "pending_submission", submission_id: pending.submission_id, submission_event_id: pending.submission_event_id })} className="mt-1 shrink-0 accent-primary" />
      <span>{t(($) => $.information.repair.pendingBasis)}<span className="mt-1 block select-text text-caption text-muted-foreground">{pending.submission_id}</span></span>
    </label> : <>
      {historical && <label className="flex min-h-11 items-start gap-3 py-2 text-body [overflow-wrap:anywhere]">
        <input type="radio" name={id} checked={selected?.kind === "historical_information" && selected.origin_request_id === historical.origin_request_id && selected.origin_event_id === historical.origin_event_id} onChange={() => onSelect({ kind: "historical_information", origin_request_id: historical.origin_request_id, origin_event_id: historical.origin_event_id })} className="mt-1 shrink-0 accent-primary" />
        <span>{t(($) => $.information.repair.historicalBasis, { status: labels.status(historical.status) })}<span className="mt-1 block select-text text-caption text-muted-foreground">{historical.origin_request_id}</span></span>
      </label>}
      {context.human_selection_allowed && <label className="flex min-h-11 items-start gap-3 py-2 text-body">
        <input type="radio" name={id} checked={selected?.kind === "human_selected"} onChange={() => onSelect({ kind: "human_selected" })} className="mt-1 shrink-0 accent-primary" />
        <span>{t(($) => $.information.repair.humanBasis)}</span>
      </label>}
    </>}
    <p className="text-caption text-muted-foreground">{t(($) => $.information.repair.separateRequest)}</p>
  </fieldset>;
}
