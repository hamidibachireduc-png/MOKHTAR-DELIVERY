export function BrandLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="الشعار المعتمد لخدمة مختار للتوصيل - بلدية الجلفة"
    >
      <circle cx="60" cy="60" r="54" fill="#C81E1E" />
      <circle cx="60" cy="60" r="48" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 2" />
      <circle cx="60" cy="60" r="41" fill="#FFFFFF" />
      <path d="M27 58H41M24 65H37" stroke="#C81E1E" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="40" y="47" width="16" height="13" rx="2.5" fill="#C81E1E" />
      <path
        d="M56 54H68L75 43H82"
        stroke="#171717"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M42 66H76C80.5 66 84 69 85 73H40C40 69 41 66 42 66Z" fill="#C81E1E" />
      <circle cx="47" cy="75" r="6.5" fill="#171717" />
      <circle cx="47" cy="75" r="2.5" fill="#FFFFFF" />
      <circle cx="77" cy="75" r="6.5" fill="#171717" />
      <circle cx="77" cy="75" r="2.5" fill="#FFFFFF" />
      <circle cx="78" cy="36" r="4" fill="#C81E1E" />
    </svg>
  );
}
