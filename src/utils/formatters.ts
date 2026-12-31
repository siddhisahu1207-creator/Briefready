import type {
  EditableBriefFields,
  RiskRadarItem,
  ScopeBrief,
  VerifiedRequirement,
} from '../types';

export function buildInitialEditableFields(
  executiveSummary: string,
  requirements: VerifiedRequirement[],
): EditableBriefFields {
  const findQuoteFor = (categories: string[]): string => {
    const confirmed = requirements.find(
      (r) => categories.includes(r.category) && r.status === 'Confirmed' && r.quote,
    );
    if (confirmed?.quote) return confirmed.quote;
    const unclear = requirements.find(
      (r) => categories.includes(r.category) && r.status === 'Unclear' && r.quote,
    );
    if (unclear?.quote) return `To be confirmed (mentioned: "${unclear.quote}")`;
    return 'To be confirmed';
  };

  return {
    executiveSummary: executiveSummary || 'To be confirmed',
    timeline: findQuoteFor(['deadline']),
    budget: findQuoteFor(['budget']),
    contentOwnership: findQuoteFor(['content_ownership']),
    revisionPolicy: findQuoteFor(['revisions']),
    outOfScopeNotes: 'Items without verbatim client proof remain excluded until confirmed.',
    checklist: requirements
      .filter((r) => r.status !== 'Missing')
      .map((r) => ({
        id: r.id,
        label: r.requirement,
        checked: r.status === 'Confirmed',
        status: r.status,
        quote: r.quote,
      })),
  };
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatQuestionsForClient(risks: RiskRadarItem[], projectTitle: string): string {
  const open = risks.filter((r) => !r.resolved);
  if (open.length === 0) {
    return `Hi,\n\nThanks for sharing the details for ${projectTitle}. Everything needed to begin scoping is currently confirmed.\n`;
  }

  const lines = [
    `Hi,`,
    ``,
    `Thank you for sharing your request for ${projectTitle}. Before we finalize the quote and timeline, could you please confirm a few quick details?`,
    ``,
    ...open.map((r, i) => `${i + 1}. [${r.impact} priority] ${r.question}\n   Why it matters: ${r.whyItMatters}`),
    ``,
    `Once we have your answers, I will send over the updated project brief and schedule.`,
  ];
  return lines.join('\n');
}

export function formatChecklistMarkdown(brief: ScopeBrief): string {
  const confirmed = brief.requirements.filter((r) => r.status === 'Confirmed');
  const unclear = brief.requirements.filter((r) => r.status === 'Unclear');
  const missing = brief.requirements.filter((r) => r.status === 'Missing');

  const sections = [
    `# Deliverables Checklist — ${brief.projectTitle} (v${brief.version})`,
    `Readiness: ${brief.readiness.status}`,
    ``,
    `## Confirmed Items`,
    ...(confirmed.length > 0
      ? confirmed.map((r) => `- [x] ${r.requirement} — "${r.quote}"`)
      : [`- None verified yet`]),
    ``,
    `## Needs Clarification`,
    ...(unclear.length > 0
      ? unclear.map((r) => `- [ ] ${r.requirement} — "${r.quote}" (Unclear)`)
      : [`- None`]),
    ``,
    `## To Be Confirmed (Missing from Request)`,
    ...(missing.length > 0
      ? missing.map((r) => `- [ ] ${r.requirement} — To be confirmed`)
      : [`- None`]),
  ];
  return sections.join('\n');
}

export function formatFullBriefMarkdown(brief: ScopeBrief): string {
  const confirmed = brief.requirements.filter((r) => r.status === 'Confirmed');
  const unclear = brief.requirements.filter((r) => r.status === 'Unclear');
  const missing = brief.requirements.filter((r) => r.status === 'Missing');
  const openRisks = brief.risks.filter((r) => !r.resolved);

  return [
    `# ${brief.projectTitle} — Project Brief (v${brief.version})`,
    `Brief Readiness: ${brief.readiness.status}`,
    `${brief.readiness.summary}`,
    ``,
    `## Executive Summary`,
    brief.editable.executiveSummary || 'To be confirmed',
    ``,
    `## Key Constraints`,
    `- Target timeline: ${brief.editable.timeline || 'To be confirmed'}`,
    `- Budget range: ${brief.editable.budget || 'To be confirmed'}`,
    `- Content & asset ownership: ${brief.editable.contentOwnership || 'To be confirmed'}`,
    `- Revisions & sign-off: ${brief.editable.revisionPolicy || 'To be confirmed'}`,
    ``,
    `## Confirmed Requirements (Verified Verbatim Evidence)`,
    ...(confirmed.length > 0
      ? confirmed.map((r) => `- **${r.requirement}** — "${r.quote}"`)
      : [`- None verified yet`]),
    ``,
    `## Unclear Requirements (Needs Client Review)`,
    ...(unclear.length > 0
      ? unclear.map((r) => `- **${r.requirement}** — "${r.quote}" (${r.note})`)
      : [`- None`]),
    ``,
    `## Open / Missing Items`,
    ...(missing.length > 0
      ? missing.map((r) => `- **${r.requirement}** — To be confirmed`)
      : [`- None`]),
    ``,
    `## Prioritized Questions for Client`,
    ...(openRisks.length > 0
      ? openRisks.map(
          (r, i) => `${i + 1}. **[${r.impact}]** ${r.question}\n   - Why it matters: ${r.whyItMatters}`,
        )
      : [`- No open questions remaining.`]),
    ``,
    `## Out of Scope / Notes`,
    brief.editable.outOfScopeNotes || 'None noted.',
  ].join('\n');
}
