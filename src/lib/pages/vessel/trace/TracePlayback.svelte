<script>
	import { Play, Pause, StepBack, StepForward, Rewind } from 'lucide-svelte';
	import { formatTraceDateTime } from '$lib/utils/traceDateTime.js';
	import {
		getTimelinePointerRatio,
		getTimelineTimestampAtRatio
	} from '$lib/utils/traceTimeline.js';

	let {
		active = true,
		isPlaying = false,
		direction = 1,
		speedOptions = [],
		speed = 1,
		activeIndex = 0,
		eventCount = 0,
		bufferSegments = [],
		marks = [],
		activeMarkKey = '',
		cameraOptions = [],
		selectedCameraKeys = [],
		recordTypeOptions = [],
		selectedRecordTypes = [],
		progress = 0,
		timelineStart = NaN,
		timelineEnd = NaN,
		timezone = '',
		timeLabel = '-',
		sourceLabel = 'Trace timeline',
		marksError = '',
		showCameraFilter = true,
		showCameraMarks = true,
		onStep,
		onToggle,
		onSpeed,
		onTimelinePointerDown,
		onTimelinePointerMove,
		onTimelinePointerUp,
		onTimelineClick,
		onToggleMark,
		onOpenRecording,
		onToggleAllCameras,
		onToggleCamera,
		onToggleAllRecordTypes,
		onToggleRecordType
	} = $props();

	const tooltipId = $props.id();
	/** @type {{ratio: number, width: number} | null} */
	let hover = $state(null);
	let tooltipWidth = $state(240);
	let hoverTimestamp = $derived(
		hover && active && eventCount
			? getTimelineTimestampAtRatio(hover.ratio, timelineStart, timelineEnd)
			: null
	);
	let hoverTimeLabel = $derived(
		hoverTimestamp === null ? '' : formatTraceDateTime(hoverTimestamp, timezone)
	);
	let tooltipLeft = $derived(
		hover
			? Math.max(
					0,
					Math.min(hover.width - tooltipWidth, hover.ratio * hover.width - tooltipWidth / 2)
				)
			: 0
	);
	let tooltipArrowLeft = $derived(
		hover ? Math.max(8, Math.min(tooltipWidth - 8, hover.ratio * hover.width - tooltipLeft)) : 8
	);

	function clearTimelineHover() {
		hover = null;
	}

	/** @param {MouseEvent} event */
	function previewTimelineTime(event) {
		if (!active || !eventCount || !(event.currentTarget instanceof HTMLElement)) return;
		const rect = event.currentTarget.getBoundingClientRect();
		const ratio = getTimelinePointerRatio(event.clientX, rect);
		if (
			ratio === null ||
			event.clientY < rect.top ||
			event.clientY > rect.bottom ||
			event.clientX < rect.left ||
			event.clientX > rect.right
		) {
			clearTimelineHover();
			return;
		}
		hover = { ratio, width: rect.width };
	}

	/** @param {FocusEvent} event */
	function previewFocusedTime(event) {
		if (!hover && active && eventCount && event.currentTarget instanceof HTMLElement) {
			hover = {
				ratio: Math.min(1, Math.max(0, progress / 100)),
				width: event.currentTarget.getBoundingClientRect().width
			};
		}
	}

	$effect(() => {
		if (!active || !eventCount) clearTimelineHover();
	});
</script>

<svelte:window onblur={clearTimelineHover} onresize={clearTimelineHover} />

<div class="playback-card" class:has-camera-filter={cameraOptions.length > 0 && showCameraFilter}>
	<div class="playback-controls">
		<button
			type="button"
			class="step-btn"
			onclick={() => onStep?.(-1)}
			disabled={!eventCount || activeIndex <= 0}
			aria-label="Previous point"
		>
			<StepBack size={14} strokeWidth={2.4} />
		</button>

		<div class="playback-main">
			<button
				type="button"
				class="play-button"
				onclick={(event) => {
					event.preventDefault();
					event.stopPropagation();
					onToggle?.(-1);
				}}
				disabled={!eventCount}
			>
				{#if isPlaying && direction === -1}
					<Pause size={12} strokeWidth={2.4} />
					<span>Pause</span>
				{:else}
					<Rewind size={12} strokeWidth={2.4} />
					<span>Reverse</span>
				{/if}
			</button>

			<button
				type="button"
				class="play-button"
				onclick={(event) => {
					event.preventDefault();
					event.stopPropagation();
					onToggle?.(1);
				}}
				disabled={!eventCount}
			>
				{#if isPlaying && direction === 1}
					<Pause size={12} strokeWidth={2.4} />
					<span>Pause</span>
				{:else}
					<Play size={12} strokeWidth={2.4} />
					<span>Play</span>
				{/if}
			</button>
		</div>

		<div
			class="speed-controls"
			style={`--speed-index: ${speedOptions.indexOf(speed)}`}
			aria-label="Playback speed"
		>
			{#each speedOptions as option (option)}
				<button
					type="button"
					class="speed-btn"
					class:active-speed={speed === option}
					onclick={() => onSpeed?.(option)}
					disabled={!eventCount}
					aria-pressed={speed === option}
				>
					x{option}
				</button>
			{/each}
		</div>

		<button
			type="button"
			class="step-btn"
			onclick={() => onStep?.(1)}
			disabled={!eventCount || activeIndex >= eventCount - 1}
			aria-label="Next point"
		>
			<StepForward size={14} strokeWidth={2.4} />
		</button>
	</div>

	<div class="timeline-shell">
		<div
			class="timeline"
			role="slider"
			tabindex="0"
			aria-label="Trace playback timeline"
			aria-valuemin="0"
			aria-valuemax={Math.max(eventCount - 1, 0)}
			aria-valuenow={activeIndex}
			aria-valuetext={timeLabel}
			aria-describedby={hoverTimeLabel ? tooltipId : undefined}
			onpointerenter={previewTimelineTime}
			onpointerleave={clearTimelineHover}
			onfocus={previewFocusedTime}
			onblur={clearTimelineHover}
			onkeydown={(event) => {
				if (event.key === 'Escape') clearTimelineHover();
			}}
			onpointerdown={(event) => {
				previewTimelineTime(event);
				onTimelinePointerDown?.(event);
			}}
			onpointermove={(event) => {
				previewTimelineTime(event);
				onTimelinePointerMove?.(event);
			}}
			onpointerup={(event) => {
				if (event.pointerType !== 'touch') previewTimelineTime(event);
				onTimelinePointerUp?.(event);
				if (event.pointerType === 'touch') clearTimelineHover();
			}}
			onpointercancel={(event) => {
				clearTimelineHover();
				onTimelinePointerUp?.(event);
			}}
			onclick={(event) => {
				if (hover) previewTimelineTime(event);
				onTimelineClick?.(event);
			}}
		>
			<div class="timeline-track"></div>
			{#each bufferSegments as segment (segment.key)}
				<div
					class="timeline-buffer-segment"
					style={`left: ${segment.left}%; width: ${segment.width}%;`}
					title={`CCTV page ${segment.startPage}-${segment.endPage} loaded`}
				></div>
			{/each}
			<div class="timeline-progress" style={`width: ${progress}%`}></div>
			<div class="timeline-dot" style={`left: ${progress}%`}></div>
			{#if hoverTimeLabel && hover}
				<div
					class="timeline-hover-guide"
					style:left={`${hover.ratio * 100}%`}
					aria-hidden="true"
				></div>
			{/if}
		</div>

		{#if hoverTimeLabel}
			<div
				id={tooltipId}
				class="timeline-hover-tooltip"
				role="tooltip"
				bind:clientWidth={tooltipWidth}
				style:left={`${tooltipLeft}px`}
				style:--tooltip-arrow-left={`${tooltipArrowLeft}px`}
			>
				{hoverTimeLabel}
			</div>
		{/if}

		{#if showCameraMarks}
			<div class="timeline-mark-layer" aria-label="CCTV recording marks">
				{#each marks as mark (mark.key)}
					<div
						class="timeline-mark"
						class:open={activeMarkKey === mark.key}
						class:align-left={mark.left < 12}
						class:align-right={mark.left > 88}
						style={`left: ${mark.left}%; ${mark.pinStyle}`}
					>
						<button
							type="button"
							class="timeline-mark-trigger"
							class:active={activeMarkKey === mark.key}
							aria-label={`Show ${mark.recordings.length} recording${mark.recordings.length === 1 ? '' : 's'} grouped around ${mark.startedAtText}`}
							aria-expanded={activeMarkKey === mark.key}
							onpointerdown={(event) => event.stopPropagation()}
							onclick={(event) => onToggleMark?.(mark, event)}
						>
							<span class="timeline-mark-pin" aria-hidden="true"></span>
						</button>

						{#if activeMarkKey === mark.key}
							<div
								class="timeline-mark-popup"
								class:single-camera={mark.recordings.length === 1}
								class:two-cameras={mark.recordings.length === 2}
								class:four-cameras={mark.recordings.length === 4}
								class:many-recordings={mark.recordings.length > 4}
								role="group"
								aria-label={`Camera recording group around ${mark.startedAtText}`}
							>
								<div class="timeline-mark-popup-header">
									<strong
										>{mark.recordings.length} recording{mark.recordings.length === 1
											? ''
											: 's'}</strong
									>
									<small
										>{mark.cameraCount} camera{mark.cameraCount === 1 ? '' : 's'} - {mark.startedAtText}</small
									>
								</div>

								<div class="timeline-mark-camera-grid">
									{#each mark.recordings as recording (recording.key)}
										<button
											type="button"
											class="timeline-mark-camera"
											style={recording.style}
											onclick={(event) => onOpenRecording?.(recording, event)}
											aria-label={`Play recording from ${recording.cameraName}`}
										>
											<span class="timeline-mark-thumbnail">
												{#if recording.thumbnailUrl}
													<img
														src={recording.thumbnailUrl}
														alt={`Recording thumbnail from ${recording.cameraName}`}
														loading="lazy"
														draggable="false"
													/>
												{:else}
													<span class="timeline-mark-no-image">No thumbnail</span>
												{/if}
											</span>
											<span class="timeline-mark-copy">
												<strong>{recording.cameraName}</strong>
												{#if recording.typeLabel}<small>{recording.typeLabel}</small>{/if}
												<small>{recording.startedAtText}</small>
											</span>
										</button>
									{/each}
								</div>
							</div>
							<span class="timeline-mark-popup-pointer" aria-hidden="true"></span>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>

	{#if cameraOptions.length && showCameraFilter}
		<details class="timeline-camera-filter timeline-record-filters">
			<summary aria-label="Filter timeline markers by camera and record type">
				<span class="timeline-camera-filter-title">Filter</span>
				<strong>
					{selectedCameraKeys.length === cameraOptions.length &&
					selectedRecordTypes.length === recordTypeOptions.length
						? 'All'
						: 'Filtered'}
				</strong>
				<span class="timeline-camera-filter-chevron" aria-hidden="true">⌄</span>
			</summary>
			<div class="timeline-camera-filter-options">
				<fieldset class="timeline-filter-section" aria-label="Cameras">
					<legend>
						<span>Camera</span>
						<small>{selectedCameraKeys.length}/{cameraOptions.length}</small>
					</legend>
					<label class="timeline-camera-option all-cameras">
						<input
							type="checkbox"
							checked={selectedCameraKeys.length === cameraOptions.length}
							onchange={(event) => onToggleAllCameras?.(event.currentTarget.checked)}
						/>
						<span class="timeline-camera-checkbox" aria-hidden="true"></span>
						<span class="timeline-camera-name">All cameras</span>
					</label>

					{#each cameraOptions as camera (camera.key)}
						<label class="timeline-camera-option" style={camera.optionStyle} title={camera.name}>
							<input
								type="checkbox"
								checked={selectedCameraKeys.includes(camera.key)}
								onchange={(event) => onToggleCamera?.(camera.key, event.currentTarget.checked)}
							/>
							<span class="timeline-camera-checkbox" aria-hidden="true"></span>
							<span class="timeline-camera-name">{camera.name}</span>
						</label>
					{/each}
				</fieldset>
				{#if recordTypeOptions.length}
					<fieldset class="timeline-filter-section" aria-label="Record types">
						<legend>
							<span>Record Type</span>
							<small>{selectedRecordTypes.length}/{recordTypeOptions.length}</small>
						</legend>
						<label class="timeline-camera-option all-cameras">
							<input
								type="checkbox"
								checked={selectedRecordTypes.length === recordTypeOptions.length}
								onchange={(event) => onToggleAllRecordTypes?.(event.currentTarget.checked)}
							/>
							<span class="timeline-camera-checkbox" aria-hidden="true"></span>
							<span class="timeline-camera-name">All record types</span>
						</label>
						{#each recordTypeOptions as recordType (recordType.key)}
							<label class="timeline-camera-option" title={recordType.name}>
								<input
									type="checkbox"
									checked={selectedRecordTypes.includes(recordType.key)}
									onchange={(event) =>
										onToggleRecordType?.(recordType.key, event.currentTarget.checked)}
								/>
								<span class="timeline-camera-checkbox" aria-hidden="true"></span>
								<span class="timeline-camera-name">{recordType.name}</span>
							</label>
						{/each}
					</fieldset>
				{/if}
			</div>
		</details>
	{/if}

	<div class="timeline-time">
		<span
			>{activeIndex + 1}/{eventCount || 0} • {sourceLabel}{showCameraMarks && marks.length
				? ` • ${marks.length} marks`
				: showCameraMarks && marksError
					? ' • marks unavailable'
					: ''}</span
		>
		<strong>{timeLabel}</strong>
	</div>
</div>
