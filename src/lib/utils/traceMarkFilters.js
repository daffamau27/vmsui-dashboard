/** @param {any} recording */
export function getTraceMarkCameraKey(recording) {
	return String(recording?.cameraToken || recording?.cameraName || '').trim();
}

/** @param {any} recording */
export function getTraceMarkType(recording) {
	return (
		String(recording?.type || '')
			.trim()
			.toUpperCase() || 'UNKNOWN'
	);
}

/** @param {string} type */
export function getTraceMarkTypeLabel(type) {
	if (type === 'MOTION') return 'Motion';
	if (type === 'SCENE_CHANGE') return 'Scene Change';
	if (type === 'UNKNOWN') return 'Unknown';
	return type
		.toLowerCase()
		.replaceAll('_', ' ')
		.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** @param {Array<any>} recordings */
export function buildTraceMarkTypeOptions(recordings = []) {
	return [...new Set(recordings.map(getTraceMarkType))]
		.map((key) => ({ key, name: getTraceMarkTypeLabel(key) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filter before grouping so excluded recordings cannot appear in a mixed marker's popup.
 * @param {Array<any>} recordings
 * @param {string[]} cameraKeys
 * @param {string[]} types
 */
export function filterTraceMarkRecords(recordings = [], cameraKeys = [], types = []) {
	const cameras = new Set(cameraKeys);
	const recordTypes = new Set(types);
	return recordings.filter(
		(recording) =>
			cameras.has(getTraceMarkCameraKey(recording)) && recordTypes.has(getTraceMarkType(recording))
	);
}
