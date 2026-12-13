export const BRAND_INFO = {
  nameAr: 'مختار للتوصيل',
  nameEn: 'MOKHTAR DELIVERY',
  municipality: 'بلدية الجلفة',
  phoneDisplay: '0798973755',
  phoneHref: 'tel:0798973755',
  whatsappNumber: '213798973755',
  sloganPrimary: 'ما تلحقش لسلعتك؟ خليها علينا!',
  sloganSecondary: 'نقضولك واش تحب ونوصلولك واش تحتاج بكل ثقة وأمان',
  hours: 'يومياً من 08:00 صباحاً إلى 23:00 ليلاً',
} as const;

export const DJELFA_MAP_CENTER = {
  lat: 34.6728,
  lng: 3.263,
} as const;

export type ServiceTypeId = 'orders' | 'parcels' | 'shopping' | 'errands';

export interface ServiceOption {
  id: ServiceTypeId;
  title: string;
  shortDesc: string;
  examples: string;
  baseAddOnDzd: number;
}

export const SERVICE_OPTIONS: ServiceOption[] = [
  {
    id: 'orders',
    title: 'توصيل الطلبات',
    shortDesc: 'مطاعم، محلات حلويات، ومبيعات أونلاين داخل الجلفة.',
    examples: 'مثال: وجبة غداء من وسط المدينة إلى حي بوتريفيس',
    baseAddOnDzd: 0,
  },
  {
    id: 'parcels',
    title: 'الطرود والأمانات',
    shortDesc: 'نقل وثائق، طرود تجارية، وأغراض شخصية يداً بيد.',
    examples: 'مثال: توصيل طرد من حي 5 جويلية إلى محطة المسافرين',
    baseAddOnDzd: 0,
  },
  {
    id: 'shopping',
    title: 'المشتريات والتسوق',
    shortDesc: 'نتبضع مكانك من السوبرماركت أو السوق ونوصله لباب منزلك.',
    examples: 'مثال: خضر وفواكه، مواد غذائية، خبز وحليب',
    baseAddOnDzd: 50,
  },
  {
    id: 'errands',
    title: 'قضاء الحاجيات',
    shortDesc: 'جلب دواء من الصيدلية، دفع فاتورة، أو أي مشوار مستعجل.',
    examples: 'مثال: جلب وصفة طبية من صيدلية الحراسة ليلاً',
    baseAddOnDzd: 50,
  },
];

export const DJELFA_NEIGHBORHOOD_QUERIES = [
  'وسط المدينة، الجلفة',
  'حي 5 جويلية، الجلفة',
  'حي بوتريفيس، الجلفة',
  'حي بن سعيد، الجلفة',
  'حي الظل الجميل، الجلفة',
  'حي بربيح، الجلفة',
  'حي عين الشيح، الجلفة',
  'حي مصطفى بن بولعيد، الجلفة',
  'حي برح، الجلفة',
  'حي الوئام، الجلفة',
  'حي شعوة، الجلفة',
  'محطة المسافرين، الجلفة',
];

export const QUICK_ERRAND_PRESETS = [
  'أدوية من الصيدلية',
  'خبز وحليب ومواد غذائية',
  'طلبية مطعم ساخنة',
  'استلام طرد من محطة المسافرين',
  'خضر وفواكه طازجة',
  'أوراق أو ملف مستعجل',
];

export interface MapPoint {
  lat: number;
  lng: number;
  label: string;
}

export interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
  path: Array<{ lat: number; lng: number }>;
}

export interface CalculatedCost {
  baseFareDzd: number;
  distanceFeeDzd: number;
  serviceFeeDzd: number;
  urgencyFeeDzd: number;
  sizeFeeDzd: number;
  totalDzd: number;
  distanceKm: number;
  etaMinutes: number;
}

export function calculateMapDeliveryCost(
  distanceMeters: number,
  durationMillis: number,
  serviceId: ServiceTypeId,
  urgency: 'standard' | 'express',
  parcelSize: 'light' | 'medium'
): CalculatedCost {
  const distanceKm = Math.max(0.3, distanceMeters / 1000);
  const baseFareDzd = 150;
  // 150 DZD covers first 2 km inside Djelfa, then 35 DZD per extra km rounded to 10 DZD
  const extraKm = Math.max(0, distanceKm - 2);
  const distanceFeeDzd = Math.round((extraKm * 35) / 10) * 10;
  const service = SERVICE_OPTIONS.find((s) => s.id === serviceId) ?? SERVICE_OPTIONS[0];
  const serviceFeeDzd = service.baseAddOnDzd;
  const urgencyFeeDzd = urgency === 'express' ? 100 : 0;
  const sizeFeeDzd = parcelSize === 'medium' ? 50 : 0;

  const rawMinutes = Math.max(5, Math.round(durationMillis / 60000));
  const etaMinutes = urgency === 'express' ? rawMinutes + 5 : rawMinutes + 12;

  return {
    baseFareDzd,
    distanceFeeDzd,
    serviceFeeDzd,
    urgencyFeeDzd,
    sizeFeeDzd,
    totalDzd: baseFareDzd + distanceFeeDzd + serviceFeeDzd + urgencyFeeDzd + sizeFeeDzd,
    distanceKm: Number(distanceKm.toFixed(1)),
    etaMinutes,
  };
}

export interface LocalOrderRecord {
  code: string;
  createdAt: string;
  serviceTitle: string;
  pickupLabel: string;
  dropoffLabel: string;
  pickupCoords: { lat: number; lng: number } | null;
  dropoffCoords: { lat: number; lng: number } | null;
  distanceKm: number;
  details: string;
  phone: string;
  customerName: string;
  urgencyLabel: string;
  sizeLabel: string;
  estimatedFeeDzd: number;
  etaMinutes: number;
}

export function buildWhatsAppOrderMessage(order: LocalOrderRecord, trackingUrl?: string): string {
  const pickupMapsLink = order.pickupCoords
    ? `https://www.google.com/maps?q=${order.pickupCoords.lat.toFixed(5)},${order.pickupCoords.lng.toFixed(5)}`
    : '';
  const dropoffMapsLink = order.dropoffCoords
    ? `https://www.google.com/maps?q=${order.dropoffCoords.lat.toFixed(5)},${order.dropoffCoords.lng.toFixed(5)}`
    : '';

  const lines = [
    `*طلب توصيل جديد — ${BRAND_INFO.nameAr}*`,
    `رقم المرجع: ${order.code}`,
    `نوع الخدمة: ${order.serviceTitle}`,
    `نقطة الانطلاق: ${order.pickupLabel}`,
    pickupMapsLink ? `موقع الانطلاق: ${pickupMapsLink}` : '',
    `نقطة الوصول: ${order.dropoffLabel}`,
    dropoffMapsLink ? `موقع الوصول: ${dropoffMapsLink}` : '',
    `المسافة: ${order.distanceKm} كم | السرعة: ${order.urgencyLabel} | الحجم: ${order.sizeLabel}`,
    `التفاصيل: ${order.details}`,
    order.customerName ? `الاسم: ${order.customerName}` : '',
    `رقم الهاتف: ${order.phone}`,
    `التكلفة المحسوبة: ${order.estimatedFeeDzd} دج`,
    trackingUrl ? `رابط تتبع المسار الحي: ${trackingUrl}` : '',
  ].filter(Boolean);

  return lines.join('\n');
}
