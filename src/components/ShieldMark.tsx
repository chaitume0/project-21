/** Logo: a Kavach shield with the train front and a health pulse line. Safe to use in server and client components. */
export function ShieldMark({ className = "", uid = "sm" }: { className?: string; uid?: string }) {
  const shield = "M60 4 L112 22 V62 C112 94 90 116 60 128 C30 116 8 94 8 62 V22 Z";
  return (
    <svg className={className} viewBox="0 0 120 132" role="img" aria-label="Project 21 logo">
      <defs>
        <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b72f0" /><stop offset="1" stopColor="#0a2f86" /></linearGradient>
        <clipPath id={`${uid}-clip`}><path d={shield} /></clipPath>
      </defs>
      <path d={shield} fill={`url(#${uid}-fill)`} />
      <path d="M60 11 L105 26 V61 C105 89 86 109 60 120 C34 109 15 89 15 61 V26 Z" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" />
      <g clipPath={`url(#${uid}-clip)`}>
        <path d="M35 76 V47 C35 36 44 29 60 29 C76 29 85 36 85 47 V76 Z" fill="#fff" />
        <path d="M41 48 C41 42 48 38.5 60 38.5 C72 38.5 79 42 79 48 L77 58 H43 Z" fill="#0b2f86" />
        <path d="M60 38.5 V58" stroke="#2b72f0" strokeWidth="1.6" />
        <rect x="35" y="62" width="50" height="4.2" fill="#1d58d6" />
        <circle cx="43.5" cy="70.5" r="3" fill="#ffc968" /><circle cx="76.5" cy="70.5" r="3" fill="#ffc968" />
        <path d="M10 98 H38 L44 88 L52 109 L60 84 L67 98 H110" fill="none" stroke="#3ddc97" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

