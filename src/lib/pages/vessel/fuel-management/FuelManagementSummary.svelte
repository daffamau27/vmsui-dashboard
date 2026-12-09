<script>
	import { onMount, tick, untrack } from 'svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import {
		Activity,
		Database,
		Droplets,
		FileSpreadsheet,
		Fuel,
		Gauge,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';
	import './fuel-management-page.css';

	let { loading = false, cards = [] } = $props();

	/** @type {Array<{ keywords: string[]; icon: typeof Fuel; tone: string }>} */
	const summaryIconRules = [
		{ keywords: ['vdor'], icon: FileSpreadsheet, tone: 'tone-violet' },
		{ keywords: ['rob'], icon: Database, tone: 'tone-cyan' },
		{ keywords: ['consumption'], icon: Droplets, tone: 'tone-amber' },
		{ keywords: ['received'], icon: Fuel, tone: 'tone-green' },
		{ keywords: ['ems', 'engine maker', 'per engine'], icon: Gauge, tone: 'tone-cyan' }
	];

	function getSummaryIcon(/** @type {{ label?: unknown }} */ card) {
		const label = String(card?.label ?? '').toLowerCase();
		const rule = summaryIconRules.find((entry) =>
			entry.keywords.some((keyword) => label.includes(keyword))
		);
		return { icon: rule?.icon ?? Activity, tone: rule?.tone ?? 'tone-blue' };
	}

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const pages = $derived.by(() => {
		const result = [];
		for (let index = 0; index < cards.length; index += pageSize) {
			result.push(cards.slice(index, index + pageSize));
		}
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
	{@const summaryIcon = getSummaryIcon(card)}
	{@const SummaryIcon = summaryIcon.icon}
	<article class="summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon {summaryIcon.tone}" aria-hidden="true">
				<SummaryIcon size={13} strokeWidth={2.2} />
			</span>
			<span>{card.label}</span>
		</div>
		<strong>{card.value}</strong>
		<small>{card.note}</small>
	</article>
{/snippet}

<!-- Desktop: auto-fit summary grid. -->
<section class="summary-grid">
	{#if loading}
		<LoadingSkeleton label="Loading fuel summary" variant="fuel-summary" rows={cards.length || 4} />
	{:else}
		{#each cards as card (card.label)}
			{@render summaryCard(card)}
		{/each}
	{/if}
</section>

<!-- Mobile: 3x2 carousel with simplified cards. -->
<div
	class="fuel-summary-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Fuel summary"
>
	{#each pages as pageItems, pageIndex (pageIndex)}
		<div
			class="fuel-summary-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== pageIndex}
		>
			{#each pageItems as card (card.label)}
				{@const summaryIcon = getSummaryIcon(card)}
				{@const SummaryIcon = summaryIcon.icon}
				<article class="summary-card">
					<div class="summary-card-head">
						<span class="summary-card-icon {summaryIcon.tone}" aria-hidden="true">
							<SummaryIcon size={13} strokeWidth={2.2} />
						</span>
						<span>{card.label}</span>
					</div>
					<strong>{card.value}</strong>
				</article>
			{/each}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="fuel-summary-carousel-controls" aria-label="Fuel summary pages">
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
