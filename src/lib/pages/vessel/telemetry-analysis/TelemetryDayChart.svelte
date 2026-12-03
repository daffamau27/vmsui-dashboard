<script>
	import { Activity, TableProperties } from 'lucide-svelte';
	import ChartViewport from '$lib/components/ChartViewport.svelte';
	import { loadChartRuntime, waitForChartFrame } from '$lib/utils/chartRuntime.js';
	import { formatChartTime, formatTelemetryValue } from '$lib/utils/chartAnalysis.js';
	/** @typedef {import('$lib/utils/chartAnalysis.js').TelemetryDay} TelemetryDay */
	/** @typedef {import('$lib/utils/chartAnalysis.js').TelemetryPoint} TelemetryPoint */
	/** @typedef {import('$lib/utils/chartAnalysis.js').AxisBounds} AxisBounds */

	/** @type {{day: TelemetryDay, timezone?: string, active?: boolean, multiAxis?: boolean, bounds?: Record<string, AxisBounds>, resetToken?: number}} */
	let {
		day,
		timezone = '',
		active = false,
		multiAxis = true,
		bounds = {},
		resetToken = 0
	} = $props();
	/** @type {HTMLCanvasElement | null} */
	let canvas = $state(null);
	let chartError = $state('');
	let chartLoading = $state(true);
	let minimumWidth = $derived(multiAxis ? Math.max(620, 360 + day.series.length * 75) : 620);

	$effect(() => {
		const target = canvas;
		const settings = { day, timezone, multiAxis, bounds, resetToken };
		if (!active || !target || !day.count) return;
		let disposed = false;
		const controller = new AbortController();
		/** @type {import('chart.js').Chart<'line', TelemetryPoint[]> | undefined} */
		let chart;
		chartLoading = true;
		chartError = '';
		async function render() {
			try {
				const Chart = await loadChartRuntime();
				if (disposed || !target) return;
				if (!(await waitForChartFrame(controller.signal)) || disposed) return;
				const style = getComputedStyle(target);
				const text = style.getPropertyValue('--text-secondary').trim() || '#94a3b8';
				const grid = style.getPropertyValue('--color-border').trim() || 'rgba(148,163,184,0.15)';
				/** @type {import('chart.js').ChartOptions<'line'>['scales']} */
				const scales = {
					x: {
						type: 'linear',
						min: 0,
						max: 86399,
						ticks: {
							color: text,
							maxTicksLimit: 9,
							stepSize: 3600,
							callback: (value) => formatChartTime(value)
						},
						grid: { color: grid }
					}
				};
				const axisSeries = settings.multiAxis
					? settings.day.series
					: settings.day.series.slice(0, 1);
				axisSeries.forEach((series, index) => {
					const limit = settings.bounds[settings.multiAxis ? series.key : '__shared__'] || {};
					scales[`y${index}`] = {
						type: 'linear',
						position: index % 2 ? 'right' : 'left',
						min: limit.min,
						max: limit.max,
						title: {
							display: settings.multiAxis,
							text: series.key,
							color: series.color,
							font: { size: 10 }
						},
						ticks: { color: settings.multiAxis ? series.color : text, maxTicksLimit: 6 },
						grid: { color: grid, drawOnChartArea: index === 0 }
					};
				});
				chart = new Chart(target, {
					type: 'line',
					data: {
						datasets: settings.day.series.map((series, index) => ({
							label: series.key,
							data: series.points,
							yAxisID: `y${settings.multiAxis ? index : 0}`,
							borderColor: series.color,
							backgroundColor: series.color,
							borderWidth: 1.6,
							pointRadius: series.stats.count <= 60 ? 3 : 0,
							pointHoverRadius: 3,
							spanGaps: false,
							tension: 0,
							fill: false,
							stepped: false
						}))
					},
					options: {
						responsive: true,
						maintainAspectRatio: false,
						animation: false,
						parsing: false,
						normalized: true,
						resizeDelay: 100,
						interaction: { mode: 'index', intersect: false, axis: 'x' },
						scales,
						plugins: {
							legend: { labels: { color: text, boxWidth: 14, boxHeight: 3, font: { size: 11 } } },
							tooltip: {
								callbacks: {
									title: (items) =>
										`${settings.day.date} ${formatChartTime(items[0]?.parsed.x, true)} (${settings.timezone})`,
									label: (item) => `${item.dataset.label}: ${formatTelemetryValue(item.parsed.y)}`
								}
							},
							zoom: {
								limits: { x: { min: 0, max: 86399, minRange: 60 } },
								pan: { enabled: true, mode: 'x', modifierKey: 'shift' },
								zoom: {
									mode: 'x',
									wheel: { enabled: true, modifierKey: 'ctrl' },
									pinch: { enabled: true },
									drag: { enabled: true }
								}
							}
						}
					}
				});
			} catch (error) {
				if (!disposed)
					chartError = error instanceof Error ? error.message : 'Could not display this chart.';
			} finally {
				if (!disposed) chartLoading = false;
			}
		}
		render();
		return () => {
			disposed = true;
			controller.abort();
			chart?.destroy();
		};
	});
</script>

<article class="telemetry-day">
	<header class="telemetry-day-heading">
		<div>
			<span class="telemetry-kicker"
				><Activity size={13} strokeWidth={2} aria-hidden="true" /> Daily Telemetry</span
			>
			<h2>{day.date}</h2>
		</div>
		<div class="telemetry-day-meta">
			<span>{timezone || 'Vessel timezone'}</span><span
				>{day.count.toLocaleString('en-US')} numeric points</span
			>
		</div>
	</header>
	{#if !day.count}
		<div class="telemetry-empty">
			No numeric telemetry is available for the selected keys on this date.
		</div>
	{:else}
		{#if chartError}<p class="telemetry-error" role="alert">{chartError}</p>{/if}
		<div class="telemetry-chart-scroll" aria-busy={chartLoading}>
			<div class="telemetry-canvas-wrap" style:min-width={`${minimumWidth}px`}>
				<ChartViewport {active}>
					<canvas
						bind:this={canvas}
						aria-label={`Telemetry chart for ${day.date}: ${day.series.map((series) => series.key).join(', ')}. Values are summarized in the table below.`}
					></canvas>
				</ChartViewport>
			</div>
		</div>
		<p class="telemetry-hint">
			Ctrl + scroll to zoom · Drag to select a range · Shift + drag to pan · Click a legend item to
			hide/show it.
		</p>
	{/if}
	<details class="telemetry-stats">
		<summary>
			<TableProperties size={15} strokeWidth={2} aria-hidden="true" />
			Daily statistics <span>{day.series.length} keys</span>
		</summary>
		<div class="telemetry-table-scroll">
			<table>
				<thead
					><tr
						><th>Telemetry Key</th><th>Points</th><th>Minimum</th><th>Maximum</th><th>Average</th
						><th>Latest</th></tr
					></thead
				>
				<tbody
					>{#each day.series as series (series.key)}<tr
							><th
								><span class="telemetry-series-dot" style:background={series.color}
								></span>{series.key}</th
							><td>{series.stats.count}</td><td>{formatTelemetryValue(series.stats.min)}</td><td
								>{formatTelemetryValue(series.stats.max)}</td
							><td>{formatTelemetryValue(series.stats.avg)}</td><td
								>{formatTelemetryValue(series.stats.latest)}</td
							></tr
						>{/each}</tbody
				>
			</table>
		</div>
	</details>
</article>
