import { parseTraceDateTimeMs } from './traceDateTime.js';

export const CCTV_SNAPSHOT_MAX_AGE_MS = 30 * 60 * 1000;

/** @typedef {{url?: string, online?: boolean, status?: string, capturedAt?: unknown}} CctvSnapshot */

/** @param {unknown} value @param {string} timezone */
export function getCctvSnapshotTimestamp(value, timezone = 'UTC+00:00') {
	if (value instanceof Date) return value.getTime();
	// The API can send D/M/YYYY H:mm:ss (UTC+X). Do not let the browser
	// interpret this as MM/DD/YYYY or use the computer's local timezone.
	const normalized =
		typeof value === 'string'
			? value
					.trim()
					.replace(
						/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?/,
						(_, day, month, year, hour, minute, second = '00') =>
							`${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year} ${String(hour).padStart(2, '0')}:${minute}:${second}`
					)
			: value;
	return parseTraceDateTimeMs(normalized, timezone);
}

/** @param {CctvSnapshot | null} snapshot @param {number} now @param {string} timezone */
export function isCctvSnapshotOnline(snapshot, now, timezone = 'UTC+00:00') {
	if (
		!snapshot?.url ||
		snapshot.online === false ||
		snapshot.status?.trim().toLowerCase() === 'offline'
	)
		return false;
	const capturedAt = getCctvSnapshotTimestamp(snapshot.capturedAt, timezone);
	return (
		Number.isFinite(capturedAt) &&
		Number.isFinite(now) &&
		now - capturedAt <= CCTV_SNAPSHOT_MAX_AGE_MS
	);
}

/** @param {CctvSnapshot[]} snapshots @param {number} now @param {string} timezone */
export function getNextCctvStatusDelay(snapshots, now, timezone = 'UTC+00:00') {
	const expiresAt = snapshots
		.filter((snapshot) => isCctvSnapshotOnline(snapshot, now, timezone))
		.map(
			(snapshot) =>
				getCctvSnapshotTimestamp(snapshot.capturedAt, timezone) + CCTV_SNAPSHOT_MAX_AGE_MS + 1
		);
	if (!expiresAt.length) return null;
	// Recheck at the first expiry, independently of API polling. Cap long waits
	// to handle clock changes and avoid overflowing the browser timer limit.
	return Math.max(1, Math.min(60_000, Math.min(...expiresAt) - now));
}
