import type { NavView } from '../types';

interface TopBarProps {
  activeView: NavView;
  onNavigate: (view: NavView) => void;
  onNewBrief: () => void;
  openRiskCount: number;
}

const NAV_ITEMS: Array<{ id: NavView; label: string }> = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'risk-radar', label: 'Risk Radar' },
  { id: 'scope-diff', label: 'Scope Diff' },
];

export function TopBar({
  activeView,
  onNavigate,
  onNewBrief,
  openRiskCount,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 focus-visible:rounded"
        >
          BriefReady
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const countSuffix =
              item.id === 'risk-radar' && openRiskCount > 0
                ? ` (${openRiskCount})`
                : '';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-slate-950'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {item.label}
                {countSuffix ? (
                  <span className="tabular-nums text-xs text-slate-400">{countSuffix}</span>
                ) : null}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-blue-600"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewBrief}
            className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-blue-700"
          >
            New Brief
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="flex items-center gap-5 overflow-x-auto border-t border-slate-100 px-6 py-2 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 pb-1 ${
                isActive
                  ? 'border-b-2 border-blue-600 text-slate-950'
                  : 'text-slate-500'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
