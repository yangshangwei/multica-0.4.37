import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { personalWorkMaterialSelection, personalWorkMaterialsOptions, previewPersonalWorkMaterials,
  type CollaborationIssue, type CollaborationScope, type PersonalWorkMaterialSelection, type PersonalWorkSourceRef } from "@multica/core/collaboration";
import { Button } from "@multica/ui/components/ui/button";
import { Checkbox } from "@multica/ui/components/ui/checkbox";
import { useT } from "../i18n";
import { KnowledgeSourcePicker } from "./knowledge-source-picker";
import { KnowledgeSelect } from "./knowledge-controls";

/** Source text remains in protected Query data until the user explicitly copies the preview. */
export function PersonalWorkMaterials({ scope, issue, description, sources, observedVersions, disabled, onConfirm, onCancel }: {
  scope: CollaborationScope; issue: CollaborationIssue; description: string; sources: PersonalWorkSourceRef[]; disabled: boolean;
  observedVersions: string[];
  onConfirm: (description: string, sources: PersonalWorkSourceRef[], observedVersions: string[]) => void; onCancel: () => void;
}) {
  const { t } = useT("collaboration");
  const client = useQueryClient();
  const [selected, setSelected] = useState<PersonalWorkMaterialSelection[]>(() => personalWorkMaterialSelection(issue.id, sources));
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [accepted, setAccepted] = useState<string | null>(null);
  const query = useQuery({ ...personalWorkMaterialsOptions(client, scope, issue.id, selected), enabled: selected.length > 0 && !disabled });
  const materials = !query.isError ? query.data : undefined;
  const finalText = materials ? previewPersonalWorkMaterials(description, materials, mode) : description;
  const identity = JSON.stringify([description, selected, mode, materials?.map((item) => [item.reference, item.latestVersion])]);
  const hasNewer = materials?.some((item) => item.reference.version !== item.latestVersion) === true;
  const retained = mode === "append" ? sources.filter((source) => !materials?.some((item) => JSON.stringify(item.reference) === JSON.stringify(source))) : [];
  const conflicting = retained.some((source) => materials?.some((item) => item.reference.kind === source.kind &&
    (source.kind === "memory" || item.reference.kind === "comment" && item.reference.comment_id === source.comment_id)));
  return <section className="min-w-0 space-y-4 rounded-md border border-border p-4" aria-label={t(($) => $.personalWork.materials)}>
    <KnowledgeSourcePicker scope={scope} issue={issue} selected={selected} disabled={disabled} onChange={(next) => {
      setAccepted(null); setSelected(next.filter((source): source is PersonalWorkMaterialSelection => source.kind === "memory" || source.kind === "comment"));
    }} />
    {query.isFetching && <p role="status">{t(($) => $.personalWork.materialsLoading)}</p>}
    {query.isError && <div role="alert"><p>{t(($) => $.personalWork.materialsUnavailable)}</p><Button type="button" variant="outline" onClick={() => void query.refetch()}>{t(($) => $.personalWork.refresh)}</Button></div>}
    {materials?.map((item, index) => <section key={JSON.stringify(item.reference)} className="space-y-2">
      <h4 className="text-body font-medium">{item.reference.kind === "memory" ? t(($) => $.memory.title) : t(($) => $.knowledge.comment)} · {t(($) => $.knowledge.version, { version: item.reference.version })}</h4>
      <pre className="max-h-60 overflow-auto whitespace-pre-wrap font-sans text-body [overflow-wrap:anywhere]" data-source-preview={index}>{item.content}</pre>
    </section>)}
    <KnowledgeSelect label={t(($) => $.personalWork.copyMode)} value={mode} disabled={disabled} items={[
      { value: "append", label: t(($) => $.personalWork.appendMaterials) }, { value: "replace", label: t(($) => $.personalWork.replaceMaterials) },
    ]} onChange={(value) => { if (value === "append" || value === "replace") { setMode(value); setAccepted(null); } }} />
    {conflicting && <p role="alert">{t(($) => $.personalWork.replaceVersion)}</p>}
    {materials && <><p className="text-body font-medium">{t(($) => $.personalWork.finalText)}</p>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-sans text-body [overflow-wrap:anywhere]">{finalText}</pre>
      {hasNewer && <p role="status" className="text-caption">{t(($) => $.personalWork.newerSource)}</p>}
      <label className="flex items-start gap-2 text-body"><Checkbox checked={accepted === identity} disabled={disabled || query.isFetching} onCheckedChange={(checked) => setAccepted(checked ? identity : null)} />{t(($) => $.personalWork.copyConsent)}</label>
    </>}
    <div className="flex flex-wrap gap-2"><Button type="button" disabled={disabled || conflicting || !materials?.length || query.isFetching || accepted !== identity || retained.length + (materials?.length ?? 0) > 32} onClick={() => {
      if (materials?.length && !conflicting && !query.isError && !query.isFetching && accepted === identity) onConfirm(finalText, [...retained, ...materials.map((item) => item.reference)],
        [...retained.map((source) => observedVersions[sources.indexOf(source)] ?? source.version), ...materials.map((item) => item.latestVersion)]);
    }}>{t(($) => $.personalWork.copyMaterials)}</Button>
      {sources.length > 0 && <Button type="button" variant="outline" disabled={disabled} onClick={() => onConfirm(description, [], [])}>{t(($) => $.personalWork.clearSources)}</Button>}
      <Button type="button" variant="outline" disabled={disabled} onClick={onCancel}>{t(($) => $.personalWork.cancel)}</Button></div>
  </section>;
}
