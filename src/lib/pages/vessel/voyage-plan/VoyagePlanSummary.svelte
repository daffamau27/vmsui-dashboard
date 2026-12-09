<script>
	import { onMount, tick, untrack } from 'svelte';
	import { Activity, Tag, MapPin, Gauge, Route, ChevronLeft, ChevronRight } from 'lucide-svelte';

	let {
		statusLabel = '-',
		routePointCount = 0,
		progress = 0,
		progressLabel = '0.00%',
		distanceLabel = '0.00 NM',
		averageSpeedLabel = '-',
		voyageType = ''
	} = $props();

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const summaryCards = $derived([
		{
			key: 'status',
			label: 'Status',
			value: statusLabel,
			icon: Activity,
			tone: 'tone-violet'
		},
		...(voyageType
			? [
					{
						key: 'voyage-type',
						label: 'Voyage Type',
						value: voyageType,
						icon: Tag,
						tone: 'tone-green'
					}
				]
			: []),
		{
			key: 'route-points',
			label: 'Route Points',
			value: routePointCount,
			icon: MapPin,
			tone: 'tone-cyan'
		},
		{
			key: 'total-distance',
			label: 'Total Distance',
			value: distanceLabel,
			icon: Route,
			tone: 'tone-cyan'
		},
		{
			key: 'average-speed',
			label: 'Average Speed',
			value: averageSpeedLabel,
			icon: Gauge,
			tone: 'tone-amber'
		}
	]);

	// Mobile carousel keeps Progress as a plain card (the 8px bar is not readable in a 1/3 column).
	const carouselItems = $derived([
		...summaryCards,
		{
			key: 'progress',
			label: 'Progress',
			value: progressLabel,
			icon: Gauge,
			tone: 'tone-amber'
		}
	]);

	const pages = $derived.by(() => {
		const result = [];
		for (let index = 0; index < carouselItems.length; index += pageSize) {
			result.push(carouselItems.slice(index, index + pageSize));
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
		const media = window.matchMedia('(max-width: 720px)');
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
			<span>{card.label}</span>
		</div>
		<strong>{card.value}</strong>
	</article>
{/snippet}

<!-- Desktop: single flex row. -->
<section class="summary-grid">
	{#each summaryCards as card (card.key)}
		{@render summaryCard(card)}
	{/each}

	<article class="summary-card progress-summary-card">
		<div class="summary-card-head">
			<span class="summary-card-icon tone-amber" aria-hidden="true">
				<Gauge size={14} strokeWidth={2.2} />
			</span>
			<span>Progress</span>
		</div>
		<strong>{progressLabel}</strong>
		<div class="progress-track">
			<i style={`width: ${progress}%`}></i>
		</div>
	</article>
</section>

<!-- Mobile: 3x2 carousel. -->
<div
	class="voyage-summary-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Voyage plan summary"
>
	{#each pages as pageItems, pageIndex (pageIndex)}
		<div
			class="voyage-summary-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== pageIndex}
		>
			{#each pageItems as item (item.key)}
				{@render summaryCard(item)}
			{/each}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="voyage-carousel-controls" aria-label="Voyage plan summary pages">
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
