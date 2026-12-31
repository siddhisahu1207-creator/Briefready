import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Loader2,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BriefEditorPanel } from './components/BriefEditorPanel';
import { EvidencePanel } from './components/EvidencePanel';
import { HighlightedText, type HighlightSpan } from './components/HighlightedText';
import { PrintReport } from './components/PrintReport';
import { RiskRadarView } from './components/RiskRadarView';
import { ScopeDiffView } from './components/ScopeDiffView';
import { TopBar } from './components/TopBar';
import type {
  EditableBriefFields,
  NavView,
  ReadinessStatus,
  ReadinessSummary,
  RiskRadarItem,
  ScopeBrief,
  ScopeDiffResult,
  VerifiedRequirement,
} from './types';
import { buildInitialEditableFields } from './utils/formatters';
import {
  createProjectId,
  getNextVersionNumber,
  loadSavedVersions,
  persistSavedVersions,
} from './utils/storage';

type WorkspaceRightTab = 'evidence' | 'brief';
type SourcePaneMode = 'edit' | 'highlights';

function recomputeClientReadiness(
  requirements: VerifiedRequirement[],
  risks: RiskRadarItem[],
  contradictionsCount: number,
): ReadinessSummary {
  const confirmed = requirements.filter((r) => r.status === 'Confirmed').length;
  const unclear = requirements.filter((r) => r.status === 'Unclear').length;
  const missing = requirements.filter((r) => r.status === 'Missing').length;
  const highOpen = risks.filter((r) => r.impact === 'High' && !r.resolved).length;
  const mediumOpen = risks.filter((r) => r.impact === 'Medium' && !r.resolved).length;

  const rulesTriggered: string[] = [];
  if (contradictionsCount > 0) {
    rulesTriggered.push(
      `${contradictionsCount} contradictory constraint${contradictionsCount !== 1 ? 's' : ''} detected.`,
    );
  }
  if (highOpen > 0) {
    rulesTriggered.push(`${highOpen} High-impact decision${highOpen !== 1 ? 's' : ''} remain open.`);
  }
  if (missing >= 2) {
    rulesTriggered.push(`${missing} essential requirement${missing !== 1 ? 's' : ''} missing from request.`);
  }
  if (unclear > 0) {
    rulesTriggered.push(`${unclear} requirement${unclear !== 1 ? 's' : ''} need clarity review.`);
  }

  let status: ReadinessStatus;
  let summary: string;

  if (confirmed === 0 || contradictionsCount > 0 || highOpen >= 2 || missing >= 3) {
    status = 'Unresolved';
    summary =
      confirmed === 0
        ? 'Unresolved because no requirements have been verified with clear verbatim evidence yet.'
        : `Unresolved because ${highOpen} High-impact risk${highOpen !== 1 ? 's' : ''}${
            contradictionsCount ? `, ${contradictionsCount} conflict${contradictionsCount !== 1 ? 's' : ''}` : ''
          } and ${missing} missing item${missing !== 1 ? 's' : ''} remain open.`;
  } else if (highOpen === 1 || unclear > 0 || missing > 0 || mediumOpen > 0) {
    status = 'Needs review';
    summary = `Needs review before quoting: ${unclear} unclear, ${missing} missing, and ${highOpen} High-impact decision${highOpen !== 1 ? 's' : ''} open.`;
  } else {
    status = 'Defined';
    summary = 'All extracted requirements carry verified verbatim quotes with zero High-impact open decisions.';
  }

  return {
    status,
    summary,
    rulesTriggered,
    counts: {
      confirmed,
      unclear,
      missing,
      highOpen,
      mediumOpen,
      contradictions: contradictionsCount,
    },
  };
}

const READINESS_TEXT: Record<ReadinessStatus, string> = {
  Defined: 'text-emerald-700',
  'Needs review': 'text-amber-700',
  Unresolved: 'text-red-700',
};

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('workspace');
  const [savedVersions, setSavedVersions] = useState<ScopeBrief[]>(() => loadSavedVersions());

  // Draft input state (Stage 01)
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftText, setDraftText] = useState<string>('');
  const [sourcePaneMode, setSourcePaneMode] = useState<SourcePaneMode>('edit');
  const [rightTab, setRightTab] = useState<WorkspaceRightTab>('evidence');

  // Active analyzed brief
  const [activeBrief, setActiveBrief] = useState<ScopeBrief | null>(null);
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Stage 02 Scope Diff state
  const [diffBaseBrief, setDiffBaseBrief] = useState<ScopeBrief | null>(null);
  const [followupDraft, setFollowupDraft] = useState<string>('');
  const [pendingDiff, setPendingDiff] = useState<ScopeDiffResult | null>(null);
  const [isDiffing, setIsDiffing] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);

  // Lightweight confirmation toast
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    persistSavedVersions(savedVersions);
  }, [savedVersions]);

  // Compute inline highlight spans for the original client request
  const sourceSpans = useMemo<HighlightSpan[]>(() => {
    if (!activeBrief) return [];
    const spans: HighlightSpan[] = [];
    for (const req of activeBrief.requirements) {
      if (
        (req.status === 'Confirmed' || req.status === 'Unclear') &&
        req.startOffset !== null &&
        req.endOffset !== null
      ) {
        spans.push({
          id: req.id,
          start: req.startOffset,
          end: req.endOffset,
          tone: req.status === 'Confirmed' ? 'confirmed' : 'unclear',
          label: `${req.status}: ${req.requirement}`,
        });
      }
    }
    return spans;
  }, [activeBrief]);

  const handleAnalyze = async (overrideText?: string, overrideTitle?: string) => {
    const textToAnalyze = (overrideText ?? draftText).trim();
    const titleHint = (overrideTitle ?? draftTitle).trim();

    if (textToAnalyze.length < 5) {
      setAnalyzeError('Please paste a client request of at least 5 characters.');
      return;
    }

    setIsAnalyzing(true);
    setAnalyzeError(null);
    setSelectedReqId(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientRequest: textToAnalyze,
          projectTitle: titleHint || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not analyze the client request.');
      }

      const projectId = createProjectId();
      const requirements = (data.requirements || []) as VerifiedRequirement[];
      const newBrief: ScopeBrief = {
        projectId,
        version: 1,
        savedAt: new Date().toISOString(),
        projectTitle: titleHint || data.projectTitle || 'Untitled Client Brief',
        sourceText: data.sourceText || textToAnalyze,
        requirements,
        counts: data.counts,
        vagueTermsInSource: data.vagueTermsInSource || [],
        contradictions: data.contradictions || [],
        risks: data.risks || [],
        readiness: data.readiness,
        editable: buildInitialEditableFields(data.executiveSummary || '', requirements),
      };

      setActiveBrief(newBrief);
      setDraftTitle(newBrief.projectTitle);
      setDraftText(newBrief.sourceText);
      setSourcePaneMode('highlights');
      setRightTab('evidence');
      setPendingDiff(null);
      setDiffError(null);

      // Select first quoted requirement for immediate visual proof
      const firstQuoted = requirements.find(
        (r) => r.startOffset !== null && r.endOffset !== null,
      );
      if (firstQuoted) {
        setSelectedReqId(firstQuoted.id);
      }
      showToast('Analysis verified against verbatim client text.');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveVersion = () => {
    if (!activeBrief) return;
    const existsExact = savedVersions.some(
      (v) => v.projectId === activeBrief.projectId && v.version === activeBrief.version,
    );
    const versionToSave = existsExact
      ? getNextVersionNumber(savedVersions, activeBrief.projectId)
      : activeBrief.version;

    const savedSnapshot: ScopeBrief = {
      ...activeBrief,
      version: versionToSave,
      savedAt: new Date().toISOString(),
      changeSummary:
        versionToSave === 1
          ? 'Initial verified baseline saved from Stage 01.'
          : activeBrief.changeSummary || `Saved updated revision v${versionToSave}.`,
    };

    setSavedVersions((prev) => [...prev, savedSnapshot]);
    setActiveBrief(savedSnapshot);
    setDiffBaseBrief(savedSnapshot);
    showToast(`Saved "${savedSnapshot.projectTitle}" v${savedSnapshot.version} locally.`);
  };

  const handleUpdateRisk = (riskId: string, patch: Partial<RiskRadarItem>) => {
    setActiveBrief((prev) => {
      if (!prev) return prev;
      const nextRisks = prev.risks.map((r) => (r.id === riskId ? { ...r, ...patch } : r));
      const nextReadiness = recomputeClientReadiness(
        prev.requirements,
        nextRisks,
        prev.contradictions.length,
      );
      return {
        ...prev,
        risks: nextRisks,
        readiness: nextReadiness,
      };
    });
  };

  const handleUpdateTitle = (title: string) => {
    setDraftTitle(title);
    setActiveBrief((prev) => (prev ? { ...prev, projectTitle: title } : prev));
  };

  const handleUpdateEditable = (editable: EditableBriefFields) => {
    setActiveBrief((prev) => (prev ? { ...prev, editable } : prev));
  };

  const handleRunDiff = async (followupText: string) => {
    const base = diffBaseBrief ?? activeBrief;
    if (!base) {
      setDiffError('Please save or analyze a baseline brief (v1) first.');
      return;
    }

    setIsDiffing(true);
    setDiffError(null);

    try {
      const response = await fetch('/api/diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousBrief: base,
          followupText: followupText.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not compare follow-up message.');
      }

      setPendingDiff(data as ScopeDiffResult);
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Scope comparison failed.');
    } finally {
      setIsDiffing(false);
    }
  };

  const handleAcceptChanges = () => {
    const base = diffBaseBrief ?? activeBrief;
    if (!base || !pendingDiff) return;

    // Ensure baseline v1 is preserved in localStorage before creating v2
    const baselineExists = savedVersions.some(
      (v) => v.projectId === base.projectId && v.version === base.version,
    );
    const nextVersion = getNextVersionNumber(
      baselineExists ? savedVersions : [...savedVersions, base],
      base.projectId,
    );

    const updatedCounts = {
      total: pendingDiff.proposedRequirements.length,
      confirmed: pendingDiff.proposedRequirements.filter((r) => r.status === 'Confirmed').length,
      unclear: pendingDiff.proposedRequirements.filter((r) => r.status === 'Unclear').length,
      missing: pendingDiff.proposedRequirements.filter((r) => r.status === 'Missing').length,
      blocked: pendingDiff.counts.blocked,
    };

    const nextBrief: ScopeBrief = {
      projectId: base.projectId,
      version: nextVersion,
      parentVersion: base.version,
      savedAt: new Date().toISOString(),
      projectTitle: base.projectTitle,
      sourceText: base.sourceText,
      followupSourceText: pendingDiff.followupText,
      changeSummary: `Approved from v${base.version}: ${pendingDiff.counts.added} added, ${pendingDiff.counts.changed} changed, ${pendingDiff.counts.removed} removed.`,
      requirements: pendingDiff.proposedRequirements,
      counts: updatedCounts,
      vagueTermsInSource: base.vagueTermsInSource,
      contradictions: base.contradictions,
      risks: pendingDiff.proposedRisks,
      readiness: pendingDiff.proposedReadiness,
      editable: buildInitialEditableFields(
        base.editable.executiveSummary,
        pendingDiff.proposedRequirements,
      ),
    };

    setSavedVersions((prev) => [
      ...(baselineExists ? prev : [...prev, base]),
      nextBrief,
    ]);
    setActiveBrief(nextBrief);
    setDiffBaseBrief(nextBrief);
    setPendingDiff(null);
    setFollowupDraft('');
    setActiveView('workspace');
    setRightTab('evidence');
    showToast(`Saved Brief v${nextVersion}. Previous v${base.version} preserved untouched.`);
  };

  const handleDeclineChanges = () => {
    const base = diffBaseBrief ?? activeBrief;
    setPendingDiff(null);
    setFollowupDraft('');
    if (base) {
      showToast(`Declined follow-up diff. Brief v${base.version} remains unchanged.`);
    }
  };

  const handleNewBrief = () => {
    setActiveBrief(null);
    setDraftTitle('');
    setDraftText('');
    setSourcePaneMode('edit');
    setSelectedReqId(null);
    setAnalyzeError(null);
    setPendingDiff(null);
    setFollowupDraft('');
    setActiveView('workspace');
  };

  const openRiskCount = activeBrief
    ? activeBrief.risks.filter((r) => !r.resolved).length
    : 0;

  const isCurrentBriefSaved = activeBrief
    ? savedVersions.some(
        (v) => v.projectId === activeBrief.projectId && v.version === activeBrief.version,
      )
    : false;

  const diffTargetBrief = diffBaseBrief ?? activeBrief;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        onNewBrief={handleNewBrief}
        openRiskCount={openRiskCount}
      />

      {/* Active Brief Context Strip (visible in Workspace when analyzed) */}
      {activeBrief && activeView === 'workspace' ? (
        <div className="no-print border-b border-slate-200 bg-slate-50/70">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-display font-bold text-slate-950">
                {activeBrief.projectTitle}
              </span>
              <span className="font-mono text-xs font-semibold text-blue-700">
                v{activeBrief.version}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-xs text-slate-600">
                Brief Readiness:{' '}
                <strong className={READINESS_TEXT[activeBrief.readiness.status]}>
                  {activeBrief.readiness.status}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
                ·
              </span>
              <span className="hidden text-xs text-slate-500 sm:inline">
                {activeBrief.readiness.summary}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveVersion}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50"
              >
                <BookmarkCheck className="h-3.5 w-3.5 text-blue-600" />
                {isCurrentBriefSaved
                  ? `Save new snapshot`
                  : `Save v${activeBrief.version}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isCurrentBriefSaved) {
                    handleSaveVersion();
                  } else {
                    setDiffBaseBrief(activeBrief);
                  }
                  setActiveView('scope-diff');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50"
              >
                Compare follow-up
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5 text-slate-500" />
                Print
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="no-print">
        {activeView === 'workspace' ? (
          <section className="mx-auto max-w-[1440px] px-6 py-8">
            {/* Compact Hero Header when no brief is analyzed yet */}
            {!activeBrief ? (
              <div className="mb-8 max-w-3xl">
                <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                  From vague client requests to verified project scopes.
                </h1>
                <p className="mt-2.5 text-[15px] leading-relaxed text-slate-600">
                  Paste an email, chat, or brief note. Every Confirmed or Unclear requirement is linked to an exact verbatim quote, ranked by Project Risk Radar, and protected from silent scope changes.
                </p>
              </div>
            ) : null}

            {/* Primary Split Workbench */}
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,0.44fr)_minmax(0,0.56fr)]">
              {/* Left Column: Client Request Input & Interactive Quote Highlighter */}
              <div className="space-y-5 lg:sticky lg:top-24">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Original client request
                    </h2>

                    {activeBrief ? (
                      <div
                        role="tablist"
                        aria-label="Source text view mode"
                        className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={sourcePaneMode === 'highlights'}
                          onClick={() => setSourcePaneMode('highlights')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            sourcePaneMode === 'highlights'
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Evidence view
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={sourcePaneMode === 'edit'}
                          onClick={() => setSourcePaneMode('edit')}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                            sourcePaneMode === 'edit'
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Edit text
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {sourcePaneMode === 'edit' || !activeBrief ? (
                    <>
                      <div className="mb-3">
                        <label htmlFor="project-title-draft" className="sr-only">
                          Project title
                        </label>
                        <input
                          id="project-title-draft"
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="Project title (optional)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <label htmlFor="client-request-input" className="sr-only">
                        Client request message
                      </label>
                      <textarea
                        id="client-request-input"
                        rows={7}
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        placeholder='Paste a client email, chat message, or brief notes (e.g., "Build a modern website for my clothing business quickly.")'
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/40 px-3.5 py-3 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                      />

                      {analyzeError ? (
                        <p className="mt-3 text-xs font-medium text-red-700" role="alert">
                          {analyzeError}
                        </p>
                      ) : null}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-500 tabular-nums">
                          {draftText.length} characters
                        </span>
                        <button
                          type="button"
                          disabled={isAnalyzing || draftText.trim().length < 5}
                          onClick={() => handleAnalyze()}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isAnalyzing ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Verifying quotes…
                            </>
                          ) : (
                            <>
                              Analyze &amp; verify scope
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
                        <HighlightedText
                          text={activeBrief.sourceText}
                          spans={sourceSpans}
                          activeId={selectedReqId}
                          onSelectSpan={(id) => {
                            setSelectedReqId(id);
                            setRightTab('evidence');
                          }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-4">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="inline-block h-2.5 w-2.5 rounded-xs border-b-2 border-emerald-500 bg-emerald-50"
                            />
                            Confirmed quote
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="inline-block h-2.5 w-2.5 rounded-xs border-b-2 border-amber-500 bg-amber-50"
                            />
                            Unclear quote
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          Click any phrase to inspect
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* Contradictions Alert (if detected deterministically by Python) */}
                {activeBrief && activeBrief.contradictions.length > 0 ? (
                  <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                      <div className="space-y-2 text-xs leading-relaxed text-red-950">
                        <p className="font-semibold">
                          Contradictory requirements detected ({activeBrief.contradictions.length})
                        </p>
                        {activeBrief.contradictions.map((c) => (
                          <div key={c.id}>
                            <p className="font-medium">{c.title}</p>
                            <p className="text-red-900/80">
                              &ldquo;{c.quoteA}&rdquo; conflicts with &ldquo;{c.quoteB}&rdquo; — {c.explanation}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Concise Verification Metrics Strip (Unboxed, Tabular Numerals) */}
                {activeBrief ? (
                  <div className="grid grid-cols-4 divide-x divide-slate-200 border-t border-b border-slate-200 py-3 text-center">
                    <div>
                      <p className="font-mono text-lg font-bold tabular-nums text-emerald-700">
                        {activeBrief.counts.confirmed}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">Confirmed</p>
                    </div>
                    <div>
                      <p className="font-mono text-lg font-bold tabular-nums text-amber-700">
                        {activeBrief.counts.unclear}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">Unclear</p>
                    </div>
                    <div>
                      <p className="font-mono text-lg font-bold tabular-nums text-red-700">
                        {activeBrief.counts.missing}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">Missing</p>
                    </div>
                    <div>
                      <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                        {openRiskCount}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">Open risks</p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right Column: Verification Output, Risk Preview & Editable Brief */}
              <div className="min-w-0">
                {!activeBrief && !isAnalyzing ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-8">
                    <h2 className="font-display text-base font-bold text-slate-950">
                      How BriefReady verifies every requirement
                    </h2>
                    <ol className="mt-5 space-y-4 text-sm text-slate-700">
                      <li className="flex gap-3.5 border-b border-slate-200/80 pb-4">
                        <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 pt-0.5">
                          01
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">Exact phrase verification</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            Our Python engine checks that every quoted phrase exists verbatim inside the original client message and computes exact character highlight offsets.
                          </p>
                        </div>
                      </li>
                      <li className="flex gap-3.5 border-b border-slate-200/80 pb-4">
                        <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 pt-0.5">
                          02
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">No Unsupported Requirement Rule</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            Missing details never receive fabricated quotes, and vague or hedged wording (&ldquo;modern&rdquo;, &ldquo;quickly&rdquo;, &ldquo;maybe&rdquo;) is blocked from becoming Confirmed.
                          </p>
                        </div>
                      </li>
                      <li className="flex gap-3.5 border-b border-slate-200/80 pb-4">
                        <span className="font-mono text-xs font-semibold tabular-nums text-blue-700 pt-0.5">
                          03
                        </span>
                        <div>
                          <p className="font-semibold text-slate-900">Project Risk Radar &amp; Scope Diff</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            Open decisions are ranked High / Medium / Low with polite client questions. Later follow-up emails are diffed against saved Brief v1 without ever overwriting it.
                          </p>
                        </div>
                      </li>
                    </ol>
                    <p className="mt-5 flex items-center gap-2 text-xs text-slate-500">
                      <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      Stateless extraction · Saved versions stay strictly in browser localStorage.
                    </p>
                  </div>
                ) : isAnalyzing ? (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                      Extracting candidate requirements and running Python quote verification…
                    </div>
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-14 animate-pulse rounded-lg bg-slate-100"
                      />
                    ))}
                  </div>
                ) : activeBrief ? (
                  <div className="space-y-5">
                    {/* Right Pane Tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div
                        role="tablist"
                        aria-label="Analysis sections"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={rightTab === 'evidence'}
                          onClick={() => setRightTab('evidence')}
                          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            rightTab === 'evidence'
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          Evidence verification
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={rightTab === 'brief'}
                          onClick={() => setRightTab('brief')}
                          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                            rightTab === 'brief'
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          Editable brief &amp; questions
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveView('risk-radar')}
                        className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        Open Risk Radar ({openRiskCount} open) →
                      </button>
                    </div>

                    {rightTab === 'evidence' ? (
                      <EvidencePanel
                        requirements={activeBrief.requirements}
                        selectedId={selectedReqId}
                        onSelect={(id) => {
                          setSelectedReqId(id);
                          setSourcePaneMode('highlights');
                        }}
                        vagueTermsInSource={activeBrief.vagueTermsInSource}
                        blockedCount={activeBrief.counts.blocked}
                      />
                    ) : (
                      <BriefEditorPanel
                        brief={activeBrief}
                        onUpdateTitle={handleUpdateTitle}
                        onUpdateEditable={handleUpdateEditable}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {activeView === 'risk-radar' ? (
          <RiskRadarView
            projectTitle={activeBrief?.projectTitle ?? draftTitle ?? 'Untitled Project'}
            risks={activeBrief?.risks ?? []}
            onUpdateRisk={handleUpdateRisk}
            onGoToWorkspace={() => setActiveView('workspace')}
            hasBrief={Boolean(activeBrief)}
          />
        ) : null}

        {activeView === 'scope-diff' ? (
          <ScopeDiffView
            baseBrief={diffTargetBrief}
            pendingDiff={pendingDiff}
            isLoading={isDiffing}
            error={diffError}
            followupDraft={followupDraft}
            onChangeFollowupDraft={setFollowupDraft}
            onRunDiff={handleRunDiff}
            onAcceptChanges={handleAcceptChanges}
            onDeclineChanges={handleDeclineChanges}
            onGoToWorkspace={() => setActiveView('workspace')}
          />
        ) : null}
      </main>

      {/* Clean Print / Export Document */}
      <PrintReport brief={activeBrief} />

      {/* Non-blocking Confirmation Toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-6 right-6 z-40 inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      ) : null}
    </div>
  );
}
