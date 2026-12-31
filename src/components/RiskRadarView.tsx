import { Check, Copy, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { RiskImpact, RiskRadarItem } from '../types';
import { formatQuestionsForClient } from '../utils/formatters';

interface RiskRadarViewProps {
  projectTitle: string;
  risks: RiskRadarItem[];
  onUpdateRisk: (riskId: string, patch: Partial<RiskRadarItem>) => void;
  onGoToWorkspace: () => void;
  hasBrief: boolean;
}

type ImpactFilter = 'All' | RiskImpact | 'Resolved';

const IMPACT_TEXT: Record<RiskImpact, string> = {
  High: 'text-red-700',
  Medium: 'text-amber-700',
  Low: 'text-slate-600',
};

export function RiskRadarView({
  projectTitle,
  risks,
  onUpdateRisk,
  onGoToWorkspace,
  hasBrief,
}: RiskRadarViewProps) {
  const [filter, setFilter] = useState<ImpactFilter>('All');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(risks[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return risks.filter((r) => {
      if (filter === 'Resolved' && !r.resolved) return false;
      if (filter !== 'All' && filter !== 'Resolved' && r.impact !== filter) return false;
      if (q) {
        return (
          r.decision.toLowerCase().includes(q) ||
          r.ruleName.toLowerCase().includes(q) ||
          r.whyItMatters.toLowerCase().includes(q) ||
          r.question.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [risks, filter, query]);

  const activeRisk =
    risks.find((r) => r.id === selectedId) ?? filtered[0] ?? risks[0] ?? null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!hasBrief) {
    return (
      <section className="mx-auto max-w-[1440px] px-6 py-16">
        <div className="mx-auto max-w-lg text-center">
          <h1 className="font-display text-2xl font-bold text-slate-950">
            Project Risk Radar
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Analyze a client request in the Workspace first. Every unanswered, vague, or contradictory decision will be ranked here by High, Medium, or Low impact with plain-language explanations.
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

  const counts = {
    all: risks.length,
    high: risks.filter((r) => r.impact === 'High').length,
    medium: risks.filter((r) => r.impact === 'Medium').length,
    low: risks.filter((r) => r.impact === 'Low').length,
    resolved: risks.filter((r) => r.resolved).length,
  };

  return (
    <section className="mx-auto max-w-[1440px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Project Risk Radar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unanswered decisions ranked by explainable impact rules. Select any row to inspect &ldquo;Why does it matter?&rdquo; and copy its polite client question.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleCopy('all-questions', formatQuestionsForClient(risks, projectTitle))}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700"
        >
          {copiedId === 'all-questions' ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copiedId === 'all-questions' ? 'Copied all questions' : 'Copy all open questions'}
        </button>
      </div>

      {/* Filters & Search */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter risks by impact"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {(
            [
              { key: 'All', label: 'All', count: counts.all },
              { key: 'High', label: 'High', count: counts.high },
              { key: 'Medium', label: 'Medium', count: counts.medium },
              { key: 'Low', label: 'Low', count: counts.low },
              { key: 'Resolved', label: 'Resolved', count: counts.resolved },
            ] as Array<{ key: ImpactFilter; label: string; count: number }>
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label} <span className="tabular-nums text-slate-400">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter risks or rules…"
            aria-label="Filter risks or rules"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Split Master-Detail */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)]">
        {/* Ranked Risk Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-[minmax(0,1fr)_90px_110px] items-center gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold text-slate-600">
            <span>Unanswered decision</span>
            <span>Impact</span>
            <span className="text-right">Source</span>
          </div>

          {filtered.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-slate-500">
              No risks match your current filter.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((risk) => {
                const isSelected = activeRisk?.id === risk.id;
                return (
                  <li key={risk.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(risk.id)}
                      className={`grid w-full grid-cols-[minmax(0,1fr)_90px_110px] items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-semibold ${
                            risk.resolved ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {risk.decision}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {risk.ruleName}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold ${IMPACT_TEXT[risk.impact]}`}>
                        {risk.impact}
                      </span>
                      <span className="text-right text-xs text-slate-500">
                        {risk.resolved ? 'Resolved' : risk.sourceStatus}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Selected Risk Detail Pane ("Why does it matter?") */}
        <aside className="rounded-xl border border-slate-200 bg-slate-50/60 p-6 lg:sticky lg:top-24">
          {!activeRisk ? (
            <p className="text-sm text-slate-500">
              Select a decision on the left to view its impact rule and polite client question.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className={`text-xs font-semibold ${IMPACT_TEXT[activeRisk.impact]}`}>
                    {activeRisk.impact} impact · {activeRisk.sourceStatus}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
                    {activeRisk.decision}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateRisk(activeRisk.id, { resolved: !activeRisk.resolved })
                  }
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    activeRisk.resolved
                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  {activeRisk.resolved ? 'Reopen item' : 'Mark resolved'}
                </button>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Why does it matter?
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {activeRisk.whyItMatters}
                </p>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Transparent rule applied
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-700">
                  {activeRisk.ruleName}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {activeRisk.ruleReason}
                </p>
                {activeRisk.linkedQuote ? (
                  <p className="mt-2 font-mono text-xs text-slate-700">
                    Source phrase: &ldquo;{activeRisk.linkedQuote}&rdquo;
                    {activeRisk.secondaryQuote ? ` · "${activeRisk.secondaryQuote}"` : ''}
                  </p>
                ) : (
                  <p className="mt-2 text-xs italic text-slate-400">
                    No phrase in original request.
                  </p>
                )}
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="risk-question-edit"
                    className="text-xs font-semibold text-slate-900"
                  >
                    Polite client question
                  </label>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeRisk.id, activeRisk.question)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    {copiedId === activeRisk.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === activeRisk.id ? 'Copied' : 'Copy question'}
                  </button>
                </div>
                <textarea
                  id="risk-question-edit"
                  rows={3}
                  value={activeRisk.question}
                  onChange={(e) =>
                    onUpdateRisk(activeRisk.id, { question: e.target.value })
                  }
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="border-t border-slate-200 pt-4">
                <label
                  htmlFor="risk-resolution-note"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Client reply / resolution note
                </label>
                <textarea
                  id="risk-resolution-note"
                  rows={2}
                  placeholder="Paste the client's actual answer before marking resolved…"
                  value={activeRisk.resolutionNote}
                  onChange={(e) =>
                    onUpdateRisk(activeRisk.id, { resolutionNote: e.target.value })
                  }
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
