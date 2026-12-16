import { describe, expect, it } from 'vitest';
import {
	buildTraceMarkTypeOptions,
	filterTraceMarkRecords,
	getTraceMarkType,
	getTraceMarkTypeLabel
} from './traceMarkFilters.js';

const recordings = [
	{ id: 'a-motion', cameraToken: 'a', type: 'MOTION', timestampMs: 1000 },
	{ id: 'a-scene', cameraToken: 'a', type: 'SCENE_CHANGE', timestampMs: 1000 },
	{ id: 'b-motion', cameraToken: 'b', type: 'MOTION', timestampMs: 2000 },
	{ id: 'b-scene', cameraToken: 'b', type: 'SCENE_CHANGE', timestampMs: 3000 }
];
const types = ['MOTION', 'SCENE_CHANGE'];
const ids = (items) => items.map((item) => item.id);

describe('Trace recording type filters', () => {
	it('builds a stable, deduplicated catalog from API recording types', () => {
		expect(buildTraceMarkTypeOptions([...recordings].reverse())).toEqual([
			{ key: 'MOTION', name: 'Motion' },
			{ key: 'SCENE_CHANGE', name: 'Scene Change' }
		]);
	});

	it('keeps every recording when all cameras and types are selected', () => {
		expect(filterTraceMarkRecords(recordings, ['a', 'b'], types)).toEqual(recordings);
	});

	it.each(types)('filters %s across every camera before timeline grouping', (type) => {
		const result = filterTraceMarkRecords(recordings, ['a', 'b'], [type]);
		expect(result).toHaveLength(2);
		expect(result.every((item) => item.type === type)).toBe(true);
	});

	it('intersects the camera and record type selections, including mixed timestamp groups', () => {
		expect(ids(filterTraceMarkRecords(recordings, ['a'], ['SCENE_CHANGE']))).toEqual(['a-scene']);
		expect(ids(filterTraceMarkRecords(recordings, ['b'], ['MOTION']))).toEqual(['b-motion']);
	});

	it('returns no recordings when either selection is cleared', () => {
		expect(filterTraceMarkRecords(recordings, [], types)).toEqual([]);
		expect(filterTraceMarkRecords(recordings, ['a', 'b'], [])).toEqual([]);
	});

	it('does not invent recordings for a camera/type combination without matches', () => {
		expect(filterTraceMarkRecords(recordings.slice(0, 1), ['a'], ['SCENE_CHANGE'])).toEqual([]);
	});

	it('handles empty API results and catalogs with only one type', () => {
		expect(buildTraceMarkTypeOptions([])).toEqual([]);
		expect(buildTraceMarkTypeOptions(recordings.slice(0, 1))).toEqual([
			{ key: 'MOTION', name: 'Motion' }
		]);
	});

	it('keeps legacy/unrecognized records available instead of guessing their type', () => {
		const legacy = [{ cameraName: 'Bridge' }, { cameraName: 'Bridge', type: ' camera_blocked ' }];
		expect(getTraceMarkType(legacy[0])).toBe('UNKNOWN');
		expect(getTraceMarkType(legacy[1])).toBe('CAMERA_BLOCKED');
		expect(getTraceMarkTypeLabel('CAMERA_BLOCKED')).toBe('Camera Blocked');
		expect(filterTraceMarkRecords(legacy, ['Bridge'], ['UNKNOWN', 'CAMERA_BLOCKED'])).toEqual(
			legacy
		);
	});

	it('preserves source data, timestamp order and record identity', () => {
		const before = JSON.stringify(recordings);
		const result = filterTraceMarkRecords(recordings, ['b', 'a'], types);
		expect(JSON.stringify(recordings)).toBe(before);
		expect(ids(result)).toEqual(ids(recordings));
		expect(result[0]).toBe(recordings[0]);
	});
});
