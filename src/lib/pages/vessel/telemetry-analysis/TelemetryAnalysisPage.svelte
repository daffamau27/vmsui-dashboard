<script>
	import { onDestroy, onMount, untrack } from 'svelte';
	import {
		Activity,
		CalendarDays,
		CalendarRange,
		ChartLine,
		Check,
		ListFilter,
		Maximize2,
		Minimize2,
		Plus,
		RefreshCw,
		RotateCcw,
		Search,
		SlidersHorizontal,
		X
	} from 'lucide-svelte';
	import { selectedVesselId, selectedVesselInfo } from '$lib/stores/selectedVessel.svelte.js';
	import { currentUser } from '$lib/stores/authStore.js';
	import { fourDigitDateYear } from '$lib/actions/fourDigitDateYear.js';
	import { TIMEZONE_OFFSET_OPTIONS } from '$lib/utils/timezoneOptions.js';
	import { normalizeUtcLabel } from '$lib/utils/autoTimezoneLabel.js';
	import { isReportDate } from '$lib/utils/dailyReportNavigation.js';
	import { getChartTelemetryKeys, getChartTelemetryData } from '$lib/api/chartAnalysisApi.js';
	import {
		MAX_CHART_KEYS,
		MAX_CHART_DAYS,
		chartDateRange,
		chartToday,
		shiftChartDate,
		normalizeTelemetryDays,
		parseAxisBounds,
		vesselChartDateLimit
	} from '$lib/utils/chartAnalysis.js';
	import TelemetryDayChart from './TelemetryDayChart.svelte';
	import './telemetry-analysis.css';
	/** @typedef {import('$lib/utils/chartAnalysis.js').TelemetryDay} TelemetryDay */
	/** @typedef {import('$lib/utils/chartAnalysis.js').AxisBounds} AxisBounds */
	/** @typedef {import('$lib/utils/chartAnalysis.js').AxisDraft} AxisDraft */
	/** @typedef {{id?: number | string, vesselId?: number | string, vesselName?: string, name?: string, timezone?: string, timezoneOffset?: string, dateLimit?: string, date_limit?: string}} VesselInfo */
	/** @typedef {{vesselId: number | string, keys: string[], dates: string[], timezoneMode: string, timezoneOffset: string, signature: string, timezone: string, vesselName: string}} LoadedTelemetry */

	/** @type {{active?: boolean}} */
	let { active = false } = $props();
	/** @type {string[]} */
	let keys = $state([]);
	/** @type {string[]} */
	let selectedKeys = $state([]);
	let keySearch = $state('');
	let keysLoading = $state(false);
	let keysError = $state('');
	let loading = $state(false);
	let error = $state('');
	let dateMode = $state('range');
	let startDate = $state('');
	let endDate = $state('');
	let dateToAdd = $state('');
	/** @type {string[]} */
	let chosenDates = $state([]);
	let timezoneMode = $state('auto');
	let timezoneOffset = $state('+07:00');
	/** @type {LoadedTelemetry | null} */
	let loaded = $state(/** @type {LoadedTelemetry | null} */ (null));
	/** @type {TelemetryDay[]} */
	let panels = $state.raw([]);
	let filtersOpen = $state(true);
	let multiAxis = $state(true);
	let scalePanelOpen = $state(false);
	/** @type {Record<string, AxisDraft>} */
	let scaleDraft = $state({});
	/** @type {Record<string, AxisBounds>} */
	let scales = $state({});
	let scaleError = $state('');
	let resetToken = $state(0);
	/** @type {HTMLElement | null} */
	let workspace = $state(null);
	let fullscreen = $state(false);
	/** @type {AbortController | undefined} */
	let keysController;
	/** @type {AbortController | undefined} */
	let dataController;
	/** @type {number | string | null} */
	let loadedVesselId = null;
	let keyRequest = 0,
		dataRequest = 0;

	let vesselInfo = $derived(/** @type {VesselInfo | null} */ ($selectedVesselInfo));
	let currentVesselId = $derived(/** @type {number | string | null} */ ($selectedVesselId));
	let vesselName = $derived(vesselInfo?.vesselName || vesselInfo?.name || 'Selected vessel');
	let dateLimit = $derived(
		vesselChartDateLimit($currentUser, { ...vesselInfo, id: currentVesselId })
	);
	let knownOffset = $derived(
		timezoneMode === 'manual'
			? timezoneOffset
			: normalizeUtcLabel(
					(loaded?.timezoneMode === 'auto' ? loaded.timezone : '') ||
						vesselInfo?.timezone ||
						vesselInfo?.timezoneOffset
				)
	);
	let today = $derived(chartToday(knownOffset));
	let filteredKeys = $derived(
		keys.filter((key) => key.toLowerCase().includes(keySearch.toLowerCase().trim()))
	);
	let dateSelection = $derived.by(() => {
		try {
			const dates =
				dateMode === 'range' ? chartDateRange(startDate, endDate) : [...chosenDates].sort();
			if (!dates.length || dates.length > MAX_CHART_DAYS)
				throw new Error(`Select 1–${MAX_CHART_DAYS} dates.`);
			if (dates.some((date) => !isReportDate(date))) throw new Error('Select valid dates.');
			if (dateLimit && dates.some((date) => date < dateLimit))
				throw new Error(`Your vessel access starts on ${dateLimit}.`);
			if (knownOffset && dates.some((date) => date > today))
				throw new Error('Future dates are not available.');
			return { dates, error: '' };
		} catch (issue) {
			return { dates: [], error: issue instanceof Error ? issue.message : 'Select valid dates.' };
		}
	});
	let selectionSignature = $derived(
		JSON.stringify({
			vesselId: currentVesselId,
			keys: [...selectedKeys].sort(),
			dates: dateSelection.dates,
			timezoneMode,
			timezoneOffset: timezoneMode === 'manual' ? timezoneOffset : ''
		})
	);
	let hasFilterChanges = $derived(Boolean(loaded && loaded.signature !== selectionSignature));
	let axisKeys = $derived(multiAxis ? loaded?.keys || [] : ['__shared__']);

	/** @param {string} key @param {boolean} checked */
	function toggleKey(key, checked) {
		if (checked && selectedKeys.length < MAX_CHART_KEYS) selectedKeys = [...selectedKeys, key];
		else if (!checked) selectedKeys = selectedKeys.filter((item) => item !== key);
	}

	function addDate() {
		if (!isReportDate(dateToAdd)) {
			error = 'Choose a valid date to add.';
			return;
		}
		if (chosenDates.includes(dateToAdd)) return;
		if (chosenDates.length >= MAX_CHART_DAYS) {
			error = `Select at most ${MAX_CHART_DAYS} dates.`;
			return;
		}
		chosenDates = [...chosenDates, dateToAdd].sort();
		error = '';
	}

	/** @param {number} count */
	function setPreset(count, offset = 0) {
		const end = shiftChartDate(today, offset);
		const start = shiftChartDate(end, -(count - 1));
		if (dateMode === 'range') {
			startDate = start;
			endDate = end;
		} else chosenDates = chartDateRange(start, end);
	}

	async function loadKeys(vesselId = currentVesselId) {
		const request = ++keyRequest;
		keysController?.abort();
		keysController = new AbortController();
		keysLoading = true;
		keysError = '';
		try {
			const result = await getChartTelemetryKeys({ vesselId, signal: keysController.signal });
			if (request !== keyRequest || String(vesselId) !== String(currentVesselId)) return;
			keys = [
				...new Set((result?.keys || []).filter((key) => typeof key === 'string' && key.trim()))
			].sort((a, b) => a.localeCompare(b));
			selectedKeys = selectedKeys.filter((key) => keys.includes(key));
			if (!selectedKeys.length) {
				const preferred = ['speed', 'me_port_rpm', 'me_stbd_rpm', 'me_center_rpm'].filter((key) =>
					keys.includes(key)
				);
				selectedKeys = preferred.length ? preferred : keys.slice(0, 5);
			}
		} catch (issue) {
			if (request === keyRequest && !(issue instanceof Error && issue.name === 'AbortError'))
				keysError = issue instanceof Error ? issue.message : 'Could not load telemetry keys.';
		} finally {
			if (request === keyRequest) keysLoading = false;
		}
	}

	async function loadData() {
		if (!selectedKeys.length || dateSelection.error || !currentVesselId || loading) return;
		const request = ++dataRequest;
		dataController?.abort();
		dataController = new AbortController();
		const options = {
			vesselId: currentVesselId,
			keys: [...selectedKeys].sort(),
			dates: [...dateSelection.dates],
			timezoneMode,
			timezoneOffset
		};
		const signature = selectionSignature;
		loading = true;
		error = '';
		try {
			const result = await getChartTelemetryData({ ...options, signal: dataController.signal });
			if (request !== dataRequest || String(options.vesselId) !== String(currentVesselId)) return;
			panels = normalizeTelemetryDays(result, options.keys, options.dates);
			loaded = {
				...options,
				signature,
				timezone:
					result?.timezone ||
					(options.timezoneMode === 'manual' ? `UTC${options.timezoneOffset}` : 'Vessel timezone'),
				vesselName: result?.vessel_name || vesselName
			};
			scaleDraft = {};
			scales = {};
			scaleError = '';
		} catch (issue) {
			if (request === dataRequest && !(issue instanceof Error && issue.name === 'AbortError'))
				error =
					issue instanceof Error ? issue.message : 'Could not load telemetry. Please try again.';
		} finally {
			if (request === dataRequest) loading = false;
		}
	}

	/** @param {string} key @param {'min' | 'max'} field @param {string} value */
	function setAxisDraft(key, field, value) {
		scaleDraft = { ...scaleDraft, [key]: { ...scaleDraft[key], [field]: value } };
	}
	function applyScales() {
		try {
			scales = parseAxisBounds(scaleDraft);
			scaleError = '';
		} catch (issue) {
			scaleError = issue instanceof Error ? issue.message : 'Enter valid axis limits.';
		}
	}
	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement === workspace) await document.exitFullscreen();
			else if (workspace?.requestFullscreen) await workspace.requestFullscreen();
			else error = 'Fullscreen is not supported by this browser.';
		} catch {
			error = 'Could not enter fullscreen. Please try again.';
		}
	}

	onMount(() => {
		startDate = today;
		endDate = today;
		dateToAdd = today;
		chosenDates = [today];
		const change = () => {
			fullscreen = document.fullscreenElement === workspace;
		};
		document.addEventListener('fullscreenchange', change);
		return () => document.removeEventListener('fullscreenchange', change);
	});
	onDestroy(() => {
		keyRequest += 1;
		dataRequest += 1;
		keysController?.abort();
		dataController?.abort();
	});
	$effect(() => {
		const vesselId = currentVesselId;
		if (!active || !vesselId) return;
		if (String(loadedVesselId) === String(vesselId)) return;
		loadedVesselId = vesselId;
		untrack(() => {
			dataRequest += 1;
			dataController?.abort();
			loading = false;
			keys = [];
			selectedKeys = [];
			keySearch = '';
			loaded = null;
			panels = [];
			scales = {};
			scaleDraft = {};
			error = '';
			loadKeys(vesselId);
		});
	});
	$effect(() => {
		if (!active && fullscreen && document.fullscreenElement === workspace)
			document.exitFullscreen().catch(() => {});
	});
</script>

<div class="telemetry-page">
	<header class="telemetry-heading">
		<div class="telemetry-heading-main">
			<span class="telemetry-heading-icon" aria-hidden="true">
				<Activity size={21} strokeWidth={2} />
			</span>
			<div>
				<span class="telemetry-kicker">Telemetry Analysis</span>
				<h1>{vesselName}</h1>
				<p>Explore vessel telemetry across days, with a separate line chart for each date.</p>
			</div>
		</div>
	</header>
	{#if !currentVesselId}<div class="telemetry-empty">
			Select a vessel in the topbar to get started.
		</div>{:else}
		<div class="telemetry-layout" class:filters-collapsed={!filtersOpen}>
			{#if filtersOpen}
				<aside class="telemetry-filters" aria-label="Telemetry filters">
					<section class="telemetry-filter-section">
						<div class="telemetry-section-heading">
							<div class="telemetry-section-title">
								<span class="telemetry-section-icon" aria-hidden="true">
									<ListFilter size={16} strokeWidth={2} />
								</span>
								<h2>Telemetry Keys</h2>
							</div>
							<span>{selectedKeys.length}/{MAX_CHART_KEYS}</span>
						</div>
						<label class="telemetry-field">
							<span>Search keys</span>
							<span class="telemetry-search-field">
								<Search size={15} strokeWidth={2} aria-hidden="true" />
								<input type="search" bind:value={keySearch} placeholder="Search telemetry keys…" />
							</span>
						</label>
						<div class="telemetry-key-actions">
							<button
								type="button"
								onclick={() => (selectedKeys = keys.slice(0, 5))}
								disabled={keysLoading || !keys.length}
								><ListFilter size={14} aria-hidden="true" /> First 5</button
							><button
								type="button"
								onclick={() => (selectedKeys = [])}
								disabled={!selectedKeys.length}><X size={14} aria-hidden="true" /> Clear</button
							><button type="button" onclick={() => loadKeys()} disabled={keysLoading}
								><RefreshCw size={14} aria-hidden="true" /> Refresh</button
							>
						</div>
						{#if keysLoading}<p class="telemetry-hint" role="status">
								Loading vessel telemetry keys…
							</p>
						{:else if keysError}<p class="telemetry-error" role="alert">{keysError}</p>
						{:else}<div class="telemetry-key-list">
								{#each filteredKeys as key (key)}
									<label class="telemetry-key-option" class:selected={selectedKeys.includes(key)}
										><input
											type="checkbox"
											checked={selectedKeys.includes(key)}
											disabled={!selectedKeys.includes(key) &&
												selectedKeys.length >= MAX_CHART_KEYS}
											onchange={(event) => toggleKey(key, event.currentTarget.checked)}
										/><span class="telemetry-key-tile">
											<span class="telemetry-key-label">{key}</span>
											<span class="telemetry-key-corner" aria-hidden="true"
												><Check size={11} strokeWidth={3} /></span
											>
										</span></label
									>
								{:else}<p class="telemetry-hint">
										{keys.length
											? 'No keys match your search.'
											: 'No telemetry keys available for this vessel.'}
									</p>{/each}
							</div>{/if}
						<p class="telemetry-hint">
							Numeric values only. Missing and non-numeric values remain gaps.
						</p>
					</section>
					<section class="telemetry-filter-section">
						<div class="telemetry-section-heading">
							<div class="telemetry-section-title">
								<span class="telemetry-section-icon tone-cyan" aria-hidden="true">
									<CalendarRange size={16} strokeWidth={2} />
								</span>
								<h2>Dates & Timezone</h2>
							</div>
							<span>Up to {MAX_CHART_DAYS} days</span>
						</div>
						<div class="telemetry-segmented" aria-label="Date selection mode">
							<button
								type="button"
								aria-pressed={dateMode === 'range'}
								onclick={() => (dateMode = 'range')}
								><CalendarRange size={14} aria-hidden="true" /> Date range</button
							><button
								type="button"
								aria-pressed={dateMode === 'dates'}
								onclick={() => (dateMode = 'dates')}
								><CalendarDays size={14} aria-hidden="true" /> Selected dates</button
							>
						</div>
						{#if dateMode === 'range'}
							<div class="telemetry-field-pair">
								<label class="telemetry-field"
									><span>Start</span><input
										type="date"
										use:fourDigitDateYear
										bind:value={startDate}
										min={dateLimit || undefined}
										max={knownOffset ? today : undefined}
									/></label
								><label class="telemetry-field"
									><span>End</span><input
										type="date"
										use:fourDigitDateYear
										bind:value={endDate}
										min={dateLimit || undefined}
										max={knownOffset ? today : undefined}
									/></label
								>
							</div>
						{:else}
							<label class="telemetry-field"
								><span>Add date</span><input
									type="date"
									use:fourDigitDateYear
									bind:value={dateToAdd}
									min={dateLimit || undefined}
									max={knownOffset ? today : undefined}
								/></label
							><button
								class="telemetry-add-date"
								type="button"
								onclick={addDate}
								disabled={chosenDates.length >= MAX_CHART_DAYS}
								><Plus size={14} aria-hidden="true" /> Add Date</button
							>
							<div class="telemetry-dates">
								{#each chosenDates as date (date)}<button
										type="button"
										onclick={() => (chosenDates = chosenDates.filter((item) => item !== date))}
										aria-label={`Remove ${date}`}>{date} <X size={13} aria-hidden="true" /></button
									>{/each}
							</div>
						{/if}
						<div class="telemetry-presets">
							<button type="button" onclick={() => setPreset(1)}>Today</button><button
								type="button"
								onclick={() => setPreset(1, -1)}>Yesterday</button
							><button type="button" onclick={() => setPreset(3)}>Last 3 days</button><button
								type="button"
								onclick={() => setPreset(7)}>Last 7 days</button
							>
						</div>
						<label class="telemetry-field"
							><span>Timezone Mode</span><select
								aria-label="Timezone Mode"
								bind:value={timezoneMode}
								><option value="auto">Auto — vessel timezone</option><option value="manual"
									>Manual</option
								></select
							></label
						>
						{#if timezoneMode === 'manual'}<label class="telemetry-field"
								><span>Timezone Offset</span><select
									aria-label="Timezone Offset"
									bind:value={timezoneOffset}
									>{#each TIMEZONE_OFFSET_OPTIONS as option (option.value)}<option
											value={option.value}>{option.label}</option
										>{/each}</select
								></label
							>{/if}
						{#if dateLimit}<p class="telemetry-hint">Available from {dateLimit}.</p>{/if}
						{#if dateSelection.error}<p class="telemetry-error" role="status">
								{dateSelection.error}
							</p>{/if}
						<button
							type="button"
							class="telemetry-load"
							onclick={loadData}
							disabled={loading ||
								keysLoading ||
								Boolean(keysError) ||
								!selectedKeys.length ||
								Boolean(dateSelection.error)}
							><ChartLine size={16} strokeWidth={2.2} aria-hidden="true" />{loading
								? 'Loading telemetry…'
								: 'Load Telemetry'}</button
						>
					</section>
				</aside>
			{/if}
			<section
				bind:this={workspace}
				class="telemetry-workspace"
				aria-label="Daily telemetry charts"
			>
				<div class="telemetry-toolbar">
					{#if !fullscreen}<button
							type="button"
							aria-expanded={filtersOpen}
							onclick={() => (filtersOpen = !filtersOpen)}
							><ListFilter size={15} aria-hidden="true" />{filtersOpen
								? 'Hide Filters'
								: 'Show Filters'}</button
						>{/if}
					<label class="telemetry-toggle">
						<input type="checkbox" bind:checked={multiAxis} />
						<span class="telemetry-toggle-check" aria-hidden="true"
							><Check size={13} strokeWidth={3} /></span
						>
						<span>Multi Y-Axis</span>
					</label>
					<button
						type="button"
						aria-expanded={scalePanelOpen}
						onclick={() => (scalePanelOpen = !scalePanelOpen)}
						disabled={!loaded}
						><SlidersHorizontal size={15} aria-hidden="true" /> Y-Axis Scales</button
					>
					<button type="button" onclick={() => (resetToken += 1)} disabled={!loaded}
						><RotateCcw size={14} aria-hidden="true" /> Reset Zoom</button
					>
					<button type="button" onclick={toggleFullscreen}
						>{#if fullscreen}<Minimize2 size={14} aria-hidden="true" />{:else}<Maximize2
								size={14}
								aria-hidden="true"
							/>{/if}{fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</button
					>
				</div>
				{#if error}<p class="telemetry-error telemetry-notice" role="alert">{error}</p>{/if}
				{#if scalePanelOpen && loaded}<section class="telemetry-scale-panel">
						<div class="telemetry-section-heading">
							<div class="telemetry-section-title">
								<span class="telemetry-section-icon tone-violet" aria-hidden="true">
									<SlidersHorizontal size={16} strokeWidth={2} />
								</span>
								<h2>Y-Axis Scales</h2>
							</div>
							<button
								type="button"
								onclick={() => {
									scaleDraft = {};
									scales = {};
									scaleError = '';
								}}><RotateCcw size={14} aria-hidden="true" /> Reset to Auto</button
							>
						</div>
						<div class="telemetry-scale-grid">
							{#each axisKeys as key (key)}<div class="telemetry-scale-item">
									<strong>{key === '__shared__' ? 'Shared Y-Axis' : key}</strong>
									<div class="telemetry-field-pair">
										<label class="telemetry-field"
											><span>Minimum</span><input
												type="number"
												step="any"
												placeholder="Auto"
												value={scaleDraft[key]?.min ?? ''}
												oninput={(event) => setAxisDraft(key, 'min', event.currentTarget.value)}
											/></label
										><label class="telemetry-field"
											><span>Maximum</span><input
												type="number"
												step="any"
												placeholder="Auto"
												value={scaleDraft[key]?.max ?? ''}
												oninput={(event) => setAxisDraft(key, 'max', event.currentTarget.value)}
											/></label
										>
									</div>
								</div>{/each}
						</div>
						{#if scaleError}<p class="telemetry-error" role="alert">{scaleError}</p>{/if}<button
							type="button"
							onclick={applyScales}>Apply Scales</button
						>
					</section>{/if}
				{#if hasFilterChanges}<p class="telemetry-notice" role="status">
						Filters have changed. Click Load Telemetry to update these charts.
					</p>{/if}
				{#if loading}<div class="telemetry-empty" role="status">
						<span class="telemetry-spinner" aria-hidden="true"></span>Loading telemetry for {dateSelection
							.dates.length} day(s)…
					</div>
				{:else if loaded}
					<div class="telemetry-results-heading">
						<strong>{loaded.vesselName}</strong><span
							>{loaded.dates.length} days · {loaded.keys.length} keys · {loaded.timezone}</span
						>
					</div>
					{#each panels as day (day.date)}<TelemetryDayChart
							{day}
							timezone={loaded.timezone}
							{active}
							{multiAxis}
							bounds={scales}
							{resetToken}
						/>{/each}
				{:else}<div class="telemetry-empty telemetry-initial">
						<span class="telemetry-kicker">Start exploring</span>
						<h2>Your vessel, one day at a time</h2>
						<p>
							Select telemetry keys and dates, then click Load Telemetry.<br />Each day is shown
							separately, from 00:00 to 23:59.
						</p>
					</div>{/if}
			</section>
		</div>
	{/if}
</div>
