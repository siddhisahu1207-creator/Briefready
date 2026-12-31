import { ArrowRight, Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SAMPLE_REQUESTS } from '../data/samples';
import type { ChangeType, DiffItem, ScopeBrief, ScopeDiffResult } from '../types';
import { HighlightedText, type HighlightSpan } from './HighlightedText';

interface ScopeDiffViewProps {
  baseBrief: ScopeBrief | null;
  pendingDiff: ScopeDiffResult | null;
  isLoading: boolean;
  error: string | null;
  followupDraft: string;
  onChangeFollowupDraft: (text: string) => void;
  onRunDiff: (followupText: string) => void;
  onAcceptChanges: () => void;
  onDeclineChanges: () => void;
  onGoToWorkspace: () => void;
}

const CHANGE_TEXT_COLOR: Record<ChangeType, string> = {
  Added: 'text-emerald-700',
  Changed: 'text-amber-700',
  Removed: 'text-red-700',
  Unchanged: 'text-slate-500',
  Blocked: 'text-amber-800',
};

export function ScopeDiffView({
  baseBrief,
  pendingDiff,
  isLoading,
  error,
  followupDraft,
  onChangeFollowupDraft,
  onRunDiff,
  onAcceptChanges,
  onDeclineChanges,
  onGoToWorkspace,
}: ScopeDiffViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(true);

  const highlightSpans = useMemo<HighlightSpan[]>(() => {
    if (!pendingDiff) return [];
    const spans: HighlightSpan[] = [];
    for (const item of pendingDiff.changes) {
      if (!item.verified || item.startOffset === null || item.endOffset === null) continue;
      if (item.changeType === 'Added' || item.changeType === 'Changed' || item.changeType === 'Removed') {
        spans.push({
          id: item.id,
          start: item.startOffset,
          end: item.endOffset,
          tone:
            item.changeType === 'Added'
              ? 'added'
              : item.changeType === 'Changed'
                ? 'changed'
                : 'removed',
          label: `${item.changeType}: ${item.requirement}`,
        });
      }
    }
    return spans;
  }, [pendingDiff]);

  if (!baseBrief) {
    return (
      <section className="mx-auto max-w-[1440px] px-6 py-16">
        <div className="mx-auto max-w-lg text-center">
          <h1 className="font-display text-2xl font-bold text-slate-950">
            Scope Change Detector
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Save a baseline brief (v1) in the Workspace first. Then paste any follow-up email or chat message here to detect Added, Changed, and Removed items without overwriting v1.
          </p>
          <button
            type="button"
            onClick={onGoToWorkspace}
            className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            Open Workspace
          </button>
        </div>
      </section>
    );
  }

  const matchingSample =
    SAMPLE_REQUESTS.find((s) =>
      baseBrief.projectTitle.toLowerCase().includes(s.title.split(' ')[0].toLowerCase()),
    ) ?? SAMPLE_REQUESTS[0];

  const allRows: DiffItem[] = pendingDiff
    ? showUnchanged
      ? [...pendingDiff.changes, ...pendingDiff.unchanged]
      : pendingDiff.changes
    : [];

  return (
    <section className="mx-auto max-w-[1440px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-blue-700">
            Stage 02 · Protecting saved Brief v{baseBrief.version}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-950">
            Scope Change Detector
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Paste a follow-up client message to flag Added, Changed, and Removed scope items. Brief v{baseBrief.version} is never silently overwritten.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>Requires your explicit approval before saving v{baseBrief.version + 1}</span>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)]">
        {/* Left: Follow-Up Input / Highlighted View */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="followup-message-input"
                className="font-display text-sm font-semibold text-slate-900"
              >
                Follow-up client message
              </label>
              <button
                type="button"
                onClick={() => onChangeFollowupDraft(matchingSample.sampleFollowup)}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Load sample follow-up
              </button>
            </div>

            <textarea
              id="followup-message-input"
              rows={5}
              value={followupDraft}
              onChange={(e) => onChangeFollowupDraft(e.target.value)}
              placeholder='Paste a follow-up email or chat message (e.g., "Also add login and online payment with Stripe.")'
              className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />

            {error ? (
              <p className="mt-3 text-xs font-medium text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 tabular-nums">
                {followupDraft.length} characters · Compared against v{baseBrief.version}
              </span>
              <button
                type="button"
                disabled={isLoading || followupDraft.trim().length < 4}
                onClick={() => onRunDiff(followupDraft)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Comparing against v{baseBrief.version}…
                  </>
                ) : (
                  <>
                    Compare with v{baseBrief.version}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {pendingDiff ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Verified follow-up quotes
                </h2>
                <span className="text-xs text-slate-500">Click any highlight to inspect</span>
              </div>
              <HighlightedText
                text={pendingDiff.followupText}
                spans={highlightSpans}
                activeId={selectedId}
                onSelectSpan={setSelectedId}
              />
            </div>
          ) : null}
        </div>

        {/* Right: Scope Change Report + Explicit Approval Gate */}
        <div className="space-y-4">
          {!pendingDiff ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/40 px-6 py-14 text-center">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Ready to inspect scope changes
              </h2>
              <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">
                Paste a follow-up message on the left to see exact Added, Changed, Removed, and Unchanged items verified against v{baseBrief.version}.
              </p>
            </div>
          ) : (
            <>
              {/* Diff Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                  <span className="text-emerald-700">{pendingDiff.counts.added} Added</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-amber-700">{pendingDiff.counts.changed} Changed</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-red-700">{pendingDiff.counts.removed} Removed</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-500">{pendingDiff.counts.unchanged} Unchanged</span>
                  {pendingDiff.counts.blocked > 0 ? (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-amber-800">{pendingDiff.counts.blocked} Blocked</span>
                    </>
                  ) : null}
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={showUnchanged}
                    onChange={(e) => setShowUnchanged(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                  />
                  Show unchanged
                </label>
              </div>

              {/* Change List */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="grid grid-cols-[minmax(0,1fr)_96px_74px] items-center gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold text-slate-600">
                  <span>Scope item &amp; quote comparison</span>
                  <span>Change</span>
                  <span className="text-right">Impact</span>
                </div>

                {allRows.length === 0 ? (
                  <div className="px-4 py-10 text-center text-sm text-slate-500">
                    No scope changes detected in this follow-up message.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {allRows.map((item) => {
                      const isSelected = selectedId === item.id;
                      const isUnchanged = item.changeType === 'Unchanged';
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className={`grid w-full grid-cols-[minmax(0,1fr)_96px_74px] items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                              isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                            } ${isUnchanged ? 'opacity-75' : ''}`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900">
                                {item.requirement}
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                                {item.summary}
                              </p>
                              {item.changeType === 'Changed' && item.previousQuote ? (
                                <p className="mt-1.5 font-mono text-[11px] text-slate-400 line-through">
                                  v{baseBrief.version}: &ldquo;{item.previousQuote}&rdquo;
                                </p>
                              ) : null}
                              {item.newQuote ? (
                                <p className="mt-0.5 font-mono text-[12px] text-slate-800">
                                  &ldquo;{item.newQuote}&rdquo;
                                </p>
                              ) : null}
                              {item.vagueTerms.length > 0 ? (
                                <p className="mt-1 text-[11px] text-amber-800">
                                  Vague wording flagged: {item.vagueTerms.join(', ')} (saved as Unclear in v{pendingDiff.proposedVersion})
                                </p>
                              ) : null}
                            </div>

                            <span
                              className={`pt-0.5 text-xs font-semibold ${CHANGE_TEXT_COLOR[item.changeType]}`}
                            >
                              {item.changeType}
                            </span>

                            <span className="pt-0.5 text-right text-xs text-slate-600">
                              {item.impact}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Explicit Approval Decision Bar (Slide 5 Flowchart Gate) */}
              <div className="rounded-xl border border-slate-200 bg-slate-950 p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-400">
                      Accept changes? Brief v{baseBrief.version} remains preserved in history.
                    </p>
                    <p className="mt-1 font-display text-sm font-semibold">
                      Proposed Brief v{pendingDiff.proposedVersion} readiness:{' '}
                      <span
                        className={
                          pendingDiff.proposedReadiness.status === 'Defined'
                            ? 'text-emerald-400'
                            : pendingDiff.proposedReadiness.status === 'Needs review'
                              ? 'text-amber-300'
                              : 'text-red-300'
                        }
                      >
                        {pendingDiff.proposedReadiness.status}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onDeclineChanges}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800"
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline (keep v{baseBrief.version})
                    </button>
                    <button
                      type="button"
                      onClick={onAcceptChanges}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept &amp; save v{pendingDiff.proposedVersion}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
