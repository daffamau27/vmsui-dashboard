<script>
	import { onMount, tick } from 'svelte';
	import { browser } from '$app/environment';
	import { apiRequest } from '$lib/api/authApi.js';
	import {
		selectedVesselId as selectedVesselIdStore,
		selectedVesselInfo as selectedVesselInfoStore,
		setSelectedVessel,
		restoreSelectedVessel
	} from '$lib/stores/selectedVessel.svelte.js';
	import 'leaflet/dist/leaflet.css';
	import { addMapTileLayer } from '$lib/utils/mapStyle.js';
	import { addLeafletZoomAndScale } from '$lib/utils/leafletControls.js';
	import LoadingSkeleton from '$lib/components/LoadingSkeleton.svelte';
	import { getFleetAssets } from '$lib/api/fleetApi.js';
	import {
		getAssetIconUrl,
		getAssetTypeLabel,
		getAssetTypeValue,
		normalizeAssetType
	} from '$lib/utils/assetIcons.js';
	import { getRouteLegDistancesNm, formatDistanceNm } from '$lib/utils/voyageRouteDistance.js';
	import { getActualTripLatLngs } from '$lib/utils/voyageActualTrip.js';
	import { buildRouteCorridor } from '$lib/utils/routeCorridor.js';
	import {
		getVesselTypeIconUrl,
		getVesselTypeIconScale,
		getVesselIconLayout
	} from '$lib/utils/vesselIcons.js';
	import {
		addMapZonesToLeafletMap,
		isZoneAsset,
		normalizeMapZonesFromAssets
	} from '$lib/utils/mapZones.js';
	import {
		createCopyableCoordinateHtml,
		handleCoordinateCopyClick
	} from '$lib/utils/coordinateClipboard.js';
	import { sortByAlpha } from '$lib/utils/alphaSort.js';
	import VoyagePlanHeader from './VoyagePlanHeader.svelte';
	import VoyagePlanSummary from './VoyagePlanSummary.svelte';
	import VoyagePlanMapPanel from './VoyagePlanMapPanel.svelte';
	import VoyagePlanDetailPanel from './VoyagePlanDetailPanel.svelte';
	import VoyagePlanRouteTable from './VoyagePlanRouteTable.svelte';
	import VoyagePlanCompleteDialog from './VoyagePlanCompleteDialog.svelte';
	import VoyagePlanHistoryTable from './VoyagePlanHistoryTable.svelte';
	import './voyage-plan-page.css';

	const PAGE_SIZE_OPTIONS = [10, 20, 50];
	const SEARCH_DEBOUNCE_MS = 400;

	export let vesselId = null;
	export let active = false;

	let loading = false;
	let activeLoading = false;
	let historyLoading = false;
	let detailLoading = false;
	let voyageActionLoading = '';
	let manualCompleteTarget = null;
	let manualCompleteError = '';
	let errorMessage = '';
	let successMessage = '';

	let permissions = new Set();
	let vessels = [];
	let selectedVesselId = '';
	let selectedVesselName = '-';
	let syncingVesselFromNavbar = false;

	let activeAssignment = null;
	let selectedAssignment = /** @type {any} */ (null);
	let historyItems = [];
	let selectedHistoryId = null;
	let selectedPlanSource = 'active';
	let selectionRequestId = 0;
	let activePlanRequestId = 0;
	let disposed = false;
	let actualTrip = null;
	let actualTripLatLngs = [];
	let actualTripLoading = false;
	let actualTripError = '';
	let actualTripController = null;

	let page = 1;
	let pageSize = 20;
	let historySearch = '';
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let historySearchTimer = undefined;
	let historyRequestToken = 0;
	let pagination = {
		page: 1,
		pageSize: 20,
		totalItems: 0,
		totalPages: 1,
		hasNext: false,
		hasPrevious: false
	};

	let L;
	let mapContainer = null;
	let routeMap = null;
	let markerLayer;
	let assetMarkerLayer;
	let vesselMarkerLayer;
	let zoneLayerGroup;
	let routeLine;
	/** @type {import('leaflet').Polygon | null} */
	let routeCorridorLayer = null;
	let actualTripLine;
	let actualTripPointLayer;
	let tripRenderer;
	let mapInitializing = false;

	let assets = [];
	let zones = [];
	let assetsLoading = false;
	let assetsError = '';
	let vesselMapInfo = null;

	$: canView = permissions.has('view_voyage_plan_vessel');
	$: currentPlan =
		selectedPlanSource === 'history'
			? selectedAssignment?.voyagePlan || null
			: selectedAssignment?.voyagePlan || activeAssignment?.voyagePlan || null;
	$: routePoints = normalizeRoutePoints(currentPlan?.planData || []);
	$: routeLegDistances = getRouteLegDistancesNm(routePoints);
	$: totalDistanceNm = routeLegDistances.totalNm;
	$: averageSpeedKn = calculateAverageSpeed(routePoints);
	$: routePointCount = routePoints.length;
	$: activeStatusLabel = activeAssignment ? 'Assigned' : 'No Active Plan';
	$: selectedProgress = getAssignmentProgress(selectedAssignment || activeAssignment);
	$: checkpointSummary = getCheckpointSummary(routePoints);
	$: isSelectedActiveAssignment =
		Boolean(activeAssignment && selectedAssignment) &&
		String(activeAssignment.id) === String(selectedAssignment.id) &&
		!activeAssignment.endDate;
	$: canEndActiveVoyage =
		isSelectedActiveAssignment &&
		routePointCount > 0 &&
		checkpointSummary.pending === 0 &&
		checkpointSummary.skipped === 0;
	$: assignmentType = selectedAssignment?.type || '';

	$: if (
		manualCompleteTarget &&
		!voyageActionLoading &&
		(!active ||
			String(manualCompleteTarget.vesselId) !== String(selectedVesselId) ||
			String(manualCompleteTarget.assignmentId) !== String(selectedAssignment?.id))
	) {
		manualCompleteTarget = null;
		manualCompleteError = '';
	}

	$: routeRows = buildRouteRows(routePoints, routeLegDistances.legs);
	$: detailRows = buildDetailRows(selectedAssignment);
	$: historyRows = buildHistoryRows(historyItems);
	$: assetLegendTypes = buildAssetLegendTypes(assets);

	$: if (
		canView &&
		!loading &&
		$selectedVesselIdStore &&
		String($selectedVesselIdStore) !== String(selectedVesselId) &&
		!syncingVesselFromNavbar
	) {
		syncVesselFromNavbar($selectedVesselIdStore);
	}

	onMount(() => {
		if (browser) restoreSelectedVessel();

		void initializePage();

		return () => {
			disposed = true;
			selectionRequestId += 1;
			activePlanRequestId += 1;
			clearTimeout(historySearchTimer);
			actualTripController?.abort();
			destroyRouteMap();
		};
	});

	$: if (!active && routeMap) {
		destroyRouteMap();
	}

	$: if (active && mapContainer && routeMap === null && !loading) {
		tick().then(() => {
			initializeOrRefreshMap(true);
		});
	}

	async function initializePage() {
		loading = true;
		clearMessages();

		try {
			await loadCurrentUser();

			const initialVesselId = resolveInitialVesselId();
			if (initialVesselId) {
				selectedVesselId = String(initialVesselId);
				updateSelectedVesselName();
			}

			if (canView) {
				await loadFleetAssets();
			}

			if (canView && selectedVesselId) {
				await loadVesselVoyageData(selectedVesselId, 1);
			}
		} catch (error) {
			errorMessage = error.message;
		} finally {
			loading = false;
			if (canView && selectedVesselId) {
				await tick();
				await initializeOrRefreshMap(true);
			}
		}
	}

	function clearMessages() {
		errorMessage = '';
		successMessage = '';
	}

	async function apiFetch(path, options = {}) {
		try {
			return await apiRequest(path, options);
		} catch (error) {
			const message = error?.message || 'Request failed.';
			if (message.toLowerCase().includes('unauthorized') || message.includes('401')) {
				throw new Error('Unauthorized. Please log in again.');
			}
			throw new Error(message);
		}
	}

	function normalizeAsset(asset) {
		if (isZoneAsset(asset)) return null;

		const latitude = Number(asset?.latitude);
		const longitude = Number(asset?.longitude);

		if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

		return {
			id: asset?.id,
			assetId: asset?.assetId || '',
			assetName: asset?.assetName || `Asset ${asset?.id || ''}`,
			assetType: getAssetTypeValue(asset),
			latitude,
			longitude,
			raw: asset
		};
	}

	function buildAssetLegendTypes(rows = []) {
		const typeMap = new Map();

		(Array.isArray(rows) ? rows : []).forEach((asset) => {
			const key = normalizeAssetType(getAssetTypeValue(asset)) || 'asset';

			if (typeMap.has(key)) return;

			typeMap.set(key, {
				key,
				label: getAssetTypeLabel(asset),
				icon: getAssetIconUrl(asset)
			});
		});

		return [...typeMap.values()];
	}

	function renderZoneLayer() {
		if (!L || !routeMap) return;

		if (zoneLayerGroup) {
			zoneLayerGroup.clearLayers();
			zoneLayerGroup.remove();
			zoneLayerGroup = null;
		}

		zoneLayerGroup = addMapZonesToLeafletMap(L, routeMap, zones, {
			paneName: 'voyageVesselZonePane',
			zIndex: 355
		});
	}

	function createAssetMarkerIcon(asset) {
		const iconUrl = getAssetIconUrl(asset);
		const typeLabel = getAssetTypeLabel(asset);
		const typeKey = normalizeAssetType(getAssetTypeValue(asset)) || 'asset';

		return L.divIcon({
			className: `asset-leaflet-icon asset-type-${typeKey}`,
			html: `
            <img class="asset-type-marker-icon" src="${iconUrl}" alt="${escapeHtml(typeLabel)} asset" title="${escapeHtml(asset.assetName)}" />
          `,
			iconSize: [32, 32],
			iconAnchor: [16, 16],
			popupAnchor: [0, -16]
		});
	}

	const VESSEL_LATITUDE_KEYS = [
		'latitude',
		'lat',
		'currentLatitude',
		'current_latitude',
		'lastLatitude',
		'last_latitude',
		'gpsLatitude',
		'gps_latitude',
		'gpsLat',
		'gps_lat',
		'positionLatitude',
		'position_latitude'
	];
	const VESSEL_LONGITUDE_KEYS = [
		'longitude',
		'lng',
		'lon',
		'currentLongitude',
		'current_longitude',
		'lastLongitude',
		'last_longitude',
		'gpsLongitude',
		'gps_longitude',
		'gpsLng',
		'gps_lng',
		'gpsLon',
		'gps_lon',
		'positionLongitude',
		'position_longitude'
	];
	const VESSEL_HEADING_KEYS = ['heading', 'course', 'cog', 'direction', 'bearing'];
	const VESSEL_NESTED_KEYS = [
		'data',
		'vessel',
		'vesselData',
		'detail',
		'raw',
		'rawLive',
		'latest',
		'latestStatus',
		'latestTelemetry',
		'telemetry',
		'position',
		'location',
		'gps',
		'coordinates',
		'lastPosition',
		'currentPosition'
	];

	function readFirstFiniteNumber(source, keys) {
		if (!source) return NaN;

		for (const key of keys) {
			const value = Number(source?.[key]);
			if (Number.isFinite(value)) return value;
		}

		return NaN;
	}

	function collectVesselPositionCandidates(...sources) {
		const candidates = [];
		const visited = new Set();

		function visit(source, depth = 0) {
			if (!source || typeof source !== 'object' || depth > 4 || visited.has(source)) return;

			visited.add(source);
			candidates.push(source);

			for (const key of VESSEL_NESTED_KEYS) {
				const nested = source?.[key];
				if (Array.isArray(nested)) {
					nested.forEach((item) => visit(item, depth + 1));
				} else {
					visit(nested, depth + 1);
				}
			}
		}

		sources.forEach((source) => visit(source));
		return candidates;
	}

	function getVesselMapPosition() {
		const candidates = collectVesselPositionCandidates(
			vesselMapInfo,
			$selectedVesselInfoStore,
			selectedAssignment,
			selectedAssignment?.vessel,
			selectedAssignment?.vesselData,
			activeAssignment,
			activeAssignment?.vessel,
			activeAssignment?.vesselData
		);

		for (const candidate of candidates) {
			const latitude = readFirstFiniteNumber(candidate, VESSEL_LATITUDE_KEYS);
			const longitude = readFirstFiniteNumber(candidate, VESSEL_LONGITUDE_KEYS);

			if (
				Number.isFinite(latitude) &&
				Number.isFinite(longitude) &&
				!(latitude === 0 && longitude === 0)
			) {
				const heading = readFirstFiniteNumber(candidate, VESSEL_HEADING_KEYS);
				return {
					latitude,
					longitude,
					heading: Number.isFinite(heading) ? heading : 0,
					type: candidate?.type || /** @type {any} */ ($selectedVesselInfoStore)?.type || '',
					name:
						candidate?.vesselName ||
						candidate?.name ||
						candidate?.deviceName ||
						selectedVesselName ||
						'Vessel'
				};
			}
		}

		return null;
	}

	/** @param {any} vessel */
	function getVoyageVesselIconType(vessel) {
		const t = String(assignmentType).toLowerCase();
		const vesselType = String(vessel?.type || '')
			.trim()
			.toLowerCase();
		// AHTS memakai ikon laden/ballast versinya sendiri, bukan versi tugboat.
		if (t.includes('laden')) return vesselType.startsWith('ahts') ? 'ahts-laden' : 'tugboat-laden';
		if (t.includes('ballast')) {
			return vesselType.startsWith('ahts') ? 'ahts-ballast' : 'tugboat-ballast';
		}
		if (t.includes('tugboat')) return 'tugboat';
		return String(vessel?.type || '');
	}

	function createVesselMarkerIcon(vessel) {
		const iconType = getVoyageVesselIconType(vessel);
		const scale = getVesselTypeIconScale(iconType);
		const layout = getVesselIconLayout(iconType);
		const width = Math.round(28 * 1.17 * scale * (layout?.widthScale ?? 1));
		const height = layout ? Math.round(width * layout.aspect) : Math.round(60 * 1.17 * scale);
		const anchorX = layout ? layout.anchor.x : 0.5;
		const anchorY = layout ? height * layout.anchor.y : height / 2;
		const originX = layout ? layout.anchor.x : 0.5;
		const originY = layout ? layout.anchor.y : 0.5;

		// Titik anchor (posisi GPS kapal) dibawa ke CSS agar glow & titik posisi
		// menempel di kapal, bukan di tengah kotak ikon (ikon laden/ballast tinggi).
		return L.divIcon({
			className: 'voyage-current-vessel-leaflet-icon',
			html: `
				<span
					class="voyage-current-vessel-anchor"
					style="--anchor-x: ${(originX * 100).toFixed(2)}%; --anchor-y: ${(originY * 100).toFixed(2)}%;"
				>
					<img
						class="voyage-current-vessel-marker-icon"
						src="${getVesselTypeIconUrl(iconType)}"
						alt="${escapeHtml(vessel?.name || 'Vessel')}"
						style="transform: rotate(${Number(vessel?.heading || 0)}deg) scaleX(1.16); transform-origin: ${(originX * 100).toFixed(2)}% ${(originY * 100).toFixed(2)}%;"
					/>
				</span>
			`,
			iconSize: [width, height],
			iconAnchor: [width * anchorX, anchorY],
			popupAnchor: [0, -(anchorY + 2)]
		});
	}

	function renderVesselMarker() {
		if (!L || !routeMap) return;

		if (!vesselMarkerLayer) {
			vesselMarkerLayer = L.layerGroup().addTo(routeMap);
		}

		vesselMarkerLayer.clearLayers();

		const vessel = getVesselMapPosition();
		if (!vessel) return;

		const marker = L.marker([vessel.latitude, vessel.longitude], {
			icon: createVesselMarkerIcon(vessel),
			zIndexOffset: 1800
		});

		marker.bindPopup(
			`
				<div class="voyage-current-vessel-popup">
					<div class="map-popup-hero">
						<div class="map-popup-icon vessel-popup-icon">
							<img src="${getVesselTypeIconUrl(getVoyageVesselIconType(vessel))}" alt="Vessel icon" />
						</div>
						<div class="map-popup-heading">
							<span>Selected Vessel</span>
							<strong>${escapeHtml(vessel.name)}</strong>
						</div>
					</div>
					<div class="map-popup-body">
						<div class="popup-info-row coordinate-row">
							<span>Latitude</span>
							<div class="popup-coordinate-value">${createCopyableCoordinateHtml(vessel.latitude, 'vessel latitude')}</div>
						</div>
						<div class="popup-info-row coordinate-row">
							<span>Longitude</span>
							<div class="popup-coordinate-value">${createCopyableCoordinateHtml(vessel.longitude, 'vessel longitude')}</div>
						</div>
						<div class="popup-info-row">
							<span>Heading</span>
							<strong>${Number(vessel.heading || 0).toFixed(1)}°</strong>
						</div>
					</div>
				</div>
			`,
			{
				className: 'voyage-vessel-map-popup'
			}
		);

		marker.addTo(vesselMarkerLayer);
	}

	async function loadFleetAssets() {
		assetsLoading = true;
		assetsError = '';

		try {
			const rows = await getFleetAssets();

			zones = normalizeMapZonesFromAssets(rows);
			assets = sortByAlpha(
				rows.map(normalizeAsset).filter(Boolean),
				(asset) => asset.assetName,
				(asset) => asset.assetType
			);

			console.log('[VOYAGE_PLAN_VESSEL][ASSETS]', assets);

			renderZoneLayer();
			renderAssetMarkers();
		} catch (error) {
			console.error('[VOYAGE_PLAN_VESSEL][ASSETS][ERROR]', error);
			assets = [];
			zones = [];
			assetsError = error?.message || 'Failed to load fleet assets.';
			renderZoneLayer();
			renderAssetMarkers();
		} finally {
			assetsLoading = false;
		}
	}

	function escapeHtml(value) {
		return String(value ?? '')
			.replaceAll('&', '&amp;')
			.replaceAll('<', '&lt;')
			.replaceAll('>', '&gt;')
			.replaceAll('"', '&quot;')
			.replaceAll("'", '&#039;');
	}

	function renderAssetMarkers() {
		if (!L || !routeMap) return;

		if (!assetMarkerLayer) {
			assetMarkerLayer = L.layerGroup().addTo(routeMap);
		}

		assetMarkerLayer.clearLayers();

		assets.forEach((asset) => {
			const marker = L.marker([asset.latitude, asset.longitude], {
				icon: createAssetMarkerIcon(asset)
			});

			marker.bindPopup(
				`
					<div class="asset-popup route-asset-popup">
						<div class="map-popup-hero">
							<div class="map-popup-icon">
								<img src="${getAssetIconUrl(asset)}" alt="${escapeHtml(getAssetTypeLabel(asset))} icon" />
							</div>
							<div class="map-popup-heading">
								<span>Fleet Asset</span>
								<strong>${escapeHtml(asset.assetName)}</strong>
							</div>
							<em>${escapeHtml(getAssetTypeLabel(asset))}</em>
						</div>

						<div class="map-popup-body">
							<div class="popup-info-row">
								<span>Asset ID</span>
								<strong>${escapeHtml(asset.id ?? '-')}</strong>
							</div>
							<div class="popup-info-row coordinate-row">
								<span>Latitude</span>
								<div class="popup-coordinate-value">${createCopyableCoordinateHtml(asset.latitude, 'asset latitude')}</div>
							</div>
							<div class="popup-info-row coordinate-row">
								<span>Longitude</span>
								<div class="popup-coordinate-value">${createCopyableCoordinateHtml(asset.longitude, 'asset longitude')}</div>
							</div>
						</div>
					</div>
				`,
				{
					className: 'voyage-vessel-map-popup'
				}
			);

			marker.addTo(assetMarkerLayer);
		});
	}

	async function loadCurrentUser() {
		const result = await apiFetch('/users/current-user', { method: 'GET' });
		const user = result?.data || {};

		permissions = collectPermissions(user);

		const accessDetails = Array.isArray(user?.vesselAccess?.details)
			? user.vesselAccess.details
			: [];
		vessels = sortByAlpha(
			accessDetails.map(normalizeVessel).filter(Boolean),
			(vessel) => vessel.vesselName,
			(vessel) => vessel.deviceId
		);

		if (!vessels.length) {
			await loadFallbackVessels();
		}
	}

	async function loadFallbackVessels() {
		try {
			const result = await apiFetch('/users/my-vessels', { method: 'GET' });
			vessels = sortByAlpha(
				(result?.data || []).map(normalizeVessel).filter(Boolean),
				(vessel) => vessel.vesselName,
				(vessel) => vessel.deviceId
			);
		} catch (error) {
			console.warn('[VOYAGE_PLAN_VESSEL][LOAD_VESSELS_ERROR]', error);
		}
	}

	function collectPermissions(user) {
		const result = new Set();
		const candidates = [
			user?.permissions,
			user?.permissionAccess?.details,
			user?.permissionAccess?.permissions,
			user?.permissionAccess,
			user?.access
		];

		for (const item of candidates) {
			if (Array.isArray(item)) {
				item.forEach((value) => {
					if (typeof value === 'string') result.add(value);
					if (value?.key) result.add(value.key);
					if (value?.permissionKey) result.add(value.permissionKey);
					if (value?.name) result.add(value.name);
				});
			} else if (item && typeof item === 'object') {
				if (item.mode === 'all') {
					result.add('view_voyage_plan_vessel');
				}

				Object.keys(item).forEach((key) => {
					if (item[key] === true) result.add(key);
				});
			}
		}

		return result;
	}

	function normalizeVessel(vessel) {
		const id = Number(vessel?.id ?? vessel?.vesselId);
		if (!Number.isFinite(id)) return null;

		return {
			id,
			vesselName:
				vessel?.vesselName ||
				vessel?.name ||
				vessel?.thingsboardName ||
				vessel?.assetName ||
				`Vessel ${id}`,
			deviceId: vessel?.deviceId || vessel?.assetId || ''
		};
	}

	function resolveInitialVesselId() {
		if ($selectedVesselIdStore && Number.isFinite(Number($selectedVesselIdStore))) {
			return Number($selectedVesselIdStore);
		}

		if (vesselId) return Number(vesselId);

		if (browser) {
			const keys = ['selected_vessel_id', 'selectedVesselId', 'vessel_id', 'active_vessel_id'];
			for (const key of keys) {
				const value = localStorage.getItem(key);
				if (value && Number.isFinite(Number(value))) return Number(value);
			}
		}

		return vessels[0]?.id || null;
	}

	function updateSelectedVesselName() {
		const storeInfo = $selectedVesselInfoStore || {};
		const storeVesselId = storeInfo?.vesselId ?? storeInfo?.id ?? storeInfo?.dbId;

		if (selectedVesselId && Number(storeVesselId) === Number(selectedVesselId)) {
			selectedVesselName =
				storeInfo?.vesselName ||
				storeInfo?.name ||
				storeInfo?.deviceName ||
				`Vessel ${selectedVesselId}`;
			return;
		}

		selectedVesselName =
			vessels.find((item) => item.id === Number(selectedVesselId))?.vesselName ||
			(selectedVesselId ? `Vessel ${selectedVesselId}` : '-');
	}

	async function handleVesselChange() {
		clearMessages();
		updateSelectedVesselName();

		const vessel = vessels.find((item) => Number(item.id) === Number(selectedVesselId));

		if (vessel) {
			setSelectedVessel(toSelectedVesselStorePayload(vessel));
		} else if (browser && selectedVesselId) {
			localStorage.setItem('selected_vessel_id', String(selectedVesselId));
		}

		resetSelectedAssignmentState();
		await loadVesselVoyageData(selectedVesselId, 1);
	}

	function toSelectedVesselStorePayload(vessel) {
		return {
			id: String(vessel.id),
			vesselId: vessel.id,
			dbId: vessel.id,
			deviceId: vessel.deviceId || '',
			vesselName: vessel.vesselName || `Vessel ${vessel.id}`,
			name: vessel.vesselName || `Vessel ${vessel.id}`,
			deviceName: vessel.vesselName || `Vessel ${vessel.id}`,
			raw: vessel.raw || vessel
		};
	}

	function resetSelectedAssignmentState() {
		selectionRequestId += 1;
		activePlanRequestId += 1;
		selectedPlanSource = 'active';
		detailLoading = false;
		resetActualTrip();
		activeAssignment = null;
		selectedAssignment = null;
		selectedHistoryId = null;
		historyItems = [];
		vesselMapInfo = null;
		page = 1;
		clearTimeout(historySearchTimer);
		historySearch = '';
	}

	async function syncVesselFromNavbar(vesselIdFromStore) {
		if (!vesselIdFromStore || syncingVesselFromNavbar) return;
		if (String(vesselIdFromStore) === String(selectedVesselId)) return;

		syncingVesselFromNavbar = true;
		clearMessages();

		try {
			selectedVesselId = String(vesselIdFromStore);
			updateSelectedVesselName();
			resetSelectedAssignmentState();

			console.log('[VOYAGE_PLAN_VESSEL][NAVBAR_VESSEL_CHANGED]', selectedVesselId);

			if (canView) {
				await loadVesselVoyageData(selectedVesselId, 1);
			}
		} finally {
			syncingVesselFromNavbar = false;
		}
	}

	async function loadVesselVoyageData(vesselId = selectedVesselId, targetPage = 1) {
		if (!vesselId) return;

		const historyId = selectedPlanSource === 'history' ? selectedHistoryId : null;
		await Promise.all([
			loadSelectedVesselMapInfo(vesselId),
			loadActiveVoyagePlan(vesselId),
			loadHistory(vesselId, targetPage),
			...(historyId ? [openHistoryDetail(historyId)] : [])
		]);
	}

	async function loadSelectedVesselMapInfo(vesselId = selectedVesselId) {
		if (!vesselId) return;

		try {
			const [dashboardResult, latestStatusResult] = await Promise.allSettled([
				apiFetch(`/dashboard/vessels/${vesselId}`, {
					method: 'GET',
					headers: {
						Accept: 'application/json'
					}
				}),
				apiFetch(`/vessels/${vesselId}/latest-status`, {
					method: 'GET',
					headers: {
						Accept: 'application/json'
					}
				})
			]);

			const dashboardData =
				dashboardResult.status === 'fulfilled'
					? dashboardResult.value?.data || dashboardResult.value
					: null;
			const latestStatus =
				latestStatusResult.status === 'fulfilled'
					? latestStatusResult.value?.data || latestStatusResult.value
					: null;

			if (disposed || String(vesselId) !== String(selectedVesselId)) return;
			vesselMapInfo = {
				...(dashboardData || {}),
				latestStatus,
				rawDashboard: dashboardData,
				rawLatestStatus: latestStatus
			};
		} catch (error) {
			console.warn('[VOYAGE_PLAN_VESSEL][VESSEL_MAP_INFO][ERROR]', error);
			vesselMapInfo = null;
		} finally {
			renderVesselMarker();
		}
	}

	async function loadActiveVoyagePlan(vesselId = selectedVesselId) {
		if (!vesselId) return;

		const requestId = ++activePlanRequestId;
		activeLoading = true;
		clearMessages();

		try {
			const result = await apiFetch(`/voyage-plans/vessels/${vesselId}/active`, {
				method: 'GET'
			});

			if (
				disposed ||
				requestId !== activePlanRequestId ||
				String(vesselId) !== String(selectedVesselId)
			)
				return;
			activeAssignment = result?.data || null;
			if (selectedPlanSource === 'active') {
				selectedAssignment = activeAssignment;
				selectedHistoryId = activeAssignment?.id || null;
				if (activeAssignment) void loadActualTrip();
				else resetActualTrip();
			}

			await tick();
			await initializeOrRefreshMap(true);
		} catch (error) {
			if (
				disposed ||
				requestId !== activePlanRequestId ||
				String(vesselId) !== String(selectedVesselId)
			)
				return;
			activeAssignment = null;
			if (selectedPlanSource === 'active') {
				selectedAssignment = null;
				selectedHistoryId = null;
				resetActualTrip();
			}
			if (!String(error.message).toLowerCase().includes('not found')) {
				errorMessage = error.message;
			}
			await tick();
			await initializeOrRefreshMap(false);
		} finally {
			if (requestId === activePlanRequestId) activeLoading = false;
		}
	}

	async function loadHistory(vesselId = selectedVesselId, targetPage = page) {
		if (!vesselId) return;

		const requestToken = historyRequestToken + 1;
		historyRequestToken = requestToken;
		historyLoading = true;
		clearMessages();

		try {
			const searchText = historySearch.trim();
			const searchParam = searchText ? `&search=${encodeURIComponent(searchText)}` : '';

			const result = await apiFetch(
				`/voyage-plans/vessels/${vesselId}/history?page=${targetPage}&pageSize=${pageSize}${searchParam}`,
				{ method: 'GET' }
			);

			if (requestToken !== historyRequestToken) return;

			historyItems = result?.data?.items || [];
			pagination = result?.data?.pagination || pagination;
			page = pagination.page || targetPage;
		} catch (error) {
			if (requestToken !== historyRequestToken) return;
			historyItems = [];
			errorMessage = error.message;
		} finally {
			if (requestToken === historyRequestToken) historyLoading = false;
		}
	}

	/**
	 * @param {string} value
	 */
	function handleHistorySearch(value) {
		historySearch = value;
		clearTimeout(historySearchTimer);
		historySearchTimer = setTimeout(() => loadHistory(selectedVesselId, 1), SEARCH_DEBOUNCE_MS);
	}

	function clearHistorySearch() {
		if (!historySearch) return;
		clearTimeout(historySearchTimer);
		historySearch = '';
		loadHistory(selectedVesselId, 1);
	}

	async function openHistoryDetail(historyId) {
		if (!selectedVesselId || !historyId) return;

		const vesselId = selectedVesselId;
		const requestId = ++selectionRequestId;
		selectedPlanSource = 'history';
		selectedAssignment = null;
		resetActualTrip();
		detailLoading = true;
		clearMessages();
		selectedHistoryId = historyId;

		try {
			const result = await apiFetch(`/voyage-plans/vessels/${vesselId}/history/${historyId}`, {
				method: 'GET'
			});

			if (
				disposed ||
				requestId !== selectionRequestId ||
				String(vesselId) !== String(selectedVesselId)
			)
				return;
			selectedAssignment = result?.data || null;
			if (selectedAssignment) void loadActualTrip();
			await tick();
			await initializeOrRefreshMap(true);
		} catch (error) {
			if (
				disposed ||
				requestId !== selectionRequestId ||
				String(vesselId) !== String(selectedVesselId)
			)
				return;
			errorMessage = error.message;
		} finally {
			if (requestId === selectionRequestId) detailLoading = false;
		}
	}

	async function showActivePlan() {
		selectionRequestId += 1;
		selectedPlanSource = 'active';
		detailLoading = false;
		resetActualTrip();
		selectedAssignment = activeAssignment;
		selectedHistoryId = activeAssignment?.id || null;
		if (activeAssignment) void loadActualTrip();
		await tick();
		await initializeOrRefreshMap(true);
	}

	function resetActualTrip() {
		actualTripController?.abort();
		actualTripController = null;
		actualTrip = null;
		actualTripLatLngs = [];
		actualTripLoading = false;
		actualTripError = '';
		actualTripLine?.setLatLngs([]);
		actualTripPointLayer?.clearLayers();
	}

	async function loadActualTrip() {
		resetActualTrip();
		if (disposed || !canView || !selectedVesselId || !selectedAssignment) return;
		const vesselId = selectedVesselId;
		const assignmentId = selectedAssignment.id;
		const source = selectedPlanSource;
		const controller = new AbortController();
		actualTripController = controller;
		actualTripLoading = true;
		const path = source === 'history' ? `history/${selectedHistoryId}` : 'active';
		try {
			const result = await apiFetch(`/voyage-plans/vessels/${vesselId}/${path}/actual-trip`, {
				method: 'GET',
				signal: controller.signal
			});
			if (controller.signal.aborted || disposed || actualTripController !== controller) return;
			const data = result?.data;
			if (
				!data ||
				!Array.isArray(data.points) ||
				(data.vesselId != null && String(data.vesselId) !== String(vesselId)) ||
				(data.assignmentId != null && String(data.assignmentId) !== String(assignmentId))
			) {
				actualTripError =
					'Actual trip does not match the selected voyage. Please refresh the voyage.';
				return;
			}
			actualTrip = data;
			actualTripLatLngs = getActualTripLatLngs(data.points);
			await tick();
			await initializeOrRefreshMap(true);
		} catch (error) {
			if (!controller.signal.aborted && !disposed && actualTripController === controller) {
				actualTripError = error.message || 'Failed to load actual trip.';
			}
		} finally {
			if (actualTripController === controller) actualTripLoading = false;
		}
	}

	async function refreshSelectedVoyageData() {
		if (!selectedVesselId) return;
		await loadVesselVoyageData(selectedVesselId, page);
	}

	function isCheckpointActionable(point) {
		const status = String(point?.status || '').toUpperCase();
		return isSelectedActiveAssignment && !['COMPLETED', 'MANUAL_COMPLETED'].includes(status);
	}

	async function cancelActiveVoyageAssignment() {
		if (!selectedVesselId || !activeAssignment) return;
		if (browser && !window.confirm('Cancel the active voyage assignment for this vessel?')) return;

		voyageActionLoading = 'cancel-active';
		clearMessages();

		try {
			const result = await apiFetch(`/voyage-plans/vessels/${selectedVesselId}/active`, {
				method: 'DELETE'
			});

			successMessage = result?.message || 'Active voyage assignment canceled successfully.';
			resetActualTrip();
			activeAssignment = null;
			selectedAssignment = null;
			selectedHistoryId = null;
			await refreshSelectedVoyageData();
		} catch (error) {
			errorMessage = error.message;
		} finally {
			voyageActionLoading = '';
		}
	}

	function openManualComplete(order) {
		const point = routePoints.find((point) => point.order === order);
		if (!selectedVesselId || voyageActionLoading || !point || !isCheckpointActionable(point))
			return;
		manualCompleteError = '';
		manualCompleteTarget = {
			order,
			vesselId: selectedVesselId,
			vesselName: selectedVesselName,
			assignmentId: activeAssignment.id
		};
	}

	function closeManualComplete() {
		if (voyageActionLoading) return;
		manualCompleteTarget = null;
		manualCompleteError = '';
	}

	async function completeCheckpointManually(reachedAt) {
		const target = manualCompleteTarget;
		if (!target || voyageActionLoading) return;
		const point = routePoints.find((point) => point.order === target.order);
		if (
			!canView ||
			String(target.vesselId) !== String(selectedVesselId) ||
			String(target.assignmentId) !== String(activeAssignment?.id) ||
			!point ||
			!isCheckpointActionable(point)
		) {
			manualCompleteError =
				'This checkpoint is no longer available. Close this dialog and refresh the voyage.';
			return;
		}

		voyageActionLoading = `complete-${target.order}`;
		manualCompleteError = '';
		clearMessages();

		try {
			const result = await apiFetch(
				`/voyage-plans/vessels/${target.vesselId}/active/checkpoints/${target.order}/complete`,
				{
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ reachedAt })
				}
			);

			manualCompleteTarget = null;
			if (String(target.vesselId) === String(selectedVesselId)) {
				await refreshSelectedVoyageData();
				successMessage = result?.message || `Checkpoint ${target.order} completed successfully.`;
			}
		} catch (error) {
			manualCompleteError = error.message || 'Failed to complete checkpoint. Please try again.';
		} finally {
			voyageActionLoading = '';
		}
	}

	async function endActiveVoyageAssignment() {
		if (!selectedVesselId || !activeAssignment) return;
		if (browser && !window.confirm('End the active voyage assignment for this vessel?')) return;

		voyageActionLoading = 'end-active';
		clearMessages();

		try {
			const result = await apiFetch(`/voyage-plans/vessels/${selectedVesselId}/active/end`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ endDate: new Date().toISOString() })
			});

			successMessage = result?.message || 'Active voyage assignment ended successfully.';
			resetActualTrip();
			activeAssignment = null;
			selectedAssignment = null;
			selectedHistoryId = null;
			await refreshSelectedVoyageData();
		} catch (error) {
			errorMessage = error.message;
		} finally {
			voyageActionLoading = '';
		}
	}

	function normalizeRoutePoints(points = []) {
		return points
			.map((point, index) => {
				const averageSpeed =
					point?.average_speed === null ||
					point?.average_speed === undefined ||
					point?.average_speed === ''
						? null
						: Number(point.average_speed);

				return {
					order: Number(point?.order || index + 1),
					latitude: Number(point?.latitude ?? point?.lat),
					longitude: Number(point?.longitude ?? point?.lon ?? point?.lng),
					speed_kn:
						point?.speed_kn === null || point?.speed_kn === undefined || point?.speed_kn === ''
							? null
							: Number(point.speed_kn),
					status: String(point?.status || 'PENDING').toUpperCase(),
					reachedAt: point?.reached_at ?? point?.reachedAt ?? null,
					average_speed: Number.isFinite(averageSpeed) ? averageSpeed : null
				};
			})
			.filter(
				(point) =>
					Number.isFinite(point.latitude) &&
					Number.isFinite(point.longitude) &&
					point.latitude >= -90 &&
					point.latitude <= 90 &&
					point.longitude >= -180 &&
					point.longitude <= 180
			)
			.sort((a, b) => a.order - b.order);
	}

	function getAssignmentProgress(assignment) {
		const progress = Number(
			assignment?.progress_percentage ?? assignment?.progressPercentage ?? assignment?.percentage
		);

		return Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0;
	}

	function getCheckpointSummary(points = []) {
		const total = points.length;
		const completed = points.filter((point) =>
			['COMPLETED', 'MANUAL_COMPLETED'].includes(String(point.status || '').toUpperCase())
		).length;
		const skipped = points.filter(
			(point) => String(point.status || '').toUpperCase() === 'SKIPPED'
		).length;
		const pending = points.filter(
			(point) => String(point.status || '').toUpperCase() === 'PENDING'
		).length;

		return { total, completed, skipped, pending };
	}

	function formatCheckpointStatus(status) {
		const normalized = String(status || 'PENDING').toUpperCase();
		return normalized
			.toLowerCase()
			.split('_')
			.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
			.join(' ');
	}

	function getCheckpointStatusClass(status) {
		const normalized = String(status || 'PENDING').toUpperCase();
		if (normalized === 'COMPLETED') return 'status-completed';
		if (normalized === 'MANUAL_COMPLETED') return 'status-manual';
		if (normalized === 'SKIPPED') return 'status-skipped';
		return 'status-pending';
	}

	async function ensureLeaflet() {
		if (!browser) return null;
		if (L) return L;

		const module = await import('leaflet');
		L = module.default || module;
		return L;
	}

	async function initializeOrRefreshMap(shouldFit = false) {
		if (disposed || !browser || !active || !mapContainer) return;

		if (!routeMap) {
			await initializeMap();
		}

		refreshMapRoute(shouldFit);
	}

	async function initializeMap() {
		if (!browser || !active || !mapContainer || routeMap || mapInitializing) return;

		mapInitializing = true;

		try {
			const leaflet = await ensureLeaflet();
			if (!leaflet || disposed || !active || !mapContainer) return;

			routeMap = leaflet.map(mapContainer, {
				zoomControl: false,
				preferCanvas: true
			});

			addMapTileLayer(leaflet, routeMap);
			addLeafletZoomAndScale(leaflet, routeMap);

			renderZoneLayer();
			assetMarkerLayer = leaflet.layerGroup().addTo(routeMap);
			vesselMarkerLayer = leaflet.layerGroup().addTo(routeMap);
			markerLayer = leaflet.layerGroup().addTo(routeMap);
			mapContainer.addEventListener('click', handleCoordinateCopyClick, true);

			// 1 km corridor around the planned route, drawn under zones and route lines.
			if (!routeMap.getPane('voyageRouteCorridorPane')) {
				routeMap.createPane('voyageRouteCorridorPane');
				routeMap.getPane('voyageRouteCorridorPane').style.zIndex = '352';
				routeMap.getPane('voyageRouteCorridorPane').style.pointerEvents = 'none';
			}
			routeCorridorLayer = leaflet
				.polygon([], {
					pane: 'voyageRouteCorridorPane',
					interactive: false,
					color: '#2f65e8',
					weight: 2,
					opacity: 0.7,
					dashArray: '8 8',
					fill: true,
					fillColor: '#2f65e8',
					fillOpacity: 0.1,
					className: 'voyage-route-corridor'
				})
				.addTo(routeMap);

			// Two SVG paths keep route updates synchronous when switching voyages/tabs.
			tripRenderer = leaflet.svg();
			routeLine = leaflet
				.polyline([], {
					renderer: tripRenderer,
					color: '#2f65e8',
					weight: 4,
					dashArray: '8 8',
					opacity: 0.95
				})
				.addTo(routeMap);
			actualTripLine = leaflet
				.polyline([], {
					renderer: tripRenderer,
					color: '#f97316',
					weight: 3,
					opacity: 1
				})
				.bindTooltip('Actual Trip')
				.addTo(routeMap);
			actualTripPointLayer = leaflet.layerGroup().addTo(routeMap);

			renderAssetMarkers();
			renderVesselMarker();

			routeMap.setView([-2.5489, 118.0149], 5);

			setTimeout(() => {
				routeMap?.invalidateSize({ pan: false });
			}, 120);
		} finally {
			mapInitializing = false;
		}
	}

	function refreshMapRoute(shouldFit = false) {
		if (!L || !routeMap || !markerLayer || !routeLine) return;

		markerLayer.clearLayers();
		renderVesselMarker();

		const points = routePoints;
		const latLngs = points.map((point) => [point.latitude, point.longitude]);
		const vesselPosition = getVesselMapPosition();
		const vesselLatLng = vesselPosition
			? [vesselPosition.latitude, vesselPosition.longitude]
			: null;
		const fitLatLngs = [...latLngs, ...actualTripLatLngs];
		if (vesselLatLng && selectedPlanSource === 'active') fitLatLngs.push(vesselLatLng);
		routeLine.setLatLngs(latLngs);
		// Visual 1 km boundary around the planned route line.
		routeCorridorLayer?.setLatLngs(buildRouteCorridor(latLngs) || []);
		actualTripLine?.setLatLngs(actualTripLatLngs);
		actualTripPointLayer?.clearLayers();
		if (actualTripLatLngs.length === 1 && actualTripPointLayer) {
			L.circleMarker(actualTripLatLngs[0], {
				renderer: tripRenderer,
				radius: 5,
				color: '#ffffff',
				weight: 2,
				fillColor: '#f97316',
				fillOpacity: 1
			})
				.bindTooltip('Actual Trip · 1 GPS point')
				.addTo(actualTripPointLayer);
		}

		points.forEach((point, index) => {
			const marker = L.marker([point.latitude, point.longitude], {
				icon: L.divIcon({
					className: '',
					html: `<div class="route-marker ${index === 0 ? 'start' : ''} ${index === points.length - 1 ? 'finish' : ''} ${getCheckpointStatusClass(point.status)}">${point.order}</div>`,
					iconSize: [30, 30],
					iconAnchor: [15, 15]
				})
			});

			const speedText = Number.isFinite(point.speed_kn) ? `${point.speed_kn} kn` : '-';
			const averageSpeedText = Number.isFinite(point.average_speed)
				? `${point.average_speed.toFixed(2)} kn`
				: '-';
			marker.bindTooltip(`Point ${point.order}`, { direction: 'top', offset: [0, -10] });
			marker.bindPopup(
				`
					<div class="route-point-popup">
						<div class="map-popup-hero">
							<div class="route-popup-icon">${point.order}</div>
							<div class="map-popup-heading">
								<span>Route Checkpoint</span>
								<strong>Point ${point.order}</strong>
							</div>
							<em class="${getCheckpointStatusClass(point.status)}">${formatCheckpointStatus(point.status)}</em>
						</div>

						<div class="map-popup-body">
							<div class="popup-info-row coordinate-row">
								<span>Latitude</span>
								<div class="popup-coordinate-value">${createCopyableCoordinateHtml(point.latitude, 'point latitude')}</div>
							</div>
							<div class="popup-info-row coordinate-row">
								<span>Longitude</span>
								<div class="popup-coordinate-value">${createCopyableCoordinateHtml(point.longitude, 'point longitude')}</div>
							</div>
							<div class="popup-info-row">
								<span>Planned Speed</span>
								<strong>${speedText}</strong>
							</div>
							<div class="popup-info-row">
								<span>Actual Avg Speed</span>
								<strong>${averageSpeedText}</strong>
							</div>
							<div class="popup-info-row">
								<span>Reached At</span>
								<strong>${formatDate(point.reachedAt)}</strong>
							</div>
						</div>
					</div>
				`,
				{
					className: 'voyage-vessel-map-popup'
				}
			);
			marker.addTo(markerLayer);
		});

		if (shouldFit && fitLatLngs.length >= 2) {
			const bounds = L.latLngBounds(fitLatLngs);
			// Data can change or the map can unmount while a trip request is finishing.
			routeMap.fitBounds(bounds, { padding: [34, 34], maxZoom: 13, animate: false });
		} else if (shouldFit && fitLatLngs.length === 1) {
			routeMap.setView(fitLatLngs[0], 12, { animate: false });
		}

		setTimeout(() => {
			routeMap?.invalidateSize({ pan: false });
		}, 80);
	}

	function destroyRouteMap() {
		if (mapContainer) {
			mapContainer.removeEventListener('click', handleCoordinateCopyClick, true);
		}

		if (routeMap) {
			// Remove vectors before Leaflet destroys their shared canvas renderer.
			[
				routeLine,
				routeCorridorLayer,
				actualTripLine,
				actualTripPointLayer,
				zoneLayerGroup,
				markerLayer,
				assetMarkerLayer,
				vesselMarkerLayer
			].forEach((layer) => layer?.remove());
			routeMap.off();
			routeMap.remove();
		}

		routeMap = null;
		markerLayer = null;
		assetMarkerLayer = null;
		vesselMarkerLayer = null;
		zoneLayerGroup = null;
		routeLine = null;
		routeCorridorLayer = null;
		actualTripLine = null;
		actualTripPointLayer = null;
		tripRenderer = null;
	}

	function fitMap() {
		refreshMapRoute(true);
	}

	function calculateAverageSpeed(points = []) {
		const speedValues = points
			.map((point) => point.speed_kn)
			.filter((value) => Number.isFinite(value) && value > 0);

		if (!speedValues.length) return null;
		return speedValues.reduce((sum, value) => sum + value, 0) / speedValues.length;
	}

	function formatDate(value) {
		if (!value) return '-';
		return new Intl.DateTimeFormat('en-US', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		}).format(new Date(value));
	}

	function formatNumber(value, digits = 2, suffix = '') {
		if (!Number.isFinite(Number(value))) return '-';
		return `${Number(value).toFixed(digits)}${suffix}`;
	}

	function getAssignmentUser(assignment) {
		return (
			assignment?.user?.name ||
			assignment?.user?.username ||
			`User ${assignment?.assignedBy || '-'}`
		);
	}

	function buildRouteRows(points, legDistances = []) {
		return points.map((point, index) => ({
			key: point.order,
			order: point.order,
			statusLabel: formatCheckpointStatus(point.status),
			statusClass: getCheckpointStatusClass(point.status),
			latitude: point.latitude,
			longitude: point.longitude,
			distanceLabel: formatDistanceNm(legDistances[index]),
			speedLabel: Number.isFinite(point.speed_kn) ? `${point.speed_kn} kn` : '-',
			averageSpeedLabel: Number.isFinite(point.average_speed)
				? `${point.average_speed.toFixed(2)} kn`
				: '-',
			reachedAtLabel: formatDate(point.reachedAt),
			actionable: isCheckpointActionable(point)
		}));
	}

	function buildDetailRows(assignment) {
		if (!assignment) return [];

		return [
			{ key: 'assignment-id', label: 'Assignment ID', value: `#${assignment.id}` },
			{ key: 'voyage-plan-id', label: 'Voyage Plan ID', value: `#${assignment.voyagePlanId}` },
			{ key: 'start-date', label: 'Start Date', value: formatDate(assignment.startDate) },
			{ key: 'end-date', label: 'End Date', value: formatDate(assignment.endDate) },
			{ key: 'assigned-at', label: 'Assigned At', value: formatDate(assignment.assignedAt) },
			{ key: 'assigned-by', label: 'Assigned By', value: getAssignmentUser(assignment) },
			{ key: 'progress', label: 'Progress', value: formatNumber(selectedProgress, 2, '%') },
			{
				key: 'checkpoints',
				label: 'Checkpoints',
				value: `${checkpointSummary.completed} completed · ${checkpointSummary.skipped} skipped · ${checkpointSummary.pending} pending`
			}
		];
	}

	function buildHistoryRows(items) {
		return items.map((item, index) => ({
			...item,
			key: item.id ?? index,
			startDateLabel: formatDate(item.startDate),
			endDateLabel: formatDate(item.endDate),
			assignedAtLabel: formatDate(item.assignedAt),
			userLabel: getAssignmentUser(item)
		}));
	}
</script>

<section class="voyage-vessel-page">
	<VoyagePlanHeader
		vesselName={selectedVesselName}
		{loading}
		disabled={!(selectedVesselId || $selectedVesselIdStore) || loading}
		onRefresh={() => loadVesselVoyageData(selectedVesselId || $selectedVesselIdStore, 1)}
	/>

	{#if errorMessage}
		<div class="status-box error-box">{errorMessage}</div>
	{/if}

	{#if successMessage}
		<div class="status-box success-box">{successMessage}</div>
	{/if}

	{#if loading}
		<LoadingSkeleton label="Loading vessel voyage plan page" variant="voyage-plan-vessel" />
	{:else if !canView}
		<div class="status-box error-box">
			This user does not have the required permission: <b>view_voyage_plan_vessel</b>.
		</div>
	{:else}
		<VoyagePlanSummary
			statusLabel={activeStatusLabel}
			{routePointCount}
			progress={selectedProgress}
			progressLabel={formatNumber(selectedProgress, 2, '%')}
			distanceLabel={formatNumber(totalDistanceNm, 2, ' NM')}
			averageSpeedLabel={averageSpeedKn === null ? '-' : formatNumber(averageSpeedKn, 2, ' kn')}
			voyageType={assignmentType}
		/>

		<section class="main-grid">
			<VoyagePlanMapPanel
				bind:mapContainer
				planName={currentPlan?.voyageName || 'No Active Route'}
				{routePointCount}
				assetsCount={assets.length}
				{assetsLoading}
				{assetsError}
				activeAssignment={Boolean(activeAssignment)}
				{activeLoading}
				{detailLoading}
				{actualTripLoading}
				{actualTripError}
				actualTripLoaded={Boolean(actualTrip)}
				actualTripPointCount={actualTripLatLngs.length}
				actualTripDistanceLabel={actualTrip?.totalActualDistanceNm == null
					? '-'
					: formatNumber(actualTrip.totalActualDistanceNm, 2, ' NM')}
				{active}
				{zones}
				legendTypes={assetLegendTypes}
				onFit={fitMap}
				onShowActivePlan={showActivePlan}
				onRetryActualTrip={loadActualTrip}
			/>

			<VoyagePlanDetailPanel
				voyageName={selectedAssignment?.voyagePlan?.voyageName || '-'}
				rows={detailRows}
				{detailLoading}
				{isSelectedActiveAssignment}
				{canEndActiveVoyage}
				actionLoading={voyageActionLoading}
				onCancel={cancelActiveVoyageAssignment}
				onEnd={endActiveVoyageAssignment}
			/>
		</section>

		<VoyagePlanRouteTable
			rows={routeRows}
			totalDistanceLabel={formatNumber(totalDistanceNm, 2, ' NM')}
			actionLoading={voyageActionLoading}
			onComplete={openManualComplete}
		/>

		<VoyagePlanHistoryTable
			rows={historyRows}
			{pagination}
			{historyLoading}
			{detailLoading}
			{selectedHistoryId}
			search={historySearch}
			onSearch={handleHistorySearch}
			onClearSearch={clearHistorySearch}
			onView={openHistoryDetail}
			onPrev={() => loadHistory(selectedVesselId, page - 1)}
			onNext={() => loadHistory(selectedVesselId, page + 1)}
		/>
	{/if}

	{#if manualCompleteTarget}
		<VoyagePlanCompleteDialog
			order={manualCompleteTarget.order}
			vesselName={manualCompleteTarget.vesselName}
			loading={Boolean(voyageActionLoading)}
			error={manualCompleteError}
			onClose={closeManualComplete}
			onConfirm={completeCheckpointManually}
		/>
	{/if}
</section>
