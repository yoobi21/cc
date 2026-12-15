export const Ring = ({s}: {s: number}) => {
  const r = 70,
    c = 2 * Math.PI * r;
  return (
    <svg width="170" height="170" role="img" aria-label={`${s}/100`}>
      <circle cx="85" cy="85" r={r} fill="none" stroke="var(--bd)" strokeWidth="6" />
      <circle
        cx="85"
        cy="85"
        r={r}
        fill="none"
        stroke="var(--gd)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${(c * s) / 100} ${c}`}
        transform="rotate(-90 85 85)"
        style={{transition: '1s'}}
      />
      <text
        x="85"
        y="100"
        textAnchor="middle"
        fill="var(--tx)"
        style={{fontFamily: 'var(--font-display)'}}
        fontSize="50"
      >
        {s}
      </text>
    </svg>
  );
};
