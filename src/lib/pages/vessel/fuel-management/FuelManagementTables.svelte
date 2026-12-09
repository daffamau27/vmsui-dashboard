<script>
	import { onMount, tick, untrack } from 'svelte';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import {
		ArrowLeftRight,
		Database,
		Fuel,
		Gauge,
		Scale,
		Ship,
		ChevronLeft,
		ChevronRight
	} from 'lucide-svelte';
	import './fuel-management-page.css';

	let { loading = false, cards = [] } = $props();

	/** @type {Array<{ keywords: string[]; icon: typeof Fuel; tone: string }>} */
	const tableIconRules = [
		{ keywords: ['maker'], icon: Ship, tone: 'tone-amber' },
		{ keywords: ['ems', 'system', 'vms'], icon: Gauge, tone: 'tone-cyan' },
		{ keywords: ['rob'], icon: Database, tone: 'tone-cyan' },
		{ keywords: ['bunker', 'received'], icon: Fuel, tone: 'tone-green' },
		{ keywords: ['comparison', 'vs'], icon: ArrowLeftRight, tone: 'tone-violet' }
	];

	function getTableIcon(/** @type {{ key?: unknown; title?: unknown }} */ card) {
		const text = `${String(card?.key ?? '')} ${String(card?.title ?? '')}`.toLowerCase();
		const rule = tableIconRules.find((entry) =>
			entry.keywords.some((keyword) => text.includes(keyword))
		);
		return { icon: rule?.icon ?? Scale, tone: rule?.tone ?? 'tone-blue' };
	}

	let isMobile = $state(false);
	let carousel = $state(null);
	let currentPage = $state(0);

	const pageCount = $derived(Math.max(1, cards.length));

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

{#snippet tablePanel(card)}
	{@const tableIcon = getTableIcon(card)}
	{@const TableIcon = tableIcon.icon}
	<article class="panel table-panel">
		<div class="panel-header">
			<div class="section-heading">
				<span class="section-heading-icon {tableIcon.tone}" aria-hidden="true">
					<TableIcon size={19} strokeWidth={2} />
				</span>
				<div>
					<h2>{card.title}</h2>
					<p>{card.description}</p>
				</div>
			</div>
			{#if card.totalLabel}
				<span class="badge">Total {card.totalLabel}</span>
			{/if}
		</div>

		{#if loading}
			<LoadingSkeleton
				label={`Loading ${card.title}`}
				variant="fuel-table"
				rows={5}
				columns={card.columns.length}
			/>
		{:else if card.rows.length}
			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							{#each card.columns as column (column.label)}
								<th class:right={column.align === 'right'}>{column.label}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each card.rows as row, rowIndex (rowIndex)}
							<tr>
								{#each row as cell, cellIndex (cellIndex)}
									<td class:right={cell.right}>{cell.text}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
					<tfoot>
						{#if card.subtotalAeLabel}
							<tr>
								<td colspan={card.columns.length - 1}>Subtotal AE</td>
								<td class="right">{card.subtotalAeLabel}</td>
							</tr>
						{/if}
						{#if card.subtotalMeLabel}
							<tr>
								<td colspan={card.columns.length - 1}>Subtotal ME</td>
								<td class="right">{card.subtotalMeLabel}</td>
							</tr>
						{/if}
						<tr>
							<td colspan={card.columns.length - 1}>Grand Total</td>
							<td class="right">{card.grandTotalLabel}</td>
						</tr>
					</tfoot>
				</table>
			</div>
		{:else}
			<div class="empty-state">
				Data is not available or permission for this table has not been granted.
			</div>
		{/if}
	</article>
{/snippet}

<!-- Desktop: two-column table grid. -->
<section class="table-grid">
	{#each cards as card (card.key)}
		{@render tablePanel(card)}
	{/each}
</section>

<!-- Mobile: one table panel per carousel slide. -->
<div
	class="fuel-table-carousel"
	bind:this={carousel}
	onscroll={handleCarouselScroll}
	role="region"
	aria-roledescription={isMobile ? 'carousel' : undefined}
	aria-label="Fuel per-engine tables"
>
	{#each cards as card, index (card.key)}
		<div
			class="fuel-table-page"
			role={isMobile ? 'group' : undefined}
			aria-roledescription={isMobile ? 'slide' : undefined}
			aria-label={isMobile ? `Table ${index + 1} of ${pageCount}` : undefined}
			inert={isMobile && currentPage !== index}
		>
			{@render tablePanel(card)}
		</div>
	{/each}
</div>

{#if pageCount > 1}
	<nav class="fuel-table-carousel-controls" aria-label="Fuel table pages">
		<button
			type="button"
			aria-label="Previous table"
			disabled={currentPage === 0}
			onclick={() => scrollToPage(currentPage - 1)}
		>
			<ChevronLeft size={16} aria-hidden="true" />
		</button>
		<span aria-live="polite" aria-atomic="true">{currentPage + 1} / {pageCount}</span>
		<button
			type="button"
			aria-label="Next table"
			disabled={currentPage >= pageCount - 1}
			onclick={() => scrollToPage(currentPage + 1)}
		>
			<ChevronRight size={16} aria-hidden="true" />
		</button>
	</nav>
{/if}
