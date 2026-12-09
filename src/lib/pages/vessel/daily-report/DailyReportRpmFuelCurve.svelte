<script>
	import { onMount, tick, untrack } from 'svelte';
	import { ChartLine, ChevronLeft, ChevronRight } from 'lucide-svelte';
	import ChartViewport from '$lib/components/ChartViewport.svelte';

	let {
		groups = [],
		active = false,
		canViewFuelEcu = false,
		canViewFuelFms = false,
		canViewFuelEmsInternal = false,
		canViewFuelEmsExternal = false,
		canViewFuelEngineMaker = false,
		chartAction,
		getFuelSourceLabel = (/** @type {string} */ sourceKey) => sourceKey || '-'
	} = $props();

	let isMobile = $state(false);
	/** @type {HTMLDivElement | null} */
	let carousel = $state(null);
	let currentPage = $state(0);

	const pageCount = $derived(groups.length);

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

	// Realign after data/viewport changes; keep the active slide.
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

<section class="table-section rpm-fuel-curve-section">
	<div class="section-header">
		<div class="section-heading">
			<span class="section-heading-icon tone-violet" aria-hidden="true">
				<ChartLine size={20} strokeWidth={2} />
			</span>
			<div>
				<span class="section-kicker">Chart</span>
				<h2>RPM vs Fuel Curve</h2>
			</div>
		</div>

		<strong>{groups.length} engines</strong>
	</div>

	{#if groups.length}
		<div
			class="rpm-fuel-chart-grid"
			bind:this={carousel}
			onscroll={handleCarouselScroll}
			role="region"
			aria-roledescription={isMobile ? 'carousel' : undefined}
			aria-label="RPM vs fuel curve per engine"
		>
			{#each groups as group, groupIndex (groupIndex)}
				<article
					class="rpm-fuel-chart-card"
					role={isMobile ? 'group' : undefined}
					aria-roledescription={isMobile ? 'slide' : undefined}
					aria-label={isMobile
						? `${group.engineName} (${groupIndex + 1} of ${pageCount})`
						: undefined}
					inert={isMobile && currentPage !== groupIndex}
				>
					<div class="rpm-fuel-chart-header">
						<div>
							<span>Engine</span>
							<strong>{group.engineName}</strong>
						</div>

						<div class="rpm-fuel-chart-badges">
							{#if group.hasSpeed}
								<span>Speed</span>
							{/if}

							{#if group.hasEcu && canViewFuelEcu}
								<span>{getFuelSourceLabel('ecu', group)}</span>
							{/if}

							{#if group.hasFms && canViewFuelFms}
								<span>{getFuelSourceLabel('fms', group)}</span>
							{/if}

							{#if group.hasInternal && canViewFuelEmsInternal}
								<span>{getFuelSourceLabel('ems_internal', group)}</span>
							{/if}

							{#if group.hasExternal && canViewFuelEmsExternal}
								<span>{getFuelSourceLabel('ems_external', group)}</span>
							{/if}

							{#if group.hasEngineMaker && canViewFuelEngineMaker}
								<span>{getFuelSourceLabel('engine_maker', group)}</span>
							{/if}
						</div>
					</div>

					<div class="rpm-fuel-chart-canvas">
						<ChartViewport {active}>
							<canvas use:chartAction={group}></canvas>
						</ChartViewport>
					</div>

					<div class="rpm-fuel-chart-hint">
						Scroll to zoom in/out, drag to select a zoom area, Shift + drag to pan, double click to
						reset.
					</div>
				</article>
			{/each}
		</div>

		{#if pageCount > 1}
			<nav class="daily-carousel-controls" aria-label="RPM vs fuel curve engines">
				<button
					type="button"
					aria-label="Previous engine chart"
					disabled={currentPage === 0}
					onclick={() => scrollToPage(currentPage - 1)}
				>
					<ChevronLeft size={16} aria-hidden="true" />
				</button>
				<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
				<button
					type="button"
					aria-label="Next engine chart"
					disabled={currentPage >= pageCount - 1}
					onclick={() => scrollToPage(currentPage + 1)}
				>
					<ChevronRight size={16} aria-hidden="true" />
				</button>
			</nav>
		{/if}
	{:else}
		<div class="empty-box">RPM vs fuel curve chart is not available yet.</div>
	{/if}
</section>
