<script>
	import { Download, SlidersHorizontal, X } from 'lucide-svelte';
	import './avs-page.css';

	let {
		open = $bindable(false),
		selectedDevicesCount = 0,
		loading = false,
		error = '',
		children,
		onConfirm
	} = $props();

	function close() {
		open = false;
	}

	function handleConfirm() {
		if (loading || !selectedDevicesCount) return;
		// The parent returns false when validation fails, keeping this drawer open.
		if (onConfirm?.() !== false) close();
	}

	// Escape closes the drawer while it is open; body scroll stays locked.
	$effect(() => {
		if (!open) return;

		const onKeydown = (event) => {
			if (event.key === 'Escape') close();
		};

		window.addEventListener('keydown', onKeydown);
		document.body.style.overflow = 'hidden';

		return () => {
			window.removeEventListener('keydown', onKeydown);
			document.body.style.overflow = '';
		};
	});
</script>

{#if open}
	<div class="avs-drawer-backdrop" role="presentation" onclick={close}></div>

	<div class="avs-drawer" role="dialog" aria-modal="true" aria-labelledby="request-drawer-title">
		<header class="avs-drawer-head">
			<div class="avs-drawer-title">
				<span class="section-heading-icon tone-cyan" aria-hidden="true">
					<SlidersHorizontal size={18} strokeWidth={2} />
				</span>
				<div>
					<span class="section-kicker">Summary Request</span>
					<h2 id="request-drawer-title">Select Vessel & Settings</h2>
				</div>
			</div>

			<button
				type="button"
				class="avs-drawer-close"
				onclick={close}
				aria-label="Close request settings"
			>
				<X size={16} aria-hidden="true" />
			</button>
		</header>

		<div class="avs-drawer-body">
			{#if error}
				<div class="status-box error-box avs-drawer-error">{error}</div>
			{/if}

			{@render children?.()}
		</div>

		<footer class="avs-drawer-foot">
			<button
				type="button"
				class="primary-btn avs-drawer-submit"
				onclick={handleConfirm}
				disabled={loading || !selectedDevicesCount}
			>
				<Download size={14} strokeWidth={2.4} aria-hidden="true" />
				<span>{loading ? 'Loading Summary...' : 'Load Summary'}</span>
			</button>
		</footer>
	</div>
{/if}
