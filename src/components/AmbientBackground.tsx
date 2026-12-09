/** Decorative blue/orange ambient lighting. Sits behind all content, never receives pointer events. */
export function AmbientBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden dark:block">
      <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-[#009DFF]/[0.24] blur-3xl" />
      <div className="absolute right-[-10rem] top-[-8rem] h-[30rem] w-[40rem] rounded-full bg-[#0A6CFF]/[0.2] blur-3xl" />
      <div className="absolute -bottom-48 -right-32 h-[34rem] w-[34rem] rounded-full bg-[#FFAA00]/[0.2] blur-3xl" />
      <div className="absolute -bottom-40 left-[-12rem] h-[26rem] w-[26rem] rounded-full bg-[#FF7A00]/[0.2] blur-3xl" />

      <svg className="absolute inset-0 h-full w-full opacity-100 max-sm:opacity-50" viewBox="0 0 1600 900" preserveAspectRatio="none">
        <defs>
          <linearGradient id="amb-blue" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#009DFF" stopOpacity="0" />
            <stop offset="0.35" stopColor="#2DB4FF" stopOpacity="0.9" />
            <stop offset="0.75" stopColor="#009DFF" stopOpacity="0.5" />
            <stop offset="1" stopColor="#009DFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="amb-orange" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#FFAA00" stopOpacity="0" />
            <stop offset="0.4" stopColor="#FF8A00" stopOpacity="0.85" />
            <stop offset="0.8" stopColor="#FFAA00" stopOpacity="0.45" />
            <stop offset="1" stopColor="#FFAA00" stopOpacity="0" />
          </linearGradient>
          <filter id="amb-soft" x="-5%" y="-30%" width="110%" height="160%">
            <feGaussianBlur stdDeviation="12" />
          </filter>
        </defs>
        <g fill="none" strokeLinecap="round">
          <path d="M-100 230 C 280 40, 640 380, 1040 170 S 1500 20, 1720 120" stroke="url(#amb-blue)" strokeWidth="14" filter="url(#amb-soft)" />
          <path d="M-100 230 C 280 40, 640 380, 1040 170 S 1500 20, 1720 120" stroke="url(#amb-blue)" strokeWidth="2.4" />
          <path d="M-100 780 C 320 640, 760 930, 1180 740 S 1560 640, 1720 730" stroke="url(#amb-orange)" strokeWidth="14" filter="url(#amb-soft)" />
          <path d="M-100 780 C 320 640, 760 930, 1180 740 S 1560 640, 1720 730" stroke="url(#amb-orange)" strokeWidth="2.4" />
        </g>
      </svg>
    </div>
  )
}
