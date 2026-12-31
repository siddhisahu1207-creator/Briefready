import { Check, Copy, Lock } from 'lucide-react';
import { useState } from 'react';
import type { EditableBriefFields, ScopeBrief } from '../types';
import {
  formatChecklistMarkdown,
  formatFullBriefMarkdown,
  formatQuestionsForClient,
} from '../utils/formatters';

interface BriefEditorPanelProps {
  brief: ScopeBrief;
  onUpdateTitle: (title: string) => void;
  onUpdateEditable: (next: EditableBriefFields) => void;
}

export function BriefEditorPanel({
  brief,
  onUpdateTitle,
  onUpdateEditable,
}: BriefEditorPanelProps) {
  const [copiedKey, setCopiedKey] = useState<'brief' | 'checklist' | 'questions' | null>(null);

  const copyText = async (key: 'brief' | 'checklist' | 'questions', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const toggleChecklist = (id: string) => {
    const next = brief.editable.checklist.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item,
    );
    onUpdateEditable({ ...brief.editable, checklist: next });
  };

  const openQuestions = brief.risks.filter((r) => !r.resolved);
  const missingItems = brief.requirements.filter((r) => r.status === 'Missing');

  return (
    <div className="space-y-6">
      {/* Copy actions row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <p className="text-xs text-slate-500">
          Editable draft · Unverified fields stay <span className="font-medium text-slate-800">To be confirmed</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => copyText('questions', formatQuestionsForClient(brief.risks, brief.projectTitle))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            {copiedKey === 'questions' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-500" />
            )}
            {copiedKey === 'questions' ? 'Copied questions' : 'Copy questions'}
          </button>
          <button
            type="button"
            onClick={() => copyText('checklist', formatChecklistMarkdown(brief))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            {copiedKey === 'checklist' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-500" />
            )}
            {copiedKey === 'checklist' ? 'Copied checklist' : 'Copy checklist'}
          </button>
          <button
            type="button"
            onClick={() => copyText('brief', formatFullBriefMarkdown(brief))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700"
          >
            {copiedKey === 'brief' ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedKey === 'brief' ? 'Copied brief' : 'Copy client brief'}
          </button>
        </div>
      </div>

      {/* Editable brief fields */}
      <div className="space-y-4">
        <div>
          <label htmlFor="brief-title-input" className="block text-xs font-semibold text-slate-700">
            Project title
          </label>
          <input
            id="brief-title-input"
            type="text"
            value={brief.projectTitle}
            onChange={(e) => onUpdateTitle(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 transition-colors focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="brief-summary-input" className="block text-xs font-semibold text-slate-700">
            Executive summary
          </label>
          <textarea
            id="brief-summary-input"
            rows={3}
            value={brief.editable.executiveSummary}
            onChange={(e) =>
              onUpdateEditable({ ...brief.editable, executiveSummary: e.target.value })
            }
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 transition-colors focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="brief-timeline-input" className="block text-xs font-semibold text-slate-700">
              Target timeline / launch date
            </label>
            <input
              id="brief-timeline-input"
              type="text"
              value={brief.editable.timeline}
              onChange={(e) =>
                onUpdateEditable({ ...brief.editable, timeline: e.target.value })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="brief-budget-input" className="block text-xs font-semibold text-slate-700">
              Budget range
            </label>
            <input
              id="brief-budget-input"
              type="text"
              value={brief.editable.budget}
              onChange={(e) =>
                onUpdateEditable({ ...brief.editable, budget: e.target.value })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="brief-content-input" className="block text-xs font-semibold text-slate-700">
              Content &amp; asset ownership
            </label>
            <input
              id="brief-content-input"
              type="text"
              value={brief.editable.contentOwnership}
              onChange={(e) =>
                onUpdateEditable({ ...brief.editable, contentOwnership: e.target.value })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="brief-revisions-input" className="block text-xs font-semibold text-slate-700">
              Revisions &amp; definition of done
            </label>
            <input
              id="brief-revisions-input"
              type="text"
              value={brief.editable.revisionPolicy}
              onChange={(e) =>
                onUpdateEditable({ ...brief.editable, revisionPolicy: e.target.value })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Deliverables Checklist */}
      <div className="border-t border-slate-200 pt-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Deliverables checklist
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {brief.editable.checklist.filter((i) => i.checked).length} / {brief.editable.checklist.length} checked
          </span>
        </div>

        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {brief.editable.checklist.length === 0 ? (
            <li className="px-4 py-5 text-xs text-slate-500">
              No verbatim deliverables have been verified yet.
            </li>
          ) : (
            brief.editable.checklist.map((item) => (
              <li key={item.id} className="flex items-start gap-3 px-4 py-3">
                <input
                  id={`chk-${item.id}`}
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => toggleChecklist(item.id)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor={`chk-${item.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <div className="flex items-center gap-2 text-sm">
                    <span
                      className={`font-medium ${
                        item.checked ? 'text-slate-900' : 'text-slate-600'
                      }`}
                    >
                      {item.label}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        item.status === 'Confirmed' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  {item.quote ? (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  ) : null}
                </label>
              </li>
            ))
          )}

          {/* Missing items are locked open to honor the No Unsupported Requirement Rule */}
          {missingItems.map((m) => (
            <li
              key={`locked-${m.id}`}
              className="flex items-start gap-3 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-500"
            >
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <div className="flex-1">
                <span className="font-medium text-slate-700">{m.requirement}</span>{' '}
                <span aria-hidden="true">·</span>{' '}
                <span className="text-red-700 font-medium">To be confirmed</span>{' '}
                <span className="text-slate-400">(cannot promote without client quote)</span>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Prioritized Polite Questions */}
      <div className="border-t border-slate-200 pt-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Polite questions ready for client
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {openQuestions.length} open
          </span>
        </div>

        {openQuestions.length === 0 ? (
          <p className="text-sm text-emerald-700">
            All flagged questions have been marked resolved.
          </p>
        ) : (
          <ol className="space-y-3">
            {openQuestions.map((r, index) => (
              <li
                key={r.id}
                className="flex gap-3 border-b border-slate-100 pb-3 last:border-b-0"
              >
                <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 pt-0.5">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        r.impact === 'High'
                          ? 'text-red-700'
                          : r.impact === 'Medium'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {r.impact} impact
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">{r.ruleName}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-900">{r.question}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Why it matters: {r.whyItMatters}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Out of Scope / Notes */}
      <div className="border-t border-slate-200 pt-5">
        <label htmlFor="brief-oos-input" className="block text-xs font-semibold text-slate-700">
          Out of scope &amp; assumption notes
        </label>
        <textarea
          id="brief-oos-input"
          rows={2}
          value={brief.editable.outOfScopeNotes}
          onChange={(e) =>
            onUpdateEditable({ ...brief.editable, outOfScopeNotes: e.target.value })
          }
          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
        />
      </div>
    </div>
  );
}
