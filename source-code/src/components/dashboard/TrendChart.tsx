import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import type { Analytics } from '../../types'
import { CHART_COLORS } from '../../constants/theme'
import { Card, CardContent, CardHeader, CardTitle } from '../common/Card'

interface TrendChartProps {
  trend: Analytics['trend']
}

const GRAD_NOTES = 'gradDashNotes'
const GRAD_CODES = 'gradDashCodes'

export function TrendChart({ trend }: TrendChartProps) {
  const isEmpty = trend.length === 0

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Processing trend</CardTitle>
      </CardHeader>
      <CardContent>
        {isEmpty ? (
          <div className="flex items-center justify-center h-48 text-sm text-muted">
            No activity yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={trend} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
              <defs>
                <linearGradient id={GRAD_NOTES} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS[0]} stopOpacity={0.18} />
                  <stop offset="95%" stopColor={CHART_COLORS[0]} stopOpacity={0} />
                </linearGradient>
                <linearGradient id={GRAD_CODES} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={CHART_COLORS[1]} stopOpacity={0.18} />
                  <stop offset="95%" stopColor={CHART_COLORS[1]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="hsl(var(--border))"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: 'hsl(var(--muted))' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: string) => {
                  try { return new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
                  catch { return v }
                }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'hsl(var(--muted))' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 'var(--radius)',
                  border: '1px solid hsl(var(--border))',
                  background: 'hsl(var(--card))',
                  fontSize: 12,
                  color: 'hsl(var(--foreground))',
                  boxShadow: 'var(--shadow-md)',
                }}
                labelStyle={{ color: 'hsl(var(--muted))', marginBottom: 4 }}
                labelFormatter={(v) => {
                  if (typeof v !== 'string') return String(v)
                  try { return new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }
                  catch { return v }
                }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, color: 'hsl(var(--muted))' }}
              />
              <Area
                type="monotone"
                dataKey="notes"
                name="Notes"
                stroke={CHART_COLORS[0]}
                fill={`url(#${GRAD_NOTES})`}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
              <Area
                type="monotone"
                dataKey="codes"
                name="Codes"
                stroke={CHART_COLORS[1]}
                fill={`url(#${GRAD_CODES})`}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
