import { useState, useMemo } from 'react';
import { Activity, RefreshCw, Loader2, Timer, Radio } from 'lucide-react';
import { useCampusPulse, useReportSpotStatus, useDeleteSpotReport } from '../hooks/usePulse';
import { SpotPulseCard } from '../components/SpotPulseCard';
import { QuietStudySection } from '../components/QuietStudySection';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  { id: 'all', label: 'All Spots' },
  { id: 'food', label: 'Food & Coffee' },
  { id: 'print', label: 'Print & Xerox' },
  { id: 'study', label: 'Library & Study' },
  { id: 'recreation', label: 'Hangout' },
];

export function CampusPulsePage() {
  const [category, setCategory] = useState('all');
  const [reportingTarget, setReportingTarget] = useState(null);
  const [deletingSpotId, setDeletingSpotId] = useState(null);
  const [toast, setToast] = useState(null);

  const { data, isLoading, isFetching, refetch } = useCampusPulse();
  const reportMutation = useReportSpotStatus();
  const deleteMutation = useDeleteSpotReport();

  const filteredSpots = useMemo(() => {
    const spots = data?.spots ?? [];
    if (category === 'all') return spots;
    return spots.filter((s) => s.category === category);
  }, [data?.spots, category]);

  const handleReport = async (spotId, status) => {
    setReportingTarget({ spotId, status });
    try {
      const res = await reportMutation.mutateAsync({ spotId, status });
      setToast({ type: 'success', text: res.message || 'Status updated!' });
      setTimeout(() => setToast(null), 2500);
    } catch (err) {
      setToast({
        type: 'error',
        text: err.response?.data?.message || 'Could not submit status tap',
      });
      setTimeout(() => setToast(null), 3500);
    } finally {
      setReportingTarget(null);
    }
  };

  const handleDeleteReport = async (spotId) => {
    setDeletingSpotId(spotId);
    try {
      const res = await deleteMutation.mutateAsync(spotId);
      setToast({ type: 'success', text: res.message || 'Report removed!' });
      setTimeout(() => setToast(null), 2500);
    } catch (err) {
      setToast({
        type: 'error',
        text: err.response?.data?.message || 'Could not remove report',
      });
      setTimeout(() => setToast(null), 3500);
    } finally {
      setDeletingSpotId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Hero Header */}
      <header className="brutal bg-acid p-5 text-obsidian">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="brutal-flat inline-flex items-center gap-1.5 bg-obsidian px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.18em] text-acid uppercase">
                <Radio className="size-3 animate-pulse" />
                Live Crowd Pulse
              </span>
              <span className="brutal-flat inline-flex items-center gap-1 bg-paper px-2 py-0.5 font-mono text-[10px] font-bold text-ink uppercase">
                <Timer className="size-3" />
                Auto-Expires in 20–30m
              </span>
            </div>
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight sm:text-4xl">
              Skip the Queue. Find Quiet Seats.
            </h1>
            <p className="mt-1 max-w-2xl text-sm font-semibold opacity-90">
              Tap a 1-second crowd update for campus hotspots — stale reports vanish automatically.
              Scroll down for classrooms empty right now, synced directly with teacher room bookings.
            </p>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="brutal-sm inline-flex items-center gap-1.5 self-start bg-paper px-3.5 py-2 font-mono text-xs font-bold text-ink uppercase cursor-pointer"
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
            Sync Pulse
          </button>
        </div>
      </header>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={cn(
            'brutal-sm px-4 py-2.5 font-mono text-xs font-bold uppercase',
            toast.type === 'success' ? 'bg-mint text-ink' : 'bg-hyper text-white'
          )}
        >
          {toast.text}
        </div>
      )}

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                'brutal-sm px-3 py-1.5 font-mono text-xs font-bold uppercase cursor-pointer transition-colors',
                category === cat.id
                  ? 'bg-ink text-cream dark:bg-acid dark:text-obsidian'
                  : 'bg-paper text-ink hover:bg-sun dark:bg-void dark:text-cream'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase opacity-75">
          <Activity className="size-3.5" />
          {filteredSpots.length} Monitored {filteredSpots.length === 1 ? 'Spot' : 'Spots'}
        </p>
      </div>

      {/* Campus Spots Grid */}
      {isLoading ? (
        <div className="brutal bg-paper p-10 text-center font-mono text-xs dark:bg-void">
          <Loader2 className="mx-auto mb-2 size-5 animate-spin" />
          Loading live campus crowd pulse...
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSpots.map((spot) => (
            <SpotPulseCard
              key={spot._id}
              spot={spot}
              onReport={handleReport}
              onDeleteReport={handleDeleteReport}
              isReporting={reportingTarget?.spotId === spot._id}
              isDeleting={deletingSpotId === spot._id}
              reportingStatus={
                reportingTarget?.spotId === spot._id ? reportingTarget.status : null
              }
            />
          ))}
        </section>
      )}

      {/* Quiet Study Classrooms synced with Teacher Room Booking System */}
      <QuietStudySection />
    </div>
  );
}
