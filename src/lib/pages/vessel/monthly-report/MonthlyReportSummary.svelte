<script>
	import { onMount, tick, untrack } from 'svelte';
	import {
		Activity,
		Droplet,
		Route,
		Gauge,
		Clock,
		Timer,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';

	let {
		dataReceivedLabel = '',
		totalFuelLabel = '',
		totalDistanceLabel = '',
		averageSpeedLabel = '',
		totalOperationHoursLabel = '',
		engineRuntimeEntries = []
	} = $props();

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const summaryCards = $derived(
		[
			{
				key: 'data-received',
				label: 'Data Received',
				value: dataReceivedLabel,
				icon: Activity,
				tone: 'tone-violet'
			},
			{
				key: 'total-fuel',
				label: 'Total Fuel',
				value: totalFuelLabel ? `${totalFuelLabel} L` : '',
				icon: Droplet,
				tone: 'tone-green'
			},
			{
				key: 'total-distance',
				label: 'Total Distance',
				value: totalDistanceLabel,
				icon: Route,
				tone: 'tone-cyan'
			},
			{
				key: 'average-speed',
				label: 'Average Speed',
				value: averageSpeedLabel,
				icon: Gauge,
				tone: 'tone-amber'
			},
			{
				key: 'operation-hours',
				label: 'Total Operation Hours',
				value: totalOperationHoursLabel,
				icon: Clock,
				tone: 'tone-amber'
			}
		].filter((card) => card.value)
	);

	// Mobile carousel: each engine's running hours becomes its own compact card,
	// so the 3x2 pages stay evenly filled.
	const carouselItems = $derived([
		...summaryCards.map((card) => ({ kind: 'summary', card, span: 1 })),
		...engineRuntimeEntries.map((entry) => ({ kind: 'engine', entry, span: 1 }))
	]);

	const pages = $derived.by(() => {
		const result = [];
		let page = [];
		let used = 0;
		for (const item of carouselItems) {
			const span = Math.min(item.span, pageSize);
			if (used + span > pageSize && page.length) {
				result.push(page);
				page = [];
				used = 0;
			}
			page.push(item);
			used += span;
		}
		if (page.length) result.push(page);
		return result;
	});
	const pageCount = $derived(pages.length);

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

	// Keep the current slide during data refresh; realign only when the page count or viewport changes.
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

{#snippet summaryCard(card)}
	{@const CardIcon = card.icon}
	<article class="summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon {card.tone}" aria-hidden="true">
				<CardIcon size={14} strokeWidth={2.2} />
			</span>
			<span title={card.label}>{card.label}</span>
		</div>
		<strong title={String(card.value ?? '')}>{card.value}</strong>
	</article>
{/snippet}

{#snippet engineCard(entry)}
	<article class="summary-card engine-runtime-summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon tone-cyan" aria-hidden="true">
				<Timer size={14} strokeWidth={2.2} />
			</span>
			<span title={String(entry.label ?? '')}>{entry.label}</span>
		</div>
		<strong title={String(entry.value ?? '')}>{entry.value}</strong>
	</article>
{/snippet}

{#snippet engineGroupCard(entries)}
	<article class="summary-card engine-runtime-summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon tone-cyan" aria-hidden="true">
				<Timer size={14} strokeWidth={2.2} />
			</span>
			<span>Engine Running Hours</span>
		</div>
		<div class="engine-runtime-summary-list">
			{#each entries as runtime (runtime.key || runtime.label)}
				<div class="engine-runtime-summary-item">
					<small>{runtime.label}</small>
					<strong>{runtime.value}</strong>
				</div>
			{/each}
		</div>
	</article>
{/snippet}

<!-- Desktop: original auto-fit grid with a full-width engine card. -->
<section class="summary-grid">
	{#each summaryCards as card (card.key)}
		{@render summaryCard(card)}
	{/each}

	{#if engineRuntimeEntries.length}
		{@render engineGroupCard(engineRuntimeEntries)}
	{/if}
</section>

<!-- Mobile: 3x2 carousel (no timer). -->
<div
	class="monthly-summary-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Monthly report summary"
>
	{#each pages as pageItems, pageIndex (pageIndex)}
		<div
			class="monthly-summary-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== pageIndex}
		>
			{#each pageItems as item (item.kind === 'summary' ? item.card.key : item.entry.key)}
				{#if item.kind === 'summary'}
					{@render summaryCard(item.card)}
				{:else}
					{@render engineCard(item.entry)}
				{/if}
			{/each}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="monthly-carousel-controls" aria-label="Monthly report summary pages">
		<button
			type="button"
			aria-label="Previous summary cards"
			disabled={currentPage === 0}
			onclick={() => scrollToPage(currentPage - 1)}
		>
			<ChevronLeft size={16} aria-hidden="true" />
		</button>
		<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
		<button
			type="button"
			aria-label="Next summary cards"
			disabled={currentPage >= pageCount - 1}
			onclick={() => scrollToPage(currentPage + 1)}
		>
			<ChevronRight size={16} aria-hidden="true" />
		</button>
	</nav>
{/if}
