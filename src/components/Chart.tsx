import {useEffect, useRef, useState} from 'react';

type Props = {pts: any[]; k: string; title: string; color?: string; dec?: number};

const HEIGHT = 260;
const PAD = {left: 52, right: 16, top: 18, bottom: 32};
const clock = (ms: number) => new Date(ms).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});

// Responsive line chart: it measures its container and draws at real pixel size, so text stays crisp.
export function Chart({pts, k, title, color = '#CDB27A', dec = 0}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(260, el.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const values = pts.map((p) => p[k]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.2 || 1;
  const lo = min - pad;
  const hi = max + pad;
  const X = (i: number) => PAD.left + (i * (width - PAD.left - PAD.right)) / (values.length - 1);
  const Y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom);

  // Smooth curve: cubic segments with horizontal tangents at every point.
  const line = values
    .map((v: number, i: number) => {
      if (!i) return `M${X(0)},${Y(v)}`;
      const mid = (X(i - 1) + X(i)) / 2;
      return `C${mid},${Y(values[i - 1])} ${mid},${Y(v)} ${X(i)},${Y(v)}`;
    })
    .join('');
  const bottom = HEIGHT - PAD.bottom;
  const shown = hover ?? values.length - 1;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const step = (width - PAD.left - PAD.right) / (values.length - 1);
    setHover(Math.max(0, Math.min(values.length - 1, Math.round((e.clientX - rect.left - PAD.left) / step))));
  };

  return (
    <div className="cz">
      <div className="row" style={{marginBottom: 6}}>
        <span className="cap">{title}</span>
        <span className="big" style={{color, fontSize: 30}}>
          {values[shown].toFixed(dec)}
        </span>
      </div>
      <div ref={box}>
        <svg
          width={width}
          height={HEIGHT}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={title}
          style={{display: 'block'}}
        >
          <defs>
            <linearGradient id={'fill-' + k} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".45" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => {
            const v = lo + ((hi - lo) * i) / 3;
            return (
              <g key={i}>
                <line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={Y(v)}
                  y2={Y(v)}
                  stroke="var(--mu)"
                  strokeOpacity=".28"
                  strokeDasharray="4 6"
                />
                <text x={PAD.left - 10} y={Y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mu)">
                  {v.toFixed(dec)}
                </text>
              </g>
            );
          })}
          {(width < 420 ? [0, 14, values.length - 1] : [0, 10, 20, values.length - 1]).map((i) => (
            <text
              key={i}
              x={X(i)}
              y={HEIGHT - 8}
              fontSize="12"
              fill="var(--mu)"
              textAnchor={i === 0 ? 'start' : i === values.length - 1 ? 'end' : 'middle'}
            >
              {clock(pts[i].t)}
            </text>
          ))}
          <path d={`${line}L${X(values.length - 1)},${bottom}L${X(0)},${bottom}Z`} fill={`url(#fill-${k})`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle
            cx={X(shown)}
            cy={Y(values[shown])}
            r="5.5"
            fill={color}
            stroke="var(--bg)"
            strokeWidth="2.5"
          />
          {hover !== null && (
            <g>
              <line
                x1={X(hover)}
                x2={X(hover)}
                y1={PAD.top}
                y2={bottom}
                stroke="var(--tx)"
                strokeOpacity=".5"
                strokeDasharray="3 4"
              />
              <text x={X(hover)} y={PAD.top - 4} textAnchor="middle" fontSize="12" fill="var(--tx)">
                {clock(pts[hover].t)}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
