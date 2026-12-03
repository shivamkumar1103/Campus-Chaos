import { useEffect, useState } from "react";
import {
  Utensils,
  Printer,
  BookOpen,
  Users,
  MapPin,
  Clock,
  Check,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const CATEGORY_META = {
  food: { label: "FOOD & COFFEE", icon: Utensils, chip: "bg-tang text-white" },
  print: { label: "PRINT & XEROX", icon: Printer, chip: "bg-sun text-ink" },
  study: { label: "STUDY ZONE", icon: BookOpen, chip: "bg-cobalt text-white" },
  recreation: { label: "HANGOUT", icon: Users, chip: "bg-hyper text-white" },
  admin: { label: "ADMIN", icon: Sparkles, chip: "bg-ink text-cream" },
  other: { label: "CAMPUS SPOT", icon: MapPin, chip: "bg-acid text-obsidian" },
};

const STATUS_CONFIG = {
  empty: {
    label: "EMPTY",
    sub: "No wait • Seats open",
    badgeClass: "bg-mint text-ink border-[var(--ink-line)]",
    btnActive:
      "bg-mint text-ink shadow-none translate-x-[2px] translate-y-[2px]",
    btnIdle:
      "bg-paper text-ink hover:bg-mint/40 dark:bg-void dark:text-cream dark:hover:bg-mint/20",
  },
  moderate: {
    label: "MODERATE",
    sub: "Short queue • Moving",
    badgeClass: "bg-sun text-ink border-[var(--ink-line)]",
    btnActive:
      "bg-sun text-ink shadow-none translate-x-[2px] translate-y-[2px]",
    btnIdle:
      "bg-paper text-ink hover:bg-sun/40 dark:bg-void dark:text-cream dark:hover:bg-sun/20",
  },
  packed: {
    label: "PACKED",
    sub: "Long queue • Full",
    badgeClass: "bg-hyper text-white border-[var(--ink-line)]",
    btnActive:
      "bg-hyper text-white shadow-none translate-x-[2px] translate-y-[2px]",
    btnIdle:
      "bg-paper text-ink hover:bg-hyper/25 dark:bg-void dark:text-cream dark:hover:bg-hyper/25",
  },
};

function formatTimeAgo(dateStr, nowMs) {
  if (!dateStr) return null;
  const diffMin = Math.max(
    0,
    Math.floor((nowMs - new Date(dateStr).getTime()) / 60000),
  );
  if (diffMin < 1) return "just now";
  return `${diffMin}m ago`;
}

function formatExpiresIn(dateStr, nowMs) {
  if (!dateStr) return null;
  const diffMin = Math.max(
    1,
    Math.ceil((new Date(dateStr).getTime() - nowMs) / 60000),
  );
  return `${diffMin}m`;
}

export function SpotPulseCard({
  spot,
  onReport,
  onDeleteReport,
  isReporting,
  isDeleting,
  reportingStatus,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const cat = CATEGORY_META[spot.category] || CATEGORY_META.other;
  const CatIcon = cat.icon;
  const statusInfo = spot.currentStatus
    ? STATUS_CONFIG[spot.currentStatus]
    : null;
  const userStatus = spot.userLastReport?.status || null;
  const updatedAgo = formatTimeAgo(spot.lastReportedAt, nowMs);
  const expiresIn = formatExpiresIn(spot.expiresAt, nowMs);

  return (
    <article className="brutal flex flex-col justify-between bg-paper p-4 text-ink dark:bg-void dark:text-cream">
      <div>
        {/* Top Row: Category + TTL */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span
            className={cn(
              "brutal-flat inline-flex items-center gap-1.5 px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest uppercase",
              cat.chip,
            )}
          >
            <CatIcon className="size-3" />
            {cat.label}
          </span>
          <span className="font-mono text-[10px] font-bold tracking-wider uppercase opacity-70">
            TTL {spot.ttlMinutes}m
          </span>
        </div>

        {/* Title & Location */}
        <h3 className="font-display text-xl font-extrabold leading-tight uppercase">
          {spot.name}
        </h3>
        <p className="mt-1 flex items-center gap-1 font-mono text-[11px] opacity-75">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">{spot.location}</span>
        </p>

        {/* Live Status Banner */}
        <div className="mt-3">
          {statusInfo ? (
            <div
              className={cn(
                "brutal-flat flex items-center justify-between gap-2 px-3 py-2",
                statusInfo.badgeClass,
              )}
            >
              <div>
                <p className="font-display text-sm font-extrabold tracking-wide uppercase">
                  {statusInfo.label}
                </p>
                <p className="font-mono text-[10px] font-semibold opacity-85">
                  {statusInfo.sub}
                </p>
              </div>
              <div className="text-right font-mono text-[10px] font-bold uppercase">
                <p>
                  {spot.reportCount} {spot.reportCount === 1 ? "tap" : "taps"}
                </p>
                {expiresIn && <p className="opacity-80">exp {expiresIn}</p>}
              </div>
            </div>
          ) : (
            <div className="brutal-flat border-dashed bg-black/5 px-3 py-2 dark:bg-white/5">
              <p className="font-display text-xs font-extrabold uppercase opacity-80">
                No Active Reports
              </p>
              <p className="font-mono text-[10px] opacity-65">
                Tap below to set live status (auto-expires in {spot.ttlMinutes}
                m)
              </p>
            </div>
          )}
        </div>

        {/* Freshness + Breakdown */}
        {spot.reportCount > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] opacity-75">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              Updated {updatedAgo}
            </span>
            <span>
              {spot.breakdown.empty}E · {spot.breakdown.moderate}M ·{" "}
              {spot.breakdown.packed}P
            </span>
          </div>
        )}
      </div>

      {/* 1-Second Tap Controls */}
      <div className="mt-4 pt-3 border-t-2 border-dashed border-(--ink-line)">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] font-bold tracking-[0.16em] uppercase opacity-75">
            1-Sec Status Tap
          </p>
          {userStatus && onDeleteReport && (
            <button
              type="button"
              disabled={isReporting || isDeleting}
              onClick={() => onDeleteReport(spot._id)}
              className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-hyper hover:underline cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              Clear my tap
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {["empty", "moderate", "packed"].map((st) => {
            const cfg = STATUS_CONFIG[st];
            const isSelected = userStatus === st;
            const isPendingThis = isReporting && reportingStatus === st;

            return (
              <button
                key={st}
                type="button"
                disabled={isReporting || isDeleting}
                onClick={() => onReport(spot._id, st)}
                className={cn(
                  "brutal-sm flex items-center justify-center gap-1 px-2 py-2 font-mono text-[11px] font-bold uppercase tracking-wide cursor-pointer transition-all disabled:opacity-60",
                  isSelected ? cfg.btnActive : cfg.btnIdle,
                )}
              >
                {isPendingThis ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : isSelected ? (
                  <Check className="size-3 stroke-3" />
                ) : null}
                <span>{cfg.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}
