<script>
	import { onMount } from 'svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import { History, Play } from 'lucide-svelte';

	let {
		rows = [],
		loading = false,
		vesselOptions = [],
		alarmTypeOptions = [],
		pagination = { page: 1, totalItems: 0, totalPages: 1, hasNext: false, hasPrevious: false },
		canViewRecording = false,
		selectedVesselIds = $bindable([]),
		selectedStatus = $bindable(''),
		selectedAlarmTypes = $bindable([]),
		pageSize = $bindable(20),
		onApply = async () => {},
		onReset = async () => {},
		onPrevious = async () => {},
		onNext = async () => {},
		onViewRecording = () => {}
	} = $props();

	const filterId = $props.id();
	let alarmTypeFilterElement = $state(null);
	let vesselFilterElement = $state(null);
	let vesselSearchInput = $state(null);
	let vesselSearch = $state('');
	let selectedVesselKeys = $derived(selectedVesselIds.map(String));
	let vesselSearchKeyword = $derived(vesselSearch.trim().toLowerCase());
	let filteredVesselOptions = $derived(
		vesselOptions.filter((vessel) =>
			`${vessel.vesselName || ''} ${vessel.vesselId}`.toLowerCase().includes(vesselSearchKeyword)
		)
	);
	let vesselSelectionLabel = $derived(
		selectedVesselKeys.length === 1
			? vesselOptions.find((vessel) => String(vessel.vesselId) === selectedVesselKeys[0])
					?.vesselName || '1 vessel selected'
			: selectedVesselKeys.length
				? `${selectedVesselKeys.length} vessels selected`
				: 'All Vessels'
	);

	function toggleVessel(vesselId, checked) {
		const key = String(vesselId);
		selectedVesselIds = checked
			? selectedVesselKeys.includes(key)
				? selectedVesselIds
				: [...selectedVesselIds, vesselId]
			: selectedVesselIds.filter((id) => String(id) !== key);
	}

	function closeVesselDropdown() {
		vesselFilterElement?.removeAttribute('open');
		vesselSearch = '';
	}

	function handleVesselDropdownToggle(event) {
		if (event.currentTarget.open) {
			closeAlarmTypeDropdown();
			vesselSearchInput?.focus();
		} else {
			vesselSearch = '';
		}
	}

	function formatDateTime(value) {
		if (!value && value !== 0) return '-';

		if (typeof value === 'string' && Number.isNaN(Number(value))) {
			return value;
		}

		const timestamp = Number(value);
		if (!Number.isFinite(timestamp)) return String(value);

		const date = new Date(timestamp);
		if (Number.isNaN(date.getTime())) return '-';

		return date.toLocaleString('en-GB', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		});
	}

	function formatAlarmType(value) {
		return String(value || '-')
			.replace(/_/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.toUpperCase();
	}

	function getVesselName(row) {
		return (
			row?.vesselName ||
			row?.vessel_name ||
			row?.assetName ||
			row?.deviceName ||
			(row?.vesselId ? `Vessel ${row.vesselId}` : '-')
		);
	}

	function getStatusClass(status) {
		const normalized = String(status || '').toUpperCase();

		if (normalized === 'ACTIVE') return 'status-active';
		if (normalized === 'CLEARED') return 'status-cleared';

		return 'status-neutral';
	}

	// Only CCTV alarm events carry a CCTV motion recordId that can be played back.
	const RECORDING_ALARM_TYPES = new Set(['CAMERA_SCENE_CHANGE', 'CCTV_CAMERA_OFFLINE']);

	// The whole column belongs to the access_cctv permission: without it the
	// header and the cells are dropped, so no empty column is left behind.
	let showRecordingColumn = $derived(Boolean(canViewRecording));

	function hasRecording(row) {
		if (!showRecordingColumn || !row?.recordId) return false;

		return RECORDING_ALARM_TYPES.has(
			String(row?.alarmType || '')
				.trim()
				.toUpperCase()
		);
	}

	function closeAlarmTypeDropdown() {
		alarmTypeFilterElement?.removeAttribute?.('open');
	}

	function handleFilterOutsideClick(event) {
		if (!alarmTypeFilterElement?.contains(event.target)) closeAlarmTypeDropdown();
		if (!vesselFilterElement?.contains(event.target)) closeVesselDropdown();
	}

	function handleFilterKeydown(event) {
		if (event.key !== 'Escape') return;
		const openFilter = vesselFilterElement?.open
			? vesselFilterElement
			: alarmTypeFilterElement?.open
				? alarmTypeFilterElement
				: null;
		if (!openFilter) return;
		event.preventDefault();
		closeAlarmTypeDropdown();
		closeVesselDropdown();
		openFilter.querySelector('summary')?.focus();
	}

	function toggleAlarmType(alarmType, checked) {
		const normalizedType = String(alarmType || '')
			.trim()
			.toUpperCase();
		if (!normalizedType) return;

		selectedAlarmTypes = checked
			? [...new Set([...selectedAlarmTypes, normalizedType])]
			: selectedAlarmTypes.filter((type) => type !== normalizedType);
	}

	async function handleApplyFilter() {
		closeAlarmTypeDropdown();
		closeVesselDropdown();
		await onApply();
	}

	async function handleResetFilter() {
		closeAlarmTypeDropdown();
		closeVesselDropdown();
		await onReset();
	}

	onMount(() => {
		document.addEventListener('click', handleFilterOutsideClick);
		document.addEventListener('keydown', handleFilterKeydown);

		return () => {
			document.removeEventListener('click', handleFilterOutsideClick);
			document.removeEventListener('keydown', handleFilterKeydown);
		};
	});
</script>

<section class="table-section alarm-events-section">
	<div class="section-header">
		<div class="section-heading">
			<span class="mini-heading-icon tone-violet" aria-hidden="true">
				<History size={14} strokeWidth={2.3} />
			</span>
			<div>
				<span class="section-kicker">History</span>
				<h2>Alarm Events</h2>
			</div>
		</div>

		<strong>{pagination.totalItems || 0} events</strong>
	</div>

	<div class="event-filter-card">
		<div class="event-dropdown-field">
			<span id={`${filterId}-vessels-label`}>Vessels</span>
			<details
				class="vessel-filter"
				bind:this={vesselFilterElement}
				ontoggle={handleVesselDropdownToggle}
			>
				<summary aria-labelledby={`${filterId}-vessels-label ${filterId}-vessels-value`}>
					<span>
						<strong id={`${filterId}-vessels-value`} title={vesselSelectionLabel}
							>{vesselSelectionLabel}</strong
						>
					</span>
					<span class="alarm-type-chevron" aria-hidden="true">&#8964;</span>
				</summary>

				<div class="vessel-dropdown">
					<div class="alarm-type-dropdown-head">
						<span>Select vessels</span>
						<button
							type="button"
							onclick={() => (selectedVesselIds = [])}
							disabled={!selectedVesselKeys.length}>Clear</button
						>
					</div>
					<label class="vessel-search">
						<span>Search vessel</span>
						<input
							type="search"
							bind:this={vesselSearchInput}
							bind:value={vesselSearch}
							placeholder="Search vessel name or ID..."
							autocomplete="off"
						/>
					</label>
					<div class="vessel-filter-info">
						<span>{selectedVesselKeys.length} selected</span>
						<span>{filteredVesselOptions.length} of {vesselOptions.length} vessels</span>
					</div>
					<div class="vessel-options" role="group" aria-label="Vessel selection">
						{#each filteredVesselOptions as vessel (String(vessel.vesselId))}
							<label class="vessel-option filter-option">
								<input
									type="checkbox"
									value={vessel.vesselId}
									checked={selectedVesselKeys.includes(String(vessel.vesselId))}
									onchange={(event) => toggleVessel(vessel.vesselId, event.currentTarget.checked)}
								/>
								<span class="vessel-option-tile filter-option-tile">
									<span class="filter-option-name">{vessel.vesselName}</span>
									<span class="vessel-option-corner filter-option-corner" aria-hidden="true">
										<svg viewBox="0 0 16 16" fill="none">
											<path d="m3 8 3 3 7-7" stroke="currentColor" stroke-width="2" />
										</svg>
									</span>
								</span>
							</label>
						{:else}
							<p class="vessel-search-empty" role="status">
								{vesselOptions.length ? 'No vessels match your search.' : 'No vessels available.'}
							</p>
						{/each}
					</div>
					<p class="vessel-filter-hint">No selection includes all vessels.</p>
				</div>
			</details>
		</div>

		<label>
			<span>Status</span>
			<select bind:value={selectedStatus}>
				<option value="">All Status</option>
				<option value="ACTIVE">ACTIVE</option>
				<option value="CLEARED">CLEARED</option>
			</select>
		</label>

		<label>
			<span>Page Size</span>
			<select bind:value={pageSize}>
				<option value={10}>10</option>
				<option value={20}>20</option>
				<option value={50}>50</option>
				<option value={100}>100</option>
			</select>
		</label>

		<div class="event-dropdown-field">
			<span id={`${filterId}-alarm-types-label`}>Alarm Type</span>
			<details
				class="alarm-type-filter"
				bind:this={alarmTypeFilterElement}
				ontoggle={(event) => {
					if (event.currentTarget.open) closeVesselDropdown();
				}}
			>
				<summary aria-labelledby={`${filterId}-alarm-types-label ${filterId}-alarm-types-value`}>
					<span>
						<strong id={`${filterId}-alarm-types-value`}>
							{selectedAlarmTypes.length
								? `${selectedAlarmTypes.length} types selected`
								: 'All types'}
						</strong>
					</span>
					<span class="alarm-type-chevron" aria-hidden="true">&#8964;</span>
				</summary>

				<div class="alarm-type-dropdown">
					<div class="alarm-type-dropdown-head">
						<span>Select alarm types</span>
						{#if selectedAlarmTypes.length}
							<button type="button" onclick={() => (selectedAlarmTypes = [])}>Clear</button>
						{/if}
					</div>

					<div class="alarm-type-checkboxes" role="group" aria-label="Alarm type selection">
						{#each alarmTypeOptions as alarmType (alarmType.value)}
							<label class="filter-option">
								<input
									type="checkbox"
									value={alarmType.value}
									checked={selectedAlarmTypes.includes(alarmType.value)}
									onchange={(event) =>
										toggleAlarmType(alarmType.value, event.currentTarget.checked)}
								/>
								<span class="filter-option-tile">
									<span class="filter-option-name">{alarmType.label}</span>
									<span class="filter-option-corner" aria-hidden="true">
										<svg viewBox="0 0 16 16" fill="none">
											<path d="m3 8 3 3 7-7" stroke="currentColor" stroke-width="2" />
										</svg>
									</span>
								</span>
							</label>
						{/each}
					</div>
				</div>
			</details>
		</div>

		<div class="filter-actions">
			<button type="button" class="primary-btn" onclick={handleApplyFilter} disabled={loading}>
				Apply
			</button>

			<button type="button" class="secondary-btn" onclick={handleResetFilter} disabled={loading}>
				Reset
			</button>
		</div>
	</div>

	{#if loading}
		<LoadingSkeleton
			label="Loading alarm events"
			variant="alarm-events-table"
			rows={6}
			columns={7}
		/>
	{:else if rows.length}
		<div class="table-wrapper">
			<table>
				<thead>
					<tr>
						<th>Vessel Name</th>
						<th>Alarm Type</th>
						<th>Status</th>
						<th>Event Time</th>
						<th>Start Time</th>
						<th>End Time</th>
						{#if showRecordingColumn}
							<th>Recording</th>
						{/if}
					</tr>
				</thead>

				<tbody>
					{#each rows as row, index (row.id || row.eventTs || index)}
						<tr>
							<td>{getVesselName(row)}</td>
							<td>{formatAlarmType(row.alarmType)}</td>
							<td>
								<span class={`status-pill ${getStatusClass(row.status)}`}>{row.status || '-'}</span>
							</td>
							<td>{formatDateTime(row.eventTs)}</td>
							<td>{formatDateTime(row.startTs)}</td>
							<td>{row.endTs ? formatDateTime(row.endTs) : '-'}</td>
							{#if showRecordingColumn}
								<td>
									{#if hasRecording(row)}
										<button
											type="button"
											class="recording-btn"
											onclick={() => onViewRecording(row)}
											aria-label={`View CCTV recording for ${getVesselName(row)}`}
										>
											<Play size={12} strokeWidth={2.6} aria-hidden="true" />
											<span>View Recording</span>
										</button>
									{:else}
										-
									{/if}
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="pagination-bar">
			<button
				type="button"
				class="secondary-btn"
				onclick={onPrevious}
				disabled={!pagination.hasPrevious || loading}
			>
				Previous
			</button>

			<span>Page {pagination.page || 1} of {pagination.totalPages || 1}</span>

			<button
				type="button"
				class="secondary-btn"
				onclick={onNext}
				disabled={!pagination.hasNext || loading}
			>
				Next
			</button>
		</div>
	{:else}
		<div class="empty-box">No alarm events match the selected filters.</div>
	{/if}
</section>

<style>
	.table-section {
		margin-top: 14px;
		overflow: visible;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		box-shadow: var(--shadow-sm);
	}

	.section-header {
		min-height: 58px;
		padding: 12px 14px;
		border-bottom: 1px solid var(--color-border-subtle);
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: 12px;
		background: var(--color-surface);
	}

	/* Shared heading pattern: icon chip + kicker/title stack. */
	.section-heading {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}

	.mini-heading-icon {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: 9px;
	}

	.mini-heading-icon.tone-violet {
		color: #a78bfa;
		background: rgba(167, 139, 250, 0.14);
		border: 1px solid rgba(167, 139, 250, 0.28);
	}

	.section-kicker {
		display: inline-flex;
		width: fit-content;
		padding: 4px 9px;
		border-radius: 999px;
		background: var(--color-accent-muted);
		color: var(--text-accent);
		font-size: 10px;
		font-weight: 900;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}

	.section-header h2 {
		margin: 7px 0 0;
		color: var(--text-primary);
		font-size: 17px;
		font-weight: 900;
	}

	.section-header > strong {
		align-self: start;
		justify-self: end;
		padding: 5px 10px;
		border-radius: 999px;
		background: var(--color-accent-muted);
		border: 1px solid rgba(59, 130, 246, 0.32);
		color: #93c5fd;
		font-size: 11px;
		font-weight: 900;
		white-space: nowrap;
	}

	.event-filter-card {
		--filter-control-height: 36px;
		padding: 12px;
		display: grid;
		grid-template-columns:
			minmax(0, 1.4fr) minmax(110px, 0.65fr) minmax(85px, 0.5fr)
			minmax(0, 1.4fr) auto;
		align-items: end;
		gap: 10px;
		background: var(--color-elevated);
		border-bottom: 1px solid var(--color-border-subtle);
	}

	.event-filter-card > label,
	.event-dropdown-field {
		display: grid;
		min-width: 0;
		gap: 5px;
	}

	.event-filter-card > label > span,
	.event-dropdown-field > span {
		color: var(--text-secondary);
		font-size: 10px;
		font-weight: 900;
		text-transform: uppercase;
	}

	.event-filter-card > label > select {
		width: 100%;
		height: var(--filter-control-height);
		min-width: 0;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		background: var(--color-surface);
		padding: 0 9px;
		color: var(--text-primary);
		font-size: 12px;
		font-weight: 700;
		outline: none;
		color-scheme: dark;
	}

	.event-filter-card > label > select option {
		background: #111827;
		color: #f1f5f9;
		font-size: 12px;
		font-weight: 700;
	}

	.event-filter-card > label > select:focus {
		border-color: var(--text-accent);
		box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.16);
	}

	.event-dropdown-field {
		width: 100%;
	}

	.alarm-type-filter,
	.vessel-filter {
		position: relative;
		min-width: 0;
	}

	:is(.alarm-type-filter, .vessel-filter) summary {
		height: var(--filter-control-height);
		padding: 0 9px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		background: var(--color-surface);
		color: var(--text-primary);
		cursor: pointer;
		list-style: none;
		box-sizing: border-box;
	}

	:is(.alarm-type-filter, .vessel-filter) summary::-webkit-details-marker {
		display: none;
	}

	:is(.alarm-type-filter, .vessel-filter) summary:focus-visible,
	:is(.alarm-type-filter, .vessel-filter)[open] summary {
		border-color: var(--text-accent);
		box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.16);
		outline: none;
	}

	:is(.alarm-type-filter, .vessel-filter) summary > span:first-child {
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 7px;
	}

	:is(.alarm-type-filter, .vessel-filter) summary strong {
		min-width: 0;
		color: var(--text-primary);
		font-size: 11px;
		font-weight: 800;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.alarm-type-chevron {
		flex: 0 0 auto;
		color: var(--text-secondary);
		font-size: 15px;
		line-height: 1;
		transition: transform 140ms ease;
	}

	:is(.alarm-type-filter, .vessel-filter)[open] .alarm-type-chevron {
		transform: rotate(180deg);
	}

	.alarm-type-dropdown,
	.vessel-dropdown {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 120;
		width: min(360px, calc(100vw - 48px));
		padding: 8px;
		border: 1px solid rgba(96, 165, 250, 0.42);
		border-radius: 10px;
		background: var(--color-surface);
		box-shadow: 0 18px 42px rgba(2, 6, 23, 0.34);
	}

	.alarm-type-dropdown-head {
		min-height: 28px;
		padding: 0 3px 7px;
		border-bottom: 1px solid rgba(148, 163, 184, 0.2);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.alarm-type-dropdown-head > span {
		color: var(--text-secondary);
		font-size: 10px;
		font-weight: 900;
		text-transform: uppercase;
	}

	.alarm-type-dropdown-head button {
		padding: 3px 7px;
		border: 0;
		border-radius: 6px;
		background: rgba(37, 99, 235, 0.14);
		color: #60a5fa;
		font-size: 9px;
		font-weight: 900;
		cursor: pointer;
	}

	.alarm-type-dropdown-head button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.vessel-dropdown {
		width: min(420px, calc(100vw - 56px));
		padding: 12px;
		box-sizing: border-box;
	}

	.vessel-search {
		display: grid;
		gap: 6px;
		margin-top: 10px;
		color: var(--text-secondary);
		font-size: 11px;
		font-weight: 700;
	}

	.vessel-search input {
		width: 100%;
		min-width: 0;
		height: 36px;
		padding: 0 10px;
		border: 1px solid var(--color-border);
		border-radius: 6px;
		background: var(--color-elevated);
		color: var(--text-primary);
		font: inherit;
		box-sizing: border-box;
		outline: none;
	}

	.vessel-search input::placeholder {
		color: var(--text-secondary);
		font-weight: 400;
	}

	.vessel-search input:focus-visible {
		border-color: var(--color-accent);
		box-shadow: 0 0 0 2px var(--color-accent-muted);
	}

	.vessel-filter-info {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		margin: 10px 0 8px;
		color: var(--text-secondary);
		font-size: 10px;
	}

	.vessel-options,
	.alarm-type-checkboxes {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
		gap: 6px;
		max-height: min(300px, 45vh);
		padding: 3px;
		overflow-y: auto;
		overscroll-behavior: contain;
	}

	.filter-option {
		position: relative;
		display: flex;
		min-width: 0;
		cursor: pointer;
	}

	.filter-option input {
		position: absolute;
		inset: 0;
		z-index: 1;
		width: 100%;
		height: 100%;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	.filter-option-tile {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		min-width: 0;
		min-height: 36px;
		padding: 6px 18px 6px 8px;
		border: 1px solid rgba(148, 163, 184, 0.35);
		border-radius: 4px;
		background: var(--color-elevated);
		color: var(--text-secondary);
		box-sizing: border-box;
		overflow: hidden;
		transition:
			border-color 140ms ease,
			background 140ms ease,
			color 140ms ease;
	}

	.filter-option-name {
		font-size: 11px;
		line-height: 1.3;
		font-weight: 700;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.filter-option:hover .filter-option-tile {
		border-color: var(--color-accent);
		color: var(--text-primary);
	}

	.filter-option input:checked + .filter-option-tile {
		border-color: var(--color-accent);
		background: var(--color-accent-muted);
		color: var(--text-accent);
	}

	.filter-option input:focus-visible + .filter-option-tile {
		outline: 2px solid var(--text-accent);
		outline-offset: 1px;
	}

	.filter-option-corner {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 20px;
		height: 20px;
		background: var(--color-accent);
		color: #ffffff;
		clip-path: polygon(100% 0, 100% 100%, 0 100%);
		opacity: 0;
	}

	.filter-option-corner svg {
		position: absolute;
		right: 1px;
		bottom: 1px;
		width: 11px;
		height: 11px;
	}

	.filter-option input:checked + .filter-option-tile .filter-option-corner {
		opacity: 1;
	}

	.vessel-search-empty {
		grid-column: 1 / -1;
		margin: 0;
		padding: 18px 8px;
		color: var(--text-secondary);
		font-size: 12px;
		text-align: center;
	}

	.vessel-filter-hint {
		margin: 10px 0 0;
		color: var(--text-secondary);
		font-size: 10px;
	}

	.alarm-type-checkboxes {
		margin-top: 7px;
	}

	.filter-actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(70px, 1fr));
		gap: 8px;
		align-self: end;
	}

	.filter-actions button {
		width: 100%;
		min-width: 0;
		height: var(--filter-control-height);
	}

	.primary-btn,
	.secondary-btn {
		height: 32px;
		padding: 0 12px;
		border: none;
		border-radius: 10px;
		font-size: 11px;
		font-weight: 900;
		cursor: pointer;
		white-space: nowrap;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		transition:
			background 0.16s ease,
			border-color 0.16s ease;
	}

	.primary-btn {
		background: var(--color-accent);
		color: #ffffff;
	}

	.secondary-btn {
		background: var(--color-elevated);
		border: 1px solid var(--color-border);
		color: var(--text-primary);
	}

	.primary-btn:hover:not(:disabled) {
		background: var(--color-accent-hover);
	}

	.secondary-btn:hover:not(:disabled) {
		background: rgba(148, 163, 184, 0.18);
		border-color: rgba(59, 130, 246, 0.45);
	}

	.primary-btn:disabled,
	.secondary-btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.table-wrapper {
		width: 100%;
		overflow: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}

	th {
		background: var(--color-elevated);
		color: var(--text-secondary);
		font-size: 10.5px;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		text-align: left;
		padding: 10px 12px;
		border-bottom: 1px solid var(--color-border-subtle);
		white-space: nowrap;
	}

	td {
		color: var(--text-primary);
		font-size: 12px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		padding: 10px 12px;
		border-bottom: 1px solid var(--color-border-subtle);
		white-space: nowrap;
	}

	tr:hover td {
		background: var(--color-elevated);
	}

	.status-pill {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 70px;
		padding: 4px 8px;
		border-radius: 999px;
		font-size: 10px;
		line-height: 1.2;
		font-weight: 900;
		text-transform: uppercase;
		white-space: nowrap;
	}

	.status-active {
		background: var(--color-danger-muted);
		border: 1px solid rgba(239, 68, 68, 0.28);
		color: #f87171;
	}

	.status-cleared {
		background: var(--color-success-muted);
		border: 1px solid rgba(16, 185, 129, 0.3);
		color: #34d399;
	}

	.status-neutral {
		background: rgba(255, 255, 255, 0.06);
		border: 1px solid var(--color-border);
		color: var(--text-secondary);
	}

	.recording-btn {
		height: 32px;
		padding: 0 11px;
		border: 1px solid rgba(96, 165, 250, 0.42);
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: var(--color-accent-muted);
		color: var(--text-accent);
		font-size: 11px;
		font-weight: 900;
		white-space: nowrap;
		cursor: pointer;
		transition:
			background 0.16s ease,
			border-color 0.16s ease,
			color 0.16s ease,
			transform 0.16s ease;
	}

	.recording-btn:hover:not(:disabled) {
		border-color: var(--color-accent);
		background: var(--color-accent);
		color: #ffffff;
		transform: translateY(-1px);
	}

	.recording-btn:active:not(:disabled) {
		transform: translateY(0);
	}

	.recording-btn:focus-visible {
		outline: 2px solid var(--text-accent);
		outline-offset: 2px;
	}

	.pagination-bar {
		padding: 12px 14px;
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 10px;
		background: var(--color-elevated);
		border-top: 1px solid var(--color-border-subtle);
	}

	.pagination-bar span {
		color: var(--text-secondary);
		font-size: 12px;
		font-weight: 900;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.empty-box {
		padding: 18px 14px;
		color: var(--text-secondary);
		font-size: 12px;
		font-weight: 800;
		background: var(--color-surface);
	}

	@media (max-width: 1000px) {
		.event-filter-card {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.event-dropdown-field,
		.filter-actions {
			grid-column: 1 / -1;
		}

		.filter-actions {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 760px) {
		.section-header h2 {
			font-size: 14px;
			line-height: 1.4;
		}

		.section-kicker,
		.event-filter-card > label > span,
		.event-dropdown-field > span,
		.alarm-type-dropdown-head > span,
		.vessel-filter-info,
		.vessel-filter-hint {
			font-size: 10px;
		}

		.section-header > strong,
		.filter-option-name,
		.vessel-search-empty,
		.primary-btn,
		.secondary-btn,
		.recording-btn,
		.empty-box {
			font-size: 11px;
		}

		.event-filter-card > label > select,
		.event-filter-card > label > select option,
		.vessel-search input {
			font-size: 12px;
		}

		/* Keep table data readable; wide tables remain horizontally scrollable. */
		table,
		th,
		td {
			font-size: 12px;
		}

		.status-pill {
			font-size: 10px;
		}

		.alarm-type-dropdown,
		.vessel-dropdown {
			width: 100%;
			box-sizing: border-box;
		}

		.event-filter-card {
			padding: 10px;
		}

		.event-filter-card > label > select,
		.primary-btn,
		.secondary-btn {
			width: 100%;
			min-width: 0;
		}

		.section-header {
			padding: 10px;
			gap: 8px;
		}

		.pagination-bar {
			flex-direction: row;
			justify-content: space-between;
			align-items: center;
			gap: 8px;
			padding: 8px 10px;
		}

		.pagination-bar .secondary-btn {
			flex: 1 1 0;
			width: auto;
			max-width: 132px;
			min-width: 0;
			padding: 8px 10px;
			font-size: 11px;
			white-space: nowrap;
		}

		.pagination-bar span {
			flex: none;
			font-size: 11px;
			text-align: center;
			white-space: nowrap;
		}
	}

	@media (max-width: 360px) {
		.pagination-bar .secondary-btn {
			padding: 8px 6px;
			font-size: 11px;
		}

		.pagination-bar span {
			font-size: 11px;
		}
	}
</style>
