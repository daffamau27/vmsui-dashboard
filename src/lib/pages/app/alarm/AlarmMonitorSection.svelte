<script>
	import { onMount, tick, untrack } from 'svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import { ChevronLeft, ChevronRight, Info, Radio, X } from 'lucide-svelte';

	let { rows = [], loading = false, active = true } = $props();
	const pageSize = 6;
	const infoId = $props.id();
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);
	let infoElement = $state(null);
	let infoVesselId = $state(null);
	let infoLeft = $state(12);
	let infoTop = $state(12);
	let infoTrigger = null;
	const pageCount = $derived(Math.ceil(rows.length / pageSize));
	const pages = $derived(
		Array.from({ length: pageCount }, (_, index) =>
			rows.slice(index * pageSize, (index + 1) * pageSize)
		)
	);
	const infoRow = $derived(rows.find((row) => row.vesselId === infoVesselId));

	function closeInfo(restoreFocus = false) {
		if (infoElement?.matches(':popover-open')) infoElement.hidePopover();
		infoVesselId = null;
		if (restoreFocus) infoTrigger?.focus({ preventScroll: true });
	}

	async function openInfo(event, row) {
		if (infoVesselId === row.vesselId) {
			closeInfo();
			return;
		}
		infoTrigger = event.currentTarget;
		infoVesselId = row.vesselId;
		await tick();
		if (!active || !isMobile || loading || infoVesselId !== row.vesselId) return;
		infoElement.showPopover();
		const anchor = infoTrigger.getBoundingClientRect();
		const bounds = infoElement.getBoundingClientRect();
		infoLeft = Math.max(
			12,
			Math.min(anchor.right - bounds.width, window.innerWidth - bounds.width - 12)
		);
		const below = anchor.bottom + 8;
		const top =
			below + bounds.height <= window.innerHeight - 12 ? below : anchor.top - bounds.height - 8;
		infoTop = Math.max(12, Math.min(top, window.innerHeight - bounds.height - 12));
		infoElement.querySelector('button')?.focus({ preventScroll: true });
	}

	function scrollToPage(index, behavior = 'smooth') {
		if (!carousel || !isMobile) return;
		const next = Math.max(0, Math.min(index, pageCount - 1));
		const slides = carousel.children;
		if (!slides[next]) return;
		closeInfo();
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
		const closeOnResize = () => closeInfo();
		const closeOnScroll = (event) => {
			if (infoVesselId !== null && !infoElement?.contains(event.target)) closeInfo();
		};
		const closeOnEscape = (event) => {
			if (event.key === 'Escape' && infoVesselId !== null) {
				event.preventDefault();
				closeInfo(true);
			}
		};
		updateMobile();
		media.addEventListener('change', updateMobile);
		window.addEventListener('resize', closeOnResize);
		window.addEventListener('keydown', closeOnEscape);
		document.addEventListener('scroll', closeOnScroll, true);
		return () => {
			media.removeEventListener('change', updateMobile);
			window.removeEventListener('resize', closeOnResize);
			window.removeEventListener('keydown', closeOnEscape);
			document.removeEventListener('scroll', closeOnScroll, true);
		};
	});

	// Keep the current slide during polling; only realign when the page count or viewport changes.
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

	$effect(() => {
		if (!active || loading || !isMobile || !infoRow) closeInfo();
	});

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

	function getStatusClass(status) {
		const normalized = String(status || '').toUpperCase();

		if (normalized === 'ACTIVE') return 'status-active';
		if (normalized === 'CLEARED') return 'status-cleared';

		return 'status-neutral';
	}
</script>

<section class="table-section alarm-monitor-section">
	<div class="section-header">
		<div class="section-heading">
			<span class="mini-heading-icon tone-red" aria-hidden="true">
				<Radio size={14} strokeWidth={2.3} />
			</span>
			<div>
				<span class="section-kicker">Live</span>
				<h2>Assigned Vessel Alarm Status</h2>
			</div>
		</div>

		<strong>{rows.length} vessels</strong>
	</div>

	{#if loading}
		<LoadingSkeleton label="Loading alarm monitor" variant="alarm-monitor-grid" rows={4} />
	{:else if rows.length}
		<div
			class="alarm-monitor-grid"
			bind:this={carousel}
			onscroll={handleCarouselScroll}
			role="region"
			aria-roledescription={isMobile ? 'carousel' : undefined}
			aria-label="Vessel alarms"
		>
			{#each pages as pageRows, pageIndex (pageIndex)}
				<div
					class="alarm-monitor-page"
					role={isMobile ? 'group' : undefined}
					aria-roledescription={isMobile ? 'slide' : undefined}
					aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
					inert={isMobile && currentPage !== pageIndex}
				>
					{#each pageRows as row (row.vesselId)}
						<article class="alarm-vessel-card" class:new-card={row.isNew}>
							<div class="alarm-vessel-top">
								<div class="alarm-vessel-name">
									<span>Vessel</span>
									<strong title={row.vesselName || `Vessel ${row.vesselId}`}
										>{row.vesselName || `Vessel ${row.vesselId}`}</strong
									>
								</div>
								<button
									type="button"
									class="alarm-info-button"
									aria-label={`Last updated for ${row.vesselName || `Vessel ${row.vesselId}`}`}
									aria-haspopup="dialog"
									aria-expanded={infoVesselId === row.vesselId}
									aria-controls={infoId}
									onclick={(event) => openInfo(event, row)}
								>
									<Info size={14} strokeWidth={2} aria-hidden="true" />
								</button>

								<div class="alarm-vessel-status">
									<div class={`status-pill ${getStatusClass(row.status)}`}>{row.status || '-'}</div>
									{#if row.isNew}
										<div class="new-badge">NEW</div>
									{/if}
								</div>
							</div>

							<div class="alarm-vessel-body">
								<div class="alarm-type-detail">
									<span>Alarm Type</span>
									<strong title={formatAlarmType(row.type)}>{formatAlarmType(row.type)}</strong>
								</div>

								<div class="alarm-update-detail">
									<span>Last Update</span>
									<strong>{row.lastUpdate || formatDateTime(row.lastUpdateTs)}</strong>
								</div>
							</div>
						</article>
					{/each}
				</div>
			{/each}
		</div>
		{#if pageCount > 1}
			<nav class="alarm-carousel-controls" aria-label="Alarm vessel pages">
				<button
					type="button"
					aria-label="Previous vessels"
					disabled={currentPage === 0}
					onclick={() => scrollToPage(currentPage - 1)}
				>
					<ChevronLeft size={16} aria-hidden="true" />
				</button>
				<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
				<button
					type="button"
					aria-label="Next vessels"
					disabled={currentPage >= pageCount - 1}
					onclick={() => scrollToPage(currentPage + 1)}
				>
					<ChevronRight size={16} aria-hidden="true" />
				</button>
			</nav>
		{/if}
	{:else}
		<div class="empty-box">No alarm monitor data is available for assigned vessels.</div>
	{/if}
</section>

<div
	id={infoId}
	bind:this={infoElement}
	class="alarm-info-popover"
	popover="auto"
	role="dialog"
	aria-modal="false"
	aria-labelledby={`${infoId}-title`}
	style:left={`${infoLeft}px`}
	style:top={`${infoTop}px`}
	ontoggle={(event) => {
		if (event.newState === 'closed') infoVesselId = null;
	}}
>
	<div class="alarm-info-heading">
		<h3 id={`${infoId}-title`}>Last updated</h3>
		<button type="button" aria-label="Close alarm information" onclick={() => closeInfo(true)}>
			<X size={16} aria-hidden="true" />
		</button>
	</div>
	{#if infoRow}
		<strong class="alarm-info-vessel">{infoRow.vesselName || `Vessel ${infoRow.vesselId}`}</strong>
		<p>{formatAlarmType(infoRow.type)}</p>
		<strong class="alarm-info-time"
			>{infoRow.lastUpdate || formatDateTime(infoRow.lastUpdateTs)}</strong
		>
	{/if}
</div>

<style>
	.table-section {
		margin-top: 14px;
		overflow: hidden;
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

	.mini-heading-icon.tone-red {
		color: #f87171;
		background: rgba(239, 68, 68, 0.12);
		border: 1px solid rgba(239, 68, 68, 0.28);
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
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.alarm-monitor-grid {
		padding: 14px;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 12px;
		background: var(--color-elevated);
	}

	/* Desktop: slides dissolve into the auto-fill grid. */
	.alarm-monitor-page {
		display: contents;
	}

	.alarm-carousel-controls {
		display: none;
	}

	.alarm-info-button {
		display: none;
	}

	.alarm-info-popover {
		inset: auto;
		margin: 0;
		width: max-content;
		max-width: min(240px, calc(100vw - 24px));
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: 12px;
		background: var(--color-surface);
		color: var(--text-primary);
		box-shadow: var(--shadow-lg, var(--shadow-md));
	}

	.alarm-info-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 6px;
	}

	.alarm-info-heading h3 {
		margin: 0;
		color: var(--text-secondary);
		font-size: 10px;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.alarm-info-heading button {
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: none;
		border-radius: 6px;
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
	}

	.alarm-info-heading button:hover {
		color: var(--text-primary);
		background: var(--color-elevated);
	}

	.alarm-info-vessel {
		display: block;
		font-size: 12px;
		font-weight: 900;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.alarm-info-popover p {
		margin: 2px 0 6px;
		color: var(--text-secondary);
		font-size: 10px;
		font-weight: 700;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.alarm-info-time {
		display: block;
		color: var(--text-primary);
		font-size: 11px;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	.alarm-vessel-card {
		position: relative;
		padding: 14px;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 12px;
		box-shadow: var(--shadow-sm);
		display: grid;
		gap: 12px;
		transition:
			border-color 0.18s ease,
			box-shadow 0.18s ease,
			transform 0.18s ease;
	}

	.alarm-vessel-card:hover {
		transform: translateY(-2px);
		border-color: rgba(248, 113, 113, 0.42);
		box-shadow: var(--shadow-md);
	}

	.alarm-vessel-card.new-card {
		border-color: #fb923c;
		box-shadow: 0 0 0 2px rgba(249, 115, 22, 0.12);
	}

	.alarm-vessel-top {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		align-items: flex-start;
	}

	.alarm-vessel-status {
		display: contents;
	}

	.alarm-vessel-top span,
	.alarm-vessel-body span {
		display: block;
		color: var(--text-secondary);
		font-size: 10px;
		font-weight: 900;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.alarm-vessel-top strong {
		display: block;
		margin-top: 4px;
		color: var(--text-primary);
		font-size: 15px;
		line-height: 1.25;
		font-weight: 900;
	}

	.alarm-vessel-body {
		display: grid;
		grid-template-columns: 1fr;
		gap: 10px;
	}

	.alarm-vessel-body strong {
		display: block;
		margin-top: 4px;
		color: var(--text-primary);
		font-size: 12px;
		line-height: 1.35;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		word-break: break-word;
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

	.new-badge {
		position: absolute;
		top: 10px;
		right: 10px;
		padding: 4px 8px;
		border-radius: 999px;
		background: #f97316;
		color: #ffffff;
		font-size: 9px;
		line-height: 1.1;
		font-weight: 900;
		letter-spacing: 0.04em;
	}

	.empty-box {
		padding: 18px 14px;
		color: var(--text-secondary);
		font-size: 12px;
		font-weight: 800;
		background: var(--color-surface);
	}

	@media (max-width: 760px) {
		.table-section {
			margin-top: 10px;
		}

		.section-header {
			min-height: 0;
			padding: 10px;
			gap: 8px;
		}

		.section-heading {
			gap: 7px;
		}

		.mini-heading-icon {
			width: 24px;
			height: 24px;
			border-radius: 7px;
		}

		.section-kicker {
			display: none;
		}

		.section-header h2 {
			margin: 0;
			font-size: 14px;
			line-height: 1.4;
		}

		.section-header > strong {
			flex: none;
			padding: 4px 7px;
			font-size: 11px;
		}

		.alarm-monitor-grid {
			display: flex;
			flex-wrap: nowrap;
			padding: 0;
			gap: 0;
			overflow-x: auto;
			overflow-y: hidden;
			scroll-snap-type: x mandatory;
			scrollbar-width: none;
			-webkit-overflow-scrolling: touch;
		}

		.alarm-monitor-grid::-webkit-scrollbar {
			display: none;
		}

		.alarm-monitor-page {
			flex: 0 0 100%;
			width: 100%;
			max-width: 100%;
			box-sizing: border-box;
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			grid-auto-rows: auto;
			align-content: start;
			gap: 6px;
			scroll-snap-align: start;
			scroll-snap-stop: always;
			padding: 8px;
		}

		.alarm-carousel-controls {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 10px;
			padding: 8px;
			background: var(--color-elevated);
			border-top: 1px solid var(--color-border-subtle);
		}

		.alarm-carousel-controls button {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			width: 30px;
			height: 30px;
			padding: 0;
			border-radius: 8px;
			border: 1px solid var(--color-border);
			background: var(--color-surface);
			color: var(--text-primary);
			cursor: pointer;
		}

		.alarm-carousel-controls button:disabled {
			opacity: 0.4;
			cursor: default;
		}

		.alarm-carousel-controls span {
			min-width: 44px;
			text-align: center;
			color: var(--text-secondary);
			font-size: 11px;
			font-weight: 800;
			font-variant-numeric: tabular-nums;
		}

		.alarm-info-button {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			flex: none;
			width: 28px;
			height: 28px;
			padding: 0;
			border: 1px solid var(--color-border);
			border-radius: 7px;
			background: transparent;
			color: var(--text-secondary);
			cursor: pointer;
		}

		.alarm-info-button:hover {
			color: var(--text-accent);
			border-color: rgba(59, 130, 246, 0.45);
		}

		.alarm-info-button[aria-expanded='true'] {
			color: var(--text-accent);
			border-color: rgba(59, 130, 246, 0.6);
			background: var(--color-accent-muted);
		}

		.alarm-vessel-card {
			min-width: 0;
			min-height: 94px;
			padding: 8px;
			gap: 6px;
			border-radius: 8px;
		}

		.alarm-vessel-card:hover {
			transform: none;
		}

		.alarm-vessel-top {
			display: flex;
			flex-wrap: wrap;
			align-items: flex-start;
			gap: 4px;
		}

		.alarm-vessel-name {
			flex: 1 1 0;
			min-width: 0;
		}

		.alarm-vessel-top span,
		.alarm-type-detail > span {
			display: none;
		}

		.alarm-vessel-top strong {
			margin: 0;
			font-size: 12px;
			line-height: 1.25;
			display: -webkit-box;
			-webkit-line-clamp: 2;
			-webkit-box-orient: vertical;
			overflow: hidden;
			overflow-wrap: anywhere;
		}

		.alarm-vessel-status {
			order: 3;
			width: 100%;
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 4px;
			flex: none;
		}

		.status-pill {
			min-width: 0;
			padding: 2px 5px;
			font-size: 10px;
			letter-spacing: 0.02em;
		}

		.new-badge {
			position: static;
			padding: 2px 3px;
			font-size: 10px;
			letter-spacing: 0;
		}

		.alarm-vessel-body {
			gap: 0;
		}

		.alarm-vessel-body strong {
			margin: 0;
			font-size: 11px;
			line-height: 1.25;
			display: -webkit-box;
			-webkit-line-clamp: 2;
			-webkit-box-orient: vertical;
			overflow: hidden;
		}

		.alarm-update-detail {
			display: none;
		}

		.alarm-info-heading h3 {
			font-size: 14px;
			line-height: 1.3;
		}

		.alarm-info-time {
			font-size: 12px;
			line-height: 1.4;
			overflow-wrap: anywhere;
		}

		.alarm-info-popover p {
			font-size: 11px;
		}

		.empty-box {
			font-size: 11px;
		}
	}
</style>
