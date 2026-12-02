import { isReportDate } from './dailyReportNavigation.js';

/** @typedef {{x: number, y: number | null}} TelemetryPoint */
/** @typedef {{count: number, min: number | null, max: number | null, avg: number | null, latest: number | null}} TelemetryStats */
/** @typedef {{key: string, color: string, points: TelemetryPoint[], stats: TelemetryStats}} TelemetrySeries */
/** @typedef {{date: string, series: TelemetrySeries[], count: number}} TelemetryDay */
/** @typedef {{min?: number, max?: number}} AxisBounds */
/** @typedef {{min?: string | number, max?: string | number}} AxisDraft */
/** @typedef {{vessel_id?: number, vessel_name?: string, timezone?: string, days?: Array<{date: string, data?: Array<Record<string, unknown>>}>}} ChartTelemetryPayload */

export const MAX_CHART_KEYS = 20;
export const MAX_CHART_DAYS = 14;
export const TELEMETRY_COLORS = [
	'#38bdf8',
	'#f59e0b',
	'#34d399',
	'#f472b6',
	'#a78bfa',
	'#fb7185',
	'#22d3ee',
	'#facc15',
	'#818cf8',
	'#4ade80',
	'#e879f9',
	'#fb923c',
	'#2dd4bf',
	'#60a5fa',
	'#c084fc',
	'#fda4af',
	'#a3e635',
	'#f87171',
	'#67e8f9',
	'#d8b4fe'
];

/** @param {string} date @param {number} days */
export function shiftChartDate(date, days) {
	if (!isReportDate(date)) throw new Error('Select a valid date.');
	const value = new Date(`${date}T12:00:00Z`);
	value.setUTCDate(value.getUTCDate() + days);
	return value.toISOString().slice(0, 10);
}

/** @param {string} start @param {string} end */
export function chartDateRange(start, end) {
	if (!isReportDate(start) || !isReportDate(end))
		throw new Error('Select a valid start and end date.');
	if (start > end) throw new Error('End date must be on or after the start date.');
	const count =
		Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
	if (count > MAX_CHART_DAYS) throw new Error(`Select at most ${MAX_CHART_DAYS} days.`);
	return Array.from({ length: count }, (_, index) => shiftChartDate(start, index));
}

export function chartToday(offset = '', now = new Date()) {
	const match = String(offset).match(/^(?:UTC)?([+-])(\d{1,2})(?::(\d{2}))?$/);
	if (match) {
		const minutes = (Number(match[2]) * 60 + Number(match[3] || 0)) * (match[1] === '-' ? -1 : 1);
		return new Date(now.getTime() + minutes * 60000).toISOString().slice(0, 10);
	}
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** @param {unknown} value */
export function telemetryNumber(value) {
	if (typeof value !== 'number' && typeof value !== 'string') return null;
	if (typeof value === 'string' && !value.trim()) return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

/** @param {unknown} value */
export function timeToSeconds(value) {
	const match = String(value || '').match(/^(\d{2}):(\d{2}):(\d{2})$/);
	if (!match) return null;
	const [, h, m, s] = match.map(Number);
	return h < 24 && m < 60 && s < 60 ? h * 3600 + m * 60 + s : null;
}

/** @param {unknown} seconds */
export function formatChartTime(seconds, withSeconds = false) {
	const value = Math.max(0, Math.min(86399, Math.floor(Number(seconds) || 0)));
	const parts = [Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60];
	return parts
		.slice(0, withSeconds ? 3 : 2)
		.map((part) => String(part).padStart(2, '0'))
		.join(':');
}

/** @param {TelemetryPoint[]} points @returns {TelemetryStats} */
export function telemetryStats(points) {
	let count = 0,
		sum = 0,
		min = Infinity,
		max = -Infinity,
		latest = null;
	for (const point of points) {
		if (typeof point.y !== 'number' || !Number.isFinite(point.y)) continue;
		count += 1;
		sum += point.y;
		min = Math.min(min, point.y);
		max = Math.max(max, point.y);
		latest = point.y;
	}
	return {
		count,
		min: count ? min : null,
		max: count ? max : null,
		avg: count ? sum / count : null,
		latest
	};
}

/** @param {unknown} value */
export function formatTelemetryValue(value) {
	return typeof value === 'number' && Number.isFinite(value)
		? value.toLocaleString('en-US', { maximumFractionDigits: 4 })
		: '—';
}

/** @param {ChartTelemetryPayload | null} payload @param {string[]} keys @param {string[]} dates @returns {TelemetryDay[]} */
export function normalizeTelemetryDays(payload, keys, dates) {
	const days = new Map(
		(Array.isArray(payload?.days) ? payload.days : []).map((day) => [day.date, day])
	);
	return dates.map((date) => {
		const slots = new Map();
		for (const row of days.get(date)?.data || []) {
			const seconds = timeToSeconds(row?.time);
			if (seconds !== null) slots.set(Math.floor(seconds / 60), { row, seconds });
		}
		const series = keys.map((key, index) => {
			const points = Array.from({ length: 1440 }, (_, minute) => {
				const slot = slots.get(minute);
				return { x: slot?.seconds ?? minute * 60, y: telemetryNumber(slot?.row?.[key]) };
			});
			return {
				key,
				color: TELEMETRY_COLORS[index % TELEMETRY_COLORS.length],
				points,
				stats: telemetryStats(points)
			};
		});
		return { date, series, count: series.reduce((count, item) => count + item.stats.count, 0) };
	});
}

/** @param {Record<string, AxisDraft>} input @returns {Record<string, AxisBounds>} */
export function parseAxisBounds(input = {}) {
	const result = Object.create(null);
	for (const [key, bounds] of Object.entries(input)) {
		const min = bounds.min === '' || bounds.min == null ? undefined : Number(bounds.min);
		const max = bounds.max === '' || bounds.max == null ? undefined : Number(bounds.max);
		if (
			(min !== undefined && !Number.isFinite(min)) ||
			(max !== undefined && !Number.isFinite(max))
		)
			throw new Error(`Enter valid axis limits for ${key}.`);
		if (min !== undefined && max !== undefined && min >= max)
			throw new Error(`Minimum must be less than maximum for ${key}.`);
		result[key] = { min, max };
	}
	return result;
}

/** @param {{vesselAccess?: {vesselIds?: Array<number | {id?: number | string, vesselId?: number | string, dateLimit?: string | null, date_limit?: string | null}>}} | null} user
 * @param {{id?: number | string | null, vesselId?: number | string, dateLimit?: string | null, date_limit?: string | null} | null} vessel */
export function vesselChartDateLimit(user, vessel) {
	const id = vessel?.id ?? vessel?.vesselId;
	const entries = Array.isArray(user?.vesselAccess?.vesselIds) ? user.vesselAccess.vesselIds : [];
	const match = entries.find(
		(item) => item && typeof item === 'object' && String(item.id ?? item.vesselId) === String(id)
	);
	const entry = typeof match === 'object' ? match : null;
	const value = String(
		entry?.dateLimit || entry?.date_limit || vessel?.dateLimit || vessel?.date_limit || ''
	).slice(0, 10);
	return isReportDate(value) ? value : '';
}
