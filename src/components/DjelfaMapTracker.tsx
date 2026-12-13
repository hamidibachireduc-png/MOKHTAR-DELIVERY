/// <reference types="google.maps" />
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  type MapMouseEvent,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Check,
  Copy,
  Crosshair,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Search,
  Share2,
} from 'lucide-react';
import {
  DJELFA_MAP_CENTER,
  DJELFA_NEIGHBORHOOD_QUERIES,
  type MapPoint,
  type RouteMetrics,
} from '../data/djelfaData';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return (
    text.includes('429') ||
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('Quota')
  );
}

function toLatLngLiteral(
  pt: google.maps.LatLng | google.maps.LatLngLiteral
): { lat: number; lng: number } {
  const latVal = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lngVal = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return { lat: latVal, lng: lngVal };
}

function interpolateAlongPath(
  path: Array<{ lat: number; lng: number }>,
  progressPct: number
): { lat: number; lng: number } | null {
  if (path.length === 0) return null;
  if (path.length === 1 || progressPct <= 0) return path[0];
  if (progressPct >= 100) return path[path.length - 1];

  const totalSegments = path.length - 1;
  const scaled = (progressPct / 100) * totalSegments;
  const idx = Math.min(totalSegments - 1, Math.floor(scaled));
  const frac = scaled - idx;

  const a = path[idx];
  const b = path[idx + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * frac,
    lng: a.lng + (b.lng - a.lng) * frac,
  };
}

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

interface RouteControllerProps {
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  onRouteComputed: (metrics: RouteMetrics | null) => void;
  onRouteError: (message: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

function RouteController({
  pickup,
  dropoff,
  onRouteComputed,
  onRouteError,
  onLoadingChange,
}: RouteControllerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteErrorRef = useRef(onRouteError);
  const onLoadingChangeRef = useRef(onLoadingChange);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteErrorRef.current = onRouteError;
    onLoadingChangeRef.current = onLoadingChange;
  });

  const originLat = pickup?.lat ?? null;
  const originLng = pickup?.lng ?? null;
  const destLat = dropoff?.lat ?? null;
  const destLng = dropoff?.lng ?? null;

  useEffect(() => {
    if (originLat === null || originLng === null || destLat === null || destLng === null) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      onRouteComputedRef.current(null);
      onRouteErrorRef.current(null);
      onLoadingChangeRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat.toFixed(5)},${originLng.toFixed(5)}->${destLat.toFixed(
      5
    )},${destLng.toFixed(5)}`;

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onLoadingChangeRef.current(true);
    onRouteErrorRef.current(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        if (!routes || routes.length === 0) {
          onRouteComputedRef.current(null);
          onRouteErrorRef.current('لم يتم العثور على مسار بين النقطتين.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#C81E1E',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const pathPoints = (primaryRoute.path ?? []).map(toLatLngLiteral);
        onRouteComputedRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          path: pathPoints,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        // Graceful fallback geodesic distance so cost calculation never blocks
        const fallbackDist = haversineMeters(
          { lat: originLat, lng: originLng },
          { lat: destLat, lng: destLng }
        );
        onRouteComputedRef.current({
          distanceMeters: Math.round(fallbackDist * 1.25),
          durationMillis: Math.round((fallbackDist / 400) * 60000),
          path: [
            { lat: originLat, lng: originLng },
            { lat: destLat, lng: destLng },
          ],
        });
        onRouteErrorRef.current(
          'تم حساب المسافة التقديرية مباشرة بين النقطتين لتعذر جلب تفاصيل المسار من الشبكة.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

interface DjelfaMapTrackerProps {
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  onPickupChange: (point: MapPoint) => void;
  onDropoffChange: (point: MapPoint) => void;
  routeMetrics: RouteMetrics | null;
  onRouteMetricsChange: (metrics: RouteMetrics | null) => void;
  courierProgress: number;
  onCourierProgressChange: (pct: number) => void;
  estimatedCostDzd: number | null;
}

const MOVEMENT_STAGES = [
  { pct: 0, label: 'في نقطة الانطلاق', desc: 'استلام الطلب من البداية' },
  { pct: 35, label: 'في الطريق', desc: 'المندوب يتقدم عبر أحياء الجلفة' },
  { pct: 70, label: 'اقترب من الزبون', desc: 'أقل من دقائق للوصول إليك' },
  { pct: 100, label: 'وصل للموقع', desc: 'مختار أمام نقطة التسليم' },
];

export function DjelfaMapTracker({
  pickup,
  dropoff,
  onPickupChange,
  onDropoffChange,
  routeMetrics,
  onRouteMetricsChange,
  courierProgress,
  onCourierProgressChange,
  estimatedCostDzd,
}: DjelfaMapTrackerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [selectionMode, setSelectionMode] = useState<'pickup' | 'dropoff'>('pickup');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [liveGpsPos, setLiveGpsPos] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false);

  const watchIdRef = useRef<number | null>(null);

  // Stop simulation when reaching 100%
  useEffect(() => {
    if (!isSimulating) return;
    const timer = window.setInterval(() => {
      onCourierProgressChange(
        courierProgress >= 100 ? 100 : Math.min(100, courierProgress + 5)
      );
    }, 600);
    if (courierProgress >= 100) {
      setIsSimulating(false);
    }
    return () => window.clearInterval(timer);
  }, [isSimulating, courierProgress, onCourierProgressChange]);

  // Cleanup GPS watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      const point: MapPoint = {
        lat: latLng.lat,
        lng: latLng.lng,
        label:
          selectionMode === 'pickup'
            ? `نقطة محددة على الخريطة (${latLng.lat.toFixed(4)}, ${latLng.lng.toFixed(4)})`
            : `موقع الزبون على الخريطة (${latLng.lat.toFixed(4)}, ${latLng.lng.toFixed(4)})`,
      };
      if (selectionMode === 'pickup') {
        onPickupChange(point);
        setSelectionMode('dropoff');
      } else {
        onDropoffChange(point);
      }
    },
    [selectionMode, onPickupChange, onDropoffChange]
  );

  const searchPlaceInDjelfa = useCallback(
    async (queryText: string, targetMode: 'pickup' | 'dropoff' = selectionMode) => {
      const trimmed = queryText.trim();
      if (!trimmed) return;
      if (!placesLib) {
        setSearchError('مكتبة البحث قيد التحميل، حاول بعد لحظة.');
        return;
      }

      setIsSearching(true);
      setSearchError(null);

      try {
        const textQuery = trimmed.includes('الجلفة') ? trimmed : `${trimmed}، الجلفة، الجزائر`;
        const { places } = await placesLib.Place.searchByText({
          textQuery,
          fields: ['displayName', 'location', 'formattedAddress'],
          locationBias: {
            center: DJELFA_MAP_CENTER,
            radius: 15000,
          },
          maxResultCount: 1,
        });

        const found = places?.[0];
        const foundLocation = found?.location;
        if (!found || !foundLocation) {
          setSearchError('لم يتم العثور على هذا الموقع داخل الجلفة. يمكنك النقر مباشرة على الخريطة.');
          setIsSearching(false);
          return;
        }

        const coords = toLatLngLiteral(foundLocation);
        const label = found.displayName || trimmed;
        const point: MapPoint = { lat: coords.lat, lng: coords.lng, label };

        if (targetMode === 'pickup') {
          onPickupChange(point);
        } else {
          onDropoffChange(point);
        }

        if (map) {
          map.panTo(coords);
          map.setZoom(14);
        }
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setSearchError('تعذر البحث عن المكان حالياً. انقر مباشرة على الخريطة لتحديد النقطة.');
      } finally {
        setIsSearching(false);
      }
    },
    [placesLib, selectionMode, onPickupChange, onDropoffChange, map]
  );

  const handleUseMyLocationAsDropoff = () => {
    if (!navigator.geolocation) {
      setGpsError('متصفحك لا يدعم تحديد الموقع الجغرافي GPS.');
      return;
    }
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        onDropoffChange({
          lat: coords.lat,
          lng: coords.lng,
          label: 'موقعي الحالي (GPS)',
        });
        if (map) {
          map.panTo(coords);
          map.setZoom(15);
        }
      },
      () => {
        setGpsError('تعذر الوصول لموقعك الحالي. تأكد من السماح للمتصفح أو انقر على الخريطة.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const toggleLiveCourierGps = () => {
    if (gpsActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsActive(false);
      setLiveGpsPos(null);
      return;
    }

    if (!navigator.geolocation) {
      setGpsError('المتصفح لا يدعم البث المباشر للموقع.');
      return;
    }

    setGpsError(null);
    setIsSimulating(false);
    setGpsActive(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLiveGpsPos(current);

        // Compute real progress toward dropoff if pickup & dropoff exist
        if (pickup && dropoff) {
          const totalDist = Math.max(100, haversineMeters(pickup, dropoff));
          const remaining = haversineMeters(current, dropoff);
          const pct = Math.max(0, Math.min(100, Math.round((1 - remaining / totalDist) * 100)));
          onCourierProgressChange(pct);
        }
      },
      () => {
        setGpsError('تعذر تفعيل GPS المندوب. يمكنك استخدام شريط مستوى التحرك يدوياً.');
        setGpsActive(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000 }
    );
  };

  const courierPosition = useMemo(() => {
    if (gpsActive && liveGpsPos) return liveGpsPos;
    if (routeMetrics && routeMetrics.path.length > 0) {
      return interpolateAlongPath(routeMetrics.path, courierProgress);
    }
    if (pickup && dropoff) {
      return interpolateAlongPath([pickup, dropoff], courierProgress);
    }
    return pickup ?? null;
  }, [gpsActive, liveGpsPos, routeMetrics, courierProgress, pickup, dropoff]);

  const remainingDistanceKm = useMemo(() => {
    if (!routeMetrics) return null;
    const remMeters = Math.max(0, routeMetrics.distanceMeters * (1 - courierProgress / 100));
    return Number((remMeters / 1000).toFixed(1));
  }, [routeMetrics, courierProgress]);

  const remainingEtaMins = useMemo(() => {
    if (!routeMetrics) return null;
    const totalMins = Math.max(4, Math.round(routeMetrics.durationMillis / 60000) + 5);
    return Math.max(0, Math.round(totalMins * (1 - courierProgress / 100)));
  }, [routeMetrics, courierProgress]);

  const currentStage = useMemo(() => {
    if (courierProgress >= 95) return MOVEMENT_STAGES[3];
    if (courierProgress >= 60) return MOVEMENT_STAGES[2];
    if (courierProgress >= 20) return MOVEMENT_STAGES[1];
    return MOVEMENT_STAGES[0];
  }, [courierProgress]);

  const buildShareTrackingUrl = () => {
    const url = new URL(window.location.href);
    url.search = '';
    if (pickup) {
      url.searchParams.set('pLat', pickup.lat.toFixed(5));
      url.searchParams.set('pLng', pickup.lng.toFixed(5));
      url.searchParams.set('pName', pickup.label);
    }
    if (dropoff) {
      url.searchParams.set('dLat', dropoff.lat.toFixed(5));
      url.searchParams.set('dLng', dropoff.lng.toFixed(5));
      url.searchParams.set('dName', dropoff.label);
    }
    url.searchParams.set('prog', String(courierProgress));
    return url.toString();
  };

  const handleCopyTrackingLink = async () => {
    const link = buildShareTrackingUrl();
    try {
      await navigator.clipboard.writeText(link);
      setCopiedTrackingLink(true);
      setTimeout(() => setCopiedTrackingLink(false), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section id="map-tracker" className="py-12 md:py-16 bg-neutral-50 border-t border-neutral-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-red-700 mb-1.5">
              خريطة بلدية الجلفة · نقطة الانطلاق والوصول والتتبع المباشر
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 [text-wrap:balance]">
              حدّد المسار على خريطة الجلفة وتابع مستوى تحرك المندوب إليك
            </h2>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-white rounded-xl border border-neutral-200 self-start"
            role="group"
            aria-label="وضع التحديد على الخريطة"
          >
            <button
              type="button"
              onClick={() => setSelectionMode('pickup')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                selectionMode === 'pickup'
                  ? 'bg-neutral-900 text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              تحديد نقطة الانطلاق (أ)
            </button>
            <button
              type="button"
              onClick={() => setSelectionMode('dropoff')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                selectionMode === 'dropoff'
                  ? 'bg-red-700 text-white'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              تحديد نقطة الوصول / الزبون (ب)
            </button>
          </div>
        </div>

        {/* Search + Quick Neighborhood Bar */}
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 mb-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void searchPlaceInDjelfa(searchQuery);
                  }
                }}
                placeholder={
                  selectionMode === 'pickup'
                    ? 'ابحث عن نقطة الانطلاق في الجلفة (مثال: صيدلية، مطعم، حي 5 جويلية)...'
                    : 'ابحث عن نقطة الوصول في الجلفة (مثال: حي بوتريفيس، القطب الحضري)...'
                }
                className="w-full min-h-[44px] pr-10 pl-4 py-2 rounded-xl border border-neutral-300 bg-neutral-50 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-600 focus:bg-white"
              />
              <Search className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <button
              type="button"
              disabled={isSearching}
              onClick={() => void searchPlaceInDjelfa(searchQuery)}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isSearching ? 'جاري البحث...' : 'بحث في الجلفة'}
            </button>

            <button
              type="button"
              onClick={handleUseMyLocationAsDropoff}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-900 text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Crosshair className="w-4 h-4 text-red-700 shrink-0" />
              <span>موقعي الحالي (GPS)</span>
            </button>
          </div>

          {/* Quick Djelfa neighborhoods resolved via Places API */}
          <div className="mt-3 pt-3 border-t border-neutral-100 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-neutral-500 ml-2">أحياء الجلفة السريعة:</span>
            {DJELFA_NEIGHBORHOOD_QUERIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setSearchQuery(q.replace('، الجلفة', ''));
                  void searchPlaceInDjelfa(q);
                }}
                className="px-2.5 py-1 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs text-neutral-700 transition-colors"
              >
                {q.replace('، الجلفة', '')}
              </button>
            ))}
          </div>

          {(searchError || gpsError) && (
            <p className="mt-2.5 text-xs text-red-700">{searchError || gpsError}</p>
          )}
        </div>

        {/* Map + Live Courier Movement Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Google Map Container */}
          <div className="lg:col-span-8 bg-white border border-neutral-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="relative w-full h-[430px] lg:h-[520px]">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={DJELFA_MAP_CENTER}
                defaultZoom={13}
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onClick={handleMapClick}
                className="w-full h-full"
              >
                <RouteController
                  pickup={pickup}
                  dropoff={dropoff}
                  onRouteComputed={onRouteMetricsChange}
                  onRouteError={setRouteError}
                  onLoadingChange={setRouteLoading}
                />

                {pickup && (
                  <AdvancedMarker position={{ lat: pickup.lat, lng: pickup.lng }} title={pickup.label}>
                    <Pin background="#171717" borderColor="#000000" glyphColor="#FFFFFF" scale={1.1}>
                      <span className="text-xs font-bold">أ</span>
                    </Pin>
                  </AdvancedMarker>
                )}

                {dropoff && (
                  <AdvancedMarker
                    position={{ lat: dropoff.lat, lng: dropoff.lng }}
                    title={dropoff.label}
                  >
                    <Pin background="#C81E1E" borderColor="#991B1B" glyphColor="#FFFFFF" scale={1.15}>
                      <span className="text-xs font-bold">ب</span>
                    </Pin>
                  </AdvancedMarker>
                )}

                {courierPosition && (
                  <AdvancedMarker
                    position={courierPosition}
                    title="موقع المندوب مختار الحالي"
                    zIndex={50}
                  >
                    <div className="flex flex-col items-center -translate-y-1">
                      <div className="px-2.5 py-1 rounded-lg bg-neutral-900 text-white text-[11px] font-bold shadow-md border border-white whitespace-nowrap mb-1">
                        مختار · {courierProgress}%
                      </div>
                      <div className="w-9 h-9 rounded-full bg-red-700 border-2 border-white shadow-lg flex items-center justify-center text-white">
                        <Navigation className="w-4 h-4" />
                      </div>
                    </div>
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </div>

            <div className="px-4 py-3 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
              <span>
                انقر على الخريطة لتعيين{' '}
                <strong className="text-neutral-900">
                  {selectionMode === 'pickup' ? 'نقطة الانطلاق (أ)' : 'نقطة الوصول (ب)'}
                </strong>
              </span>
              {routeLoading && <span className="text-red-700 font-medium">جاري حساب المسار...</span>}
              {routeError && <span className="text-amber-700">{routeError}</span>}
            </div>
          </div>

          {/* Right/Start Column: Route Summary + Courier Movement Level */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {/* Pickup / Dropoff Summary & Distance Cost */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-5">
              <h3 className="font-display text-base font-bold text-neutral-900 mb-4">
                نقاط المسار والتكلفة المحسوبة
              </h3>

              <div className="space-y-3 text-sm">
                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="flex items-center justify-between text-xs text-neutral-500 mb-1">
                    <span>نقطة الانطلاق (أ)</span>
                    <button
                      type="button"
                      onClick={() => setSelectionMode('pickup')}
                      className="text-neutral-900 font-semibold hover:underline"
                    >
                      تعديل
                    </button>
                  </div>
                  <p className="font-medium text-neutral-900 truncate">
                    {pickup ? pickup.label : 'اختر من الخريطة أو ابحث أعلاه'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="flex items-center justify-between text-xs text-neutral-500 mb-1">
                    <span>نقطة الوصول / الزبون (ب)</span>
                    <button
                      type="button"
                      onClick={() => setSelectionMode('dropoff')}
                      className="text-red-700 font-semibold hover:underline"
                    >
                      تعديل
                    </button>
                  </div>
                  <p className="font-medium text-neutral-900 truncate">
                    {dropoff ? dropoff.label : 'اختر موقعك من الخريطة أو عبر GPS'}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-neutral-200 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[11px] text-neutral-500">المسافة</div>
                  <div className="font-mono text-base font-bold tabular-nums text-neutral-900">
                    {routeMetrics ? `${(routeMetrics.distanceMeters / 1000).toFixed(1)} كم` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500">الزمن التقديري</div>
                  <div className="font-mono text-base font-bold tabular-nums text-neutral-900">
                    {routeMetrics
                      ? `${Math.max(4, Math.round(routeMetrics.durationMillis / 60000) + 5)} د`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500">التكلفة</div>
                  <div className="font-mono text-base font-bold tabular-nums text-red-700">
                    {estimatedCostDzd !== null ? `${estimatedCostDzd} دج` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Movement Level toward Customer */}
            <div className="bg-neutral-900 text-white rounded-2xl p-5 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-base font-bold text-white">
                    مستوى تحرك المندوب إليك
                  </h3>
                  <span className="font-mono text-sm font-bold tabular-nums text-amber-300">
                    {courierProgress}%
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden mb-3">
                  <div
                    className="h-full bg-red-600 transition-all duration-300"
                    style={{ width: `${courierProgress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-neutral-300 mb-4">
                  <span className="font-semibold text-white">{currentStage.label}</span>
                  {remainingDistanceKm !== null && remainingEtaMins !== null && (
                    <span className="font-mono tabular-nums text-neutral-400">
                      متبقي {remainingDistanceKm} كم · {remainingEtaMins} د
                    </span>
                  )}
                </div>

                {/* Manual / Courier Stage Controls */}
                <label htmlFor="courier-progress-slider" className="block text-[11px] text-neutral-400 mb-1.5">
                  تحديث مستوى التحرك يدوياً أو عبر GPS المندوب:
                </label>
                <input
                  id="courier-progress-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={courierProgress}
                  onChange={(e) => {
                    setIsSimulating(false);
                    onCourierProgressChange(Number(e.target.value));
                  }}
                  className="w-full accent-red-600 cursor-pointer mb-3"
                />

                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (courierProgress >= 100) onCourierProgressChange(0);
                      setIsSimulating((prev) => !prev);
                    }}
                    disabled={!pickup || !dropoff}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-xs font-medium text-white flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isSimulating ? 'إيقاف الحركة' : 'معاينة التحرك'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsSimulating(false);
                      onCourierProgressChange(0);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs font-medium text-neutral-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إعادة للبداية</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={toggleLiveCourierGps}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 mb-3 ${
                    gpsActive
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700 border border-neutral-700'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    {gpsActive ? 'بث موقع المندوب الحقيقي مفعّل (إيقاف)' : 'ربط GPS المندوب الحي على الخريطة'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyTrackingLink}
                disabled={!pickup || !dropoff}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-neutral-900 hover:bg-neutral-100 disabled:opacity-40 text-xs font-bold transition-colors flex items-center justify-center gap-2"
              >
                {copiedTrackingLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>تم نسخ رابط التتبع لإرساله للزبون</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>نسخ رابط تتبع هذا المسار للزبون</span>
                    <Copy className="w-3.5 h-3.5 text-neutral-500" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
