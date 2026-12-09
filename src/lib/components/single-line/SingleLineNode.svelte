<script>
	import { Handle, Position } from '@xyflow/svelte';

	let { data = {} } = $props();

	let status = $derived(
		data?.online === true ? 'online' : data?.online === false ? 'offline' : 'unknown'
	);
	let statusLabel = $derived(
		status === 'online' ? 'Online' : status === 'offline' ? 'Offline' : 'N/A'
	);
	let hasPanelStatus = $derived(typeof data?.panelOpened === 'boolean');
	let panelStatusLabel = $derived(data?.panelOpened ? 'Panel Open' : 'Panel Closed');
	let width = $derived(data?.width || 130);
	let height = $derived(data?.height || 64);
	let customHandles = $derived(Array.isArray(data?.handles) ? data.handles : []);

	function getHandlePosition(side) {
		if (side === 'top') return Position.Top;
		if (side === 'bottom') return Position.Bottom;
		if (side === 'left') return Position.Left;
		return Position.Right;
	}

	function getHandleStyle(handle) {
		const offset = Number.isFinite(Number(handle?.offset)) ? Number(handle.offset) : 50;
		const side = handle?.side || 'right';

		if (side === 'top' || side === 'bottom') {
			return `left: ${offset}%;`;
		}

		return `top: ${offset}%;`;
	}

	function getPortDotStyle(handle) {
		const offset = Number.isFinite(Number(handle?.offset)) ? Number(handle.offset) : 50;
		const side = handle?.side || 'right';

		if (side === 'left') return `left: 0; top: ${offset}%; transform: translate(-50%, -50%);`;
		if (side === 'right') return `right: 0; top: ${offset}%; transform: translate(50%, -50%);`;
		if (side === 'top') return `top: 0; left: ${offset}%; transform: translate(-50%, -50%);`;
		return `bottom: 0; left: ${offset}%; transform: translate(-50%, 50%);`;
	}
</script>

<div
	class="sld-node {data?.variant || 'device'} {status} {data?.icon ? 'has-icon' : ''}"
	style="--sld-node-width: {width}px; --sld-node-height: {height}px;"
>
	<Handle id="top-target" type="target" position={Position.Top} class="sld-handle" />
	<Handle id="left-target" type="target" position={Position.Left} class="sld-handle" />
	<Handle id="right-source" type="source" position={Position.Right} class="sld-handle" />
	<Handle id="bottom-source" type="source" position={Position.Bottom} class="sld-handle" />
	<Handle id="bottom-target" type="target" position={Position.Bottom} class="sld-handle" />

	{#each customHandles as handle (handle.id)}
		<Handle
			id={handle.id}
			type={handle.type === 'target' ? 'target' : 'source'}
			position={getHandlePosition(handle.side)}
			class="sld-port-handle {handle.type === 'target' ? 'target' : 'source'} {handle.side ||
				'right'}"
			style={getHandleStyle(handle)}
		/>
		<span
			class="sld-port-dot {handle.type === 'target' ? 'target' : 'source'} {handle.side || 'right'}"
			style={getPortDotStyle(handle)}
			aria-hidden="true"
		></span>
	{/each}

	{#if data?.showStatus !== false}
		<span class="status-dot {status}" title={statusLabel} aria-label={statusLabel}></span>
	{/if}

	{#if hasPanelStatus}
		<span
			class="panel-status-indicator {data.panelOpened ? 'open' : 'closed'}"
			title={panelStatusLabel}
			aria-label={panelStatusLabel}
		>
			<i></i>
			{data.panelOpened ? 'Open' : 'Closed'}
		</span>
	{/if}

	<div class="node-copy node-title">
		<strong>{data?.label || 'Component'}</strong>
	</div>

	{#if data?.logo}
		<img class="node-logo" src={data.logo} alt="" aria-hidden="true" />
	{/if}

	{#if data?.icon}
		<span class="node-icon-shell" aria-hidden="true">
			<img class="node-icon" src={data.icon} alt="" />
		</span>
	{/if}

	{#if data?.subtitle || data?.meta}
		<div class="node-copy node-meta">
			{#if data?.subtitle}
				<span>{data.subtitle}</span>
			{/if}
			{#if data?.meta}
				<small>{data.meta}</small>
			{/if}
		</div>
	{/if}
</div>

<style>
	.sld-node {
		position: relative;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		width: var(--sld-node-width);
		height: var(--sld-node-height);
		gap: 7px;
		padding: 12px 13px;
		border: 1.5px solid rgba(186, 230, 253, 0.88);
		background: linear-gradient(180deg, rgba(248, 250, 252, 0.99), rgba(219, 234, 254, 0.97));
		color: #0f172a;
		text-align: center;
		box-shadow:
			0 16px 32px rgba(0, 0, 0, 0.26),
			inset 0 0 0 1px rgba(255, 255, 255, 0.64);
	}

	.sld-node.panel {
		border-radius: 0 !important;
		min-height: 190px;
	}

	.sld-node.ip-panel {
		--sld-title-color: #f8fbff;
		--sld-subtitle-color: #d9e8ff;
		--sld-meta-color: #d9e8ff;
		place-items: start stretch;
		align-content: start;
		justify-items: stretch;
		padding: 46px 20px 18px;
		border: 2px dashed rgba(125, 211, 252, 0.9);
		background:
			linear-gradient(180deg, rgba(30, 58, 88, 0.62), rgba(20, 44, 74, 0.46)),
			radial-gradient(circle at 35% 18%, rgba(56, 189, 248, 0.22), transparent 38%),
			rgba(15, 23, 42, 0.72);
		color: #e5edf7;
		box-shadow:
			inset 0 0 0 1px rgba(186, 230, 253, 0.2),
			inset 0 0 34px rgba(56, 189, 248, 0.08),
			0 18px 40px rgba(0, 0, 0, 0.24);
		pointer-events: none;
	}

	.sld-node.ip-panel .node-title {
		justify-items: start;
		align-self: start;
		max-width: calc(100% - 70px);
	}

	.sld-node.ip-panel .node-title strong {
		color: #f8fbff !important;
		font-size: 1.12rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		text-shadow: 0 2px 10px rgba(0, 0, 0, 0.55);
	}

	.sld-node.ip-panel .node-meta {
		justify-items: start;
		margin-top: 2px;
	}

	.sld-node.ip-panel .node-meta span,
	.sld-node.ip-panel .node-meta small {
		color: #c7d7ee !important;
		font-size: 0.92rem;
		font-weight: 700;
		text-align: left;
	}

	.sld-node.device {
		border-radius: 0;
	}

	.sld-node.sensor {
		border-radius: 0;
	}

	.sld-node.online {
		border-color: rgba(34, 197, 94, 0.72);
	}

	.sld-node.offline {
		border-color: rgba(203, 213, 225, 0.88);
		background: linear-gradient(180deg, rgba(226, 232, 240, 0.92), rgba(148, 163, 184, 0.88));
		color: #475569;
		filter: grayscale(0.82) saturate(0.45);
		opacity: 0.74;
	}

	.sld-node.unknown {
		border-color: rgba(203, 213, 225, 0.88);
		background: linear-gradient(180deg, rgba(226, 232, 240, 0.9), rgba(148, 163, 184, 0.84));
		color: #475569;
		filter: grayscale(0.82) saturate(0.45);
		opacity: 0.72;
	}

	.sld-node.ip-panel.online,
	.sld-node.ip-panel.offline,
	.sld-node.ip-panel.unknown {
		--sld-title-color: #f8fbff;
		--sld-subtitle-color: #d9e8ff;
		--sld-meta-color: #d9e8ff;
		border-color: rgba(125, 211, 252, 0.9);
		background:
			linear-gradient(180deg, rgba(30, 58, 88, 0.62), rgba(20, 44, 74, 0.46)),
			radial-gradient(circle at 35% 18%, rgba(56, 189, 248, 0.22), transparent 38%),
			rgba(15, 23, 42, 0.72);
		color: #e5edf7;
		filter: none;
		opacity: 1;
	}

	.sld-node.ip-panel.online {
		border-color: rgba(125, 211, 252, 0.96);
		box-shadow:
			inset 0 0 0 1px rgba(186, 230, 253, 0.24),
			inset 0 0 34px rgba(56, 189, 248, 0.1),
			0 18px 40px rgba(0, 0, 0, 0.24);
	}

	.sld-node.ip-panel.offline,
	.sld-node.ip-panel.unknown {
		border-color: rgba(148, 163, 184, 0.88);
	}

	.sld-node.has-icon {
		justify-items: center;
		align-items: center;
		gap: 7px;
	}

	.sld-node.has-icon.offline,
	.sld-node.has-icon.unknown {
		border-color: rgba(203, 213, 225, 0.8);
		background: linear-gradient(180deg, rgba(226, 232, 240, 0.9), rgba(148, 163, 184, 0.84));
		color: #334155;
	}

	.sld-node.offline .node-logo,
	.sld-node.unknown .node-logo,
	.sld-node.offline .node-icon,
	.sld-node.unknown .node-icon {
		filter: grayscale(1) contrast(0.82);
		opacity: 0.72;
	}

	.status-dot {
		position: absolute;
		top: 10px;
		right: 10px;
		width: 10px;
		height: 10px;
		border-radius: 999px;
		background: #64748b;
		box-shadow:
			0 0 0 3px rgba(148, 163, 184, 0.16),
			0 6px 12px rgba(0, 0, 0, 0.22);
		z-index: 4;
	}

	.status-dot.online {
		background: #22c55e;
		box-shadow:
			0 0 0 3px rgba(34, 197, 94, 0.18),
			0 0 16px rgba(34, 197, 94, 0.42),
			0 6px 12px rgba(0, 0, 0, 0.22);
	}

	.status-dot.offline,
	.status-dot.unknown {
		background: #64748b;
		box-shadow:
			0 0 0 3px rgba(148, 163, 184, 0.16),
			0 6px 12px rgba(0, 0, 0, 0.22);
	}

	.panel-status-indicator {
		position: absolute;
		top: 8px;
		left: 8px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		max-width: calc(100% - 42px);
		height: 20px;
		padding: 0 7px;
		border: 1px solid rgba(148, 163, 184, 0.44);
		background: rgba(15, 23, 42, 0.08);
		color: #334155;
		font-size: 9px;
		font-weight: 800;
		line-height: 1;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		z-index: 4;
	}

	.panel-status-indicator i {
		width: 6px;
		height: 6px;
		border-radius: 999px;
		background: #64748b;
		box-shadow: 0 0 0 2px rgba(100, 116, 139, 0.12);
	}

	.panel-status-indicator.open {
		border-color: rgba(245, 158, 11, 0.46);
		background: rgba(245, 158, 11, 0.12);
		color: #92400e;
	}

	.panel-status-indicator.open i {
		background: #f59e0b;
		box-shadow:
			0 0 0 2px rgba(245, 158, 11, 0.16),
			0 0 10px rgba(245, 158, 11, 0.26);
	}

	.panel-status-indicator.closed {
		border-color: rgba(34, 197, 94, 0.42);
		background: rgba(34, 197, 94, 0.1);
		color: #166534;
	}

	.panel-status-indicator.closed i {
		background: #22c55e;
		box-shadow:
			0 0 0 2px rgba(34, 197, 94, 0.16),
			0 0 10px rgba(34, 197, 94, 0.36);
	}

	.sld-node.ip-panel .panel-status-indicator {
		top: 14px;
		left: 16px;
		height: 24px;
		padding: 0 9px;
		background: rgba(15, 23, 42, 0.72);
		color: #f8fbff;
		box-shadow: 0 8px 18px rgba(2, 6, 23, 0.28);
	}

	.sld-node.ip-panel .panel-status-indicator.open {
		border-color: rgba(245, 158, 11, 0.72);
		background: rgba(245, 158, 11, 0.18);
		color: #fbbf24;
	}

	.sld-node.ip-panel .panel-status-indicator.closed {
		border-color: rgba(34, 197, 94, 0.62);
		background: rgba(34, 197, 94, 0.16);
		color: #86efac;
	}

	.node-logo {
		display: block;
		width: min(116px, calc(var(--sld-node-width) - 22px));
		max-height: 62px;
		object-fit: contain;
		margin: 1px 0 3px;
	}

	.node-icon {
		display: block;
		width: 42px;
		height: 42px;
		object-fit: contain;
	}

	.sld-node.sensor .node-icon-shell {
		width: 50px;
		height: 50px;
		border-radius: 15px;
	}

	.sld-node.sensor .node-icon {
		width: 40px;
		height: 40px;
	}

	.node-copy {
		display: grid;
		justify-items: center;
		gap: 3px;
	}

	.node-copy strong {
		color: var(--sld-title-color, #0f172a) !important;
		font-size: 1rem;
		font-weight: 800;
		line-height: 1.05;
		letter-spacing: -0.015em;
		white-space: pre-line;
		text-shadow: none;
	}

	.node-copy span {
		font-size: 1rem;
		font-weight: 650;
		line-height: 1.2;
		color: var(--sld-subtitle-color, #334155) !important;
		white-space: pre-line;
	}

	.sld-node.has-icon .node-copy span {
		color: var(--sld-subtitle-color, #334155) !important;
	}

	.node-copy small {
		font-size: 1rem;
		font-weight: 750;
		color: var(--sld-meta-color, #0b2141) !important;
		white-space: pre-line;
	}

	.sld-node.has-icon .node-copy small {
		color: var(--sld-meta-color, #0b2141) !important;
	}

	.sld-node.ip-panel .node-title strong {
		color: #f8fbff !important;
		text-shadow:
			0 2px 10px rgba(0, 0, 0, 0.72),
			0 0 14px rgba(56, 189, 248, 0.24);
	}

	.sld-node.ip-panel .node-meta span,
	.sld-node.ip-panel .node-meta small {
		color: #d9e8ff !important;
		text-shadow: 0 2px 8px rgba(0, 0, 0, 0.58);
	}

	:global(.sld-handle) {
		width: 1px !important;
		height: 1px !important;
		min-width: 1px !important;
		min-height: 1px !important;
		border: 0 !important;
		background: transparent !important;
		opacity: 0 !important;
		pointer-events: none !important;
	}

	:global(.sld-port-handle) {
		width: 1px !important;
		height: 1px !important;
		min-width: 1px !important;
		min-height: 1px !important;
		border: 0 !important;
		background: transparent !important;
		opacity: 0 !important;
		pointer-events: none !important;
	}

	.sld-port-dot {
		position: absolute;
		width: 9px;
		height: 9px;
		border: 2px solid rgba(15, 23, 42, 0.52);
		border-radius: 999px;
		background: #0f172a;
		pointer-events: none;
		box-shadow:
			0 0 0 2px rgba(226, 232, 240, 0.9),
			0 4px 9px rgba(15, 23, 42, 0.28);
		z-index: 8;
	}

	.sld-port-dot.source {
		background: #065f46 !important;
		border-color: rgba(16, 185, 129, 0.58) !important;
	}

	.sld-port-dot.target {
		background: #1e293b !important;
		border-color: rgba(148, 163, 184, 0.72) !important;
	}

	/*
	 * Phones: node copy shrinks with the fit-view zoom, so lift the type sizes and
	 * restore the title / subtitle / meta hierarchy (all three were 1rem before).
	 */
	@media (max-width: 760px) {
		.node-copy strong {
			font-size: 1.1rem;
		}

		.node-copy span,
		.node-copy small {
			font-size: 0.82rem;
		}

		.panel-status-indicator {
			height: 18px;
			font-size: 8.5px;
		}

		.sld-node.ip-panel .node-title strong {
			font-size: 1.24rem;
		}

		.sld-node.ip-panel .node-meta span,
		.sld-node.ip-panel .node-meta small {
			font-size: 0.8rem;
		}
	}
</style>
