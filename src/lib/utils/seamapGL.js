import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { setWorkerUrl } from 'maplibre-gl';
// MapLibre GL v6 is ESM-only and keeps its tile decoder in a separate module
// worker. `?worker&url` makes Vite emit a self-contained worker chunk; a plain
// `?url` import would leave the worker's `maplibre-gl-shared.mjs` sibling
// unresolved and vector tiles would never load in production builds.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

let workerConfigured = false;

function configureWorker() {
	if (workerConfigured) return;

	setWorkerUrl(workerUrl);
	workerConfigured = true;
}

export function isWebGlSupported() {
	if (typeof document === 'undefined') return false;

	try {
		const canvas = document.createElement('canvas');
		return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
	} catch {
		return false;
	}
}

/**
 * Creates the Leaflet layer that renders the Open Waters Seamap style.
 * The layer is not attached to a map yet: Leaflet creates the underlying
 * MapLibre GL map in `onAdd`, so a failed construction never leaves a stray
 * WebGL context behind.
 *
 * @param {{ styleUrl?: string, attribution?: string }} source
 * @returns {import('leaflet').MaplibreGL}
 */
export function createSeamapLayer(source) {
	if (!source?.styleUrl) throw new Error('Seamap source is missing its MapLibre style URL');
	if (!isWebGlSupported()) throw new Error('WebGL is not available in this browser');

	configureWorker();

	return maplibreGL({
		style: source.styleUrl,
		// Leaflet owns the map, so MapLibre's own attribution control stays off.
		// Leaflet's attribution control then reads this string through the
		// layer's `getAttribution()` and removes it again when the layer goes.
		attributionControl: { customAttribution: source.attribution || '' }
	});
}
