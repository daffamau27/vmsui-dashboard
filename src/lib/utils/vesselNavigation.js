import { formatTraceDateTime, parseTraceDateTimeMs } from './traceDateTime.js';

function numeric(value) {
	if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
	const number = Number(value);
	return Number.isFinite(number) ? number : null;
}

function angle(value) {
	const number = numeric(value);
	return number !== null && number >= 0 && number < 360 ? number : null;
}

function speed(value) {
	const number = numeric(value);
	return number !== null && number >= 0 ? number : null;
}

function timestamp(values, timezone) {
	for (const value of values) {
		const time = parseTraceDateTimeMs(value, timezone);
		if (Number.isFinite(time) && time > 0) return time;
	}
	return null;
}

function hasPosition(data) {
	return (
		data.latitude !== null &&
		data.longitude !== null &&
		Math.abs(data.latitude) <= 90 &&
		Math.abs(data.longitude) <= 180 &&
		(data.latitude !== 0 || data.longitude !== 0)
	);
}

// Fleet/dashboard expose GPS-device availability through `online`. Do not
// infer offline from a missing status, or use the separate AIS online status.
export function getGpsOnlineStatus(vessel = {}) {
	const value = vessel.online ?? vessel.gpsNavigation?.online;
	if (value === true || value === 1 || value === 'true' || value === 'online') return true;
	if (value === false || value === 0 || value === 'false' || value === 'offline') return false;
	return null;
}

export function isGpsOffline(vessel) {
	return getGpsOnlineStatus(vessel) === false;
}

// Keep the original fix: an AIS-overlaid lastUpdated must never become the GPS timestamp.
export function getGpsNavigation(vessel = {}) {
	if (vessel.gpsNavigation) return vessel.gpsNavigation;
	const timezone = vessel.timezone || vessel.timeZone || vessel.utcOffset || 'UTC+07:00';
	return {
		online: getGpsOnlineStatus(vessel),
		latitude: numeric(vessel.latitude ?? vessel.lat),
		longitude: numeric(vessel.longitude ?? vessel.lng),
		speed: speed(vessel.currentSpeed ?? vessel.speed),
		heading: angle(vessel.heading),
		course: angle(vessel.course),
		lastUpdated: vessel.gpsLastUpdated ?? vessel.lastUpdated ?? null,
		timestamp: timestamp([vessel.gpsSeenTs, vessel.gpsLastUpdated, vessel.lastUpdated], timezone),
		timezone
	};
}

// List/detail responses can arrive out of order. Do not regress to an older GPS fix.
export function latestGpsNavigation(previous, incoming) {
	const before = getGpsNavigation(previous);
	const next = getGpsNavigation(incoming);
	if (!hasPosition(next) && hasPosition(before)) return before;
	if (before.timestamp !== null && (next.timestamp === null || before.timestamp > next.timestamp)) {
		return before;
	}
	return next;
}

export function resolveVesselNavigation(vessel, ais = vessel.aisNavigation ?? null) {
	const gps = getGpsNavigation(vessel);
	const aisTime =
		ais && timestamp([ais.aisSeenTs, ais.aisSeenAt, ais.lastUpdated], ais.timezone || gps.timezone);
	const aisPosition = {
		latitude: numeric(ais?.latitude),
		longitude: numeric(ais?.longitude)
	};
	const sameVessel = ais && String(ais.vesselId) === String(vessel.vesselId ?? vessel.id);
	// Only an explicitly offline GPS fix is eligible. Both timestamps must be
	// known to prove AIS is newer; equal times keep GPS.
	const useAis = Boolean(
		isGpsOffline(vessel) &&
		sameVessel &&
		ais.hasAisData !== false &&
		aisTime !== null &&
		hasPosition(aisPosition) &&
		gps.timestamp !== null &&
		aisTime > gps.timestamp
	);
	const selected = useAis
		? aisPosition
		: hasPosition(gps)
			? gps
			: { latitude: null, longitude: null };
	const heading = useAis
		? (angle(ais.heading) ?? angle(ais.course) ?? gps.heading ?? gps.course)
		: (gps.heading ?? gps.course);
	return {
		...vessel,
		gpsNavigation: gps,
		aisNavigation: sameVessel ? ais : null,
		navigationSource: useAis ? 'AIS' : 'GPS',
		latitude: selected.latitude,
		longitude: selected.longitude,
		lat: selected.latitude,
		lng: selected.longitude,
		fleetLatitude: selected.latitude,
		fleetLongitude: selected.longitude,
		speed: useAis ? (speed(ais.speed) ?? gps.speed) : gps.speed,
		heading,
		course: useAis
			? (angle(ais.course) ?? angle(ais.heading) ?? gps.course ?? gps.heading)
			: gps.course,
		lastUpdated: useAis
			? formatTraceDateTime(aisTime, ais.timezone || gps.timezone)
			: gps.lastUpdated,
		navigationTimestamp: useAis ? aisTime : gps.timestamp
	};
}
