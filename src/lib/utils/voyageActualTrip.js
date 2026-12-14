// Keep the API's cleaned/downsampled track order; do not recalculate its distance.
export function getActualTripLatLngs(points) {
	if (!Array.isArray(points)) return [];
	return points.flatMap((point) => {
		const lat = point?.latitude;
		const lng = point?.longitude;
		if (
			!['number', 'string'].includes(typeof lat) ||
			!['number', 'string'].includes(typeof lng) ||
			lat === null ||
			lat === undefined ||
			String(lat).trim() === '' ||
			lng === null ||
			lng === undefined ||
			String(lng).trim() === ''
		)
			return [];
		const latitude = Number(lat);
		const longitude = Number(lng);
		return Number.isFinite(latitude) &&
			Number.isFinite(longitude) &&
			Math.abs(latitude) <= 90 &&
			Math.abs(longitude) <= 180
			? [[latitude, longitude]]
			: [];
	});
}
