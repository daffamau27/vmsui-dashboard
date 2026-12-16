import { formatTraceDateTime, parseTraceDateTimeMs } from './traceDateTime.js';

function number(value) {
	if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return NaN;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : NaN;
}

function hasPosition(point) {
	return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
		Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180 &&
		(point.latitude !== 0 || point.longitude !== 0);
}

/**
 * Add real AIS samples to normalized GPS telemetry; never synthesize engine readings.
 * Distances remain source-specific API values (not a sum of overlapping tracks).
 *
 * @param {Array<any>} gpsPoints normalized GPS trace points
 * @param {Array<any>} aisPoints raw points from the AIS track endpoint
 * @param {{ timezone?: string, aisTimezone?: string, start?: string|number, end?: string|number }} [options]
 * start/end accept a zone-less API date-time string or epoch milliseconds.
 */
export function mergeAisTracePoints(gpsPoints, aisPoints, {
	timezone = 'UTC+07:00', aisTimezone = timezone, start = '', end = ''
} = {}) {
	const timeOf = (point) => parseTraceDateTimeMs(point.timestampRaw ?? point.timestamp, timezone);
	const rangeStart = parseTraceDateTimeMs(start, aisTimezone);
	const rangeEnd = parseTraceDateTimeMs(end, aisTimezone);
	const aisByTime = new Map();
	for (const item of Array.isArray(aisPoints) ? aisPoints : []) {
		const timestamp = parseTraceDateTimeMs(item?.timestamp ?? item?.timeFormatted, aisTimezone);
		const latitude = number(item?.latitude);
		const longitude = number(item?.longitude);
		if (!Number.isFinite(timestamp) || !hasPosition({ latitude, longitude })) continue;
		if (Number.isFinite(rangeStart) && timestamp < rangeStart) continue;
		if (Number.isFinite(rangeEnd) && timestamp > rangeEnd) continue;
		if (aisByTime.has(timestamp)) continue;
		const heading = number(item.course);
		const speed = number(item.speed);
		const distance = number(item.distance);
		const displayTime = formatTraceDateTime(timestamp, timezone);
		aisByTime.set(timestamp, {
			latitude, longitude,
			heading: heading >= 0 && heading < 360 ? heading : NaN,
			speed: speed >= 0 ? speed : NaN,
			distance: distance >= 0 ? distance : NaN,
			distanceSource: 'AIS', positionSource: 'AIS', traceSource: 'AIS',
			timestampRaw: timestamp, timestamp: displayTime, timeFormatted: displayTime,
			rpm: {}, maxRpm: NaN, avgRpm: NaN, fuelPerMinute: NaN, fuelPerHour: NaN,
			weather: '-', ocean: {}, queue: NaN, sdCard: NaN, online: null
		});
	}
	const gpsTimes = new Set();
	const merged = gpsPoints.map((point) => {
		const timestamp = timeOf(point);
		gpsTimes.add(timestamp);
		const ais = aisByTime.get(timestamp);
		const gps = { ...point, traceSource: 'GPS', positionSource: 'GPS', distanceSource: 'GPS' };
		if (!ais || hasPosition(gps)) return gps;
		// A missing GPS position at an existing telemetry timestamp can use AIS
		// navigation while retaining that timestamp's genuine engine/fuel values.
		return {
			...gps, latitude: ais.latitude, longitude: ais.longitude,
			heading: Number.isFinite(ais.heading) ? ais.heading : gps.heading,
			speed: Number.isFinite(ais.speed) ? ais.speed : gps.speed,
			distance: Number.isFinite(gps.distance) ? gps.distance : ais.distance,
			distanceSource: Number.isFinite(gps.distance) ? 'GPS' : 'AIS',
			traceSource: 'GPS + AIS', positionSource: 'AIS'
		};
	});
	for (const [timestamp, point] of aisByTime) {
		if (!gpsTimes.has(timestamp)) merged.push(point);
	}
	return merged.sort((a, b) => {
		const aTime = timeOf(a), bTime = timeOf(b);
		return (Number.isFinite(aTime) ? aTime : Infinity) - (Number.isFinite(bTime) ? bTime : Infinity);
	});
}
