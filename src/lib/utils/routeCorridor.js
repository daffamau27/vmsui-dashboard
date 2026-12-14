/** @typedef {[number, number]} Point */

const EARTH_RADIUS_M = 6371008.8;
// 15° arc steps keep round joins/caps smooth without bloating the ring.
const ARC_STEP_RAD = Math.PI / 12;
// Miter joins beyond 3x the radius fall back to a bevel so hairpins stay sane.
const MITER_LIMIT = 3;
const DUPLICATE_EPSILON_DEG = 1e-7;
const JOINT_EPSILON = 1e-12;

/**
 * @param {number} degrees
 * @returns {number}
 */
function toRadians(degrees) {
	return (degrees * Math.PI) / 180;
}

/**
 * @param {number} radians
 * @returns {number}
 */
function toDegrees(radians) {
	return (radians * 180) / Math.PI;
}

/**
 * @param {Point} a
 * @param {Point} b
 * @returns {number}
 */
function cross(a, b) {
	return a[0] * b[1] - a[1] * b[0];
}

/**
 * @param {any} entry
 * @returns {Point | null}
 */
function normalizeLatLng(entry) {
	if (Array.isArray(entry)) {
		const lat = Number(entry[0]);
		const lng = Number(entry[1]);
		return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
	}

	const lat = Number(entry?.latitude ?? entry?.lat);
	const lng = Number(entry?.longitude ?? entry?.lng ?? entry?.lon);

	return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
}

/**
 * @param {Point} vertex
 * @param {Point} normal
 * @param {number} radius
 * @param {number} sign
 * @returns {Point}
 */
function offsetPoint(vertex, normal, radius, sign) {
	return [vertex[0] + sign * normal[0] * radius, vertex[1] + sign * normal[1] * radius];
}

/**
 * @param {Point} pointA
 * @param {Point} directionA
 * @param {Point} pointB
 * @param {Point} directionB
 * @returns {Point | null}
 */
function lineIntersection(pointA, directionA, pointB, directionB) {
	const denominator = cross(directionA, directionB);
	if (Math.abs(denominator) < JOINT_EPSILON) return null;

	/** @type {Point} */
	const delta = [pointB[0] - pointA[0], pointB[1] - pointA[1]];
	const distance = cross(delta, directionB) / denominator;

	return [pointA[0] + distance * directionA[0], pointA[1] + distance * directionA[1]];
}

/**
 * A miter join is only usable while the trimmed corner stays inside the span of
 * both legs it trims; otherwise the corner falls back to a plain bevel.
 *
 * @param {Point} miter
 * @param {Array<[Point, Point]>} legs Leg spans as [start, end] pairs.
 * @returns {boolean}
 */
function fitsWithinLegs(miter, legs) {
	return legs.every(([from, to]) => {
		const dx = to[0] - from[0];
		const dy = to[1] - from[1];
		const lengthSquared = dx * dx + dy * dy;
		if (lengthSquared < JOINT_EPSILON) return false;

		const along = ((miter[0] - from[0]) * dx + (miter[1] - from[1]) * dy) / lengthSquared;

		return along >= -1e-9 && along <= 1 + 1e-9;
	});
}

/**
 * @param {Point} center
 * @param {number} radius
 * @returns {Point[]}
 */
function circleRing(center, radius) {
	const segments = Math.max(8, Math.round((Math.PI * 2) / ARC_STEP_RAD));
	/** @type {Point[]} */
	const ring = [];

	for (let index = 0; index < segments; index += 1) {
		const angle = (index / segments) * Math.PI * 2;
		ring.push([center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius]);
	}

	return ring;
}

/**
 * Buffer a projected route into a closed "stadium" ring: straight offsets along
 * every leg, round joins on the outside of corners, miter joins on the inside
 * and round caps at both ends.
 *
 * @param {Point[]} plane
 * @param {number} radius
 * @returns {Point[]}
 */
function buildBufferRing(plane, radius) {
	/** @type {Point[]} */
	const directions = [];
	/** @type {Point[]} */
	const normals = [];

	for (let index = 0; index < plane.length - 1; index += 1) {
		const dx = plane[index + 1][0] - plane[index][0];
		const dy = plane[index + 1][1] - plane[index][1];
		const length = Math.hypot(dx, dy) || 1;
		const unitX = dx / length;
		const unitY = dy / length;

		directions.push([unitX, unitY]);
		// Left normal: rotate the leg direction 90° counter-clockwise.
		normals.push([-unitY, unitX]);
	}

	const last = plane.length - 1;
	/** @type {Point[]} */
	const ring = [];

	/**
	 * @param {Point} point
	 */
	const push = (point) => {
		const previous = ring[ring.length - 1];
		const first = ring[0];
		/**
		 * @param {Point | undefined} other
		 */
		const near = (other) =>
			other && Math.abs(other[0] - point[0]) < 1e-6 && Math.abs(other[1] - point[1]) < 1e-6;

		// Drop repeats, including the closing point that would duplicate the start.
		if (near(previous) || (ring.length > 2 && near(first))) return;
		ring.push(point);
	};

	/**
	 * @param {Point} center
	 * @param {number} fromAngle
	 * @param {number} sweep
	 */
	const pushArc = (center, fromAngle, sweep) => {
		const steps = Math.max(1, Math.ceil(Math.abs(sweep) / ARC_STEP_RAD));
		for (let step = 1; step <= steps; step += 1) {
			const angle = fromAngle + (sweep * step) / steps;
			push([center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius]);
		}
	};

	// Left offset, from the first vertex to the last one.
	push(offsetPoint(plane[0], normals[0], radius, 1));

	for (let index = 0; index < last; index += 1) {
		const vertex = plane[index + 1];
		const endpoint = offsetPoint(vertex, normals[index], radius, 1);
		let point = endpoint;
		let turn = 0;

		if (index + 1 < last) {
			turn = Math.atan2(
				cross(directions[index], directions[index + 1]),
				directions[index][0] * directions[index + 1][0] +
					directions[index][1] * directions[index + 1][1]
			);

			if (turn > JOINT_EPSILON) {
				// Left turn: the left side folds inward, so both offsets meet at a miter.
				// The plain endpoint overshoots that corner, so it is replaced by the miter.
				const miter = lineIntersection(
					endpoint,
					directions[index],
					offsetPoint(vertex, normals[index + 1], radius, 1),
					directions[index + 1]
				);

				if (
					miter &&
					fitsWithinLegs(miter, [
						[plane[index], vertex],
						[vertex, plane[index + 2]]
					]) &&
					Math.hypot(miter[0] - vertex[0], miter[1] - vertex[1]) <= radius * MITER_LIMIT
				) {
					point = miter;
				}
			}
		}

		push(point);

		if (index + 1 === last) break;

		if (turn < -JOINT_EPSILON) {
			// Right turn: the left side is the outside of the corner.
			pushArc(vertex, Math.atan2(normals[index][1], normals[index][0]), turn);
		}
	}

	// Round cap over the final vertex.
	pushArc(plane[last], Math.atan2(normals[last - 1][1], normals[last - 1][0]), -Math.PI);

	// Right offset, back from the last vertex to the first one.
	for (let index = last - 1; index >= 0; index -= 1) {
		const vertex = plane[index];
		const endpoint = offsetPoint(vertex, normals[index], radius, -1);
		let point = endpoint;
		let turn = 0;

		if (index > 0) {
			turn = Math.atan2(
				cross(directions[index - 1], directions[index]),
				directions[index - 1][0] * directions[index][0] +
					directions[index - 1][1] * directions[index][1]
			);

			if (turn < -JOINT_EPSILON) {
				// Right turn: the right side folds inward, so trim it at a miter.
				const miter = lineIntersection(
					endpoint,
					directions[index],
					offsetPoint(vertex, normals[index - 1], radius, -1),
					directions[index - 1]
				);

				if (
					miter &&
					fitsWithinLegs(miter, [
						[plane[index - 1], vertex],
						[vertex, plane[index + 1]]
					]) &&
					Math.hypot(miter[0] - vertex[0], miter[1] - vertex[1]) <= radius * MITER_LIMIT
				) {
					point = miter;
				}
			}
		}

		push(point);

		if (index === 0) break;

		if (turn > JOINT_EPSILON) {
			// Left turn: the right side is the outside of the corner.
			pushArc(vertex, Math.atan2(-normals[index][1], -normals[index][0]), -turn);
		}
	}

	// Round cap over the first vertex, closing the ring back to its start.
	pushArc(plane[0], Math.atan2(-normals[0][1], -normals[0][0]), -Math.PI);

	return ring;
}

/**
 * Build a closed boundary ring around a route line at a fixed radius.
 *
 * @param {Array<Point | {latitude?: number, longitude?: number, lat?: number, lng?: number}>} latLngs
 *   Route points as [lat, lng] pairs (or Leaflet-style objects).
 * @param {number} radiusMeters Distance from the route line to the boundary.
 * @returns {Point[] | null} Closed ring of [lat, lng], or null when there is no route.
 */
export function buildRouteCorridor(latLngs, radiusMeters = 1000) {
	const radius = Number(radiusMeters);
	if (!Number.isFinite(radius) || radius <= 0) return null;

	/** @type {Point[]} */
	const source = [];
	(Array.isArray(latLngs) ? latLngs : []).forEach((entry) => {
		const point = normalizeLatLng(entry);
		if (!point || point[0] < -90 || point[0] > 90) return;
		source.push(point);
	});

	if (!source.length) return null;

	// Unwrap longitudes so a route crossing the antimeridian stays continuous.
	/** @type {Point[]} */
	const path = [];
	source.forEach(([lat, lng], index) => {
		if (!index) {
			path.push([lat, lng]);
			return;
		}

		const previousLng = path[index - 1][1];
		let unwrapped = lng;
		while (unwrapped - previousLng > 180) unwrapped -= 360;
		while (unwrapped - previousLng < -180) unwrapped += 360;
		path.push([lat, unwrapped]);
	});

	/** @type {Point[]} */
	const points = [];
	path.forEach((point) => {
		const previous = points[points.length - 1];
		if (
			previous &&
			Math.abs(point[0] - previous[0]) <= DUPLICATE_EPSILON_DEG &&
			Math.abs(point[1] - previous[1]) <= DUPLICATE_EPSILON_DEG
		) {
			return;
		}
		points.push(point);
	});

	if (!points.length) return null;

	// Local equirectangular projection: distances stay accurate around the route.
	const originLat = points.reduce((sum, point) => sum + point[0], 0) / points.length;
	const originLng = points.reduce((sum, point) => sum + point[1], 0) / points.length;
	const cosOriginLat = Math.max(Math.cos(toRadians(originLat)), 1e-6);

	/**
	 * @param {Point} point
	 * @returns {Point}
	 */
	const toPlane = (point) => [
		EARTH_RADIUS_M * toRadians(point[1] - originLng) * cosOriginLat,
		EARTH_RADIUS_M * toRadians(point[0])
	];
	/**
	 * @param {Point} point
	 * @returns {Point}
	 */
	const toLatLng = (point) => [
		toDegrees(point[1] / EARTH_RADIUS_M),
		originLng + toDegrees(point[0] / (EARTH_RADIUS_M * cosOriginLat))
	];

	const plane = points.map(toPlane);
	const ring = plane.length === 1 ? circleRing(plane[0], radius) : buildBufferRing(plane, radius);

	return ring.map(toLatLng);
}

export default buildRouteCorridor;
