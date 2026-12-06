import { useState, useMemo } from 'react';
import { Calendar, CheckCircle2, Clock, User, XCircle } from 'lucide-react';
import { Modal } from '@/features/lost-found/components/Modal';
import { calculateAttendanceMargin } from '../utils/bunkCalculator';
import { cn } from '@/lib/utils';

export function SubjectDetailModal({ course, open, onClose }) {
  const [tab, setTab] = useState('all'); // 'all' | 'present' | 'absent'

  const sessions = course?.sessions || [];
  const presentList = useMemo(
    () => sessions.filter((s) => s.status === 'present'),
    [sessions]
  );
  const absentList = useMemo(
    () => sessions.filter((s) => s.status === 'absent'),
    [sessions]
  );

  const visibleSessions = useMemo(() => {
    if (tab === 'present') return presentList;
    if (tab === 'absent') return absentList;
    return sessions;
  }, [tab, sessions, presentList, absentList]);

  if (!course) return null;

  const margin = calculateAttendanceMargin(course.attended, course.total);

  return (
    <Modal open={open} onClose={onClose} label={`${course.code} — Class Log`} className="max-w-2xl">
      <div className="space-y-4">
        {/* Course Summary Header */}
        <div className="brutal-sm bg-sun p-4 text-ink">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg leading-tight font-extrabold uppercase">
                {course.name}
              </h3>
              {course.faculty && (
                <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold uppercase opacity-85">
                  <User className="size-3.5" /> {course.faculty}
                </p>
              )}
            </div>
            <span
              className={cn(
                'brutal-flat px-2.5 py-1 font-mono text-sm font-extrabold',
                margin.isSafe ? 'bg-mint text-ink' : 'bg-hyper text-white'
              )}
            >
              {margin.percentage.toFixed(1)}%
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs font-bold uppercase">
            <span className="brutal-flat bg-paper px-2 py-0.5 text-ink">
              Attended: {course.attended} / {course.total}
            </span>
            {course.stillToGo > 0 && (
              <span className="brutal-flat bg-paper px-2 py-0.5 text-ink">
                Still to go: {course.stillToGo}
              </span>
            )}
            <span className="brutal-flat bg-ink px-2 py-0.5 text-cream">
              {margin.statusText}
            </span>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All (${sessions.length})` },
            { id: 'present', label: `Present (${presentList.length})` },
            { id: 'absent', label: `Absent (${absentList.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'brutal-sm cursor-pointer px-3 py-1.5 font-mono text-xs font-bold uppercase transition-colors',
                tab === item.id
                  ? 'bg-ink text-cream dark:bg-acid dark:text-obsidian'
                  : 'bg-paper text-ink hover:bg-sun dark:bg-void dark:text-cream'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Session List */}
        {visibleSessions.length === 0 ? (
          <div className="brutal-sm bg-cream p-6 text-center font-mono text-xs font-bold uppercase opacity-75 dark:bg-void">
            No {tab === 'all' ? '' : tab} class records found for this subject.
          </div>
        ) : (
          <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {visibleSessions.map((session, idx) => {
              const isPresent = session.status === 'present';
              return (
                <div
                  key={`${session.date}-${session.time}-${idx}`}
                  className="brutal-flat flex flex-wrap items-center justify-between gap-2 bg-cream px-3 py-2.5 text-ink dark:bg-void dark:text-cream"
                >
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="size-3.5 opacity-75" />
                      {session.date}
                    </span>
                    {session.time && (
                      <span className="inline-flex items-center gap-1.5 opacity-80">
                        <Clock className="size-3.5" />
                        {session.time}
                      </span>
                    )}
                  </div>

                  <span
                    className={cn(
                      'brutal-flat inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-extrabold uppercase',
                      isPresent ? 'bg-mint text-ink' : 'bg-hyper text-white'
                    )}
                  >
                    {isPresent ? (
                      <>
                        <CheckCircle2 className="size-3" /> Present
                      </>
                    ) : (
                      <>
                        <XCircle className="size-3" /> Absent
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

