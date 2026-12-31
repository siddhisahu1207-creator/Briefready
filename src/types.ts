export type VerificationStatus = 'Confirmed' | 'Unclear' | 'Missing';
export type ReadinessStatus = 'Defined' | 'Needs review' | 'Unresolved';
export type RiskImpact = 'High' | 'Medium' | 'Low';
export type ChangeType = 'Added' | 'Changed' | 'Removed' | 'Unchanged' | 'Blocked';

export type NavView = 'workspace' | 'risk-radar' | 'scope-diff';

export interface RequirementChecks {
  exactPhrase: boolean;
  clarity: boolean;
  completeness: boolean;
}

export interface VerifiedRequirement {
  id: string;
  requirement: string;
  category: string;
  status: VerificationStatus;
  proposedStatus: VerificationStatus;
  quote: string | null;
  startOffset: number | null;
  endOffset: number | null;
  matchType: 'exact' | 'case_insensitive' | 'normalized' | null;
  vagueTerms: string[];
  hedged: boolean;
  blockedAsUnverified: boolean;
  blockReason: string | null;
  checks: RequirementChecks;
  note: string;
  whyItMatters: string;
  suggestedQuestion: string;
}

export interface Contradiction {
  id: string;
  title: string;
  quoteA: string;
  quoteB: string;
  explanation: string;
}

export interface RiskRadarItem {
  id: string;
  requirementId: string | null;
  decision: string;
  impact: RiskImpact;
  sourceStatus: string;
  ruleName: string;
  ruleReason: string;
  whyItMatters: string;
  question: string;
  linkedQuote: string | null;
  secondaryQuote: string | null;
  resolutionNote: string;
  resolved: boolean;
  rankScore: number;
}

export interface ReadinessSummary {
  status: ReadinessStatus;
  summary: string;
  rulesTriggered: string[];
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
    highOpen: number;
    mediumOpen: number;
    contradictions: number;
  };
}

export interface VerificationCounts {
  total: number;
  confirmed: number;
  unclear: number;
  missing: number;
  blocked: number;
}

export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  status: VerificationStatus;
  quote: string | null;
}

export interface EditableBriefFields {
  executiveSummary: string;
  timeline: string;
  budget: string;
  contentOwnership: string;
  revisionPolicy: string;
  outOfScopeNotes: string;
  checklist: ChecklistItem[];
}

export interface ScopeBrief {
  projectId: string;
  version: number;
  savedAt: string;
  projectTitle: string;
  sourceText: string;
  followupSourceText?: string;
  parentVersion?: number;
  changeSummary?: string;
  requirements: VerifiedRequirement[];
  counts: VerificationCounts;
  vagueTermsInSource: string[];
  contradictions: Contradiction[];
  risks: RiskRadarItem[];
  readiness: ReadinessSummary;
  editable: EditableBriefFields;
}

export interface DiffItem {
  id: string;
  requirementId?: string;
  requirement: string;
  category: string;
  changeType: ChangeType;
  previousStatus: string | null;
  previousQuote: string | null;
  newQuote: string | null;
  startOffset: number | null;
  endOffset: number | null;
  matchType?: string | null;
  impact: RiskImpact;
  summary: string;
  vagueTerms: string[];
  hedged: boolean;
  verified: boolean;
}

export interface ScopeDiffResult {
  followupText: string;
  baseVersion: number;
  proposedVersion: number;
  changes: DiffItem[];
  unchanged: DiffItem[];
  counts: {
    added: number;
    changed: number;
    removed: number;
    unchanged: number;
    blocked: number;
  };
  proposedRequirements: VerifiedRequirement[];
  proposedRisks: RiskRadarItem[];
  proposedReadiness: ReadinessSummary;
}

export interface SampleRequest {
  id: 'vague' | 'detailed' | 'contradictory';
  label: string;
  subtitle: string;
  title: string;
  requestText: string;
  sampleFollowup: string;
}
