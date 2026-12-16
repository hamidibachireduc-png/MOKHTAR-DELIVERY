import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Zap,
} from 'lucide-react';
import {
  BRAND_INFO,
  QUICK_ERRAND_PRESETS,
  SERVICE_OPTIONS,
  buildWhatsAppOrderMessage,
  type CalculatedCost,
  type LocalOrderRecord,
  type MapPoint,
  type ServiceTypeId,
} from '../data/djelfaData';

const STORAGE_KEY = 'mokhtar_djelfa_orders_v2';

interface OrderBuilderProps {
  pickup: MapPoint | null;
  dropoff: MapPoint | null;
  serviceId: ServiceTypeId;
  urgency: 'standard' | 'express';
  parcelSize: 'light' | 'medium';
  onServiceChange: (id: ServiceTypeId) => void;
  onUrgencyChange: (u: 'standard' | 'express') => void;
  onParcelSizeChange: (s: 'light' | 'medium') => void;
  cost: CalculatedCost | null;
  courierProgress: number;
}

function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-().]/g, '');
}

function isValidAlgerianPhone(raw: string): boolean {
  const cleaned = normalizePhone(raw);
  return /^0[567]\d{8}$/.test(cleaned) || /^\+213[567]\d{8}$/.test(cleaned);
}

export function OrderBuilder({
  pickup,
  dropoff,
  serviceId,
  urgency,
  parcelSize,
  onServiceChange,
  onUrgencyChange,
  onParcelSizeChange,
  cost,
  courierProgress,
}: OrderBuilderProps) {
  const [details, setDetails] = useState('');
  const [addressNote, setAddressNote] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<LocalOrderRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [recentOrders, setRecentOrders] = useState<LocalOrderRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentOrders.slice(0, 5)));
    } catch {
      // Ignore storage quota errors
    }
  }, [recentOrders]);

  const activeService = useMemo(
    () => SERVICE_OPTIONS.find((s) => s.id === serviceId) ?? SERVICE_OPTIONS[0],
    [serviceId]
  );

  const fallbackCost: CalculatedCost = useMemo(() => {
    if (cost) return cost;
    const baseFareDzd = 150;
    const serviceFeeDzd = activeService.baseAddOnDzd;
    const urgencyFeeDzd = urgency === 'express' ? 100 : 0;
    const sizeFeeDzd = parcelSize === 'medium' ? 50 : 0;
    return {
      baseFareDzd,
      distanceFeeDzd: 0,
      serviceFeeDzd,
      urgencyFeeDzd,
      sizeFeeDzd,
      totalDzd: baseFareDzd + serviceFeeDzd + urgencyFeeDzd + sizeFeeDzd,
      distanceKm: 0,
      etaMinutes: urgency === 'express' ? 15 : 25,
    };
  }, [cost, activeService.baseAddOnDzd, urgency, parcelSize]);

  const handleAppendPreset = (preset: string) => {
    setDetails((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.includes(preset)) return trimmed;
      return `${trimmed}، ${preset}`;
    });
    setFormError(null);
  };

  const buildOrderTrackingUrl = (order: LocalOrderRecord) => {
    const url = new URL(window.location.href);
    url.search = '';
    if (order.pickupCoords) {
      url.searchParams.set('pLat', order.pickupCoords.lat.toFixed(5));
      url.searchParams.set('pLng', order.pickupCoords.lng.toFixed(5));
      url.searchParams.set('pName', order.pickupLabel);
    }
    if (order.dropoffCoords) {
      url.searchParams.set('dLat', order.dropoffCoords.lat.toFixed(5));
      url.searchParams.set('dLng', order.dropoffCoords.lng.toFixed(5));
      url.searchParams.set('dName', order.dropoffLabel);
    }
    url.searchParams.set('prog', String(courierProgress));
    return url.toString();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedDetails = details.trim();
    const trimmedPhone = normalizePhone(phone);

    if (!pickup || !dropoff) {
      setFormError('يرجى تحديد نقطة الانطلاق ونقطة الوصول على خريطة الجلفة أعلاه أولاً.');
      return;
    }

    if (trimmedDetails.length < 4) {
      setFormError('يرجى كتابة تفاصيل الطلب أو الحاجيات المطلوب توصيلها.');
      return;
    }

    if (!isValidAlgerianPhone(trimmedPhone)) {
      setFormError('يرجى إدخال رقم هاتف جزائري صحيح مكون من 10 أرقام (مثال: 0696940390).');
      return;
    }

    setFormError(null);

    const code = `MK-${Math.floor(1000 + Math.random() * 9000)}`;
    const fullDetails = addressNote.trim()
      ? `${trimmedDetails} (تفصيل إضافي: ${addressNote.trim()})`
      : trimmedDetails;

    const record: LocalOrderRecord = {
      code,
      createdAt: new Date().toLocaleTimeString('ar-DZ', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      serviceTitle: activeService.title,
      pickupLabel: pickup.label,
      dropoffLabel: dropoff.label,
      pickupCoords: { lat: pickup.lat, lng: pickup.lng },
      dropoffCoords: { lat: dropoff.lat, lng: dropoff.lng },
      distanceKm: fallbackCost.distanceKm,
      details: fullDetails,
      phone: trimmedPhone,
      customerName: customerName.trim(),
      urgencyLabel: urgency === 'express' ? 'مستعجل' : 'عادي',
      sizeLabel: parcelSize === 'medium' ? 'حجم متوسط' : 'خفيف (دراجة)',
      estimatedFeeDzd: fallbackCost.totalDzd,
      etaMinutes: fallbackCost.etaMinutes,
    };

    setActiveOrder(record);
    setRecentOrders((prev) => [record, ...prev.filter((o) => o.code !== record.code)].slice(0, 5));
  };

  const getWhatsAppHref = (order: LocalOrderRecord) => {
    const trackingUrl = buildOrderTrackingUrl(order);
    const text = buildWhatsAppOrderMessage(order, trackingUrl);
    return `https://wa.me/${BRAND_INFO.whatsappNumber}?text=${encodeURIComponent(text)}`;
  };

  const handleCopySlip = async (order: LocalOrderRecord) => {
    const trackingUrl = buildOrderTrackingUrl(order);
    const text = buildWhatsAppOrderMessage(order, trackingUrl);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const serviceIcon = (id: ServiceTypeId) => {
    switch (id) {
      case 'orders':
        return <ShoppingBag className="w-4 h-4 shrink-0" />;
      case 'parcels':
        return <Package className="w-4 h-4 shrink-0" />;
      case 'shopping':
        return <Truck className="w-4 h-4 shrink-0" />;
      case 'errands':
        return <Zap className="w-4 h-4 shrink-0" />;
    }
  };

  return (
    <section id="order" className="py-16 md:py-20 bg-white border-t border-neutral-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="text-sm font-medium text-red-700 mb-2">
            إرسال الطلب وحاسبة التكلفة التفصيلية
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-neutral-900 [text-wrap:balance]">
            أكمل تفاصيل طلبك وأرسله مباشرة لمختار دون تسجيل
          </h2>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">
            تُحسب التكلفة آلياً بناءً على المسافة الفعلية بين نقطة الانطلاق ونقطة الوصول في بلدية الجلفة.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form Column */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-neutral-50/70 border border-neutral-200 rounded-2xl p-6 sm:p-8"
          >
            {/* 1. Service Type */}
            <div className="mb-7">
              <label className="block text-sm font-bold text-neutral-900 mb-3">
                01. نوع الخدمة
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SERVICE_OPTIONS.map((service) => {
                  const isActive = service.id === serviceId;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => onServiceChange(service.id)}
                      className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-neutral-900 text-white border-neutral-900'
                          : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                      }`}
                    >
                      {serviceIcon(service.id)}
                      <span className="truncate">{service.title}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-xs text-neutral-500">
                {activeService.shortDesc} — {activeService.examples}
              </p>
            </div>

            {/* 2. Linked Map Points Summary */}
            <div className="mb-7">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-bold text-neutral-900">
                  02. نقطتا الانطلاق والوصول المرتبطتان بالخريطة
                </span>
                <a
                  href="#map-tracker"
                  className="text-xs font-semibold text-red-700 hover:underline flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>تعديل على الخريطة</span>
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-neutral-200 bg-white">
                  <div className="text-xs text-neutral-500 mb-1">نقطة الانطلاق (أ)</div>
                  <div className="text-sm font-semibold text-neutral-900 truncate">
                    {pickup ? pickup.label : 'غير محددة — اختر على الخريطة'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-neutral-200 bg-white">
                  <div className="text-xs text-neutral-500 mb-1">نقطة الوصول / الزبون (ب)</div>
                  <div className="text-sm font-semibold text-neutral-900 truncate">
                    {dropoff ? dropoff.label : 'غير محددة — اختر على الخريطة'}
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Details + Quick Presets */}
            <div className="mb-7">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="order-details"
                  className="block text-sm font-bold text-neutral-900"
                >
                  03. تفاصيل الطلب أو المشتريات
                </label>
                {details && (
                  <button
                    type="button"
                    onClick={() => setDetails('')}
                    className="text-xs text-neutral-500 hover:text-neutral-900 transition-colors"
                  >
                    مسح النص
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {QUICK_ERRAND_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAppendPreset(preset)}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
              </div>

              <textarea
                id="order-details"
                rows={3}
                value={details}
                onChange={(e) => {
                  setDetails(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="اكتب واش تحتاج بالتفصيل (مثال: 2 خبز + علبة دواء من صيدلية الساحة، أو استلام طرد من محل...)"
                className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
              />

              <div className="mt-3">
                <label
                  htmlFor="address-landmark"
                  className="block text-xs font-medium text-neutral-600 mb-1.5"
                >
                  ملاحظة إضافية للوصول (اختياري)
                </label>
                <input
                  id="address-landmark"
                  type="text"
                  value={addressNote}
                  onChange={(e) => setAddressNote(e.target.value)}
                  placeholder="مثال: عمارة 4 الطابق الثاني قرب مسجد النور"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>
            </div>

            {/* 4. Speed & Size + Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-7">
              <div>
                <span className="block text-xs font-medium text-neutral-600 mb-1.5">
                  سرعة التوصيل
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-white rounded-xl border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => onUrgencyChange('standard')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      urgency === 'standard'
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    عادي
                  </button>
                  <button
                    type="button"
                    onClick={() => onUrgencyChange('express')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      urgency === 'express'
                        ? 'bg-red-700 text-white'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    مستعجل (+100 دج)
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-neutral-600 mb-1.5">
                  حجم الطلب
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 bg-white rounded-xl border border-neutral-200">
                  <button
                    type="button"
                    onClick={() => onParcelSizeChange('light')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      parcelSize === 'light'
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    خفيف (دراجة)
                  </button>
                  <button
                    type="button"
                    onClick={() => onParcelSizeChange('medium')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      parcelSize === 'medium'
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    متوسط (+50 دج)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-xs font-medium text-neutral-600 mb-1.5"
                >
                  رقم هاتفك للتنسيق <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-phone"
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="07XXXXXXXX"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-neutral-300 bg-white text-sm font-mono text-neutral-900 text-right placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-xs font-medium text-neutral-600 mb-1.5"
                >
                  الاسم أو اللقب (اختياري)
                </label>
                <input
                  id="customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="مثال: عبد القادر"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {formError}
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-display font-bold text-base transition-colors flex items-center justify-center gap-2"
            >
              <span>تأكيد القسيمة وإرسالها لمختار</span>
            </button>
          </form>

          {/* Cost Breakdown & Order Slip Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-neutral-900 text-white rounded-2xl p-6 sm:p-7 border border-neutral-800">
              <div className="flex items-center justify-between text-xs text-neutral-400 mb-4">
                <span>تفصيل تكلفة التوصيل</span>
                <span>الدفع عند الاستلام</span>
              </div>

              <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-neutral-800">
                <div>
                  <span className="font-mono text-3xl sm:text-4xl font-bold tabular-nums text-white">
                    {fallbackCost.totalDzd}
                  </span>
                  <span className="mr-1.5 text-sm font-medium text-neutral-300">دج</span>
                </div>
                <div className="text-left">
                  <div className="text-xs text-neutral-400">المسافة والوقت</div>
                  <div className="font-mono text-sm font-semibold tabular-nums text-amber-300">
                    {fallbackCost.distanceKm > 0
                      ? `${fallbackCost.distanceKm} كم · ~${fallbackCost.etaMinutes} د`
                      : `~${fallbackCost.etaMinutes} د`}
                  </div>
                </div>
              </div>

              <dl className="mt-4 space-y-2 text-xs sm:text-sm text-neutral-300">
                <div className="flex items-center justify-between">
                  <dt className="text-neutral-400">التعرفة الأساسية (أول 2 كم)</dt>
                  <dd className="font-mono tabular-nums text-white">{fallbackCost.baseFareDzd} دج</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-neutral-400">رسوم المسافة الإضافية</dt>
                  <dd className="font-mono tabular-nums text-white">{fallbackCost.distanceFeeDzd} دج</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-neutral-400">إضافة الخدمة ({activeService.title})</dt>
                  <dd className="font-mono tabular-nums text-white">{fallbackCost.serviceFeeDzd} دج</dd>
                </div>
                {fallbackCost.urgencyFeeDzd > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-400">التوصيل المستعجل</dt>
                    <dd className="font-mono tabular-nums text-amber-300">+{fallbackCost.urgencyFeeDzd} دج</dd>
                  </div>
                )}
                {fallbackCost.sizeFeeDzd > 0 && (
                  <div className="flex items-center justify-between">
                    <dt className="text-neutral-400">حجم متوسط</dt>
                    <dd className="font-mono tabular-nums text-white">+{fallbackCost.sizeFeeDzd} دج</dd>
                  </div>
                )}
              </dl>

              <div className="mt-6 pt-5 border-t border-neutral-800 flex flex-col sm:flex-row gap-3">
                <a
                  href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>واتساب مباشر</span>
                </a>
                <a
                  href={BRAND_INFO.phoneHref}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap font-mono tabular-nums"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{BRAND_INFO.phoneDisplay}</span>
                </a>
              </div>
            </div>

            {activeOrder && (
              <div className="bg-white border border-emerald-600 rounded-2xl p-6">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-200">
                  <div>
                    <p className="text-xs font-medium text-emerald-700">
                      قسيمة الطلب جاهزة للإرسال
                    </p>
                    <h3 className="font-display text-lg font-bold text-neutral-900">
                      مرجع الطلب <span className="font-mono">{activeOrder.code}</span>
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopySlip(activeOrder)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-700 hover:bg-neutral-100 transition-colors flex items-center gap-1.5"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ النص</span>
                      </>
                    )}
                  </button>
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">الانطلاق:</dt>
                    <dd className="font-medium text-neutral-900 truncate max-w-[200px]">
                      {activeOrder.pickupLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">الوصول:</dt>
                    <dd className="font-medium text-neutral-900 truncate max-w-[200px]">
                      {activeOrder.dropoffLabel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-neutral-500">التكلفة المحسوبة:</dt>
                    <dd className="font-mono font-bold tabular-nums text-neutral-900">
                      {activeOrder.estimatedFeeDzd} دج ({activeOrder.distanceKm} كم)
                    </dd>
                  </div>
                </dl>

                <a
                  href={getWhatsAppHref(activeOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display font-bold text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>إرسال عبر واتساب مع رابط الخريطة</span>
                </a>
              </div>
            )}

            {/* Local Device History */}
            <div className="bg-neutral-50 border border-neutral-200 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-neutral-500" />
                  <h3 className="font-display text-sm font-bold text-neutral-900">
                    طلباتك الأخيرة على هذا الجهاز
                  </h3>
                </div>
                {recentOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRecentOrders([])}
                    className="text-xs text-neutral-500 hover:text-red-700 transition-colors flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح</span>
                  </button>
                )}
              </div>

              {recentOrders.length === 0 ? (
                <p className="text-xs text-neutral-500 leading-relaxed">
                  التطبيق مفتوح بدون حساب مستخدم؛ تُحفظ قسائم طلباتك هنا محلياً لتتمكن من إعادة إرسالها
                  في أي وقت.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-200/70">
                  {recentOrders.map((item) => (
                    <li key={item.code} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-semibold text-neutral-900">
                            {item.code}
                          </span>
                          <span className="mx-1.5 text-neutral-300">·</span>
                          <span className="text-xs text-neutral-600">{item.serviceTitle}</span>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-neutral-900">
                          {item.estimatedFeeDzd} دج
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-1 truncate">
                        {item.pickupLabel} ← {item.dropoffLabel} · {item.createdAt}
                      </p>
                      <div className="mt-2 flex items-center gap-3">
                        <a
                          href={getWhatsAppHref(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>إرسال واتساب</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setDetails(item.details);
                            setPhone(item.phone);
                            setCustomerName(item.customerName);
                          }}
                          className="text-xs font-medium text-neutral-600 hover:text-neutral-900 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>استرجاع التفاصيل</span>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
