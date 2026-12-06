import { AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { calculateAttendanceMargin } from '../utils/bunkCalculator';
import { cn } from '@/lib/utils';

export function SubjectAttendanceCard({ course, onSelect }) {
  const { code, name, attended, total } = course;
  const margin = calculateAttendanceMargin(attended, total);
  const clampedPct = Math.min(100, Math.max(0, margin.percentage));

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onSelect?.(course)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.(course);
        }
      }}
      className="brutal-sm brutal-hover group flex cursor-pointer flex-col justify-between bg-paper p-4 text-ink dark:bg-void dark:text-cream"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <span className="brutal-flat bg-sun px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-ink uppercase">
            {code}
          </span>
          <span
            className={cn(
              'brutal-flat inline-flex items-center gap-1 px-2 py-0.5 font-mono text-xs font-extrabold',
              margin.isSafe ? 'bg-mint text-ink' : 'bg-hyper text-white'
            )}
          >
            {margin.isSafe ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <AlertTriangle className="size-3.5" />
            )}
            {margin.percentage.toFixed(1)}%
          </span>
        </div>

        <h3 className="mt-3 font-display text-base leading-tight font-extrabold uppercase">
          {name}
        </h3>
      </div>

      <div className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase opacity-85">
          <span>
            Attended: {attended} / {total}
          </span>
          <span>Target: 75%</span>
        </div>

        {/* Progress bar with 75% threshold marker */}
        <div className="brutal-flat relative h-4 w-full overflow-hidden bg-cream dark:bg-obsidian">
          <div
            className={cn(
              'h-full transition-all duration-300',
              margin.isSafe ? 'bg-mint' : 'bg-hyper'
            )}
            style={{ width: `${clampedPct}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-[3px] bg-ink dark:bg-acid"
            style={{ left: '75%' }}
            title="75% minimum threshold"
          />
        </div>

        <div
          className={cn(
            'brutal-flat px-2.5 py-1.5 font-mono text-[11px] font-bold',
            margin.isSafe
              ? 'bg-acid/40 text-ink dark:bg-acid/20 dark:text-acid'
              : 'bg-hyper/15 text-hyper dark:bg-hyper/25 dark:text-white'
          )}
        >
          {margin.statusText}
        </div>

        <p className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider uppercase opacity-70 group-hover:opacity-100">
          View class log <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </p>
      </div>
    </article>
  );
}

