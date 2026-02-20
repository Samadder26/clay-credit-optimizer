import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

interface EnrichmentLog {
  provider_name: string
  records_processed: number
  records_matched: number
  credits_used: number
}

interface ProviderInfo {
  name: string
  category: string
}

interface ProviderStats {
  name: string
  category: string
  hit_rate_pct: number
  cost_per_match: number
  total_credits: number
}

const CATEGORY_COLORS: Record<string, { bg: string; color: string }> = {
  email:   { bg: '#EDE9FF', color: '#6C5CE7' },
  phone:   { bg: '#FFF0EB', color: '#FF6B35' },
  person:  { bg: '#E0FDF4', color: '#00A37A' },
  company: { bg: '#FDE8F4', color: '#D63384' },
}

const LABEL_ABBREV: Record<string, string> = {
  'People Data Labs': 'PDL',
  'RocketReach':      'Rocket',
  'DropContact':      'Drop',
  'ContactOut':       'Contact',
}

function abbrev(name: string): string {
  return LABEL_ABBREV[name] ?? name
}

function hitRateColor(pct: number): string {
  if (pct > 80) return '#00D2A0'
  if (pct >= 50) return '#FFB800'
  return '#FF4757'
}

function aggregateByProvider(logs: EnrichmentLog[], providers: ProviderInfo[]): ProviderStats[] {
  const categoryMap = new Map(providers.map(p => [p.name, p.category]))
  const map = new Map<string, { processed: number; matched: number; credits: number }>()

  for (const log of logs) {
    const existing = map.get(log.provider_name)
    if (existing) {
      existing.processed += log.records_processed
      existing.matched   += log.records_matched
      existing.credits   += log.credits_used
    } else {
      map.set(log.provider_name, {
        processed: log.records_processed,
        matched:   log.records_matched,
        credits:   log.credits_used,
      })
    }
  }

  return [...map.entries()]
    .map(([name, s]) => ({
      name,
      category:      categoryMap.get(name) ?? 'other',
      hit_rate_pct:  Math.round((s.matched / Math.max(s.processed, 1)) * 1000) / 10,
      cost_per_match: Math.round((s.credits / Math.max(s.matched, 1)) * 0.03 * 1000) / 1000,
      total_credits: s.credits,
    }))
    .sort((a, b) => b.hit_rate_pct - a.hit_rate_pct)
}

// ── Chart only ───────────────────────────────────────────────────────────────

export function ProviderChart({ logs, providers }: { logs: EnrichmentLog[]; providers: ProviderInfo[] }) {
  const data = aggregateByProvider(logs, providers)

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[300px] text-sm" style={{ color: '#636E72' }}>
        No data available
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={400}>
      <BarChart data={data} margin={{ top: 5, right: 30, left: 0, bottom: 20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#EDE9FF" vertical={false} />
        <XAxis
          dataKey="name"
          tickFormatter={abbrev}
          tick={{ fontSize: 12, fill: '#636E72' }}
          angle={0}
          interval={0}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          yAxisId="left"
          tick={{ fontSize: 11, fill: '#636E72' }}
          domain={[0, 100]}
          tickFormatter={v => `${v}%`}
          axisLine={false}
          tickLine={false}
          width={45}
        />
        <YAxis
          yAxisId="right"
          orientation="right"
          tick={{ fontSize: 11, fill: '#636E72' }}
          tickFormatter={v => `$${v}`}
          axisLine={false}
          tickLine={false}
          width={50}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: '#fff',
            border: '1px solid #EDE9FF',
            borderRadius: '10px',
            boxShadow: '0 4px 16px rgba(108,92,231,0.12)',
            fontSize: 12,
          }}
          formatter={(value, name) => {
            const v = Number(value)
            if (name === 'Hit Rate (%)') return [`${v}%`, name]
            return [`$${v}`, name]
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        <Bar yAxisId="left"  dataKey="hit_rate_pct"  name="Hit Rate (%)"    fill="#6C5CE7" radius={[4, 4, 0, 0]} />
        <Bar yAxisId="right" dataKey="cost_per_match" name="Cost/Match ($)"  fill="#FF6B35" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// ── Data table ────────────────────────────────────────────────────────────────

function ProviderTable({ data }: { data: ProviderStats[] }) {
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr style={{ borderBottom: '2px solid #EDE9FF' }}>
            {['Provider', 'Category', 'Credits Used', 'Hit Rate', 'Cost / Match'].map(h => (
              <th
                key={h}
                className="pb-2 text-left font-semibold text-xs uppercase tracking-wide"
                style={{ color: '#636E72' }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => {
            const catStyle = CATEGORY_COLORS[row.category] ?? { bg: '#F0F0F0', color: '#555' }
            return (
              <tr
                key={row.name}
                style={{
                  borderBottom: '1px solid #F0EDFF',
                  backgroundColor: i % 2 === 0 ? '#fff' : '#FDFCFF',
                }}
              >
                <td className="py-2.5 pr-4 font-medium" style={{ color: '#2D3436' }}>
                  {row.name}
                </td>
                <td className="py-2.5 pr-4">
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize"
                    style={{ backgroundColor: catStyle.bg, color: catStyle.color }}
                  >
                    {row.category}
                  </span>
                </td>
                <td className="py-2.5 pr-4 tabular-nums" style={{ color: '#2D3436' }}>
                  {row.total_credits.toLocaleString()}
                </td>
                <td className="py-2.5 pr-4">
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#EDE9FF' }}>
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(row.hit_rate_pct, 100)}%`,
                          backgroundColor: hitRateColor(row.hit_rate_pct),
                        }}
                      />
                    </div>
                    <span className="tabular-nums text-xs font-medium" style={{ color: hitRateColor(row.hit_rate_pct) }}>
                      {row.hit_rate_pct}%
                    </span>
                  </div>
                </td>
                <td className="py-2.5 tabular-nums" style={{ color: '#2D3436' }}>
                  ${row.cost_per_match}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Combined panel (chart + table) ───────────────────────────────────────────

export function ProviderPanel({ logs, providers }: { logs: EnrichmentLog[]; providers: ProviderInfo[] }) {
  const data = aggregateByProvider(logs, providers)
  return (
    <>
      <ProviderChart logs={logs} providers={providers} />
      <ProviderTable data={data} />
    </>
  )
}
