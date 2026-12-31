import type { ScopeBrief } from '../types';
import { formatTimestamp } from '../utils/formatters';

interface PrintReportProps {
  brief: ScopeBrief | null;
}

export function PrintReport({ brief }: PrintReportProps) {
  if (!brief) return null;

  const openRisks = brief.risks.filter((r) => !r.resolved);

  return (
    <article className="print-only hidden bg-white text-slate-950">
      <header className="border-b-2 border-slate-950 pb-4">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-slate-500">
              BriefReady · Project Scope Report
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold">
              {brief.projectTitle} (v{brief.version})
            </h1>
          </div>
          <div className="text-right text-xs">
            <p className="font-semibold">Readiness: {brief.readiness.status}</p>
            <p className="text-slate-500">{formatTimestamp(brief.savedAt)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-700">{brief.readiness.summary}</p>
      </header>

      <section className="mt-5 print-break-inside-avoid">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-800">
          Executive Summary &amp; Key Constraints
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
          {brief.editable.executiveSummary}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div><strong>Timeline:</strong> {brief.editable.timeline}</div>
          <div><strong>Budget:</strong> {brief.editable.budget}</div>
          <div><strong>Content ownership:</strong> {brief.editable.contentOwnership}</div>
          <div><strong>Revisions:</strong> {brief.editable.revisionPolicy}</div>
        </div>
      </section>

      <section className="mt-5 print-break-inside-avoid">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-800">
          Original Client Request
        </h2>
        <p className="mt-1.5 whitespace-pre-wrap border border-slate-300 bg-slate-50 p-3 text-xs leading-relaxed">
          {brief.sourceText}
        </p>
      </section>

      <section className="mt-5">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-800">
          Evidence Verification Matrix
        </h2>
        <table className="mt-2 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-400 text-left">
              <th className="py-1.5 pr-3">Requirement</th>
              <th className="py-1.5 pr-3">Status</th>
              <th className="py-1.5 pr-3">Verbatim Quote</th>
              <th className="py-1.5 text-right">Offsets</th>
            </tr>
          </thead>
          <tbody>
            {brief.requirements.map((r) => (
              <tr key={r.id} className="border-b border-slate-200 align-top">
                <td className="py-1.5 pr-3 font-medium">{r.requirement}</td>
                <td className="py-1.5 pr-3 font-semibold">{r.status}</td>
                <td className="py-1.5 pr-3 font-mono text-[10px]">
                  {r.quote ? `"${r.quote}"` : 'No phrase in request'}
                </td>
                <td className="py-1.5 text-right font-mono text-[10px] tabular-nums">
                  {r.startOffset !== null && r.endOffset !== null
                    ? `${r.startOffset}–${r.endOffset}`
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {openRisks.length > 0 ? (
        <section className="mt-6 print-break-inside-avoid">
          <h2 className="font-display text-sm font-bold uppercase tracking-wide text-slate-800">
            Project Risk Radar &amp; Open Client Questions
          </h2>
          <ol className="mt-2 space-y-2 text-xs">
            {openRisks.map((r, i) => (
              <li key={r.id} className="border-b border-slate-200 pb-2">
                <p className="font-semibold">
                  {i + 1}. [{r.impact}] {r.decision}
                </p>
                <p className="mt-0.5 text-slate-800">Question: {r.question}</p>
                <p className="mt-0.5 text-slate-600">Why it matters: {r.whyItMatters}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <footer className="mt-8 border-t border-slate-300 pt-2 text-[10px] text-slate-500">
        No Unsupported Requirement Rule enforced.
      </footer>
    </article>
  );
}
