export const TARGET_THRESHOLD = 0.75;

/**
 * Computes 75% attendance margin:
 * - If >= 75%: how many consecutive classes can be skipped while staying >= 75%
 * - If < 75%: how many consecutive classes must be attended to reach >= 75%
 */
export function calculateAttendanceMargin(
  attended,
  total,
  threshold = TARGET_THRESHOLD,
) {
  const safeAttended = Number(attended) || 0;
  const safeTotal = Number(total) || 0;

  if (safeTotal <= 0) {
    return {
      percentage: 0,
      isSafe: false,
      canSkip: 0,
      mustAttend: 1,
      statusText: "No classes held yet",
    };
  }

  const ratio = safeAttended / safeTotal;
  const percentage = Number((ratio * 100).toFixed(2));

  if (ratio >= threshold) {
    const canSkip = Math.max(
      0,
      Math.floor((safeAttended - threshold * safeTotal) / threshold),
    );
    return {
      percentage,
      isSafe: true,
      canSkip,
      mustAttend: 0,
      statusText:
        canSkip > 0
          ? `Safe to bunk ${canSkip} ${canSkip === 1 ? "class" : "classes"}`
          : "On the edge — do not miss the next class",
    };
  }

  const mustAttend = Math.max(
    1,
    Math.ceil((threshold * safeTotal - safeAttended) / (1 - threshold)),
  );
  return {
    percentage,
    isSafe: false,
    canSkip: 0,
    mustAttend,
    statusText: `Attend next ${mustAttend} ${mustAttend === 1 ? "class" : "classes"} to hit 75%`,
  };
}
