import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FleetViewMapLegend from './FleetViewMapLegend.svelte';

async function renderLegend(props = {}) {
	return await render(FleetViewMapLegend, {
		open: true,
		aisVesselCount: 2,
		...props
	});
}

function readToggle(container) {
	const toggle = container.querySelector('.ais-toggle-btn');

	return {
		exists: Boolean(toggle),
		label: toggle?.textContent?.trim() ?? '',
		pressed: toggle?.getAttribute('aria-pressed') ?? null
	};
}

describe('FleetViewMapLegend AIS non-VMS toggle', () => {
	it('shows the toggle when the AIS endpoint returns vessels', async () => {
		const { container } = await renderLegend({ aisVesselCount: 3 });

		const state = readToggle(container);

		expect(state.exists).toBe(true);
		expect(state.label).toContain('AIS: On');
		expect(state.pressed).toBe('true');
	});

	it('removes the toggle when the AIS endpoint returns no vessels', async () => {
		const { container } = await renderLegend({ aisVesselCount: 0 });

		expect(readToggle(container).exists).toBe(false);
		expect(container.querySelector('.legend-item.ais-hidden')).toBeNull();
	});

	it('switches to Off and dims the legend row when clicked', async () => {
		const { container } = await renderLegend();

		container.querySelector('.ais-toggle-btn')?.click();

		await expect.poll(() => readToggle(container).label).toContain('AIS: Off');
		expect(readToggle(container).pressed).toBe('false');
		expect(container.querySelector('.legend-item.ais-hidden')).not.toBeNull();
	});

	it('turns back On when clicked again', async () => {
		const { container } = await renderLegend();
		const toggle = () => container.querySelector('.ais-toggle-btn');

		toggle()?.click();
		await expect.poll(() => readToggle(container).label).toContain('AIS: Off');

		toggle()?.click();
		await expect.poll(() => readToggle(container).label).toContain('AIS: On');
		expect(container.querySelector('.legend-item.ais-hidden')).toBeNull();
	});
});
