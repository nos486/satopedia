// Cron schedules in UTC, at odd minutes because sources are busiest on the hour.
export const CELESTRAK_SCHEDULE = "17 3 * * *"; // daily
export const GCAT_SCHEDULE = "43 3 * * MON"; // weekly
