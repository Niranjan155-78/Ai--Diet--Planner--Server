const DAY_IN_MS = 24 * 60 * 60 * 1000;

function getSevenDayProgressRange(now = new Date()) {
  const todayStart = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const startDate = new Date(todayStart - 6 * DAY_IN_MS);
  const endDate = new Date(todayStart + DAY_IN_MS);
  const dates = Array.from({ length: 7 }, (_, index) =>
    new Date(startDate.getTime() + index * DAY_IN_MS).toISOString().slice(0, 10),
  );

  return { startDate, endDate, dates };
}

function buildCalorieProgressReports(logs, patientIds, now = new Date()) {
  const { dates } = getSevenDayProgressRange(now);
  const reports = new Map();

  patientIds.forEach((patientId) => {
    reports.set(String(patientId), {
      totalCalories: 0,
      loggedMealCount: 0,
      days: dates.map((date) => ({
        date,
        totalCalories: 0,
        meals: [],
      })),
    });
  });

  const dayIndexes = new Map(dates.map((date, index) => [date, index]));
  logs.forEach((log) => {
    const report = reports.get(String(log.userId));
    if (!report) return;

    const loggedAt = new Date(log.createdAt || log.date);
    if (Number.isNaN(loggedAt.getTime())) return;

    const dayIndex = dayIndexes.get(loggedAt.toISOString().slice(0, 10));
    if (dayIndex === undefined) return;

    const calories = Number(log.calories);
    if (!Number.isFinite(calories) || calories < 0) return;

    report.totalCalories += calories;
    report.loggedMealCount += 1;
    report.days[dayIndex].totalCalories += calories;
    report.days[dayIndex].meals.push({
      meal: log.meal,
      calories,
      status: log.status || "ate",
      loggedAt,
    });
  });

  return reports;
}

module.exports = { buildCalorieProgressReports, getSevenDayProgressRange };
