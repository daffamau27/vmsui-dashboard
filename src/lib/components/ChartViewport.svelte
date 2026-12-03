<script>
	/** @type {{ active?: boolean, children: import('svelte').Snippet }} */
	let { active = false, children } = $props();
	/** @type {HTMLDivElement | undefined} */
	let container = $state();
	let visible = $state(false);

	$effect(() => {
		const target = container;
		if (!active || !target) {
			visible = false;
			return;
		}
		if (typeof IntersectionObserver === 'undefined') {
			visible = true;
			return;
		}
		let disposed = false;
		const observer = new IntersectionObserver(
			(entries) => {
				if (!disposed && entries.some((entry) => entry.isIntersecting)) {
					visible = true;
					observer.disconnect();
				}
			},
			{ rootMargin: '240px 0px' }
		);
		observer.observe(target);
		return () => {
			disposed = true;
			observer.disconnect();
			visible = false;
		};
	});
</script>

<!-- Keep the reserved height while deferred. Once viewed, retain zoom while scrolling;
     leaving the page unmounts the canvas and releases its chart/listeners. -->
<div class="chart-viewport" bind:this={container}>
	{#if active && visible}
		{@render children()}
	{:else}
		<div class="chart-placeholder" aria-hidden="true">Chart loads when visible</div>
	{/if}
</div>

<style>
	.chart-viewport {
		position: relative;
		width: 100%;
		height: 100%;
		min-width: 0;
	}
	.chart-placeholder {
		display: grid;
		place-items: center;
		height: 100%;
		color: var(--text-secondary, #94a3b8);
		font-size: 12px;
	}
</style>
