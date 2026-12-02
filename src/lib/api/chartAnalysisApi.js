import { apiRequest } from './authApi.js';
import { isReportDate } from '$lib/utils/dailyReportNavigation.js';
import { MAX_CHART_DAYS, MAX_CHART_KEYS } from '$lib/utils/chartAnalysis.js';
import { TIMEZONE_OFFSET_OPTIONS } from '$lib/utils/timezoneOptions.js';

/** @typedef {{vesselId?: number | string | null, keys?: string[], dates?: string[], timezoneMode?: string, timezoneOffset?: string, signal?: AbortSignal}} ChartQuery */

/** @param {unknown} vesselId */
function validateVessel(vesselId) {
	if (!Number.isSafeInteger(Number(vesselId)) || Number(vesselId) <= 0)
		throw new Error('Select a vessel.');
}

/** @param {{vesselId?: number | string | null, search?: string, signal?: AbortSignal}} options
 * @returns {Promise<{keys: string[], vessel_id?: number, vessel_name?: string}>} */
export async function getChartTelemetryKeys({ vesselId, search = '', signal } = {}) {
	validateVessel(vesselId);
	const params = new URLSearchParams({ vesselId: String(vesselId) });
	if (search.trim()) params.set('search', search.trim());
	const response = await apiRequest(`/chart/telemetry-keys?${params}`, { method: 'GET', signal });
	return response?.data || response;
}

/** @param {ChartQuery} options */
export function buildChartTelemetryQuery({
	vesselId,
	keys = [],
	dates = [],
	timezoneMode = 'auto',
	timezoneOffset = ''
} = {}) {
	validateVessel(vesselId);
	const uniqueKeys = [...new Set(keys)];
	const uniqueDates = [...new Set(dates)].sort();
	if (
		!uniqueKeys.length ||
		uniqueKeys.length > MAX_CHART_KEYS ||
		uniqueKeys.some((key) => typeof key !== 'string' || !key.trim() || key.includes(','))
	)
		throw new Error(`Select between 1 and ${MAX_CHART_KEYS} telemetry keys.`);
	if (
		!uniqueDates.length ||
		uniqueDates.length > MAX_CHART_DAYS ||
		uniqueDates.some((date) => !isReportDate(date))
	)
		throw new Error(`Select between 1 and ${MAX_CHART_DAYS} valid dates.`);
	if (!['auto', 'manual'].includes(timezoneMode)) throw new Error('Select a valid timezone mode.');
	if (
		timezoneMode === 'manual' &&
		!TIMEZONE_OFFSET_OPTIONS.some((option) => option.value === timezoneOffset)
	)
		throw new Error('Select a valid timezone offset.');
	const params = new URLSearchParams({
		vesselId: String(vesselId),
		keys: uniqueKeys.join(','),
		dates: uniqueDates.join(','),
		timezoneMode
	});
	if (timezoneMode === 'manual') params.set('timezoneOffset', timezoneOffset);
	return params.toString();
}

/** @param {ChartQuery} options @returns {Promise<import('$lib/utils/chartAnalysis.js').ChartTelemetryPayload>} */
export async function getChartTelemetryData({ signal, ...options } = {}) {
	const query = buildChartTelemetryQuery(options);
	const response = await apiRequest(`/chart/telemetry-data?${query}`, { method: 'GET', signal });
	return response?.data || response;
}
