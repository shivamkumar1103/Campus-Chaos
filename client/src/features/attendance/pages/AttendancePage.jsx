import { useEffect, useState, useMemo } from 'react';
import {
  CalendarCheck,
  RefreshCw,
  Link2,
  Unlink,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '@/components/ui';
import { attendanceApi } from '../api/attendanceApi';
import { calculateAttendanceMargin } from '../utils/bunkCalculator';
import { SubjectAttendanceCard } from '../components/SubjectAttendanceCard';
import { SubjectDetailModal } from '../components/SubjectDetailModal';
import { ConnectContineoModal } from '../components/ConnectContineoModal';
import { cn } from '@/lib/utils';

export function AttendancePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'danger' | 'safe'
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [modalError, setModalError] = useState('');
  const [banner, setBanner] = useState(null); // { type: 'warn' | 'error' | 'info', text }

  const loadCached = async () => {
    setLoading(true);
    try {
      const res = await attendanceApi.getAttendance();
      setData(res);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to load attendance data.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCached();
  }, []);

  const handleSync = async (payload = {}) => {
    setSyncing(true);
    setModalError('');
    setBanner(null);

    try {
      const res = await attendanceApi.syncAttendance(payload);
      if (res.requiresVerification) {
        setChallenge({
          challengeToken: res.challengeToken,
          prompt: res.prompt,
          options: res.options,
        });
        setModalOpen(true);
        return;
      }

      setData(res);
      setChallenge(null);
      setModalOpen(false);
      if (res.syncWarning) {
        setBanner({ type: 'warn', text: res.syncWarning });
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not sync with Contineo.';
      if (modalOpen) {
        setModalError(msg);
      } else {
        setBanner({ type: 'error', text: msg });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleVerifyChallenge = async (payload) => {
    setSyncing(true);
    setModalError('');
    try {
      const res = await attendanceApi.verifySyncChallenge(payload);
      setData(res);
      setChallenge(null);
      setModalOpen(false);
    } catch (err) {
      setModalError(err.response?.data?.message || 'Verification failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleUnlink = async () => {
    setSyncing(true);
    try {
      const res = await attendanceApi.unlinkCredentials(false);
      setData(res);
      setBanner({
        type: 'info',
        text: 'Saved Contineo credentials removed. Your cached attendance remains visible.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err.response?.data?.message || 'Failed to unlink credentials.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const courses = data?.courses || [];
  const overall = data?.overall || { attended: 0, total: 0, percentage: 0 };
  const overallMargin = calculateAttendanceMargin(overall.attended, overall.total);

  const filteredCourses = useMemo(() => {
    if (filter === 'danger') {
      return courses.filter((c) => c.percentage < 75);
    }
    if (filter === 'safe') {
      return courses.filter((c) => c.percentage >= 75);
    }
    return courses;
  }, [courses, filter]);

  const belowCount = courses.filter((c) => c.percentage < 75).length;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <header className="brutal flex flex-wrap items-center justify-between gap-4 bg-acid p-5 text-obsidian">
        <div>
          <p className="font-mono text-[10px] font-bold tracking-[0.2em] uppercase">
            NIE Contineo Sync ✦ 75% Threshold
          </p>
          <h1 className="mt-1 flex items-center gap-2 font-display text-3xl leading-none font-extrabold uppercase sm:text-4xl">
            <CalendarCheck className="size-8" /> Attendance
          </h1>
          <p className="mt-1.5 font-mono text-xs font-bold uppercase opacity-80">
            {data?.usn ? `USN: ${data.usn}` : 'Connect your Contineo portal'}
            {data?.lastSyncedAt &&
              ` · Synced ${formatDistanceToNow(new Date(data.lastSyncedAt), { addSuffix: true })}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.hasSavedCredentials && (
            <Button
              variant="ink"
              disabled={syncing}
              onClick={() => handleSync({})}
            >
              {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              1-Click Sync
            </Button>
          )}
          <Button
            variant={data?.hasSavedCredentials ? 'paper' : 'ink'}
            disabled={syncing}
            onClick={() => {
              setChallenge(null);
              setModalError('');
              setModalOpen(true);
            }}
          >
            <Link2 />
            {data?.hasSavedCredentials ? 'Update Portal' : 'Link Contineo'}
          </Button>
          {data?.hasSavedCredentials && (
            <Button
              variant="hyper"
              size="sm"
              disabled={syncing}
              onClick={handleUnlink}
              title="Remove saved DOB & parent phone suffix"
            >
              <Unlink /> Unlink
            </Button>
          )}
        </div>
      </header>

      {/* Warning / Error Banner */}
      {(banner || data?.stale) && (
        <div
          className={cn(
            'brutal-sm flex items-start gap-3 p-4 text-sm font-bold',
            banner?.type === 'error'
              ? 'bg-hyper text-white'
              : banner?.type === 'info'
                ? 'bg-cobalt text-white'
                : 'bg-sun text-ink'
          )}
        >
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <p>
            {banner?.text ||
              data?.lastError ||
              'Contineo portal was unreachable. Showing your last cached attendance.'}
          </p>
        </div>
      )}

      {loading ? (
        <div className="brutal flex min-h-[240px] items-center justify-center bg-paper p-8 dark:bg-void">
          <div className="flex items-center gap-3 font-mono text-sm font-bold uppercase">
            <Loader2 className="size-5 animate-spin" /> Loading attendance cache...
          </div>
        </div>
      ) : courses.length === 0 ? (
        <div className="brutal flex flex-col items-center justify-center gap-4 bg-paper p-10 text-center dark:bg-void">
          <div className="brutal-flat bg-sun p-4 text-ink">
            <CalendarCheck className="size-10" />
          </div>
          <div className="max-w-md space-y-1.5">
            <h2 className="font-display text-2xl font-extrabold uppercase">
              No Attendance Synced Yet
            </h2>
            <p className="text-sm font-medium opacity-80">
              Link your NIE Contineo credentials (USN, Date of Birth, and parent phone last 4 digits)
              to pull your live subject breakdown and 75% bunk calculator.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              onClick={() => {
                setChallenge(null);
                setModalError('');
                setModalOpen(true);
              }}
            >
              <Link2 /> Link Contineo Now
            </Button>
            {import.meta.env.DEV && (
              <Button variant="sun" onClick={() => handleSync({ useMock: true })}>
                <Sparkles /> Load Sample Data
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Overall Summary Hero */}
          <section className="grid gap-4 md:grid-cols-3">
            <div
              className={cn(
                'brutal flex flex-col justify-between p-5 md:col-span-2',
                overallMargin.isSafe ? 'bg-mint text-ink' : 'bg-hyper text-white'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="brutal-flat bg-ink px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.16em] text-cream uppercase">
                  Overall Attendance
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase">
                  {overallMargin.isSafe ? (
                    <>
                      <CheckCircle2 className="size-4" /> Above 75%
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="size-4" /> Below 75%
                    </>
                  )}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="font-display text-5xl leading-none font-extrabold sm:text-6xl">
                    {overall.percentage.toFixed(1)}%
                  </p>
                  <p className="mt-2 font-mono text-xs font-bold uppercase opacity-90">
                    {overall.attended} of {overall.total} total classes attended
                  </p>
                </div>

                <div className="brutal-flat bg-paper px-3.5 py-2 font-mono text-xs font-extrabold text-ink uppercase">
                  {overallMargin.statusText}
                </div>
              </div>
            </div>

            <div className="brutal flex flex-col justify-between bg-paper p-5 text-ink dark:bg-void dark:text-cream">
              <p className="font-mono text-[10px] font-bold tracking-[0.18em] uppercase opacity-75">
                Subject Health
              </p>
              <div className="my-3 space-y-2">
                <div className="flex items-center justify-between font-mono text-sm font-bold">
                  <span>Total Subjects</span>
                  <span className="brutal-flat bg-sun px-2 py-0.5 text-ink">{courses.length}</span>
                </div>
                <div className="flex items-center justify-between font-mono text-sm font-bold">
                  <span>Safe (≥ 75%)</span>
                  <span className="brutal-flat bg-mint px-2 py-0.5 text-ink">
                    {courses.length - belowCount}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono text-sm font-bold">
                  <span>At Risk (&lt; 75%)</span>
                  <span className="brutal-flat bg-hyper px-2 py-0.5 text-white">
                    {belowCount}
                  </span>
                </div>
              </div>
              <p className="font-mono text-[10px] font-bold uppercase opacity-70">
                Fixed 75% minimum rule
              </p>
            </div>
          </section>

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All (${courses.length})` },
              { id: 'danger', label: `Below 75% (${belowCount})` },
              { id: 'safe', label: `Safe ≥ 75% (${courses.length - belowCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'brutal-sm cursor-pointer px-3.5 py-1.5 font-mono text-xs font-bold uppercase transition-colors',
                  filter === tab.id
                    ? 'bg-ink text-cream dark:bg-acid dark:text-obsidian'
                    : 'bg-paper text-ink hover:bg-sun dark:bg-void dark:text-cream'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Subject Grid */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => (
              <SubjectAttendanceCard
                key={course.code}
                course={course}
                onSelect={setSelectedCourse}
              />
            ))}
          </section>
        </>
      )}

      <SubjectDetailModal
        course={selectedCourse}
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourse(null)}
      />

      <ConnectContineoModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setChallenge(null);
          setModalError('');
        }}
        defaultUsn={data?.usn || ''}
        defaultVerificationType={data?.verificationType || 'father'}
        challenge={challenge}
        isSyncing={syncing}
        error={modalError}
        onSubmitSync={handleSync}
        onSubmitVerify={handleVerifyChallenge}
        onLoadMock={() => handleSync({ useMock: true })}
      />
    </div>
  );
}

