# مختار للتوصيل — بلدية الجلفة (Mokhtar Delivery Djelfa)

تطبيق ويب مفتوح لخدمة التوصيل داخل **بلدية الجلفة** بدون شاشة تسجيل دخول، مع خريطة جوجل التفاعلية لتحديد **نقطة الانطلاق** و**نقطة الوصول**، حساب تكلفة التوصيل تلقائياً حسب المسافة، وتتبع مستوى تحرك المندوب نحو الزبون مع الإرسال المباشر عبر واتساب (`0798913755`).

## المميزات والملفات الرئيسية

- **الشعار المعتمد:** `src/components/BrandLogo.tsx`
- **صورة الحملة الإعلانية:** `public/assets/aistudio/image_efbd63f0.png`
- **خريطة جوجل وتتبع المسار في الجلفة:** `src/components/DjelfaMapTracker.tsx`
- **حاسبة التكلفة ونموذج الطلب المفتوح:** `src/components/OrderBuilder.tsx`
- **بيانات الأحياء والأسعار:** `src/data/djelfaData.ts`

## إعداد متغيرات البيئة (الخريطة)

انسخ ملف `.env.example` إلى `.env` وأضف مفتاح خرائط جوجل الخاص بك (مع تفعيل Maps JavaScript API وRoutes API وPlaces API New وتقييد المفتاح بنطاق موقعك):

```env
VITE_GOOGLE_MAPS_API_KEY="YOUR_GOOGLE_MAPS_API_KEY"
```

## التشغيل والبناء محلياً

```bash
npm install
npm run dev
```

لإنتاج النسخة النهائية الجاهزة للاستضافة (`dist/`):

```bash
npm run build
```

## خطوات الرفع إلى GitHub

إذا قمت بتحميل ملفات المشروع إلى جهازك، نفّذ الأوامر التالية داخل مجلد المشروع:

```bash
git init
git add .
git commit -m "Initial commit: Mokhtar Delivery Djelfa app with Google Maps"
git branch -M main
git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
git push -u origin main
```
