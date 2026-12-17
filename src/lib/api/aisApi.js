import { getAccessToken } from '$lib/api/authApi.js';
import { getAisApiBaseUrl as getRuntimeAisApiBaseUrl } from '$lib/utils/runtimeConfig.js';

function normalizeBaseUrl(value = '') {
	return String(value || '')
		.trim()
		.replace(/\/+$/, '');
}

/**
 * AIS API base URL, resolved from the runtime config (/runtime-config.json,
 * env AIS_API_BASE_URL on the server) with a build-time fallback to
 * VITE_AIS_API_BASE_URL.
 */
export async function getAisApiBaseUrl() {
	return normalizeBaseUrl(await getRuntimeAisApiBaseUrl());
}

/**
 * @param {string} message
 * @param {number} status
 * @param {any} [data]
 */
function createAisApiError(message, status, data = null) {
	const error = /** @type {any} */ (new Error(message));
	error.status = status;
	error.data = data;
	return error;
}

/** @param {string} text */
function safeJsonParse(text) {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

/**
 * @param {string} path
 * @param {{ method?: string, body?: any, headers?: Record<string, string>, signal?: AbortSignal }} [options]
 */
async function aisApiRequest(path, options = {}) {
	const apiBaseUrl = await getAisApiBaseUrl();

	if (!apiBaseUrl) {
		throw createAisApiError(
			'AIS API base URL is not configured. Set AIS_API_BASE_URL (runtime) or VITE_AIS_API_BASE_URL (build time).',
			0,
			null
		);
	}

	const token = getAccessToken();

	/** @type {Record<string, string>} */
	const headers = {
		Accept: 'application/json',
		...(options.headers || {})
	};

	if (!(options.body instanceof FormData) && !headers['Content-Type']) {
		headers['Content-Type'] = 'application/json';
	}

	if (token) {
		headers.Authorization = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
	}

	const response = await fetch(`${apiBaseUrl}${path}`, {
		...options,
		headers
	});

	if (!response.ok) {
		const text = await response.text();
		const data = safeJsonParse(text);

		const message =
			data?.message || data?.error || text || `AIS request failed with status ${response.status}`;

		if (response.status === 401) {
			throw createAisApiError(
				'The login session has expired. Please log in again.',
				response.status,
				data
			);
		}

		if (response.status === 403) {
			throw createAisApiError(
				message || 'Missing can_access_ais_vessels permission or vessel access.',
				response.status,
				data
			);
		}

		throw createAisApiError(message, response.status, data);
	}

	const text = await response.text();

	if (!text) return null;

	return safeJsonParse(text);
}

/**
 * List discovered non-VMS AIS vessels (vms_ais_prod1.vessels) within 2 NM VMS
 * boundaries with pagination & sorting.
 *
 * Requires can_access_ais_vessels permission.
 */
export async function getNonVmsAisVesselsApi({
	search = '',
	nearestVmsVesselId = '',
	page = 1,
	pageSize = 20,
	sortBy = 'id',
	sortOrder = 'asc'
} = {}) {
	const params = new URLSearchParams();

	if (search) params.set('search', String(search));
	if (
		nearestVmsVesselId !== '' &&
		nearestVmsVesselId !== null &&
		nearestVmsVesselId !== undefined
	) {
		params.set('nearestVmsVesselId', String(nearestVmsVesselId));
	}

	params.set('page', String(page || 1));
	params.set('pageSize', String(pageSize || 20));
	params.set('sortBy', sortBy === 'name' ? 'name' : 'id');
	params.set('sortOrder', sortOrder === 'desc' ? 'desc' : 'asc');

	const response = await aisApiRequest(`/ais/non-vms/vessels?${params.toString()}`, {
		method: 'GET'
	});

	return response?.data || response;
}

/**
 * Fleet View positions (lat, lon, speed, heading, lastUpdated) for non-VMS AIS
 * vessels accessible by the user.
 *
 * Requires can_access_ais_vessels permission; the backend already limits the
 * result to the user's aisVesselAccess (all, selected, or none).
 *
 * @param {{ search?: string }} [options]
 */
export async function getAisFleetVesselsApi({ search = '' } = {}) {
	const params = new URLSearchParams();

	if (search) params.set('search', String(search));

	const query = params.toString();
	const response = await aisApiRequest(`/ais/non-vms/fleet/vessels${query ? `?${query}` : ''}`, {
		method: 'GET'
	});

	return response?.data || response;
}

/** Latest navigation for one or more VMS vessels. Always returns an array;
 * inaccessible vessels and vessels without AIS telemetry may be omitted.
 * @param {number|string|Array<number|string>} vesselIds
 * @param {{ signal?: AbortSignal, polling?: boolean }} [options]
 */
export async function getVmsVesselLatestAisApi(vesselIds, { signal, polling = false } = {}) {
	const values = Array.isArray(vesselIds) ? vesselIds : String(vesselIds).split(',');
	const ids = [];
	for (const value of values) {
		const text = String(value).trim();
		const id = Number(text);
		if (!/^\d+$/.test(text) || !Number.isSafeInteger(id) || id <= 0) {
			throw new Error('A valid vessel ID is required for every requested vessel.');
		}
		if (!ids.includes(id)) ids.push(id);
	}
	if (!ids.length) return [];
	const controller = new AbortController();
	const abort = () => controller.abort();
	if (signal?.aborted) abort();
	signal?.addEventListener('abort', abort, { once: true });
	const timeout = setTimeout(abort, 8000);
	try {
		const response = await aisApiRequest(
			`/ais/vms/vessels/${encodeURIComponent(ids.join(','))}/latest`,
			{
				method: 'GET',
				headers: polling ? { 'X-Polling': 'true' } : {},
				signal: controller.signal
			}
		);
		if (!Array.isArray(response?.data)) {
			throw new Error('Invalid AIS response: expected a vessel telemetry array.');
		}
		return response.data.filter((item) => item && ids.includes(Number(item.vesselId)));
	} finally {
		clearTimeout(timeout);
		signal?.removeEventListener('abort', abort);
	}
}

/** Historical AIS points use the same local date/time range as the GPS Trace API.
 * @param {{ vesselId: number|string, start: string, end: string, timezoneMode?: string, timezoneOffset?: string, signal?: AbortSignal }} options
 */
export async function getVmsVesselAisTrackApi({
	vesselId, start, end, timezoneMode = 'auto', timezoneOffset = '', signal
}) {
	if (!Number.isSafeInteger(Number(vesselId)) || Number(vesselId) <= 0) {
		throw new Error('A valid vessel ID is required.');
	}
	if (!start || !end) throw new Error('Start and end are required for AIS track.');
	const params = new URLSearchParams({ start, end, timezoneMode });
	if (timezoneOffset) params.set('timezoneOffset', timezoneOffset);
	const controller = new AbortController();
	const abort = () => controller.abort();
	if (signal?.aborted) abort();
	signal?.addEventListener('abort', abort, { once: true });
	const timeout = setTimeout(abort, 15000);
	try {
		const response = await aisApiRequest(`/ais/vms/vessels/${Number(vesselId)}/track?${params}`, {
			method: 'GET', signal: controller.signal
		});
		const data = response?.data;
		if (!data || String(data.vesselId) !== String(Number(vesselId)) || !Array.isArray(data.points)) {
			throw new Error('Invalid AIS track response for the selected vessel.');
		}
		return data;
	} finally {
		clearTimeout(timeout);
		signal?.removeEventListener('abort', abort);
	}
}
