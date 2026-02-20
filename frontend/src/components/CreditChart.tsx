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

interface EnrichmentLog {
  credits_used: number
  records_matched: number
  created_at: string
}

interface ChartPoint {
  date: string
  credits_used: number
  records_matched: number
}

function groupByDate(logs: EnrichmentLog[]): ChartPoint[] {
  const map = new Map<string, ChartPoint>()
  for (const log of logs) {
    const date = log.created_at.slice(0, 10)
    const existing = map.get(date)
    if (existing) {
      existing.credits_used += log.credits_used
      existing.records_matched += log.records_matched
    } else {
      map.set(date, { date, credits_used: log.credits_used, records_matched: log.records_matched })
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date))
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function CreditChart({ logs }: { logs: EnrichmentLog[] }) {
  const data = groupByDate(logs).map(p => ({ ...p, date: formatDate(p.date) }))

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[300px] text-sm" style={{ color: '#636E72' }}>
        No data available
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={300}>
      <AreaChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
        <defs>
          <linearGradient id="gradCredits" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#6C5CE7" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#6C5CE7" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gradMatched" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#FF6B35" stopOpacity={0.25} />
            <stop offset="95%" stopColor="#FF6B35" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#EDE9FF" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: '#636E72' }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          yAxisId="left"
          tick={{ fontSize: 11, fill: '#636E72' }}
          axisLine={false}
          tickLine={false}
          width={65}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 11, fill: '#636E72' }}
          axisLine={false}
          tickLine={false}
          width={65}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: '#fff',
            border: '1px solid #EDE9FF',
            borderRadius: '10px',
            boxShadow: '0 4px 16px rgba(108,92,231,0.12)',
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
        <Area
          yAxisId="left"
          type="monotone"
          dataKey="credits_used"
          name="Credits Used"
          stroke="#6C5CE7"
          strokeWidth={2.5}
          fill="url(#gradCredits)"
          dot={false}
          activeDot={{ r: 5, fill: '#6C5CE7', stroke: '#fff', strokeWidth: 2 }}
        />
        <Area
          yAxisId="right"
          type="monotone"
          dataKey="records_matched"
          name="Records Matched"
          stroke="#FF6B35"
          strokeWidth={2.5}
          fill="url(#gradMatched)"
          dot={false}
          activeDot={{ r: 5, fill: '#FF6B35', stroke: '#fff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
