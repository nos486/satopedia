// Cron schedules in UTC, at odd minutes because sources are busiest on the hour.
export const CELESTRAK_SCHEDULE = "17 3 * * *"; // daily
/** Soon after a deploy, for data that the site has never tried to load. */
export const CATCH_UP_SCHEDULE = "*/10 * * * *";
export const GCAT_SCHEDULE = "43 3 * * MON"; // weekly
