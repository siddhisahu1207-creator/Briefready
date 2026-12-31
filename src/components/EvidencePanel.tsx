import { AlertTriangle, Check, ChevronDown, ChevronUp, HelpCircle, ShieldAlert, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { VerificationStatus, VerifiedRequirement } from '../types';

type FilterMode = 'All' | VerificationStatus | 'Blocked';

interface EvidencePanelProps {
  requirements: VerifiedRequirement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  vagueTermsInSource: string[];
  blockedCount: number;
}

const STATUS_STYLE: Record<VerificationStatus, { text: string; Icon: typeof Check }> = {
  Confirmed: { text: 'text-emerald-700', Icon: Check },
  Unclear: { text: 'text-amber-700', Icon: HelpCircle },
  Missing: { text: 'text-red-700', Icon: XCircle },
};

export function EvidencePanel({
  requirements,
  selectedId,
  onSelect,
  vagueTermsInSource,
  blockedCount,
}: EvidencePanelProps) {
  const [filter, setFilter] = useState<FilterMode>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filters: Array<{ key: FilterMode; label: string; count: number }> = [
    { key: 'All', label: 'All', count: requirements.length },
    {
      key: 'Confirmed',
      label: 'Confirmed',
      count: requirements.filter((r) => r.status === 'Confirmed').length,
    },
    {
      key: 'Unclear',
      label: 'Unclear',
      count: requirements.filter((r) => r.status === 'Unclear').length,
    },
    {
      key: 'Missing',
      label: 'Missing',
      count: requirements.filter((r) => r.status === 'Missing').length,
    },
    ...(blockedCount > 0
      ? [
          {
            key: 'Blocked' as FilterMode,
            label: 'Blocked',
            count: requirements.filter((r) => r.blockedAsUnverified).length,
          },
        ]
      : []),
  ];

  const visible = requirements.filter((req) => {
    if (filter === 'All') return true;
    if (filter === 'Blocked') return req.blockedAsUnverified;
    return req.status === filter;
  });

  return (
    <div className="space-y-4">
      {/* Safeguard summary when the Python verifier blocked any unsupported Confirmed item */}
      {blockedCount > 0 ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <span className="font-semibold">No Unsupported Requirement Rule triggered:</span>{' '}
            <span className="tabular-nums">{blockedCount}</span> candidate{' '}
            {blockedCount === 1 ? 'item was' : 'items were'} blocked from being marked Confirmed because an exact, clear verbatim quote was missing.
          </p>
        </div>
      ) : null}

      {/* Filter segmented bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter requirements by verification status"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {f.label}{' '}
                <span className="tabular-nums text-slate-400">{f.count}</span>
              </button>
            );
          })}
        </div>

        {vagueTermsInSource.length > 0 ? (
          <p className="text-xs text-slate-500">
            Vague terms flagged:{' '}
            <span className="font-medium text-amber-800">
              {vagueTermsInSource.slice(0, 4).join(', ')}
              {vagueTermsInSource.length > 4 ? ` +${vagueTermsInSource.length - 4}` : ''}
            </span>
          </p>
        ) : null}
      </div>

      {/* Hairline evidence list (single elevation, no nested boxes) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-[minmax(0,1.4fr)_110px_88px_28px] items-center gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-semibold text-slate-600">
          <span>Requirement &amp; verbatim proof</span>
          <span>Status</span>
          <span className="text-right">Offsets</span>
          <span className="sr-only">Inspect checks</span>
        </div>

        {visible.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-500">
            No items match this filter.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((req) => {
              const isSelected = selectedId === req.id;
              const isExpanded = expandedId === req.id;
              const { text: statusText, Icon } = STATUS_STYLE[req.status];
              const hasOffsets = req.startOffset !== null && req.endOffset !== null;

              return (
                <li
                  key={req.id}
                  className={`transition-colors duration-150 ${
                    isSelected ? 'bg-blue-50/55' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="grid grid-cols-[minmax(0,1.4fr)_110px_88px_28px] items-start gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(req.id);
                        setExpandedId(isExpanded ? null : req.id);
                      }}
                      className="min-w-0 text-left focus-visible:rounded"
                    >
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {req.requirement}
                        </span>
                        {req.blockedAsUnverified ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 shrink-0">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Blocked
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {req.quote ? (
                          <span className="font-mono text-[12px] text-slate-700">
                            &ldquo;{req.quote}&rdquo;
                          </span>
                        ) : (
                          <span className="italic text-slate-400">No phrase in request</span>
                        )}
                      </p>
                    </button>

                    <div className={`flex items-center gap-1.5 pt-0.5 text-xs font-semibold ${statusText}`}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{req.status}</span>
                    </div>

                    <div className="pt-0.5 text-right font-mono text-xs tabular-nums text-slate-500">
                      {hasOffsets ? `${req.startOffset}–${req.endOffset}` : '—'}
                    </div>

                    <button
                      type="button"
                      aria-label={isExpanded ? 'Hide verification checks' : 'Show verification checks'}
                      onClick={() => setExpandedId(isExpanded ? null : req.id)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {isExpanded ? (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-medium">
                        <span className={req.checks.exactPhrase ? 'text-emerald-700' : 'text-red-700'}>
                          01. Exact phrase: {req.checks.exactPhrase ? 'Passed' : 'Not found'}
                        </span>
                        <span className={req.checks.clarity ? 'text-emerald-700' : 'text-amber-700'}>
                          02. Clarity: {req.checks.clarity ? 'Clear wording' : 'Vague or hedged'}
                        </span>
                        <span className={req.checks.completeness ? 'text-emerald-700' : 'text-amber-700'}>
                          03. Completeness: {req.checks.completeness ? 'Complete' : 'Details open'}
                        </span>
                        {req.matchType ? (
                          <span className="font-mono text-slate-400">
                            Match: {req.matchType}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 leading-relaxed text-slate-700">{req.note}</p>
                      {req.blockReason ? (
                        <p className="mt-1.5 font-medium text-amber-800">{req.blockReason}</p>
                      ) : null}
                      {req.whyItMatters ? (
                        <p className="mt-1.5 text-slate-600">
                          <span className="font-semibold text-slate-800">Why it matters:</span>{' '}
                          {req.whyItMatters}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
