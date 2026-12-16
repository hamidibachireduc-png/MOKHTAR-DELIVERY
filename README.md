# مختار للتوصيل — بلدية الجلفة (MOKHTAR DELIVERY)

تطبيق ويب مفتوح لخدمة التوصيل داخل **بلدية الجلفة** بدون شاشة تسجيل دخول، مهيأ للنشر مباشرة على **GitHub Pages**:
`https://hamidibachireduc-png.github.io/MOKHTAR-DELIVERY/`

## محتويات المستودع المدمجة

- **ملف التشغيل والنشر التلقائي على GitHub Pages:** `.github/workflows/deploy-pages.yml`
- **إعداد المسار النسبي للبناء (`base: './'`):** `vite.config.ts`
- **الشعار المعتمد:** `src/components/BrandLogo.tsx`
- **صورة الحملة الإعلانية:** `public/assets/aistudio/image_31041394_d6e8ccdf.png`
- **خريطة جوجل وتتبع المسار في الجلفة:** `src/components/DjelfaMapTracker.tsx`
- **حاسبة التكلفة ونموذج الطلب المفتوح:** `src/components/OrderBuilder.tsx`

## تفعيل خريطة جوجل على GitHub Pages

1. افتح إعدادات المستودع في GitHub:
   **Settings → Secrets and variables → Actions → New repository secret**
2. أضف المتغير التالي:
   - **Name:** `VITE_GOOGLE_MAPS_API_KEY`
   - **Secret:** مفتاح Google Maps Platform الخاص بك (مع تفعيل `Maps JavaScript API` و`Routes API` و`Places API (New)`).
3. في Google Cloud Console، قيّد المفتاح بنطاق موقعك على GitHub Pages:
   `https://hamidibachireduc-png.github.io/*`
4. تأكد من تفعيل GitHub Pages من:
   **Settings → Pages → Source: GitHub Actions**

## التشغيل المحلي

```bash
bun install
bun run dev
```

للبناء:

```bash
bun run build
```
