/** @param {unknown} value */
function parseFormattedDurationSeconds(value) {
	if (typeof value !== 'string') return null;

	const text = value.trim();
	if (!text) return null;

	const isoDuration = text.match(
		/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i
	);
	if (isoDuration) {
		const [, days = 0, hours = 0, minutes = 0, seconds = 0] = isoDuration;
		return Number(days) * 86400 + Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
	}

	const clock = text.match(/^(\d+):([0-5]\d)(?::([0-5]\d))?$/);
	if (clock) {
		const first = Number(clock[1]);
		const minutes = Number(clock[2]);
		const seconds = Number(clock[3] || 0);
		return clock[3] === undefined
			? first * 3600 + minutes * 60
			: first * 3600 + minutes * 60 + seconds;
	}

	const unitPattern =
		/(\d+(?:\.\d+)?)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/gi;
	const matches = [...text.matchAll(unitPattern)];
	if (!matches.length || text.replace(unitPattern, '').replace(/[\s,]+/g, '')) return null;

	return matches.reduce((total, match) => {
		const amount = Number(match[1]);
		const unit = match[2].toLowerCase();
		const multiplier = /^(d|days?)$/.test(unit)
			? 86400
			: /^(h|hours?|hrs?)$/.test(unit)
				? 3600
				: /^(m|minutes?|mins?)$/.test(unit)
					? 60
					: 1;
		return total + amount * multiplier;
	}, 0);
}

/** @param {unknown} value */
function timeToSeconds(value) {
	const text = String(value || '').trim();
	const match = text.match(/^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/);

	if (match) {
		const hours = Number(match[1]);
		if (hours > 24) return null;
		return hours * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
	}

	if (!/^\d{4}-\d{2}-\d{2}[T ]/.test(text)) return null;
	const timestamp = Date.parse(text);
	return Number.isFinite(timestamp) ? timestamp / 1000 : null;
}

/** @param {Record<string, unknown> | null | undefined} row */
export function getHighRpmLowSpeedDurationSeconds(row) {
	const formattedDuration = row?.duration_formatted ?? row?.durationFormatted ?? row?.duration;
	const parsedFormattedDuration = parseFormattedDurationSeconds(formattedDuration);
	if (parsedFormattedDuration !== null) return parsedFormattedDuration;

	/** @type {[unknown, number][]} */
	const durationFields = [
		[row?.duration_seconds ?? row?.durationSeconds, 1],
		[row?.duration_minutes ?? row?.durationMinutes, 60]
	];
	for (const [value, multiplier] of durationFields) {
		if (value === null || value === undefined || String(value).trim() === '') continue;
		const number = Number(value);
		if (Number.isFinite(number) && number >= 0) return number * multiplier;
	}

	const startValue = row?.start_time || row?.startTime;
	const endValue = row?.end_time || row?.endTime;
	const start = timeToSeconds(startValue);
	const end = timeToSeconds(endValue);
	if (start === null || end === null) return null;

	const startIsTimestamp = /^\d{4}-\d{2}-\d{2}[T ]/.test(String(startValue || '').trim());
	const endIsTimestamp = /^\d{4}-\d{2}-\d{2}[T ]/.test(String(endValue || '').trim());
	if (startIsTimestamp || endIsTimestamp) {
		return startIsTimestamp && endIsTimestamp ? Math.max(0, end - start) : null;
	}

	return end >= start ? end - start : 86400 - start + end;
}

/** @param {Record<string, unknown> | null | undefined} row */
export function isHighRpmLowSpeedLongDuration(row) {
	const durationSeconds = getHighRpmLowSpeedDurationSeconds(row);
	return durationSeconds !== null && durationSeconds > 30 * 60;
}
