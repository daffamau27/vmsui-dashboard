import {
	MAP_SOURCES,
	getMapSourceId,
	setStoredMapSourceId,
	switchMapTileLayer
} from '$lib/utils/mapStyle.js';

export function addLeafletZoomAndScale(leaflet, map, options = {}) {
	if (!leaflet || !map) return null;

	const position = options.position || 'topleft';
	const container = map.getContainer?.();
	container?.classList.add('vms-map-controls');

	const zoomControl = leaflet.control.zoom({
		position,
		zoomInTitle: options.zoomInTitle || 'Zoom in',
		zoomOutTitle: options.zoomOutTitle || 'Zoom out'
	});

	const scaleControl = createDualScaleControl(leaflet, {
		position,
		maxWidth: options.maxWidth || 132
	});
	const mapSourceControl =
		options.mapSourceControl === false
			? null
			: createMapSourceControl(leaflet, {
					position,
					onChange: (sourceId) => {
						const pending = switchMapTileLayer(leaflet, map, sourceId);
						setStoredMapSourceId(sourceId);
						return pending;
					}
				});

	zoomControl.addTo(map);
	scaleControl.addTo(map);
	mapSourceControl?.addTo(map);

	return { zoomControl, scaleControl, mapSourceControl };
}

function createMapSourceControl(leaflet, options = {}) {
	return new (leaflet.Control.extend({
		options: {
			position: options.position || 'topleft'
		},

		onAdd(map) {
			const container = leaflet.DomUtil.create('div', 'leaflet-control vms-map-source-control');
			const label = leaflet.DomUtil.create('span', 'vms-map-source-control__label', container);
			label.textContent = 'Map';

			const sources = Object.values(MAP_SOURCES);
			const currentSourceId = getMapSourceId();
			this._changeSequence = 0;
			this._buttons = {};
			container.setAttribute('aria-busy', 'false');

			const trigger = leaflet.DomUtil.create('button', 'vms-map-source-control__trigger', container);
			trigger.type = 'button';
			trigger.setAttribute('aria-label', 'Map source');
			trigger.setAttribute('aria-haspopup', 'menu');
			trigger.setAttribute('aria-expanded', 'false');
			trigger.title = 'Choose map source';
			this._trigger = trigger;
			this._value = leaflet.DomUtil.create('span', 'vms-map-source-control__value', trigger);

			const menu = leaflet.DomUtil.create('div', 'vms-map-source-control__menu', container);
			menu.id = `vms-map-source-menu-${leaflet.Util.stamp(container)}`;
			menu.setAttribute('role', 'menu');
			menu.setAttribute('aria-label', 'Map style');
			menu.hidden = true;
			trigger.setAttribute('aria-controls', menu.id);
			const heading = leaflet.DomUtil.create('div', 'vms-map-source-control__heading', menu);
			heading.textContent = 'Map style';
			heading.setAttribute('aria-hidden', 'true');

			const setOpen = (open, restoreFocus = false) => {
				menu.hidden = !open;
				container.classList.toggle('is-open', open);
				trigger.setAttribute('aria-expanded', String(open));
				if (open) {
					const bounds = container.getBoundingClientRect();
					const mapBounds = map.getContainer().getBoundingClientRect();
					const leftLimit = Math.max(8, mapBounds.left + 8);
					const rightLimit = Math.min(window.innerWidth - 8, mapBounds.right - 8);
					menu.style.width = `${Math.min(196, Math.max(0, rightLimit - leftLimit))}px`;
					const menuBounds = menu.getBoundingClientRect();
					const left = Math.max(leftLimit, Math.min(bounds.left, rightLimit - menuBounds.width));
					menu.style.left = `${left - bounds.left}px`;
					menu.classList.toggle(
						'opens-up',
						bounds.bottom + menuBounds.height + 8 > Math.min(window.innerHeight, mapBounds.bottom) &&
							bounds.top - menuBounds.height - 8 >= Math.max(0, mapBounds.top)
					);
				}
				if (restoreFocus) trigger.focus({ preventScroll: true });
			};
			const focusOption = (index) => {
				const source = sources[(index + sources.length) % sources.length];
				this._buttons[source?.id]?.focus({ preventScroll: true });
			};

			// Vector sources (Seamap) resolve asynchronously: keep the control
			// visibly busy until the new base layer is actually on the map.
			const applySource = (sourceId) => {
				const sequence = ++this._changeSequence;
				this._setActive(sourceId);
				container.classList.remove('is-loading');
				container.setAttribute('aria-busy', 'false');

				const result = options.onChange?.(sourceId);
				if (!result || typeof result.then !== 'function') return;

				const done = () => {
					if (sequence !== this._changeSequence || this._trigger !== trigger) return;
					container.classList.remove('is-loading');
					container.setAttribute('aria-busy', 'false');
				};
				container.classList.add('is-loading');
				container.setAttribute('aria-busy', 'true');
				result.then(done, done);
			};

			sources.forEach((source, index) => {
				const button = leaflet.DomUtil.create('button', 'vms-map-source-control__option', menu);
				button.type = 'button';
				button.tabIndex = -1;
				button.setAttribute('role', 'menuitemradio');
				const dot = leaflet.DomUtil.create('span', 'vms-map-source-control__dot', button);
				dot.dataset.source = source.id;
				dot.setAttribute('aria-hidden', 'true');
				const name = leaflet.DomUtil.create('span', 'vms-map-source-control__name', button);
				name.textContent = source.label;
				const check = leaflet.DomUtil.create('span', 'vms-map-source-control__check', button);
				check.setAttribute('aria-hidden', 'true');
				this._buttons[source.id] = button;
				leaflet.DomEvent.on(button, 'click', () => {
					setOpen(false, true);
					if (this._sourceId !== source.id) applySource(source.id);
				});
				leaflet.DomEvent.on(button, 'keydown', (event) => {
					leaflet.DomEvent.stopPropagation(event);
					if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
						event.preventDefault();
						focusOption(index + (event.key === 'ArrowDown' ? 1 : -1));
					} else if (event.key === 'Home' || event.key === 'End') {
						event.preventDefault();
						focusOption(event.key === 'Home' ? 0 : sources.length - 1);
					} else if (event.key === 'Escape' || event.key === 'Tab') {
						if (event.key === 'Escape') event.preventDefault();
						setOpen(false, true);
					}
				});
			});
			this._setActive(currentSourceId);

			leaflet.DomEvent.on(trigger, 'click', () => {
				const open = menu.hidden;
				setOpen(open);
				if (open) focusOption(sources.findIndex((source) => source.id === this._sourceId));
			});
			leaflet.DomEvent.on(trigger, 'keydown', (event) => {
				leaflet.DomEvent.stopPropagation(event);
				if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
					event.preventDefault();
					setOpen(true);
					focusOption(event.key === 'ArrowUp' ? sources.length - 1 : 0);
				} else if (event.key === 'Escape') {
					setOpen(false);
				}
			});
			const closeOutside = (event) => {
				if (!container.contains(event.target)) setOpen(false);
			};
			const closeOnResize = () => setOpen(false);
			document.addEventListener('pointerdown', closeOutside, true);
			document.addEventListener('focusin', closeOutside);
			window.addEventListener('resize', closeOnResize);
			this._cleanup = () => {
				document.removeEventListener('pointerdown', closeOutside, true);
				document.removeEventListener('focusin', closeOutside);
				window.removeEventListener('resize', closeOnResize);
				[trigger, container, ...Object.values(this._buttons)].forEach((element) => {
					leaflet.DomEvent.off(element);
				});
			};

			leaflet.DomEvent.disableClickPropagation(container);
			leaflet.DomEvent.disableScrollPropagation(container);

			return container;
		},

		onRemove() {
			this._changeSequence += 1;
			this._cleanup?.();
			this._cleanup = null;
			this._trigger = null;
			this._value = null;
			this._buttons = {};
		},

		_setActive(sourceId) {
			this._sourceId = sourceId;
			if (this._value) this._value.textContent = MAP_SOURCES[sourceId]?.label || sourceId;
			Object.entries(this._buttons || {}).forEach(([id, button]) => {
				button.setAttribute('aria-checked', String(id === sourceId));
			});
		}
	}))(options);
}

function createDualScaleControl(leaflet, options = {}) {
	return new (leaflet.Control.extend({
		options: {
			position: options.position || 'topleft'
		},

		onAdd(map) {
			this._map = map;
			this._maxWidth = options.maxWidth || 132;

			const container = leaflet.DomUtil.create(
				'div',
				'leaflet-control vms-scale-control vms-dual-scale-control'
			);
			const scale = createSharedScale(leaflet, container);

			this._container = container;
			this._scale = scale;

			leaflet.DomEvent.disableClickPropagation(container);
			leaflet.DomEvent.disableScrollPropagation(container);

			map.on('load move zoom moveend zoomend resize', this._update, this);
			this._update();

			return container;
		},

		onRemove(map) {
			map.off('load move zoom moveend zoomend resize', this._update, this);
		},

		_update() {
			if (!this._map || !this._scale) return;
			if (!this._map._loaded) {
				setSharedScale(this._scale, {
					metricLabel: '- km',
					nauticalLabel: '- NM',
					totalWidth: Math.round(this._maxWidth * 0.72),
					metricStart: 0,
					metricLabelLeft: Math.round(this._maxWidth * 0.36),
					nauticalStart: Math.round(this._maxWidth * 0.1),
					nauticalLabelLeft: Math.round(this._maxWidth * 0.41)
				});
				return;
			}

			const size = this._map.getSize?.();
			if (!size?.x || !size?.y) return;

			const y = size.y / 2;
			const maxWidth = getResponsiveMaxWidth(this._maxWidth, size.x);
			const maxMeters =
				this._map.distance(
					this._map.containerPointToLatLng([0, y]),
					this._map.containerPointToLatLng([maxWidth, y])
				) || 0;

			setSharedScale(this._scale, getSharedScale(maxMeters, maxWidth));
		}
	}))(options);
}

function createSharedScale(leaflet, container) {
	const ruler = leaflet.DomUtil.create('div', 'vms-scale-control__ruler', container);
	const metricLabel = leaflet.DomUtil.create(
		'span',
		'vms-scale-control__label vms-scale-control__label--metric',
		ruler
	);
	const bar = leaflet.DomUtil.create('span', 'vms-scale-control__bar', ruler);
	const metricTick = leaflet.DomUtil.create(
		'span',
		'vms-scale-control__tick vms-scale-control__tick--metric',
		bar
	);
	const nauticalTick = leaflet.DomUtil.create(
		'span',
		'vms-scale-control__tick vms-scale-control__tick--nautical',
		bar
	);
	const nauticalLabel = leaflet.DomUtil.create(
		'span',
		'vms-scale-control__label vms-scale-control__label--nautical',
		ruler
	);

	return { ruler, bar, metricLabel, metricTick, nauticalLabel, nauticalTick };
}

function setSharedScale(scaleElement, scale) {
	if (
		!scaleElement?.ruler ||
		!scaleElement?.bar ||
		!scaleElement?.metricLabel ||
		!scaleElement?.metricTick ||
		!scaleElement?.nauticalLabel ||
		!scaleElement?.nauticalTick
	) {
		return;
	}

	scaleElement.ruler.style.width = `${scale.totalWidth}px`;
	scaleElement.metricLabel.textContent = scale.metricLabel;
	scaleElement.nauticalLabel.textContent = scale.nauticalLabel;
	scaleElement.metricLabel.style.left = `${scale.metricLabelLeft}px`;
	scaleElement.nauticalLabel.style.left = `${scale.nauticalLabelLeft}px`;
	scaleElement.metricTick.style.left = `${scale.metricStart}px`;
	scaleElement.nauticalTick.style.left = `${scale.nauticalStart}px`;
	scaleElement.bar.setAttribute('aria-label', `${scale.metricLabel} / ${scale.nauticalLabel}`);
}

function getResponsiveMaxWidth(maxWidth, mapWidth) {
	if (!Number.isFinite(mapWidth) || mapWidth <= 0) return maxWidth;
	return Math.max(76, Math.min(maxWidth, Math.round(mapWidth * 0.28)));
}

function getSharedScale(maxMeters, maxWidth) {
	if (!Number.isFinite(maxMeters) || maxMeters <= 0) {
		return {
			metricLabel: '- km',
			nauticalLabel: '- NM',
			totalWidth: Math.round(maxWidth * 0.72),
			metricStart: 0,
			metricLabelLeft: Math.round(maxWidth * 0.36),
			nauticalStart: Math.round(maxWidth * 0.1),
			nauticalLabelLeft: Math.round(maxWidth * 0.41)
		};
	}

	const maxKm = maxMeters / 1000;
	const km = getRoundNumber(maxKm);
	const metricWidth = getScaleWidth(km / maxKm, maxWidth);

	const maxNauticalMiles = maxMeters / 1852;
	const nauticalMiles = getRoundNumber(maxNauticalMiles);
	const nauticalWidth = getScaleWidth(nauticalMiles / maxNauticalMiles, maxWidth);
	const totalWidth = Math.max(metricWidth, nauticalWidth);
	const metricStart = Math.max(0, totalWidth - metricWidth);
	const nauticalStart = Math.max(0, totalWidth - nauticalWidth);

	return {
		metricLabel: `${formatScaleNumber(km)} km`,
		nauticalLabel: `${formatScaleNumber(nauticalMiles)} NM`,
		totalWidth,
		metricStart,
		metricLabelLeft: metricStart + metricWidth / 2,
		nauticalStart,
		nauticalLabelLeft: nauticalStart + nauticalWidth / 2
	};
}

function getScaleWidth(ratio, maxWidth) {
	const width = Math.round(Math.max(0.25, Math.min(1, ratio)) * maxWidth);
	return Math.max(36, Math.min(maxWidth, width));
}

function getRoundNumber(value) {
	if (!Number.isFinite(value) || value <= 0) return 0;

	const pow10 = 10 ** Math.floor(Math.log10(value));
	const digit = value / pow10;
	const roundedDigit = digit >= 5 ? 5 : digit >= 3 ? 3 : digit >= 2 ? 2 : 1;
	return roundedDigit * pow10;
}

function formatScaleNumber(value) {
	if (!Number.isFinite(value)) return '-';
	if (value >= 100 || Number.isInteger(value)) return String(Math.round(value));
	if (value >= 10) return value.toFixed(1).replace(/\.0$/, '');
	return value.toFixed(2).replace(/\.?0+$/, '');
}
