<script>
	import CctvSnapshotImage from '$lib/components/CctvSnapshotImage.svelte';
	import { Cctv } from 'lucide-svelte';
	import { getNextCctvStatusDelay, isCctvSnapshotOnline } from '$lib/utils/cctvSnapshotStatus.js';

	let {
		items = [],
		main = null,
		miniItems = [],
		loading = false,
		error = '',
		timezone = 'UTC+00:00',
		onSelect
	} = $props();
	let now = $state(Date.now());
	let mainOnline = $derived(isCctvSnapshotOnline(main, now, timezone));

	$effect(() => {
		const snapshots = items;
		const snapshotTimezone = timezone;
		/** @type {ReturnType<typeof setTimeout> | undefined} */
		let timer;
		const refreshStatus = () => {
			clearTimeout(timer);
			const currentTime = Date.now();
			now = currentTime;
			const delay = getNextCctvStatusDelay(snapshots, currentTime, snapshotTimezone);
			if (delay !== null) timer = setTimeout(refreshStatus, delay);
		};
		refreshStatus();
		window.addEventListener('focus', refreshStatus);
		document.addEventListener('visibilitychange', refreshStatus);
		return () => {
			clearTimeout(timer);
			window.removeEventListener('focus', refreshStatus);
			document.removeEventListener('visibilitychange', refreshStatus);
		};
	});
</script>

<div class="monitoring-card cctv-section">
	<div class="section-header">
		<div class="section-heading">
			<span class="section-heading-icon" aria-hidden="true">
				<Cctv size={20} strokeWidth={2} />
			</span>
			<div>
				<span class="section-kicker">CCTV Monitoring</span>
				<h2>Latest Camera Snapshot</h2>
			</div>
		</div>

		<strong>{loading ? 'Loading...' : `${items.length} cameras`}</strong>
	</div>

	<div class="cctv-grid" class:empty-cctv={items.length === 0 && !loading}>
		{#if loading}
			<div class="cctv-focus-layout">
				<div class="cctv-box cctv-skeleton" aria-hidden="true">
					<span></span>
					<strong></strong>
					<small></small>
				</div>

				<div class="cctv-thumbnail-row" aria-hidden="true">
					{#each Array.from({ length: 3 }, (_, index) => index) as index (index)}
						<div class="cctv-box cctv-skeleton cctv-thumb-box">
							<strong></strong>
						</div>
					{/each}
				</div>
			</div>
		{:else if items.length === 0}
			<div class="cctv-empty">
				<div class="cctv-icon">▣</div>
				<strong>CCTV is not available yet</strong>
				<span>{error || 'Latest snapshot is not available for this vessel yet.'}</span>
			</div>
		{:else}
			<div class="cctv-focus-layout">
				{#if main}
					<div
						class:offline={!mainOnline}
						class:has-snapshot={Boolean(main.url)}
						class="cctv-box cctv-main-box"
					>
						{#if main.url}
							<CctvSnapshotImage
								class="cctv-snapshot-img"
								src={main.url}
								filePath={main.location}
								alt={`${main.name} latest snapshot`}
								loading="eager"
							/>
						{/if}
						<div class="cctv-top">
							<span class="camera-dot" title={mainOnline ? 'CCTV Online' : 'CCTV Offline'}></span>
							<span class="cctv-status-text">{mainOnline ? 'CCTV Online' : 'CCTV Offline'}</span>
						</div>

						<div class="cctv-content">
							<div class="cctv-icon">▣</div>
							<div class="cctv-name">{main.name}</div>
							{#if main.capturedAtText}
								<div class="cctv-location">Captured {main.capturedAtText}</div>
							{:else}
								<div class="cctv-location">{main.location}</div>
							{/if}
							{#if main.fileSizeText}
								<div class="cctv-file-size">{main.fileSizeText}</div>
							{/if}
						</div>
					</div>
				{/if}

				{#if miniItems.length}
					<div class="cctv-thumbnail-row" aria-label="CCTV camera list">
						{#each miniItems as cctv (cctv.key)}
							{@const online = isCctvSnapshotOnline(cctv, now, timezone)}
							<button
								type="button"
								class:offline={!online}
								class:has-snapshot={Boolean(cctv.url)}
								class="cctv-box cctv-thumb-box"
								onclick={() => onSelect?.(cctv)}
								title={`Show ${cctv.name} — ${online ? 'CCTV Online' : 'CCTV Offline'}`}
							>
								{#if cctv.url}
									<CctvSnapshotImage
										class="cctv-snapshot-img"
										src={cctv.url}
										filePath={cctv.location}
										alt={`${cctv.name} latest snapshot`}
										loading="lazy"
									/>
								{/if}

								<div class="cctv-content">
									<div class="cctv-name">{cctv.name}</div>
								</div>
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>
