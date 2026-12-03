const pulseRepository = require("../repositories/pulseRepository");
const roomRepository = require("../repositories/roomRepository");
const AppError = require("../utils/AppError");

const VALID_STATUSES = ["empty", "moderate", "packed"];

const DEFAULT_CAMPUS_SPOTS = [
  {
    name: "Mess",
    slug: "mess",
    category: "food",
    location: "Central Quadrangle",
    description: "Main student canteen & lunch counter",
    ttlMinutes: 25,
  },
  {
    name: "Print Shop (Xerox)",
    slug: "print-shop",
    category: "print",
    location: "Admin Block, Ground Floor",
    description: "Record binding, printouts & photocopy counter",
    ttlMinutes: 20,
  },
  {
    name: "Library",
    slug: "central-library",
    category: "study",
    location: "Library Building",
    description: "Main reading tables, reference & Wi-Fi zone",
    ttlMinutes: 30,
  },
  {
    name: "Gopi Canteen",
    slug: "gopi-canteen",
    category: "food",
    location: "Outside Ramanujacharya Bhavana (RB)",
    description: "Quick coffee, Maggi & snack break spot",
    ttlMinutes: 20,
  },
];

const ensureDefaultSpots = async () => {
  const count = await pulseRepository.countSpots();
  if (count === 0) {
    await pulseRepository.insertSpots(DEFAULT_CAMPUS_SPOTS).catch(() => {});
  }
};

const aggregateSpotReports = (spot, reports, userId) => {
  const breakdown = { empty: 0, moderate: 0, packed: 0 };
  let userLastReport = null;

  for (const r of reports) {
    if (breakdown[r.status] !== undefined) {
      breakdown[r.status] += 1;
    }
    if (
      userId &&
      !userLastReport &&
      r.reportedBy?.toString() === userId.toString()
    ) {
      userLastReport = {
        status: r.status,
        updatedAt: r.updatedAt,
        expiresAt: r.expiresAt,
      };
    }
  }

  let currentStatus = null;
  if (reports.length > 0) {
    // Reports are sorted newest-first, so tie-breaks naturally favor the most recent report
    let bestStatus = reports[0].status;
    let bestCount = -1;
    for (const st of VALID_STATUSES) {
      if (breakdown[st] > bestCount) {
        bestCount = breakdown[st];
        bestStatus = st;
      } else if (breakdown[st] === bestCount && st === reports[0].status) {
        bestStatus = st;
      }
    }
    currentStatus = bestStatus;
  }

  const latestReport = reports[0] || null;
  const maxExpiresAt =
    reports.length > 0
      ? new Date(
          Math.max(...reports.map((r) => new Date(r.expiresAt).getTime())),
        )
      : null;

  return {
    _id: spot._id,
    name: spot.name,
    slug: spot.slug,
    category: spot.category,
    location: spot.location,
    description: spot.description,
    ttlMinutes: spot.ttlMinutes,
    currentStatus,
    reportCount: reports.length,
    breakdown,
    lastReportedAt: latestReport ? latestReport.updatedAt : null,
    expiresAt: maxExpiresAt,
    userLastReport,
  };
};

const getCampusPulse = async (user) => {
  await ensureDefaultSpots();

  const now = new Date();
  const [spots, activeReports] = await Promise.all([
    pulseRepository.findActiveSpots(),
    pulseRepository.findActiveReports(now),
  ]);

  const reportsBySpot = new Map();
  for (const report of activeReports) {
    const key = report.spot.toString();
    if (!reportsBySpot.has(key)) {
      reportsBySpot.set(key, []);
    }
    reportsBySpot.get(key).push(report);
  }

  const userId = user?._id || null;
  const spotSummaries = spots.map((spot) => {
    const spotReports = reportsBySpot.get(spot._id.toString()) || [];
    return aggregateSpotReports(spot, spotReports, userId);
  });

  return {
    spots: spotSummaries,
    serverTime: now.toISOString(),
  };
};

const submitCrowdReport = async ({ spotId, status }, user) => {
  if (!spotId) {
    throw new AppError("spotId is required", 400);
  }
  if (!VALID_STATUSES.includes(status)) {
    throw new AppError(
      `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`,
      400,
    );
  }

  const spot = await pulseRepository.findSpotById(spotId);
  if (!spot || !spot.isActive) {
    throw new AppError("Campus spot not found", 404);
  }

  const ttlMinutes = spot.ttlMinutes || 25;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

  await pulseRepository.upsertUserReport({
    spotId: spot._id,
    userId: user._id,
    status,
    expiresAt,
  });

  const activeReports = await pulseRepository.findActiveReportsForSpot(
    spot._id,
    now,
  );
  return aggregateSpotReports(spot, activeReports, user._id);
};

const deleteCrowdReport = async ({ spotId }, user) => {
  if (!spotId) {
    throw new AppError("spotId is required", 400);
  }

  const spot = await pulseRepository.findSpotById(spotId);
  if (!spot || !spot.isActive) {
    throw new AppError("Campus spot not found", 404);
  }

  const deleted = await pulseRepository.deleteUserReport({
    spotId: spot._id,
    userId: user._id,
  });

  if (!deleted) {
    throw new AppError("No active report found to delete", 404);
  }

  const now = new Date();
  const activeReports = await pulseRepository.findActiveReportsForSpot(
    spot._id,
    now,
  );
  return aggregateSpotReports(spot, activeReports, user._id);
};

const createCampusSpot = async ({
  name,
  category,
  location,
  description,
  ttlMinutes,
}) => {
  if (!name || !name.trim()) {
    throw new AppError("Spot name is required", 400);
  }
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const parsedTtl = ttlMinutes !== undefined ? Number(ttlMinutes) : 25;
  if (Number.isNaN(parsedTtl) || parsedTtl < 20 || parsedTtl > 30) {
    throw new AppError("ttlMinutes must be between 20 and 30", 400);
  }

  return pulseRepository.createSpot({
    name: name.trim(),
    slug,
    category: category || "other",
    location: location?.trim() || "Main Campus",
    description: description?.trim() || "",
    ttlMinutes: parsedTtl,
  });
};

const getISTDateParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === "24" ? "00" : map.hour;
  return {
    day: map.weekday,
    timeStr: `${hour}:${map.minute}`,
  };
};

const getQuietStudyRooms = async ({
  building,
  floor,
  includeLabs = false,
} = {}) => {
  const roomFilter = {
    type: includeLabs ? { $in: ["class", "lab"] } : "class",
  };
  if (building) roomFilter.building = building;
  if (floor !== undefined && floor !== "" && floor !== "All") {
    roomFilter.floor = Number(floor);
  }

  const rooms = await roomRepository.findRooms(roomFilter);
  const now = new Date();
  const { day: todayDay, timeStr: currentTimeStr } = getISTDateParts(now);

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  const roomIds = rooms.map((r) => r._id);

  const [timetableEntries, liveBookings] = await Promise.all([
    roomRepository.findTimetableEntries(
      { room: { $in: roomIds }, day: todayDay },
      true,
    ),
    roomRepository.findBookings(
      { room: { $in: roomIds }, date: { $gte: startOfDay, $lte: endOfDay } },
      { bookedBy: true },
    ),
  ]);

  const cancelledTimetableIds = new Set(
    liveBookings
      .filter((b) => b.kind === "cancel" && b.linkedTimetableId)
      .map((b) => b.linkedTimetableId.toString()),
  );

  const adhocBookings = liveBookings.filter((b) => b.kind === "adhoc");

  const quietRooms = [];
  let occupiedNowCount = 0;

  for (const room of rooms) {
    const roomIdStr = room._id.toString();

    const roomTimetable = timetableEntries.filter(
      (e) => e.room && e.room.toString() === roomIdStr,
    );

    const activeTimetableNow = roomTimetable.filter(
      (e) =>
        !cancelledTimetableIds.has(e._id.toString()) &&
        e.start <= currentTimeStr &&
        e.end > currentTimeStr,
    );

    const cancelledNow = roomTimetable.some(
      (e) =>
        cancelledTimetableIds.has(e._id.toString()) &&
        e.start <= currentTimeStr &&
        e.end > currentTimeStr,
    );

    const roomAdhoc = adhocBookings.filter(
      (b) => b.room && b.room.toString() === roomIdStr,
    );

    const activeAdhocNow = roomAdhoc.filter(
      (b) => b.start <= currentTimeStr && b.end > currentTimeStr,
    );

    if (activeTimetableNow.length > 0 || activeAdhocNow.length > 0) {
      occupiedNowCount += 1;
      continue;
    }

    // Room is empty right now — find when the next class or teacher booking starts today
    const upcomingEvents = [
      ...roomTimetable
        .filter(
          (e) =>
            !cancelledTimetableIds.has(e._id.toString()) &&
            e.start > currentTimeStr,
        )
        .map((e) => ({
          start: e.start,
          label: `${e.subject}${e.classKey ? ` (${e.classKey})` : ""}`,
        })),
      ...roomAdhoc
        .filter((b) => b.start > currentTimeStr)
        .map((b) => ({
          start: b.start,
          label: b.purpose || `Booked by ${b.bookedBy?.name || "Faculty"}`,
        })),
    ].sort((a, b) => a.start.localeCompare(b.start));

    const nextEvent = upcomingEvents[0] || null;

    quietRooms.push({
      _id: room._id,
      name: room.name,
      building: room.building,
      type: room.type,
      floor: room.floor,
      freeUntil: nextEvent ? nextEvent.start : null,
      nextEventLabel: nextEvent ? nextEvent.label : null,
      wasCancelled: cancelledNow,
    });
  }

  // Prioritize cancelled-class rooms and rooms free longest
  quietRooms.sort((a, b) => {
    if (a.wasCancelled !== b.wasCancelled) return a.wasCancelled ? -1 : 1;
    if (!a.freeUntil && b.freeUntil) return -1;
    if (a.freeUntil && !b.freeUntil) return 1;
    if (a.freeUntil && b.freeUntil && a.freeUntil !== b.freeUntil) {
      return b.freeUntil.localeCompare(a.freeUntil);
    }
    return a.name.localeCompare(b.name);
  });

  return {
    evaluatedAt: currentTimeStr,
    day: todayDay,
    totalEvaluated: rooms.length,
    emptyNowCount: quietRooms.length,
    occupiedNowCount,
    rooms: quietRooms,
  };
};

module.exports = {
  getCampusPulse,
  submitCrowdReport,
  deleteCrowdReport,
  createCampusSpot,
  getQuietStudyRooms,
  DEFAULT_CAMPUS_SPOTS,
};
