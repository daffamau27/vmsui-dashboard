<script>
	import { onMount, tick, untrack } from 'svelte';
	import {
		Clock,
		Gauge,
		Droplet,
		Route,
		ShieldAlert,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';

	let { cards = [], speedCards = [] } = $props();

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const summaryIconRules = [
		{ keywords: ['operation'], icon: Clock, tone: 'tone-amber' },
		{ keywords: ['top'], icon: Gauge, tone: 'tone-amber' },
		{ keywords: ['average'], icon: Gauge, tone: 'tone-green' },
		{ keywords: ['nm', 'fuel'], icon: Droplet, tone: 'tone-green' },
		{ keywords: ['distance'], icon: Route, tone: 'tone-cyan' },
		{ keywords: ['zone'], icon: ShieldAlert, tone: 'tone-violet' }
	];

	/** @param {string} key */
	function getSummaryMeta(key = '') {
		const text = String(key).toLowerCase();
		return (
			summaryIconRules.find((entry) => entry.keywords.some((keyword) => text.includes(keyword))) ??
			summaryIconRules[0]
		);
	}

	const carouselItems = $derived([
		...cards.map((card) => ({ kind: 'summary', card })),
		...speedCards.map((card) => ({ kind: 'speed', card }))
	]);
	const pageCount = $derived(Math.ceil(carouselItems.length / pageSize));
	const pages = $derived(
		Array.from({ length: pageCount }, (_, index) =>
			carouselItems.slice(index * pageSize, (index + 1) * pageSize)
		)
	);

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
	{@const meta = getSummaryMeta(card.key)}
	{@const SummaryIcon = meta.icon}
	<article class="summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon {meta.tone}" aria-hidden="true">
				<SummaryIcon size={14} strokeWidth={2.2} />
			</span>
			<span class="summary-card-label" title={card.hint || card.label}>{card.label}</span>
		</div>
		<strong title={String(card.value ?? '')}>{card.value}</strong>
		{#if card.hint}
			<button type="button" class="card-hint" aria-label={card.hint}>
				i
				<span class="card-hint-tooltip" role="tooltip">{card.hint}</span>
			</button>
		{/if}
	</article>
{/snippet}

{#snippet speedCard(card)}
	{@const meta = getSummaryMeta(card.key)}
	{@const SpeedIcon = meta.icon}
	<article>
		<div class="summary-card-head">
			<span class="summary-card-icon {meta.tone}" aria-hidden="true">
				<SpeedIcon size={14} strokeWidth={2.2} />
			</span>
			<span title={card.label}>{card.label}</span>
		</div>
		<strong>{card.value}</strong>
	</article>
{/snippet}

<!-- Desktop: two static grids (summary 4-col, speed 2-col). -->
<section class="summary-grid">
	{#each cards as card (card.key)}
		{@render summaryCard(card)}
	{/each}
</section>

{#if speedCards.length}
	<section class="speed-detail-grid">
		{#each speedCards as card (card.key)}
			{@render speedCard(card)}
		{/each}
	</section>
{/if}

<!-- Mobile: combined 3x2 carousel (no timer). -->
<div
	class="daily-summary-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Daily report summary"
>
	{#each pages as pageCards, pageIndex (pageIndex)}
		<div
			class="daily-summary-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== pageIndex}
		>
			{#each pageCards as item, index (pageIndex * pageSize + index)}
				{#if item.kind === 'summary'}
					{@render summaryCard(item.card)}
				{:else}
					{@render speedCard(item.card)}
				{/if}
			{/each}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="daily-carousel-controls" aria-label="Daily report summary pages">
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
