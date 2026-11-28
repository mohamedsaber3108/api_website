// USAM group logo (official PNG, never redrawn). The plate behind it is styled in app/globals.css (.usam-logo).
const ASSETS = {
  nav: { src: "/brand/usam-navigation-logo.png", w: 1000, h: 559 },
  full: { src: "/brand/usam-logo.png", w: 900, h: 491 },
} as const;

export function UsamLogo({ variant = "nav", height = 30, className = "" }: { variant?: keyof typeof ASSETS; height?: number; className?: string }) {
  const a = ASSETS[variant];
  const width = Math.round((height * a.w) / a.h);
  return (
    <span className={`usam-logo ${className}`.trim()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={a.src} width={width} height={height} alt="USAM" decoding="async" />
    </span>
  );
}

export default UsamLogo;
