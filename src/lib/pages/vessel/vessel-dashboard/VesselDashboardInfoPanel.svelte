<script>
	import { onMount, tick, untrack } from 'svelte';
	import CopyableCoordinate from '$lib/components/CopyableCoordinate.svelte';
	import {
		Ship,
		MapPin,
		Clock,
		Gauge,
		Compass,
		CloudSun,
		Activity,
		Waves,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';

	let { vesselName = '-', cards = [] } = $props();

	const pageSize = 6;
	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const infoIconRules = [
		{ keywords: ['latitude', 'longitude'], icon: MapPin },
		{ keywords: ['time', 'updated'], icon: Clock },
		{ keywords: ['speed'], icon: Gauge },
		{ keywords: ['heading'], icon: Compass },
		{ keywords: ['weather'], icon: CloudSun },
		{ keywords: ['data received', 'data'], icon: Activity },
		{ keywords: ['current'], icon: Waves }
	];

	function getInfoIcon(key = '', label = '') {
		const text = `${key} ${label}`.toLowerCase();

		const rule = infoIconRules.find((entry) =>
			entry.keywords.some((keyword) => text.includes(keyword))
		);

		return rule?.icon ?? Ship;
	}

	const pageCount = $derived(Math.ceil(cards.length / pageSize));
	const pages = $derived(
		Array.from({ length: pageCount }, (_, index) =>
			cards.slice(index * pageSize, (index + 1) * pageSize)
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
</script>

{#snippet infoCard(card)}
	{@const InfoIcon = getInfoIcon(card.key, card.label)}
	{@const iconColor = card.coordinate
		? 'color: #a78bfa; background: rgba(167, 139, 250, 0.12); border-color: rgba(167, 139, 250, 0.28);'
		: ''}
	<article class="compact-info-card" class:highlight={card.highlight}>
		<div class="compact-info-head">
			<span class="compact-info-icon" style={iconColor} aria-hidden="true">
				<InfoIcon size={13} strokeWidth={2.2} />
			</span>
			<span class="info-label" title={card.label}>{card.label}</span>
		</div>
		<strong title={card.coordinate ? card.coordinate.display : String(card.value ?? '')}>
			{#if card.coordinate}
				<CopyableCoordinate
					value={card.coordinate.value}
					display={card.coordinate.display}
					label={card.label.toLowerCase()}
					compact
				/>
			{:else}
				{card.value}
			{/if}
		</strong>
	</article>
{/snippet}

<section class="vessel-panel">
	<div class="section-header">
		<div class="section-heading">
			<span class="section-heading-icon tone-cyan" aria-hidden="true">
				<Ship size={20} strokeWidth={2} />
			</span>
			<div>
				<span class="section-kicker">Vessel Status</span>
				<h2>{vesselName}</h2>
			</div>
		</div>
	</div>

	<!-- Desktop/tablet: original 2-column grid. -->
	<div class="vessel-info-grid">
		{#each cards as card (card.key)}
			{@render infoCard(card)}
		{/each}
	</div>

	<!-- Mobile: 3x2 carousel (no timer). -->
	<div
		class="vessel-info-carousel"
		bind:this={carousel}
		onscroll={handleCarouselScroll}
		role="region"
		aria-roledescription={isMobile ? 'carousel' : undefined}
		aria-label="Vessel status information"
	>
		{#each pages as pageCards, pageIndex (pageIndex)}
			<div
				class="vessel-info-page"
				role={isMobile ? 'group' : undefined}
				aria-roledescription={isMobile ? 'slide' : undefined}
				aria-label={isMobile ? `Page ${pageIndex + 1} of ${pageCount}` : undefined}
				inert={isMobile && currentPage !== pageIndex}
			>
				{#each pageCards as card (card.key)}
					{@render infoCard(card)}
				{/each}
			</div>
		{/each}
	</div>

	{#if pageCount > 1}
		<nav class="vessel-info-carousel-controls" aria-label="Vessel status pages">
			<button
				type="button"
				aria-label="Previous vessel info"
				disabled={currentPage === 0}
				onclick={() => scrollToPage(currentPage - 1)}
			>
				<ChevronLeft size={16} aria-hidden="true" />
			</button>
			<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
			<button
				type="button"
				aria-label="Next vessel info"
				disabled={currentPage >= pageCount - 1}
				onclick={() => scrollToPage(currentPage + 1)}
			>
				<ChevronRight size={16} aria-hidden="true" />
			</button>
		</nav>
	{/if}
</section>
