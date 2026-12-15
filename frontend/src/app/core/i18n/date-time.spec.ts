// SPDX-License-Identifier: AGPL-3.0-only
import { formatDateTime, formatRelative, formatShortDate } from './date-time';

const now = Date.parse('2026-11-07T12:00:00Z');
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

describe('date-time', () => {
  it('formats recent instants relatively', () => {
    expect(formatRelative(ago(10), 'en', now)).toBe('now');
    expect(formatRelative(ago(5 * 60), 'en', now)).toBe('5 minutes ago');
    expect(formatRelative(ago(3 * 3600), 'en', now)).toBe('3 hours ago');
    expect(formatRelative(ago(86400), 'en', now)).toBe('yesterday');
    expect(formatRelative(ago(2 * 604800), 'en', now)).toBe('2 weeks ago');
    expect(formatRelative(ago(5 * 60), 'fr', now)).toBe('il y a 5 minutes');
  });

  it('falls back to the absolute date after four weeks and for the full form', () => {
    expect(formatRelative(ago(40 * 86400), 'en', now)).toBe('Sep 28, 2026');
    expect(formatDateTime('2026-11-07T12:00:00Z', 'en')).toContain('2026');
  });

  it('formats the date and time in the given time zone', () => {
    expect(formatDateTime('2026-11-07T23:30:00Z', 'en', 'Asia/Tokyo')).toBe('Nov 8, 2026, 8:30 AM');
    expect(formatDateTime('2026-11-07T23:30:00Z', 'en', 'UTC')).toBe('Nov 7, 2026, 11:30 PM');
  });

  it('gives a short date without the time', () => {
    expect(formatShortDate('2026-11-07T12:00:00Z', 'en')).toBe('11/7/26');
    expect(formatShortDate('2026-11-07T12:00:00Z', 'fr')).toBe('07/11/2026');
  });
});
