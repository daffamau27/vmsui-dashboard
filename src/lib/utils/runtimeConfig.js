/** @type {{ apiBaseUrl: string, aisApiBaseUrl: string } | null} */
let cachedRuntimeConfig = null;
/** @type {Promise<{ apiBaseUrl: string, aisApiBaseUrl: string }> | null} */
let runtimeConfigRequest = null;

function normalizeBaseUrl(value = '') {
	return String(value || '').trim().replace(/\/+$/, '');
}

function getBuildTimeApiBaseUrl() {
	return normalizeBaseUrl(
		import.meta.env.PUBLIC_API_BASE_URL ||
			import.meta.env.VITE_API_BASE_URL ||
			import.meta.env.VITE_BACKEND_BASE_URL ||
			''
	);
}

function getBuildTimeAisApiBaseUrl() {
	const serverEnv =
		typeof process !== 'undefined' && process.env
			? process.env.AIS_API_BASE_URL || process.env.VITE_AIS_API_BASE_URL || ''
			: '';
	return normalizeBaseUrl(serverEnv || import.meta.env.VITE_AIS_API_BASE_URL || '');
}

async function fetchRuntimeConfig() {
	if (typeof window === 'undefined') {
		return {
			apiBaseUrl: getBuildTimeApiBaseUrl(),
			aisApiBaseUrl: getBuildTimeAisApiBaseUrl()
		};
	}

	if (window.__VMS_RUNTIME_CONFIG__) {
		return {
			apiBaseUrl: normalizeBaseUrl(window.__VMS_RUNTIME_CONFIG__.apiBaseUrl),
			aisApiBaseUrl: normalizeBaseUrl(window.__VMS_RUNTIME_CONFIG__.aisApiBaseUrl)
		};
	}

	const response = await fetch('/runtime-config.json', {
		method: 'GET',
		cache: 'no-store',
		headers: {
			Accept: 'application/json'
		}
	});

	if (!response.ok) {
		throw new Error(`Runtime config failed with status ${response.status}`);
	}

	const data = await response.json();

	return {
		apiBaseUrl: normalizeBaseUrl(data?.apiBaseUrl),
		aisApiBaseUrl: normalizeBaseUrl(data?.aisApiBaseUrl)
	};
}

export async function getRuntimeConfig() {
	if (cachedRuntimeConfig) return cachedRuntimeConfig;

	if (!runtimeConfigRequest) {
		runtimeConfigRequest = fetchRuntimeConfig()
			.catch((error) => {
				console.warn('[RUNTIME_CONFIG_FALLBACK]', error);
				return {
					apiBaseUrl: getBuildTimeApiBaseUrl(),
					aisApiBaseUrl: getBuildTimeAisApiBaseUrl()
				};
			})
			.finally(() => {
				runtimeConfigRequest = null;
			});
	}

	cachedRuntimeConfig = await runtimeConfigRequest;
	return cachedRuntimeConfig;
}

export async function getApiBaseUrl() {
	const runtimeConfig = await getRuntimeConfig();
	return normalizeBaseUrl(runtimeConfig?.apiBaseUrl || getBuildTimeApiBaseUrl());
}

export async function getAisApiBaseUrl() {
	const runtimeConfig = await getRuntimeConfig();
	return normalizeBaseUrl(runtimeConfig?.aisApiBaseUrl || getBuildTimeAisApiBaseUrl());
}

export function resetRuntimeConfigCache() {
	cachedRuntimeConfig = null;
	runtimeConfigRequest = null;
}
