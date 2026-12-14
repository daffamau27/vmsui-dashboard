<script>
	import { onMount } from 'svelte';
	import { CalendarClock, Check, X } from 'lucide-svelte';
	import { fourDigitDateYear } from '$lib/actions/fourDigitDateYear.js';
	import { toDateTimeLocalValue } from '$lib/utils/dateTimeInputBounds.js';

	let { order, vesselName = '-', loading = false, error = '', onClose, onConfirm } = $props();
	let dialog = $state();
	let dateInput = $state();
	let reachedAt = $state(toDateTimeLocalValue());
	let validationError = $state('');
	const id = $props.id();
	const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

	function submit(event) {
		event.preventDefault();
		if (loading) return;
		validationError = '';
		const date = new Date(reachedAt);
		if (
			!dateInput.reportValidity() ||
			!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(reachedAt) ||
			Number.isNaN(date.getTime()) ||
			toDateTimeLocalValue(date) !== reachedAt
		) {
			validationError = 'Please enter a valid reached date and time.';
			return;
		}
		onConfirm?.(date.toISOString());
	}

	function close() {
		if (!loading) onClose?.();
	}

	onMount(() => {
		dialog.showModal();
		dateInput.focus();
		return () => dialog?.close();
	});
</script>

<dialog
	bind:this={dialog}
	class="completion-dialog"
	aria-labelledby={`${id}-title`}
	aria-describedby={`${id}-description`}
	oncancel={(event) => {
		event.preventDefault();
		close();
	}}
>
	<form onsubmit={submit} aria-busy={loading}>
		<header class="completion-header">
			<span class="completion-icon" aria-hidden="true"><CalendarClock size={20} /></span>
			<div class="completion-heading">
				<span class="completion-kicker">Checkpoint {order}</span>
				<h2 id={`${id}-title`}>Manual Complete</h2>
			</div>
			<button
				type="button"
				class="completion-close"
				aria-label="Close manual complete"
				disabled={loading}
				onclick={close}><X size={16} /></button
			>
		</header>

		<div class="completion-body">
			<p id={`${id}-description`}>
				Set when <strong>{vesselName}</strong> reached checkpoint {order} before marking it as completed.
			</p>
			<label class="completion-field">
				<span>Reached date &amp; time</span>
				<input
					bind:this={dateInput}
					type="datetime-local"
					use:fourDigitDateYear
					bind:value={reachedAt}
					step="60"
					required
					disabled={loading}
					aria-describedby={`${id}-timezone`}
					oninput={() => (validationError = '')}
				/>
			</label>
			<p class="completion-hint" id={`${id}-timezone`}>
				Device timezone: {timezone}. The selected time will be saved in UTC.
			</p>
			{#if validationError || error}
				<p class="completion-error" role="alert">{validationError || error}</p>
			{/if}
		</div>

		<footer class="completion-actions">
			<button type="button" class="completion-cancel" disabled={loading} onclick={close}
				>Cancel</button
			>
			<button type="submit" class="completion-submit" disabled={loading}>
				<Check size={14} aria-hidden="true" />
				{loading ? 'Completing...' : 'Confirm Complete'}
			</button>
		</footer>
	</form>
</dialog>

<style>
	.completion-dialog {
		width: min(460px, calc(100vw - 32px));
		max-height: calc(100dvh - 32px);
		margin: auto;
		padding: 0;
		overflow-y: auto;
		border: 1px solid var(--color-border);
		border-radius: 16px;
		background: var(--color-surface);
		color: var(--text-primary);
		box-shadow: var(--shadow-lg);
	}

	.completion-dialog::backdrop {
		background: rgba(2, 6, 23, 0.72);
		backdrop-filter: blur(4px);
	}

	.completion-header {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 16px;
		border-bottom: 1px solid var(--color-border);
	}

	.completion-icon {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		flex-shrink: 0;
		border-radius: 10px;
		color: var(--text-accent);
		background: var(--color-accent-muted);
	}

	.completion-heading {
		flex: 1;
		min-width: 0;
	}

	.completion-kicker {
		font-size: 10px;
		font-weight: 800;
		text-transform: uppercase;
		color: var(--text-secondary);
	}

	.completion-heading h2 {
		margin: 4px 0 0;
		font-size: 17px;
		font-weight: 800;
		line-height: 1.3;
	}

	.completion-body {
		display: grid;
		gap: 12px;
		padding: 16px;
	}

	.completion-body p {
		margin: 0;
		font-size: 12px;
		line-height: 1.5;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}

	.completion-field {
		display: grid;
		gap: 6px;
	}

	.completion-field span {
		font-size: 10px;
		font-weight: 800;
		color: var(--text-secondary);
	}

	.completion-field input {
		width: 100%;
		min-width: 0;
		height: 36px;
		padding: 0 10px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		background: var(--color-elevated);
		color: var(--text-primary);
		font-size: 12px;
	}

	.completion-body .completion-hint {
		font-size: 11px;
	}

	.completion-body .completion-error {
		padding: 10px;
		border: 1px solid rgba(239, 68, 68, 0.3);
		border-radius: 8px;
		background: var(--color-danger-muted);
		color: #fca5a5;
	}

	.completion-actions {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		padding: 12px 16px;
		border-top: 1px solid var(--color-border);
	}

	.completion-dialog button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		font-size: 11px;
		font-weight: 800;
		cursor: pointer;
	}

	.completion-dialog .completion-close {
		flex-shrink: 0;
		width: 36px;
		padding: 0;
	}

	.completion-dialog .completion-submit {
		background: var(--color-accent);
		color: #ffffff;
	}

	.completion-dialog .completion-submit:hover:not(:disabled) {
		background: var(--color-accent-hover);
	}

	.completion-dialog button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	@media (max-width: 760px) {
		.completion-heading h2 {
			font-size: 14px;
		}

		.completion-kicker,
		.completion-field span,
		.completion-body .completion-hint {
			font-size: 9px;
		}

		.completion-body p,
		.completion-dialog button {
			font-size: 10px;
		}

		.completion-field input {
			font-size: 11px;
		}
	}
</style>
