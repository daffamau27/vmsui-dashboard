<script>
	import { onMount, tick, untrack } from 'svelte';
	import { fourDigitDateYear } from '$lib/actions/fourDigitDateYear.js';
	import { TIMEZONE_MODE_OPTIONS, TIMEZONE_OFFSET_OPTIONS } from '$lib/utils/timezoneOptions.js';
	import {
		ArrowLeftRight,
		CalendarClock,
		ChevronLeft,
		ChevronRight,
		Download
	} from 'lucide-svelte';
	import './avs-page.css';

	let {
		presets = [],
		loading = false,
		activeDefaultPresetId = 'custom',
		activeDefaultPresetLabel = 'Custom',
		defaultStartDate = $bindable(''),
		defaultEndDate = $bindable(''),
		defaultTimezoneMode = $bindable('manual'),
		defaultTimezoneOffset = $bindable('+07:00'),
		autoTimezoneLabel = 'UTC+07:00',
		selectedRangeSummary = '',
		selectedDevicesCount = 0,
		selectedDevices = [],
		getVesselRange,
		getVesselTimezone,
		getDeviceAutoTimezoneLabel,
		onDefaultDateChange,
		onApplyPreset,
		onApplyRange,
		onApplyTimezone,
		onSetVesselRange,
		onSetVesselTimezone,
		onRequestLoad,
		// Inside the mobile drawer the sticky footer owns the Load action,
		// so the in-panel bar can be hidden to avoid a duplicate button.
		hideLoadBar = false
	} = $props();

	// Mobile-only carousel: one vessel request card per slide.
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const pageCount = $derived(Math.max(1, selectedDevices?.length ?? 0));

	function scrollToPage(index, behavior = 'smooth') {
		if (!carousel || !isMobile) return;
		const next = Math.max(0, Math.min(index, pageCount - 1));
		const slides = carousel.children;
		if (!slides[next]) return;
		carousel.scrollTo({
			left: slides[next].offsetLeft - slides[0].offsetLeft,
			behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : behavior
		});
	}

	function handleCarouselScroll() {
		if (!carousel || !isMobile) return;
		const slides = carousel.children;
		const step = slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : 0;
		currentPage = step
			? Math.max(0, Math.min(pageCount - 1, Math.round(carousel.scrollLeft / step)))
			: 0;
	}

	onMount(() => {
		const media = window.matchMedia('(max-width: 760px)');
		const updateMobile = () => (isMobile = media.matches);
		updateMobile();
		media.addEventListener('change', updateMobile);
		return () => {
			media.removeEventListener('change', updateMobile);
		};
	});

	// Keep the current slide when vessels change; realign only on count/viewport change.
	$effect(() => {
		const element = carousel;
		const count = pageCount;
		const mobile = isMobile;
		let cancelled = false;
		untrack(() => {
			currentPage = Math.max(0, Math.min(currentPage, count - 1));
			if (element) {
				tick().then(() => {
					if (cancelled) return;
					if (mobile) scrollToPage(currentPage, 'instant');
					else element.scrollLeft = 0;
				});
			}
		});
		return () => (cancelled = true);
	});

	$effect(() => {
		if (!carousel || !isMobile) return;
		let width = carousel.clientWidth;
		const observer = new ResizeObserver(() => {
			if (carousel && carousel.clientWidth !== width) {
				width = carousel.clientWidth;
				scrollToPage(currentPage, 'instant');
			}
		});
		observer.observe(carousel);
		return () => observer.disconnect();
	});
</script>

<section class="table-section summary-request-section">
	<div class="section-header summary-request-header">
		<div class="section-heading">
			<span class="section-heading-icon tone-cyan" aria-hidden="true">
				<CalendarClock size={20} strokeWidth={2} />
			</span>
			<div>
				<span class="section-kicker">Range & UTC</span>
				<h2>Summary Request</h2>
			</div>
		</div>

		<strong>{activeDefaultPresetLabel}</strong>
	</div>

	<div class="summary-request-body">
		<div class="request-config-card">
			<div class="request-config-head">
				<div class="request-title-block">
					<div class="request-icon" aria-hidden="true">
						<ArrowLeftRight size={16} strokeWidth={2.2} />
					</div>

					<div>
						<h3>Default Request</h3>
						<p>Set the main range and UTC, then apply them to the selected vessels.</p>
					</div>
				</div>

				<span class="request-badge">
					{defaultTimezoneMode === 'auto' ? `Auto • ${autoTimezoneLabel}` : defaultTimezoneOffset}
				</span>
			</div>

			<div class="request-config-grid">
				<label class="request-field">
					<span>Start</span>
					<input
						type="datetime-local"
						use:fourDigitDateYear
						bind:value={defaultStartDate}
						onchange={() => onDefaultDateChange?.()}
					/>
				</label>

				<label class="request-field">
					<span>End</span>
					<input
						type="datetime-local"
						use:fourDigitDateYear
						bind:value={defaultEndDate}
						onchange={() => onDefaultDateChange?.()}
					/>
				</label>

				<label class="request-field" class:wide={defaultTimezoneMode === 'auto'}>
					<span class="field-label-row">
						Default UTC Mode
						{#if defaultTimezoneMode === 'auto'}
							<small class="timezone-auto-pill">Auto • {autoTimezoneLabel}</small>
						{/if}
					</span>
					<select bind:value={defaultTimezoneMode}>
						{#each TIMEZONE_MODE_OPTIONS as option (option.value)}
							<option value={option.value}>{option.label}</option>
						{/each}
					</select>
				</label>

				{#if defaultTimezoneMode === 'manual'}
					<label class="request-field">
						<span>Default UTC</span>
						<select bind:value={defaultTimezoneOffset}>
							{#each TIMEZONE_OFFSET_OPTIONS as option (option.value)}
								<option value={option.value}>{option.label}</option>
							{/each}
						</select>
					</label>
				{/if}
			</div>

			<div class="request-presets">
				<span>Quick range</span>

				<div class="request-preset-buttons">
					{#each presets as preset (preset.id)}
						<button
							type="button"
							class:active-preset={activeDefaultPresetId === preset.id}
							onclick={() => onApplyPreset?.(preset)}
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="request-actions">
				<button
					type="button"
					class="secondary-btn"
					onclick={() => onApplyRange?.()}
					disabled={!selectedDevicesCount}
				>
					Apply Range
				</button>

				<button
					type="button"
					class="secondary-btn"
					onclick={() => onApplyTimezone?.()}
					disabled={!selectedDevicesCount}
				>
					Apply UTC
				</button>
			</div>
		</div>

		<div class="request-summary-strip">
			<div class="request-summary-item">
				<span>Default Range</span>
				<strong>{selectedRangeSummary}</strong>
			</div>

			<div class="request-summary-item">
				<span>Default UTC</span>
				<strong>
					{defaultTimezoneMode === 'auto' ? `Auto • ${autoTimezoneLabel}` : defaultTimezoneOffset}
				</strong>
			</div>

			<div class="request-summary-item">
				<span>Selected Vessel</span>
				<strong>{selectedDevicesCount}</strong>
			</div>

			<div class="request-summary-item">
				<span>Preset</span>
				<strong>{activeDefaultPresetLabel}</strong>
			</div>
		</div>

		<div class="vessel-request-panel">
			<div class="vessel-request-head">
				<div>
					<h3>Request per Vessel</h3>
					<p>Each vessel can use a different range and UTC setting.</p>
				</div>

				<strong>{selectedDevicesCount} selected</strong>
			</div>

			{#if selectedDevices.length}
				<div
					class="vessel-request-list"
					bind:this={carousel}
					onscroll={handleCarouselScroll}
					role="region"
					aria-roledescription={isMobile ? 'carousel' : undefined}
					aria-label="Vessel request settings"
				>
					{#each selectedDevices as device, index (device.id)}
						{@const vesselRange = getVesselRange?.(device.id)}
						{@const vesselTimezone = getVesselTimezone?.(device.id)}
						<div
							class="vessel-request-slide"
							role={isMobile ? 'group' : undefined}
							aria-roledescription={isMobile ? 'slide' : undefined}
							aria-label={isMobile ? `Vessel request ${index + 1} of ${pageCount}` : undefined}
							inert={isMobile && currentPage !== index}
						>
							<article class="vessel-request-card">
								<div class="vessel-request-title">
									<div class="vessel-avatar">
										{device.name?.slice(0, 1).toUpperCase() || 'V'}
									</div>

									<div class="vessel-request-name">
										<strong>{device.name}</strong>
									</div>

									<span class="vessel-utc-pill">
										{vesselTimezone?.mode === 'auto'
											? `Auto • ${getDeviceAutoTimezoneLabel?.(device)}`
											: vesselTimezone?.offset}
									</span>
								</div>

								<div class="vessel-request-fields">
									<label class="request-field">
										<span>Start</span>
										<input
											type="datetime-local"
											use:fourDigitDateYear
											value={vesselRange?.start}
											onchange={(event) =>
												onSetVesselRange?.(device.id, 'start', event.currentTarget.value)}
										/>
									</label>

									<label class="request-field">
										<span>End</span>
										<input
											type="datetime-local"
											use:fourDigitDateYear
											value={vesselRange?.end}
											onchange={(event) =>
												onSetVesselRange?.(device.id, 'end', event.currentTarget.value)}
										/>
									</label>

									<label class="request-field" class:wide={vesselTimezone?.mode === 'auto'}>
										<span class="field-label-row">
											UTC Mode
											{#if vesselTimezone?.mode === 'auto'}
												<small class="timezone-auto-pill">
													Auto • {getDeviceAutoTimezoneLabel?.(device)}
												</small>
											{/if}
										</span>
										<select
											value={vesselTimezone?.mode}
											onchange={(event) =>
												onSetVesselTimezone?.(device.id, 'mode', event.currentTarget.value)}
										>
											{#each TIMEZONE_MODE_OPTIONS as option (option.value)}
												<option value={option.value}>{option.label}</option>
											{/each}
										</select>
									</label>

									{#if vesselTimezone?.mode === 'manual'}
										<label class="request-field">
											<span>UTC</span>
											<select
												value={vesselTimezone?.offset}
												onchange={(event) =>
													onSetVesselTimezone?.(device.id, 'offset', event.currentTarget.value)}
											>
												{#each TIMEZONE_OFFSET_OPTIONS as option (option.value)}
													<option value={option.value}>{option.label}</option>
												{/each}
											</select>
										</label>
									{/if}
								</div>
							</article>
						</div>
					{/each}
				</div>

				{#if pageCount > 1}
					<nav class="vessel-request-carousel-controls" aria-label="Vessel request pages">
						<button
							type="button"
							aria-label="Previous vessel"
							disabled={currentPage === 0}
							onclick={() => scrollToPage(currentPage - 1)}
						>
							<ChevronLeft size={16} aria-hidden="true" />
						</button>
						<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
						<button
							type="button"
							aria-label="Next vessel"
							disabled={currentPage >= pageCount - 1}
							onclick={() => scrollToPage(currentPage + 1)}
						>
							<ChevronRight size={16} aria-hidden="true" />
						</button>
					</nav>
				{/if}
			{:else}
				<div class="empty-box">Select a vessel first.</div>
			{/if}
		</div>

		{#if !hideLoadBar}
			<div class="request-load-bar">
				<div class="request-load-copy">
					<strong>Ready to load?</strong>
					<span>
						{selectedDevicesCount
							? `${selectedDevicesCount} vessel${selectedDevicesCount > 1 ? 's' : ''} ready to summarize`
							: 'Select a vessel first'}
					</span>
				</div>

				<button
					type="button"
					class="primary-btn"
					onclick={() => onRequestLoad?.()}
					disabled={loading || !selectedDevicesCount}
				>
					<Download size={14} strokeWidth={2.4} aria-hidden="true" />
					<span>{loading ? 'Loading Summary...' : 'Load Summary'}</span>
				</button>
			</div>
		{/if}
	</div>
</section>
