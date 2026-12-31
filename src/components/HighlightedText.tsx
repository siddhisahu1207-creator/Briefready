import { useEffect, useRef } from 'react';

export interface HighlightSpan {
  id: string;
  start: number;
  end: number;
  tone: 'confirmed' | 'unclear' | 'added' | 'changed' | 'removed';
  label: string;
}

interface HighlightedTextProps {
  text: string;
  spans: HighlightSpan[];
  activeId: string | null;
  onSelectSpan: (id: string) => void;
  emptyLabel?: string;
}

const TONE_CLASSES: Record<HighlightSpan['tone'], { base: string; active: string }> = {
  confirmed: {
    base: 'bg-emerald-50 text-emerald-950 border-b-2 border-emerald-500 hover:bg-emerald-100',
    active: 'bg-emerald-100 text-emerald-950 border-b-2 border-emerald-700 ring-2 ring-blue-500/40 quote-active',
  },
  unclear: {
    base: 'bg-amber-50 text-amber-950 border-b-2 border-amber-500 hover:bg-amber-100',
    active: 'bg-amber-100 text-amber-950 border-b-2 border-amber-700 ring-2 ring-blue-500/40 quote-active',
  },
  added: {
    base: 'bg-emerald-50 text-emerald-950 border-b-2 border-emerald-600 hover:bg-emerald-100',
    active: 'bg-emerald-100 text-emerald-950 border-b-2 border-emerald-700 ring-2 ring-blue-500/40 quote-active',
  },
  changed: {
    base: 'bg-amber-50 text-amber-950 border-b-2 border-amber-500 hover:bg-amber-100',
    active: 'bg-amber-100 text-amber-950 border-b-2 border-amber-700 ring-2 ring-blue-500/40 quote-active',
  },
  removed: {
    base: 'bg-red-50 text-red-950 border-b-2 border-red-500 line-through decoration-red-500/70 hover:bg-red-100',
    active: 'bg-red-100 text-red-950 border-b-2 border-red-700 line-through ring-2 ring-blue-500/40 quote-active',
  },
};

export function HighlightedText({
  text,
  spans,
  activeId,
  onSelectSpan,
  emptyLabel = 'No text to inspect yet.',
}: HighlightedTextProps) {
  const activeRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeId && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [activeId]);

  if (!text) {
    return <p className="text-sm text-slate-400">{emptyLabel}</p>;
  }

  // Sort spans deterministically and resolve overlaps safely (prefer active span, then shortest span)
  const valid = spans
    .filter((s) => s.start >= 0 && s.end > s.start && s.end <= text.length)
    .sort((a, b) => {
      if (a.start !== b.start) return a.start - b.start;
      if (a.id === activeId) return -1;
      if (b.id === activeId) return 1;
      return a.end - a.start - (b.end - b.start);
    });

  const nonOverlapping: HighlightSpan[] = [];
  let cursor = 0;

  // If the active span overlaps another span, prioritize keeping the active span intact
  const activeSpan = activeId ? valid.find((s) => s.id === activeId) : undefined;
  const ordered = activeSpan
    ? [activeSpan, ...valid.filter((s) => s.id !== activeId)]
    : valid;

  const chosen: HighlightSpan[] = [];
  for (const span of ordered) {
    const overlaps = chosen.some((c) => span.start < c.end && span.end > c.start);
    if (!overlaps) {
      chosen.push(span);
    }
  }
  chosen.sort((a, b) => a.start - b.start);
  nonOverlapping.push(...chosen);

  const nodes: React.ReactNode[] = [];
  for (const span of nonOverlapping) {
    if (span.start > cursor) {
      nodes.push(<span key={`txt-${cursor}`}>{text.slice(cursor, span.start)}</span>);
    }
    const isActive = span.id === activeId;
    const toneClass = isActive
      ? TONE_CLASSES[span.tone].active
      : TONE_CLASSES[span.tone].base;

    nodes.push(
      <mark
        key={`mark-${span.id}-${span.start}`}
        ref={isActive ? activeRef : undefined}
        role="button"
        tabIndex={0}
        title={`${span.label} (chars ${span.start}–${span.end})`}
        onClick={() => onSelectSpan(span.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectSpan(span.id);
          }
        }}
        className={`cursor-pointer rounded-[3px] px-0.5 transition-colors duration-150 ${toneClass}`}
      >
        {text.slice(span.start, span.end)}
      </mark>,
    );
    cursor = span.end;
  }

  if (cursor < text.length) {
    nodes.push(<span key={`txt-tail-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return (
    <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
      {nodes}
    </div>
  );
}
