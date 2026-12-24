import { Card, CardContent, CardHeader, CardTitle } from '../common/Card'

interface SuccessGaugeProps {
  rate: number // 0..1
}

const R = 52
const CX = 80
const CY = 80
const CIRCUMFERENCE = 2 * Math.PI * R
const STROKE_WIDTH = 11

export function SuccessGauge({ rate }: SuccessGaugeProps) {
  const clampedRate = Math.max(0, Math.min(1, rate))
  const offset = CIRCUMFERENCE * (1 - clampedRate)
  const pct = Math.round(clampedRate * 100)

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <CardTitle>Success rate</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-center gap-3 flex-1">
        <svg
          width="160"
          height="160"
          viewBox="0 0 160 160"
          aria-label={`Success rate: ${pct}%`}
          role="img"
        >
          {/* Track ring */}
          <circle
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke="hsl(var(--success-surface))"
            strokeWidth={STROKE_WIDTH}
          />
          {/* Progress ring — starts at top (rotate -90°) */}
          <circle
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke="hsl(var(--success))"
            strokeWidth={STROKE_WIDTH}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform={`rotate(-90 ${CX} ${CY})`}
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
          {/* Center label */}
          <text
            x="50%"
            y="46%"
            textAnchor="middle"
            dominantBaseline="middle"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '28px',
              fontWeight: 700,
              fill: 'hsl(var(--foreground))',
            }}
          >
            {pct}%
          </text>
          <text
            x="50%"
            y="64%"
            textAnchor="middle"
            dominantBaseline="middle"
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '12px',
              fill: 'hsl(var(--muted))',
            }}
          >
            of notes
          </text>
        </svg>
      </CardContent>
    </Card>
  )
}
