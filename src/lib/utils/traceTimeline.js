/** @param {number} clientX @param {{left: number, width: number}} rect */
export function getTimelinePointerRatio(clientX, rect) {
	if (
		!Number.isFinite(clientX) ||
		!Number.isFinite(rect.left) ||
		!Number.isFinite(rect.width) ||
		rect.width <= 0
	)
		return null;
	return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
}

// Use elapsed time, not event index: gaps and uneven telemetry/CCTV spacing must
// preview the same timestamp that clicking this position would seek to.
/** @param {number} ratio @param {number} start @param {number} end */
export function getTimelineTimestampAtRatio(ratio, start, end) {
	if (!Number.isFinite(ratio) || !Number.isFinite(start) || !Number.isFinite(end) || end < start)
		return null;
	return start + (end - start) * Math.min(1, Math.max(0, ratio));
}
