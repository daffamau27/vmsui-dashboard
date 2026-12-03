/** @type {Promise<typeof import('chart.js/auto').default> | undefined} */
let runtime;

// Share both the import and registration across charts/pages, including concurrent loads.
export function loadChartRuntime() {
	if (!runtime) {
		runtime = Promise.all([import('chart.js/auto'), import('chartjs-plugin-zoom')])
			.then(([{ default: Chart }, { default: zoom }]) => {
				Chart.register(zoom);
				return Chart;
			})
			.catch((error) => {
				runtime = undefined;
				throw error;
			});
	}
	return runtime;
}

/** @type {Set<() => void>} */
const pending = new Set();
let frame = 0;

function renderNext() {
	frame = 0;
	const next = pending.values().next().value;
	if (next) {
		pending.delete(next);
		next();
	}
	if (pending.size) frame = requestAnimationFrame(renderNext);
}

// Yield between chart constructions instead of blocking navigation with a batch of canvases.
// Cancellation also releases queued work when a page is hidden or its data changes.
/** @param {AbortSignal} signal @returns {Promise<boolean>} */
export function waitForChartFrame(signal) {
	if (signal.aborted) return Promise.resolve(false);
	return new Promise((resolve) => {
		const ready = () => {
			signal.removeEventListener('abort', cancel);
			resolve(true);
		};
		const cancel = () => {
			pending.delete(ready);
			signal.removeEventListener('abort', cancel);
			if (!pending.size && frame) {
				cancelAnimationFrame(frame);
				frame = 0;
			}
			resolve(false);
		};
		pending.add(ready);
		signal.addEventListener('abort', cancel, { once: true });
		if (!frame) frame = requestAnimationFrame(renderNext);
	});
}
