/** Round gauge for one share. Pure SVG: no client code is shipped for it. */
export function Ring({ value, label, size = 168 }: { value: number; label: string; size?: number }) {
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const mid = size / 2;
  return (
    <div className="ring" role="img" aria-label={`${label}: ${pct.toFixed(1)} percent`} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffd78f" />
            <stop offset="1" stopColor="#ff9f2e" />
          </linearGradient>
        </defs>
        <circle className="ring-track" cx={mid} cy={mid} r={r} strokeWidth={stroke} />
        {pct > 0 && (
          <circle
            className="ring-fill" cx={mid} cy={mid} r={r} strokeWidth={stroke} strokeLinecap="round" stroke="url(#ring-grad)"
            strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${mid} ${mid})`} style={{ "--c": c } as React.CSSProperties}
          />
        )}
      </svg>
      <div className="ring-center">
        <span className="num">{pct.toFixed(1)}%</span>
        <span>{label}</span>
      </div>
    </div>
  );
}
