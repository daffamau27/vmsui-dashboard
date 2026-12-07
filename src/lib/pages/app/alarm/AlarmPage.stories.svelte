<script module>
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AlarmPage from './AlarmPage.svelte';
	import AlarmMonitorSection from './AlarmMonitorSection.svelte';
	import AlarmEventsSection from './AlarmEventsSection.svelte';
	import AlarmDeviationOverlay from './AlarmDeviationOverlay.svelte';
	import AlarmRecordingOverlay from './AlarmRecordingOverlay.svelte';

	const monitorRows = [
		{
			vesselId: 101,
			vesselName: 'MV Nusantara Jaya',
			status: 'ACTIVE',
			type: 'DEVICE_OFFLINE',
			lastUpdateTs: 1735689600000,
			isNew: true
		},
		{
			vesselId: 102,
			vesselName: 'MT Samudra Biru',
			status: 'ACTIVE',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 09:42:10',
			isNew: false
		},
		{
			vesselId: 103,
			vesselName: 'MV Bahari Indah',
			status: 'CLEARED',
			type: 'OUTRANGE_RPM',
			lastUpdate: '22 Okt 2026, 08:15:44',
			isNew: false
		},
		{
			vesselId: 104,
			vesselName: 'MV Karimun Express',
			status: 'ACTIVE',
			type: 'CCTV_CAMERA_OFFLINE',
			lastUpdate: '22 Okt 2026, 07:50:12',
			isNew: false
		},
		{
			vesselId: 105,
			vesselName: 'MT Borneo Sejahtera',
			status: 'ACTIVE',
			type: 'CAMERA_SCENE_CHANGE',
			lastUpdate: '22 Okt 2026, 07:31:09',
			isNew: true
		},
		{
			vesselId: 106,
			vesselName: 'MV Laut Kencana',
			status: 'CLEARED',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 06:58:33',
			isNew: false
		},
		{
			vesselId: 107,
			vesselName: 'MT Cendrawasih',
			status: 'ACTIVE',
			type: 'DEVICE_OFFLINE',
			lastUpdate: '22 Okt 2026, 06:40:00',
			isNew: false
		},
		{
			vesselId: 108,
			vesselName: 'MV Guntur Raya',
			status: 'CLEARED',
			type: 'OUTRANGE_RPM',
			lastUpdate: '22 Okt 2026, 06:12:47',
			isNew: false
		},
		{
			vesselId: 109,
			vesselName: 'MV Pelita Nusantara',
			status: 'ACTIVE',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 05:55:20',
			isNew: false
		},
		{
			vesselId: 110,
			vesselName: 'MT Mandala Sakti',
			status: 'CLEARED',
			type: 'DEVICE_OFFLINE',
			lastUpdate: '22 Okt 2026, 05:30:02',
			isNew: false
		},
		{
			vesselId: 111,
			vesselName: 'MV Sinar Timur',
			status: 'ACTIVE',
			type: 'OUTRANGE_RPM',
			lastUpdate: '22 Okt 2026, 05:12:38',
			isNew: false
		},
		{
			vesselId: 112,
			vesselName: 'MT Harapan Baru',
			status: 'CLEARED',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 04:58:11',
			isNew: false
		},
		{
			vesselId: 113,
			vesselName: 'MV Andalas Jaya',
			status: 'ACTIVE',
			type: 'DEVICE_OFFLINE',
			lastUpdate: '22 Okt 2026, 04:40:55',
			isNew: false
		},
		{
			vesselId: 114,
			vesselName: 'MV Bintang Timur',
			status: 'CLEARED',
			type: 'OUTRANGE_RPM',
			lastUpdate: '22 Okt 2026, 04:22:19',
			isNew: false
		},
		{
			vesselId: 115,
			vesselName: 'MT Nusa Perdana',
			status: 'ACTIVE',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 04:05:44',
			isNew: false
		},
		{
			vesselId: 116,
			vesselName: 'MV Samudra Perkasa',
			status: 'CLEARED',
			type: 'DEVICE_OFFLINE',
			lastUpdate: '22 Okt 2026, 03:48:27',
			isNew: false
		},
		{
			vesselId: 117,
			vesselName: 'MV Wawasan Nusantara',
			status: 'ACTIVE',
			type: 'OUTRANGE_RPM',
			lastUpdate: '22 Okt 2026, 03:30:10',
			isNew: false
		},
		{
			vesselId: 118,
			vesselName: 'MV Kartika Candra',
			status: 'CLEARED',
			type: 'SPIKE_RPM',
			lastUpdate: '22 Okt 2026, 03:15:52',
			isNew: false
		},
		{
			vesselId: 119,
			vesselName: 'Pratama 8',
			status: 'ACTIVE',
			type: 'PANEL_OPEN',
			lastUpdate: '22 Okt 2026, 03:02:36',
			isNew: false
		},
		{
			vesselId: 120,
			vesselName: 'Teguh 16',
			status: 'ACTIVE',
			type: 'GPS OFFLINE',
			lastUpdate: '22 Okt 2026, 02:47:09',
			isNew: false
		}
	];

	const eventRows = [
		{
			vesselName: 'MV Nusantara Jaya',
			alarmType: 'DEVICE_OFFLINE',
			status: 'ACTIVE',
			eventTs: 1735689300000,
			startTs: 1735689300000,
			endTs: null
		},
		{
			vesselName: 'MT Samudra Biru',
			alarmType: 'SPIKE_RPM',
			status: 'ACTIVE',
			eventTs: 1735688400000,
			startTs: 1735688400000,
			endTs: null
		},
		{
			vesselName: 'MV Bahari Indah',
			alarmType: 'OUTRANGE_RPM',
			status: 'CLEARED',
			eventTs: 1735682400000,
			startTs: 1735682400000,
			endTs: 1735686000000
		},
		{
			vesselName: 'MV Nusantara Jaya',
			alarmType: 'RPM_BLANK',
			status: 'CLEARED',
			eventTs: 1735678800000,
			startTs: 1735678800000,
			endTs: 1735680600000
		},
		{
			id: '6b07e23e4afaa5206b092eac',
			vesselName: 'MV Nusantara Jaya',
			alarmType: 'CAMERA_SCENE_CHANGE',
			status: 'ACTIVE',
			recordId: '6b07e23e4afaa5206b092eab',
			eventTs: 1735689000000,
			startTs: 1735689000000,
			endTs: null
		},
		{
			vesselName: 'MT Samudra Biru',
			alarmType: 'CCTV_CAMERA_OFFLINE',
			status: 'ACTIVE',
			eventTs: 1735684800000,
			startTs: 1735684800000,
			endTs: null
		}
	];

	const vesselOptions = [
		{ vesselId: 101, vesselName: 'MV Nusantara Jaya' },
		{ vesselId: 102, vesselName: 'MT Samudra Biru' },
		{ vesselId: 103, vesselName: 'MV Bahari Indah' }
	];

	const alarmTypeOptions = [
		{ value: 'DEVICE_OFFLINE', label: 'Device Offline' },
		{ value: 'SPIKE_RPM', label: 'Spike RPM' },
		{ value: 'OUTRANGE_RPM', label: 'Outrange RPM' },
		{ value: 'RPM_BLANK', label: 'RPM Blank' },
		{ value: 'CAMERA_SCENE_CHANGE', label: 'Camera Scene Change' }
	];

	const deviationRows = [
		{
			alarmId: 'dev-1',
			vesselId: 101,
			vesselName: 'MV Nusantara Jaya',
			type: 'JUMPING_DATA',
			start: '22 Okt 2026, 09:12:00',
			duration: '18m 42s',
			deviceId: 'DEV-101-A'
		},
		{
			alarmId: 'dev-2',
			vesselId: 102,
			vesselName: 'MT Samudra Biru',
			type: 'SPIKE_RPM',
			start: '22 Okt 2026, 08:55:10',
			duration: '6m 05s',
			deviceId: 'DEV-102-B'
		}
	];

	const { Story } = defineMeta({
		title: 'Pages/App/AlarmPage',
		component: AlarmPage,
		tags: ['autodocs'],
		parameters: {
			layout: 'fullscreen',
			docs: {
				description: {
					component:
						'Halaman monitoring alarm: monitor status kapal, daftar event historis, dan overlay deviasi telemetri. Halaman memuat data dari API saat aktif; komponen section di bawah dirender dengan data dummy.'
				}
			}
		},
		argTypes: {
			active: {
				control: 'boolean',
				description: 'Mengaktifkan pemuatan data alarm dari API dan auto-refresh.'
			}
		}
	});
</script>

<Story name="Nonaktif" args={{ active: false }} />

<Story
	name="Aktif"
	args={{ active: true }}
	parameters={{
		docs: {
			description: {
				story:
					'Halaman alarm aktif dengan mock API: monitor, event historis (termasuk CAMERA_SCENE_CHANGE), dan overlay rekaman CCTV.'
			}
		}
	}}
/>

<Story
	name="Monitor"
	asChild
	parameters={{
		docs: {
			description: {
				story:
					'Grid status alarm per kapal yang ditugaskan, termasuk badge NEW dan status ACTIVE/CLEARED.'
			}
		}
	}}
>
	<div style="background: var(--color-base); padding: 14px; min-height: 100vh;">
		<AlarmMonitorSection rows={monitorRows} />
	</div>
</Story>

<Story
	name="Events"
	asChild
	parameters={{
		docs: {
			description: {
				story:
					'Filter dan tabel event alarm dengan pagination. Filter memakai data dummy dan tidak memanggil API.'
			}
		}
	}}
>
	<div style="background: var(--color-base); padding: 14px; min-height: 100vh;">
		<AlarmEventsSection
			rows={eventRows}
			{vesselOptions}
			{alarmTypeOptions}
			canViewRecording
			pagination={{
				page: 1,
				pageSize: 20,
				totalItems: 42,
				totalPages: 3,
				hasNext: true,
				hasPrevious: false
			}}
		/>
	</div>
</Story>

<Story
	name="Events Tanpa Akses CCTV"
	asChild
	parameters={{
		docs: {
			description: {
				story:
					'Varian tabel event untuk user tanpa permission access_cctv: kolom Recording tidak dirender sama sekali.'
			}
		}
	}}
>
	<div style="background: var(--color-base); padding: 14px; min-height: 100vh;">
		<AlarmEventsSection
			rows={eventRows}
			{vesselOptions}
			{alarmTypeOptions}
			pagination={{
				page: 1,
				pageSize: 20,
				totalItems: 42,
				totalPages: 3,
				hasNext: true,
				hasPrevious: false
			}}
		/>
	</div>
</Story>

<Story
	name="Deviation"
	asChild
	parameters={{
		docs: {
			description: {
				story:
					'Overlay peringatan deviasi telemetri yang muncul otomatis saat ada data deviasi belum dibaca.'
			}
		}
	}}
>
	<AlarmDeviationOverlay rows={deviationRows} totalItems={2} />
</Story>

<Story
	name="Recording"
	asChild
	parameters={{
		docs: {
			description: {
				story:
					'Overlay pemutar rekaman CCTV untuk event CAMERA_SCENE_CHANGE yang memakai recordId dari daftar alarm events.'
			}
		}
	}}
>
	<AlarmRecordingOverlay
		detail={{
			id: '6b07e23e4afaa5206b092eab',
			type: 'SCENE_CHANGE',
			vesselName: 'MV Nusantara Jaya',
			cameraName: 'Engine Camera',
			startedAt: '26/11/2026 14:30:00 (UTC+7)',
			endedAt: '26/11/2026 14:30:15 (UTC+7)',
			durationSeconds: 15,
			recordingUrl:
				'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4'
		}}
	/>
</Story>
