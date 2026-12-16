import { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { ArrowDownLeft, MessageCircle, Phone, Truck } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { DjelfaMapTracker } from './components/DjelfaMapTracker';
import { OrderBuilder } from './components/OrderBuilder';
import {
  BRAND_INFO,
  calculateMapDeliveryCost,
  type MapPoint,
  type RouteMetrics,
  type ServiceTypeId,
} from './data/djelfaData';

function parseTrackingParams(): {
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  progress: number;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const pLat = Number(params.get('pLat'));
    const pLng = Number(params.get('pLng'));
    const pName = params.get('pName') || 'نقطة الانطلاق';
    const dLat = Number(params.get('dLat'));
    const dLng = Number(params.get('dLng'));
    const dName = params.get('dName') || 'نقطة الوصول (الزبون)';
    const prog = Number(params.get('prog'));

    const pickup =
      Number.isFinite(pLat) && Number.isFinite(pLng) && pLat !== 0 && pLng !== 0
        ? { lat: pLat, lng: pLng, label: pName }
        : null;
    const dropoff =
      Number.isFinite(dLat) && Number.isFinite(dLng) && dLat !== 0 && dLng !== 0
        ? { lat: dLat, lng: dLng, label: dName }
        : null;
    const progress = Number.isFinite(prog) ? Math.max(0, Math.min(100, prog)) : 35;

    return { pickup, dropoff, progress };
  } catch {
    return { pickup: null, dropoff: null, progress: 35 };
  }
}

export default function App() {
  const initialParams = useMemo(() => parseTrackingParams(), []);

  const [pickup, setPickup] = useState<MapPoint | null>(initialParams.pickup);
  const [dropoff, setDropoff] = useState<MapPoint | null>(initialParams.dropoff);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [courierProgress, setCourierProgress] = useState<number>(initialParams.progress);

  const [serviceId, setServiceId] = useState<ServiceTypeId>('orders');
  const [urgency, setUrgency] = useState<'standard' | 'express'>('standard');
  const [parcelSize, setParcelSize] = useState<'light' | 'medium'>('light');
  const [posterError, setPosterError] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const calculatedCost = useMemo(() => {
    if (!routeMetrics) return null;
    return calculateMapDeliveryCost(
      routeMetrics.distanceMeters,
      routeMetrics.durationMillis,
      serviceId,
      urgency,
      parcelSize
    );
  }, [routeMetrics, serviceId, urgency, parcelSize]);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="ar"
      region="DZ"
      libraries={['routes', 'places', 'marker']}
    >
      <div id="top" className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
        {quotaExceeded && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
          >
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Top Bar Contract: 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-neutral-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Adopted Brand Logo + Single-Line Wordmark */}
            <a
              href="#top"
              className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-neutral-900 whitespace-nowrap shrink-0"
            >
              <BrandLogo className="w-8 h-8 shrink-0" />
              <span>{BRAND_INFO.nameAr}</span>
            </a>

            {/* Zone 2: Concise single-line nav links */}
            <nav
              aria-label="التنقل الرئيسي"
              className="hidden md:flex items-center gap-6 text-sm font-medium text-neutral-600"
            >
              <a
                href="#map-tracker"
                className="hover:text-neutral-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                خريطة الجلفة والتتبع
              </a>
              <a
                href="#order"
                className="hover:text-neutral-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                اطلب توصيل وحساب التكلفة
              </a>
              <a
                href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-neutral-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                تواصل واتساب
              </a>
            </nav>

            {/* Zone 3: 1 Primary CTA */}
            <div className="flex items-center shrink-0">
              <a
                href={BRAND_INFO.phoneHref}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 font-mono tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{BRAND_INFO.phoneDisplay}</span>
              </a>
            </div>
          </div>
        </header>

        <main className="flex-1">
          {/* Hero Split Section */}
          <section className="py-10 sm:py-14 bg-white">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-neutral-500 mb-4">
                    <span className="font-semibold text-red-700">{BRAND_INFO.municipality}</span>
                    <span aria-hidden="true">·</span>
                    <span>مفتوح بدون تسجيل دخول</span>
                    <span aria-hidden="true">·</span>
                    <span>تتبع مباشر على الخريطة</span>
                  </div>

                  <h1 className="font-display text-[clamp(2rem,3.8vw,3.25rem)] font-extrabold text-neutral-900 leading-[1.2] tracking-tight [text-wrap:balance]">
                    {BRAND_INFO.sloganPrimary}
                  </h1>

                  <p className="mt-5 text-base sm:text-lg text-neutral-600 leading-relaxed max-w-xl">
                    {BRAND_INFO.sloganSecondary}. حدّد نقطة الانطلاق ونقطة الوصول مباشرة على خريطة
                    بلدية الجلفة، احسب تكلفة التوصيل فوراً، وتابع مستوى تحرك المندوب إليك لحظة بلحظة.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <a
                      href="#map-tracker"
                      className="min-h-[48px] px-6 py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-display font-bold text-base transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <span>حدّد المسار على خريطة الجلفة</span>
                      <ArrowDownLeft className="w-4 h-4 shrink-0" />
                    </a>

                    <a
                      href="#order"
                      className="min-h-[48px] px-5 py-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-900 font-medium text-sm transition-colors inline-flex items-center whitespace-nowrap"
                    >
                      أرسل طلب توصيل
                    </a>
                  </div>

                  <div className="mt-8 pt-6 border-t border-neutral-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-neutral-500">
                    <span>{BRAND_INFO.hours}</span>
                    <span aria-hidden="true">·</span>
                    <a
                      href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-medium hover:underline inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واتساب {BRAND_INFO.phoneDisplay}</span>
                    </a>
                  </div>
                </div>

                {/* User's Poster Visual */}
                <div className="lg:col-span-6">
                  <div className="h-full min-h-[300px] rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-100 relative">
                    {!posterError ? (
                      <img
                        src={`${import.meta.env.BASE_URL}assets/aistudio/image_31041394_d6e8ccdf.png`}
                        alt="ملصق خدمة التوصيل مع مختار داخل بلدية الجلفة - 0696940390"
                        referrerPolicy="no-referrer"
                        onError={() => setPosterError(true)}
                        className="w-full h-full object-cover object-center lg:max-h-[440px]"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center p-8 text-center bg-neutral-900 text-white">
                        <Truck className="w-12 h-12 text-red-500 mb-4" />
                        <p className="font-display text-xl font-bold">{BRAND_INFO.nameAr}</p>
                        <p className="text-sm text-neutral-300 mt-1">{BRAND_INFO.municipality}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 4-Column Summary Strip */}
              <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 sm:p-5 rounded-xl border border-neutral-200 bg-neutral-50/70">
                  <p className="text-xs text-neutral-500 mb-1">01. كل ما تحتاجه</p>
                  <p className="font-display text-sm sm:text-base font-bold text-neutral-900">
                    طلبات، طرود، وحاجيات
                  </p>
                  <p className="text-xs text-neutral-600 mt-1">
                    خدمة مفتوحة ومباشرة دون تسجيل حساب.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-xl border border-neutral-200 bg-neutral-50/70">
                  <p className="text-xs text-neutral-500 mb-1">02. خريطة بلدية الجلفة</p>
                  <p className="font-display text-sm sm:text-base font-bold text-neutral-900">
                    انطلاق ووصول بدقة
                  </p>
                  <p className="text-xs text-neutral-600 mt-1">
                    اختر أي نقطة على الخريطة أو عبر GPS.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-xl border border-neutral-200 bg-neutral-50/70">
                  <p className="text-xs text-neutral-500 mb-1">03. حركة المندوب</p>
                  <p className="font-display text-sm sm:text-base font-bold text-neutral-900">
                    تتبع مباشر للزبون
                  </p>
                  <p className="text-xs text-neutral-600 mt-1">
                    معرفة مستوى اقتراب مختار والمسافة المتبقية.
                  </p>
                </div>

                <div className="p-4 sm:p-5 rounded-xl border border-neutral-200 bg-neutral-50/70">
                  <p className="text-xs text-neutral-500 mb-1">04. تسعيرة شفافة</p>
                  <p className="font-display text-sm sm:text-base font-bold text-neutral-900 tabular-nums">
                    تبدأ من 150 دج
                  </p>
                  <p className="text-xs text-neutral-600 mt-1">
                    حساب تلقائي حسب مسافة المسار الحقيقية.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Google Maps Djelfa + Pickup/Dropoff + Live Movement */}
          <DjelfaMapTracker
            pickup={pickup}
            dropoff={dropoff}
            onPickupChange={setPickup}
            onDropoffChange={setDropoff}
            routeMetrics={routeMetrics}
            onRouteMetricsChange={setRouteMetrics}
            courierProgress={courierProgress}
            onCourierProgressChange={setCourierProgress}
            estimatedCostDzd={calculatedCost ? calculatedCost.totalDzd : null}
          />

          {/* Open Order Builder & Cost Breakdown */}
          <OrderBuilder
            pickup={pickup}
            dropoff={dropoff}
            serviceId={serviceId}
            urgency={urgency}
            parcelSize={parcelSize}
            onServiceChange={setServiceId}
            onUrgencyChange={setUrgency}
            onParcelSizeChange={setParcelSize}
            cost={calculatedCost}
            courierProgress={courierProgress}
          />
        </main>

        {/* Quiet Footer */}
        <footer className="bg-white border-t border-neutral-200 py-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <BrandLogo className="w-9 h-9 shrink-0" />
              <div>
                <p className="font-display text-base font-bold text-neutral-900">
                  {BRAND_INFO.nameAr} · {BRAND_INFO.municipality}
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {BRAND_INFO.hours} · تطبيق توصيل مفتوح بدون تسجيل
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-sm text-neutral-600">
              <a href="#map-tracker" className="hover:text-neutral-900 transition-colors">
                خريطة الجلفة
              </a>
              <a href="#order" className="hover:text-neutral-900 transition-colors">
                اطلب توصيل
              </a>
              <a
                href={BRAND_INFO.phoneHref}
                className="font-mono font-semibold tabular-nums text-neutral-900 hover:text-red-700 transition-colors"
              >
                {BRAND_INFO.phoneDisplay}
              </a>
            </div>
          </div>
        </footer>
      </div>
    </APIProvider>
  );
}
