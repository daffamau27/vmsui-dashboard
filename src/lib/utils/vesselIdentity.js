// Vessel records report IMO and MMSI as null or an empty string when unknown.
export function cleanVesselIdValue(value) {
	if (value === null || value === undefined) return '';

	return String(value).trim();
}

// The vessel menu shows IMO first, and falls back to MMSI when IMO is empty.
export function getVesselIdentity(vessel) {
	const imo = cleanVesselIdValue(vessel?.imo);
	if (imo) return { label: 'IMO', value: imo };

	const mmsi = cleanVesselIdValue(vessel?.mmsi);
	if (mmsi) return { label: 'MMSI', value: mmsi };

	return { label: 'IMO', value: '-' };
}
