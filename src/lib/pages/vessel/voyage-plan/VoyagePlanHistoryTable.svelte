<script>
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import { History } from 'lucide-svelte';

	let {
		rows = [],
		pagination = { totalItems: 0, page: 1, totalPages: 1, hasPrevious: false, hasNext: false },
		historyLoading = false,
		detailLoading = false,
		selectedHistoryId = null,
		search = '',
		onView,
		onSearch,
		onClearSearch,
		onPrev,
		onNext
	} = $props();

	/**
	 * @param {Event} event
	 */
	function handleSearchInput(event) {
		onSearch?.(/** @type {HTMLInputElement} */ (event.currentTarget).value);
	}
</script>

<section class="table-section">
	<div class="section-header">
		<div class="section-heading">
			<span class="section-heading-icon tone-violet" aria-hidden="true">
				<History size={20} strokeWidth={2} />
			</span>
			<div>
				<span class="section-kicker">Assignment History</span>
				<h2>Voyage Plan History</h2>
			</div>
		</div>

		<div class="section-header-actions">
			<div class="history-search-box">
				<input
					class="history-search-input"
					type="text"
					autocomplete="off"
					value={search}
					placeholder="Search plan name..."
					aria-label="Search voyage plan history"
					oninput={handleSearchInput}
				/>
				{#if search}
					<button
						type="button"
						class="history-search-clear"
						aria-label="Clear search"
						onclick={() => onClearSearch?.()}>×</button
					>
				{/if}
			</div>

			<strong>{pagination.totalItems || 0} rows</strong>
		</div>
	</div>

	{#if historyLoading && !rows.length}
		<LoadingSkeleton label="Loading voyage plan history" variant="voyage-history-table" />
	{:else if rows.length}
		{#if historyLoading}
			<LoadingSkeleton label="Loading voyage plan history" variant="voyage-history-table" />
		{/if}
		<div class="table-wrap">
			<table>
				<thead>
					<tr>
						<th>ID</th>
						<th>Plan ID</th>
						<th>Start Date</th>
						<th>End Date</th>
						<th>Assigned At</th>
						<th>User</th>
						<th class="right">Action</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as item (item.key)}
						<tr class:active-row={selectedHistoryId === item.id}>
							<td>#{item.id}</td>
							<td>#{item.voyagePlanId}</td>
							<td>{item.startDateLabel}</td>
							<td>{item.endDateLabel}</td>
							<td>{item.assignedAtLabel}</td>
							<td>{item.userLabel}</td>
							<td class="right">
								<button
									type="button"
									class="table-action-btn"
									onclick={() => onView?.(item.id)}
									disabled={detailLoading}
								>
									View
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="pagination-bar">
			<button
				type="button"
				disabled={!pagination.hasPrevious || historyLoading}
				onclick={() => onPrev?.()}
			>
				Previous
			</button>

			<span>Page {pagination.page || 1} of {pagination.totalPages || 1}</span>

			<button
				type="button"
				disabled={!pagination.hasNext || historyLoading}
				onclick={() => onNext?.()}
			>
				Next
			</button>
		</div>
	{:else}
		<div class="empty-box">
			{search.trim()
				? `No history matches "${search.trim()}".`
				: 'Voyage plan history is not available yet.'}
		</div>
	{/if}
</section>
