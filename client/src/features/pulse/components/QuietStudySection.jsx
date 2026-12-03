import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpenCheck,
  Building2,
  Clock,
  ArrowUpRight,
  Loader2,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { useQuietStudyRooms } from "../hooks/usePulse";
import { cn } from "@/lib/utils";

const BUILDINGS = [
  { value: "", label: "All Buildings" },
  { value: "Ramanujacharya Bhavana (RB)", label: "RB Block" },
  { value: "Shankaracharya Bhavan (SB)", label: "SB Block" },
  { value: "Madhwacharya Bhavana (MB)", label: "MB Block" },
];

function formatFloor(floor) {
  if (floor === -1) return "Basement";
  if (floor === 0) return "Ground Floor";
  if (floor === 1) return "1st Floor";
  if (floor === 2) return "2nd Floor";
  if (floor === 3) return "3rd Floor";
  return `Floor ${floor}`;
}

export function QuietStudySection() {
  const [building, setBuilding] = useState("");
  const [includeLabs, setIncludeLabs] = useState(false);

  const { data, isLoading, isFetching, refetch } = useQuietStudyRooms({
    building: building || undefined,
    includeLabs: includeLabs ? "true" : undefined,
  });

  const rooms = data?.rooms || [];

  return (
    <section className="brutal bg-paper p-5 text-ink dark:bg-void dark:text-cream">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b-[3px] border-[var(--ink-line)] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="brutal-flat inline-flex items-center gap-1.5 bg-acid px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-obsidian uppercase">
              <BookOpenCheck className="size-3.5" />
              Quiet Study Now
            </span>
            <span className="brutal-flat bg-cobalt px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-white uppercase">
              Synced w/ Teacher Room Bookings
            </span>
          </div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-tight">
            Empty Classrooms Right Now
          </h2>
          <p className="mt-1 font-mono text-xs opacity-75">
            Pulled live from faculty bookings, adhoc reservations, and cancelled
            timetable slots
            {data?.evaluatedAt
              ? ` • Checked at ${data.evaluatedAt} IST (${data.day})`
              : ""}
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="brutal-sm inline-flex items-center gap-1.5 bg-sun px-3 py-1.5 font-mono text-[11px] font-bold text-ink uppercase cursor-pointer"
          >
            <RefreshCw
              className={cn("size-3.5", isFetching && "animate-spin")}
            />
            Refresh
          </button>
          <Link
            to="/rooms"
            className="brutal-sm inline-flex items-center gap-1 bg-ink px-3 py-1.5 font-mono text-[11px] font-bold text-cream uppercase dark:bg-acid dark:text-obsidian"
          >
            Full Room Grid
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Filters & Live Count */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {BUILDINGS.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => setBuilding(b.value)}
              className={cn(
                "brutal-sm px-2.5 py-1 font-mono text-[11px] font-bold uppercase cursor-pointer transition-colors",
                building === b.value
                  ? "bg-ink text-cream dark:bg-acid dark:text-obsidian"
                  : "bg-paper text-ink hover:bg-sun dark:bg-obsidian dark:text-cream",
              )}
            >
              {b.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIncludeLabs((v) => !v)}
            className={cn(
              "brutal-sm px-2.5 py-1 font-mono text-[11px] font-bold uppercase cursor-pointer",
              includeLabs
                ? "bg-hyper text-white"
                : "bg-paper text-ink dark:bg-obsidian dark:text-cream",
            )}
          >
            {includeLabs ? "✓ Labs Included" : "+ Include Labs"}
          </button>
        </div>

        {data && (
          <div className="flex items-center gap-3 font-mono text-[11px] font-bold uppercase">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-acid">
              <span className="inline-block size-2.5 rounded-full bg-mint border border-[var(--ink-line)]" />
              {data.emptyNowCount} Empty
            </span>
            <span className="opacity-70">
              {data.occupiedNowCount} In Class / Booked
            </span>
          </div>
        )}
      </div>

      {/* Room Cards */}
      {isLoading ? (
        <div className="py-10 flex items-center justify-center gap-2 font-mono text-xs opacity-75">
          <Loader2 className="size-4 animate-spin" />
          Checking live timetable & teacher bookings...
        </div>
      ) : rooms.length === 0 ? (
        <div className="mt-4 brutal-flat bg-black/5 p-6 text-center font-mono text-xs dark:bg-white/5">
          All matching classrooms are currently in session or booked by faculty.
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {rooms.map((room) => (
            <div
              key={room._id}
              className="brutal-sm flex flex-col justify-between bg-cream p-3.5 text-ink dark:bg-obsidian dark:text-cream"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-extrabold uppercase">
                    {room.name}
                  </h3>
                  <span className="brutal-flat bg-mint px-1.5 py-0.5 font-mono text-[9px] font-bold text-ink uppercase">
                    EMPTY NOW
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1 font-mono text-[11px] opacity-75">
                  <Building2 className="size-3 shrink-0" />
                  <span className="truncate">
                    {room.building} · {formatFloor(room.floor)}
                  </span>
                </p>

                {room.wasCancelled && (
                  <p className="mt-2 inline-flex items-center gap-1 brutal-flat bg-sun px-2 py-0.5 font-mono text-[10px] font-bold text-ink uppercase">
                    <Sparkles className="size-3" />
                    Class Cancelled • Open
                  </p>
                )}
              </div>

              <div className="mt-3 pt-2 border-t border-dashed border-(--ink-line) font-mono text-[11px]">
                <p className="flex items-center gap-1 font-bold">
                  <Clock className="size-3 shrink-0" />
                  {room.freeUntil ? (
                    <span>Free until {room.freeUntil}</span>
                  ) : (
                    <span>Free for rest of day</span>
                  )}
                </p>
                {room.nextEventLabel && (
                  <p className="mt-0.5 truncate text-[10px] opacity-70">
                    Next: {room.nextEventLabel}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
