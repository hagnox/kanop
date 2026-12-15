// SPDX-License-Identifier: AGPL-3.0-only
// One time zone for the days of a run: the servers count report days in it (KANOP_REPORTS_TIME_ZONE), the
// browser shows dates in it and the specs date sprints and releases in it (fixtures.ts `addDays`). With two
// zones a sprint started "today" in one could start yesterday in the other (00:00-01:00 in Paris against UTC).
export const E2E_TIME_ZONE = process.env['KANOP_E2E_TIME_ZONE'] || 'UTC';

const DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: E2E_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar day (YYYY-MM-DD) of an instant in the run's time zone. */
export const dayOf = (instant: Date): string => DAY.format(instant);
