<script>
	import { onMount, tick, untrack } from 'svelte';
	import {
		Activity,
		Droplet,
		Fuel,
		Droplets,
		Route,
		ShieldAlert,
		Gauge,
		Timer,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';

	let {
		dataReceivedLabel = '-',
		engineFuelCards = [],
		bunkerFuelLabel = '-',
		totalFuelLabel = '-',
		totalDistanceLabel = null,
		outsideSafetyZoneLabel = null,
		averageSpeedLabel = null,
		maxSpeedLabel = null
	} = $props();

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const summaryCards = $derived([
		{
			key: 'bunker-fuel',
			label: 'Bunker Fuel',
			value: bunkerFuelLabel,
			icon: Fuel,
			tone: 'tone-green'
		},
		{
			key: 'total-fuel',
			label: 'Total Fuel',
			value: totalFuelLabel,
			hint: 'Engine fuel only',
			icon: Droplets,
			tone: 'tone-green'
		},
		...(totalDistanceLabel !== null
			? [
					{
						key: 'total-distance',
						label: 'Total Distance',
						value: totalDistanceLabel,
						icon: Route,
						tone: 'tone-cyan'
					}
				]
			: []),
		...(outsideSafetyZoneLabel !== null
			? [
					{
						key: 'outside-safety-zone',
						label: 'Outside Safety Zone',
						value: outsideSafetyZoneLabel,
						icon: ShieldAlert,
						tone: 'tone-violet'
					}
				]
			: []),
		...(averageSpeedLabel !== null
			? [
					{
						key: 'average-speed',
						label: 'Average Speed',
						value: averageSpeedLabel,
						icon: Gauge,
						tone: 'tone-amber'
					}
				]
			: []),
		...(maxSpeedLabel !== null
			? [
					{
						key: 'max-speed',
						label: 'Max Speed',
						value: maxSpeedLabel,
						icon: Timer,
						tone: 'tone-amber'
					}
				]
			: [])
	]);

	// Mobile carousel: one compact card per figure, six per 3x2 page.
	const carouselItems = $derived([
		{
			key: 'data-received',
			label: 'Data Received',
			value: dataReceivedLabel,
			icon: Activity,
			tone: 'tone-violet'
		},
		...engineFuelCards.map((card) => ({
			key: `engine-${card.key}`,
			label: `${card.engineName} Fuel`,
			value: card.fuelLabel,
			icon: Droplet,
			tone: 'tone-green'
		})),
		...summaryCards.map((card) => ({
			key: card.key,
			label: card.label,
			value: card.value,
			icon: card.icon,
			tone: card.tone
		}))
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
			<span>{card.label}</span>
		</div>
		<strong>{card.value}</strong>
		{#if card.hint}<small>{card.hint}</small>{/if}
	</article>
{/snippet}

<!-- Desktop: data-received banner + auto-fit summary grid. -->
<section class="data-received-card">
	<div class="data-received-copy">
		<span class="data-received-icon" aria-hidden="true">
			<Activity size={16} strokeWidth={2.2} />
		</span>
		<span>Data Received</span>
	</div>
	<strong>{dataReceivedLabel}</strong>
</section>

<section class="summary-grid">
	{#each engineFuelCards as card (card.key)}
		<article class="summary-card engine-fuel-card">
			<div class="summary-card-head">
				<span class="summary-card-icon tone-green" aria-hidden="true">
					<Droplet size={14} strokeWidth={2.2} />
				</span>
				<span>{card.engineName} Fuel</span>
			</div>
			<strong>{card.fuelLabel}</strong>
			<small>{card.sourceLabel || 'Fuel data unavailable'}</small>
		</article>
	{/each}

	{#each summaryCards as card (card.key)}
		{@render summaryCard(card)}
	{/each}
</section>

<!-- Mobile: 3x2 carousel. -->
<div
	class="periodical-summary-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Periodical report summary"
>
	{#each pages as pageItems, pageIndex (pageIndex)}
		<div
			class="periodical-summary-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== pageIndex}
		>
			{#each pageItems as item (item.key)}
				{@const ItemIcon = item.icon}
				<article class="summary-card">
					<div class="summary-card-head">
						<span class="summary-card-icon {item.tone}" aria-hidden="true">
							<ItemIcon size={14} strokeWidth={2.2} />
						</span>
						<span>{item.label}</span>
					</div>
					<strong>{item.value}</strong>
				</article>
			{/each}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="periodical-carousel-controls" aria-label="Periodical summary pages">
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
