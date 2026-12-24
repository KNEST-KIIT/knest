/**
 * A small trend line from a series of counts. Drawn as inline SVG in the surrounding text colour, with a
 * text alternative that states the range, so the information is not only in the picture. A flat or empty
 * series draws a baseline rather than nothing.
 */
export function Sparkline({ values, label, className = 'h-[2rem] w-[6rem]' }: { values: number[]; label: string; className?: string }) {
  const width = 96
  const height = 32
  const pad = 2
  const max = Math.max(1, ...values)
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0
  const points = values.map((v, i) => `${(pad + i * step).toFixed(1)},${(height - pad - (v / max) * (height - pad * 2)).toFixed(1)}`)
  const line = points.length > 1 ? points.join(' ') : `${pad},${height - pad} ${width - pad},${height - pad}`
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={className}>
      <polygon points={area} fill="currentColor" opacity="0.12" />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
