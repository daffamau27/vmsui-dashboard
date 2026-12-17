export const MAP_SOURCE_STORAGE_KEY = 'vms-map-source';

/** @type {{ RASTER: 'raster', MAPLIBRE: 'maplibre' }} */
export const MAP_SOURCE_TYPES = {
	RASTER: 'raster',
	MAPLIBRE: 'maplibre'
};

export const MAP_SOURCE_IDS = {
	SEMAR: 'semar',
	DEFAULT: 'default',
	SEAMAP: 'seamap'
};

/**
 * @typedef {Object} MapSource
 * @property {string} id
 * @property {string} label
 * @property {import('leaflet').TileLayerOptions} [options] Raster tile options.
 * @property {string} [url] Raster tile URL template.
 * @property {'raster' | 'maplibre'} [type] Defaults to raster when omitted.
 * @property {string} [styleUrl] MapLibre style URL for vector based sources.
 * @property {string} [attribution] Attribution shown while the source is active.
 */

/** @type {Record<string, MapSource>} */
export const MAP_SOURCES = {
	[MAP_SOURCE_IDS.SEMAR]: {
		id: MAP_SOURCE_IDS.SEMAR,
		label: 'SeMAR',
		url: '/map-tiles/{z}/{x}/{y}.png',
		options: {
			minZoom: 2,
			maxZoom: 18,
			maxNativeZoom: 14,
			tileSize: 256,
			zoomOffset: 0,
			detectRetina: false,
			keepBuffer: 3,
			attribution: '&copy; SeMAR map tiles'
		}
	},
	[MAP_SOURCE_IDS.DEFAULT]: {
		id: MAP_SOURCE_IDS.DEFAULT,
		label: 'Default',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
		options: {
			minZoom: 2,
			maxZoom: 19,
			maxNativeZoom: 14,
			detectRetina: false,
			attribution:
				'Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom'
		}
	},
	// Open Waters publishes Seamap as vector tiles plus a MapLibre GL style and
	// has no raster endpoint, so it is attached through seamapGL.js instead of
	// a Leaflet tile layer.
	[MAP_SOURCE_IDS.SEAMAP]: {
		id: MAP_SOURCE_IDS.SEAMAP,
		label: 'Seamap',
		type: MAP_SOURCE_TYPES.MAPLIBRE,
		styleUrl: 'https://tiles.openwaters.io/seamap/style.json',
		attribution:
			'&copy; <a href="https://openwaters.io/charts/seamap">Open Waters: Seamap</a> &middot; &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &middot; &copy; <a href="https://mapterhorn.com/attribution">Mapterhorn</a>'
	}
};

export const DEFAULT_MAP_SOURCE_ID = MAP_SOURCE_IDS.SEMAR;

const DEFAULT_MAP_SOURCE = MAP_SOURCES[DEFAULT_MAP_SOURCE_ID];

export const VMS_TILE_URL = DEFAULT_MAP_SOURCE.url ?? '';
export const VMS_TILE_ATTRIBUTION = DEFAULT_MAP_SOURCE.options?.attribution ?? '';
export const VMS_TILE_OPTIONS = DEFAULT_MAP_SOURCE.options ?? {};

/**
 * @param {string | null | undefined} [sourceId]
 * @returns {string}
 */
export function getMapSourceId(sourceId) {
	if (isValidMapSourceId(sourceId)) return sourceId;

	if (typeof window !== 'undefined') {
		const stored = window.localStorage?.getItem(MAP_SOURCE_STORAGE_KEY);
		if (isValidMapSourceId(stored)) return stored;
	}

	return DEFAULT_MAP_SOURCE_ID;
}

/**
 * @param {string | null | undefined} [sourceId]
 * @returns {string}
 */
export function setStoredMapSourceId(sourceId) {
	const nextSourceId = getMapSourceId(sourceId);

	if (typeof window !== 'undefined') {
		window.localStorage?.setItem(MAP_SOURCE_STORAGE_KEY, nextSourceId);
		window.dispatchEvent?.(
			new CustomEvent('vms-map-source-change', {
				detail: { sourceId: nextSourceId }
			})
		);
	}

	return nextSourceId;
}

/**
 * @param {string} [sourceId]
 * @returns {MapSource}
 */
export function getMapTileConfig(sourceId) {
	const nextSourceId = getMapSourceId(sourceId);
	return MAP_SOURCES[nextSourceId] || MAP_SOURCES[DEFAULT_MAP_SOURCE_ID];
}

/**
 * Attaches the base layer for `sourceId`, replacing whatever base layer the map
 * already had. Raster sources resolve synchronously; vector sources (Seamap)
 * resolve once the MapLibre bundle has loaded, so the returned value may be a
 * promise. Callers can ignore it.
 *
 * @param {typeof import('leaflet')} leaflet
 * @param {import('leaflet').Map} map
 * @param {string} [sourceId]
 * @returns {import('leaflet').Layer | Promise<import('leaflet').Layer | null> | null}
 */
export function addMapTileLayer(leaflet, map, sourceId) {
	if (!leaflet || !map) return null;

	const source = getMapTileConfig(sourceId);

	if (isMapLibreSource(source)) return attachMapLibreTileLayer(map, source);

	return attachRasterTileLayer(leaflet, map, source);
}

/**
 * Switches the base layer of `map`. Already active sources are left alone.
 *
 * @param {typeof import('leaflet')} leaflet
 * @param {import('leaflet').Map} map
 * @param {string} [sourceId]
 * @returns {import('leaflet').Layer | Promise<import('leaflet').Layer | null> | null}
 */
export function switchMapTileLayer(leaflet, map, sourceId) {
	if (!leaflet || !map) return null;

	const source = getMapTileConfig(sourceId);

	// A different source was picked: stop any vector load that is still in
	// flight so it cannot attach itself over the user's choice later on.
	if (map._vmsPendingSourceId && map._vmsPendingSourceId !== source.id) {
		cancelPendingBaseTileLayer(map);
	}

	if (map._vmsMapSourceId === source.id && map._vmsBaseTileLayer) {
		return map._vmsBaseTileLayer;
	}

	if (map._vmsPendingSourceId === source.id && map._vmsBaseLayerPromise) {
		return map._vmsBaseLayerPromise;
	}

	return addMapTileLayer(leaflet, map, source.id);
}

/** @param {MapSource} source */
function isMapLibreSource(source) {
	return source?.type === MAP_SOURCE_TYPES.MAPLIBRE;
}

/**
 * Drops the in-flight Seamap attach, if any. Reassigning the token invalidates
 * the pending request; it also clears the request bookkeeping.
 *
 * @param {import('leaflet').Map} map
 */
function cancelPendingBaseTileLayer(map) {
	map._vmsBaseLayerToken = null;
	map._vmsPendingSourceId = null;
	map._vmsBaseLayerPromise = null;
}

/**
 * @param {import('leaflet').Map} map
 * @returns {import('leaflet').Layer | null}
 */
function removeBaseTileLayer(map) {
	const layer = map._vmsBaseTileLayer;
	if (!layer) return null;

	map._vmsBaseTileLayer = null;
	map._vmsBaseTileLayerType = null;
	map._vmsMapSourceId = null;

	map.removeLayer?.(layer);

	return layer;
}

/**
 * @param {typeof import('leaflet')} leaflet
 * @param {import('leaflet').Map} map
 * @param {MapSource} source
 * @returns {import('leaflet').Layer | null}
 */
function attachRasterTileLayer(leaflet, map, source) {
	if (!source.url) {
		console.warn('[MAP_SOURCE_INVALID]', source.id);
		return null;
	}

	cancelPendingBaseTileLayer(map);
	removeBaseTileLayer(map);

	const layer = leaflet.tileLayer(source.url, source.options).addTo(map);
	layer.bringToBack?.();

	map._vmsBaseTileLayer = layer;
	map._vmsBaseTileLayerType = MAP_SOURCE_TYPES.RASTER;
	map._vmsMapSourceId = source.id;

	return layer;
}

/**
 * Attaches a vector source (Open Waters Seamap) through MapLibre GL. The
 * current base layer stays on screen until the chart layer is ready, so the map
 * never flashes empty while the MapLibre bundle and style download.
 *
 * @param {import('leaflet').Map} map
 * @param {MapSource} source
 * @returns {Promise<import('leaflet').Layer | null>}
 */
function attachMapLibreTileLayer(map, source) {
	// A fresh token invalidates any request that is still in flight.
	const token = {};
	map._vmsBaseLayerToken = token;
	map._vmsPendingSourceId = source.id;

	/** @type {import('leaflet').Layer | null} */
	let createdLayer = null;

	const pending = (async () => {
		try {
			const { createSeamapLayer } = await import('$lib/utils/seamapGL.js');

			// The user picked another source while the bundle was loading.
			if (map._vmsBaseLayerToken !== token) return null;

			createdLayer = createSeamapLayer(source);

			// Attach first, then drop the previous base layer: the chart covers
			// the raster tiles right away, and a WebGL failure thrown by `addTo`
			// is caught below while the old base layer is still in place.
			createdLayer.addTo(map);
			removeBaseTileLayer(map);

			map._vmsBaseTileLayer = createdLayer;
			map._vmsBaseTileLayerType = MAP_SOURCE_TYPES.MAPLIBRE;
			map._vmsMapSourceId = source.id;

			return createdLayer;
		} catch (error) {
			// Keep the base layer that is already on the map: a WebGL or network
			// failure must not leave the map blank. A layer that failed halfway
			// through `addTo` still sits in the map's layer collection, so drop
			// it before bailing out.
			if (createdLayer && map._vmsBaseTileLayer !== createdLayer) {
				try {
					map.removeLayer?.(createdLayer);
				} catch {
					// The GL map never came up; nothing left to clean up.
				}
			}

			console.warn('[MAP_SOURCE_LOAD_ERROR]', source.id, error);
			return null;
		} finally {
			if (map._vmsBaseLayerToken === token) {
				map._vmsBaseLayerToken = null;
				map._vmsPendingSourceId = null;
				map._vmsBaseLayerPromise = null;
			}
		}
	})();

	map._vmsBaseLayerPromise = pending;

	return pending;
}

/**
 * @param {string | null | undefined} sourceId
 * @returns {sourceId is string}
 */
function isValidMapSourceId(sourceId) {
	return Boolean(sourceId && MAP_SOURCES[sourceId]);
}
