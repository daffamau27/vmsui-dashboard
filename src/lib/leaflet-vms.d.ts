import type { Layer } from 'leaflet';
import 'leaflet';

/**
 * Private bookkeeping the map-source switcher keeps on every Leaflet map:
 * which base layer is attached, which source it belongs to, and the token of a
 * vector (MapLibre) load that may still be in flight.
 */
declare module 'leaflet' {
	interface Map {
		_vmsBaseTileLayer?: Layer | null;
		_vmsBaseTileLayerType?: 'raster' | 'maplibre' | null;
		_vmsMapSourceId?: string | null;
		_vmsBaseLayerToken?: unknown;
		_vmsPendingSourceId?: string | null;
		_vmsBaseLayerPromise?: Promise<Layer | null> | null;
	}
}
