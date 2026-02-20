import { useEffect, useState, useCallback } from 'react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CreditChart } from '@/components/CreditChart'
import { ProviderPanel } from '@/components/ProviderChart'
import { WaterfallEditor, type Provider } from '@/components/WaterfallEditor'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EnrichmentLog {
  id: number
  workflow_name?: string
  provider_name: string
  enrichment_type: string
  credits_used: number
  records_processed: number
  records_matched: number
  hit_rate: number
  cost_per_match: number
  status: string
  created_at: string
}

interface Recommendation {
  title: string
  description: string
  estimated_savings_pct: number
  priority: 'high' | 'medium' | 'low'
  action?: string
}

interface OptimizeResult {
  summary: {
    total_credits: number
    total_records: number
    hit_rate: number
    provider_count: number
  }
  recommendations: Recommendation[]
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const C = {
  purple: '#6C5CE7',
  orange: '#FF6B35',
  teal:   '#00D2A0',
  yellow: '#FFB800',
  red:    '#FF4757',
  bg:     '#F8F7FF',
  text:   '#2D3436',
  muted:  '#636E72',
} as const

const PRIORITY_STYLE: Record<string, { bg: string; color: string }> = {
  high:   { bg: '#FFE5E8', color: C.red     },
  medium: { bg: '#FFF3CD', color: '#B8860B' },
  low:    { bg: '#E0FDF4', color: '#00A37A' },
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function timeAgo(date: Date): string {
  const mins = Math.floor((Date.now() - date.getTime()) / 60000)
  if (mins < 1)  return 'just now'
  if (mins < 60) return `${mins}m ago`
  return `${Math.floor(mins / 60)}h ago`
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function KpiCard({
  label, value, accentColor, subtitle, subtitleColor,
}: {
  label: string
  value: string
  accentColor: string
  subtitle?: string
  subtitleColor?: string
}) {
  return (
    <div
      className="bg-white rounded-2xl p-5 border-l-4 transition-transform duration-200 hover:scale-[1.02] cursor-default animate-fade-up"
      style={{
        borderLeftColor: accentColor,
        boxShadow: '0 2px 12px rgba(108,92,231,0.08)',
        borderTop: '1px solid #EDE9FF',
        borderRight: '1px solid #EDE9FF',
        borderBottom: '1px solid #EDE9FF',
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: C.muted }}>
        {label}
      </p>
      <p className="text-3xl font-bold tabular-nums" style={{ color: C.text }}>
        {value}
      </p>
      {subtitle && (
        <p className="text-xs mt-1 font-medium" style={{ color: subtitleColor ?? C.muted }}>
          {subtitle}
        </p>
      )}
    </div>
  )
}

function RecCard({ rec, i }: { rec: Recommendation; i: number }) {
  const style = PRIORITY_STYLE[rec.priority] ?? PRIORITY_STYLE.low
  return (
    <div
      className="p-4 rounded-xl border space-y-1.5 animate-fade-up transition-shadow hover:shadow-md"
      style={{
        animationDelay: `${i * 60}ms`,
        borderColor: '#EDE9FF',
        boxShadow: '0 1px 4px rgba(108,92,231,0.06)',
      }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-sm" style={{ color: C.text }}>{rec.title}</span>
        <span
          className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold capitalize"
          style={{ backgroundColor: style.bg, color: style.color }}
        >
          {rec.priority}
        </span>
        <span className="ml-auto text-sm font-bold" style={{ color: C.teal }}>
          ~{rec.estimated_savings_pct}% savings
        </span>
      </div>
      <p className="text-sm" style={{ color: C.muted }}>{rec.description}</p>
      {rec.action && (
        <p className="text-xs font-semibold" style={{ color: C.purple }}>→ {rec.action}</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

function App() {
  const [logs, setLogs]                   = useState<EnrichmentLog[]>([])
  const [providers, setProviders]         = useState<Provider[]>([])
  const [workflows, setWorkflows]         = useState<string[]>([])
  const [selectedWorkflow, setSelectedWorkflow] = useState<string>('Outbound Lead Enrichment')
  const [optimize, setOptimize]           = useState<OptimizeResult | null>(null)
  const [loading, setLoading]             = useState(true)
  const [optimizing, setOptimizing]       = useState(false)
  const [error, setError]                 = useState<string | null>(null)
  const [optimizeError, setOptimizeError] = useState(false)
  const [lastUpdated, setLastUpdated]     = useState<Date | null>(null)

  // Fetch workflow list once on mount
  useEffect(() => {
    fetch('/api/workflows')
      .then(r => r.json())
      .then(d => setWorkflows((d.data as string[]) ?? []))
      .catch(() => { /* non-fatal */ })
  }, [])

  // Refetch enrichments + providers whenever selected workflow changes
  const fetchData = useCallback((workflow: string) => {
    setLoading(true)
    setOptimize(null)
    setOptimizeError(false)
    setError(null)

    const qs = workflow ? `?workflow=${encodeURIComponent(workflow)}` : ''
    Promise.all([
      fetch(`/api/enrichments${qs}`).then(r => r.json()),
      fetch(`/api/providers${qs}`).then(r => r.json()),
    ])
      .then(([enrichRes, provRes]) => {
        setLogs((enrichRes.data as EnrichmentLog[]) ?? [])
        setProviders((provRes.data as Provider[]) ?? [])
        setLastUpdated(new Date())
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load data'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    fetchData(selectedWorkflow)
  }, [selectedWorkflow, fetchData])

  async function runOptimize() {
    setOptimizing(true)
    setOptimizeError(false)
    try {
      const body: Record<string, string> = {}
      if (selectedWorkflow) body.workflow_name = selectedWorkflow

      const res = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const contentType = res.headers.get('content-type') ?? ''
      if (!res.ok || !contentType.includes('application/json')) {
        setOptimizeError(true)
        return
      }
      setOptimize((await res.json()) as OptimizeResult)
    } catch {
      setOptimizeError(true)
    } finally {
      setOptimizing(false)
    }
  }

  async function saveWaterfall(order: string[]) {
    try {
      await fetch('/api/waterfall', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 1, provider_order: order }),
      })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save waterfall order')
    }
  }

  // Derived KPIs
  const totalCredits = logs.reduce((s, l) => s + l.credits_used, 0)
  const totalRecords = logs.reduce((s, l) => s + l.records_processed, 0)
  const avgHitRate   = logs.length ? logs.reduce((s, l) => s + l.hit_rate, 0) / logs.length : 0
  const failedLogs   = logs.filter(l => l.status === 'failed' || l.status === 'partial')

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: C.bg, fontFamily: "'Inter', system-ui, sans-serif" }}>

      {/* ── Header ──────────────────────────────────────────────────── */}
      <header
        className="px-6 py-5"
        style={{ background: 'linear-gradient(135deg, #6C5CE7 0%, #A29BFE 100%)' }}
      >
        <h1 className="text-white text-2xl font-bold tracking-tight">
          ⚡ Clay Credit Optimizer
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'rgba(255,255,255,0.75)' }}>
          Enrichment usage analytics &amp; AI-powered recommendations
        </p>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-6 space-y-5">

        {/* Error banner */}
        {error && (
          <div
            className="p-3 rounded-xl text-sm border animate-fade-in"
            style={{ backgroundColor: '#FFE5E8', borderColor: '#FFBDC4', color: C.red }}
          >
            {error}
          </div>
        )}

        {/* ── Workflow selector ────────────────────────────────────── */}
        <div
          className="bg-white rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3"
          style={{ border: '1px solid #EDE9FF', boxShadow: '0 2px 12px rgba(108,92,231,0.06)' }}
        >
          <div className="flex items-center gap-3 flex-1">
            <label
              htmlFor="workflow-select"
              className="text-sm font-semibold shrink-0"
              style={{ color: C.text }}
            >
              Workflow
            </label>
            <select
              id="workflow-select"
              value={selectedWorkflow}
              onChange={e => setSelectedWorkflow(e.target.value)}
              className="flex-1 max-w-xs text-sm font-medium px-3 py-2 rounded-xl outline-none bg-white transition-shadow focus:shadow-md"
              style={{
                border: `2px solid ${C.purple}`,
                color: C.text,
                cursor: 'pointer',
              }}
            >
              {workflows.map(w => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </div>

          {/* Info line */}
          <p className="text-xs" style={{ color: C.muted }}>
            {loading ? (
              'Loading…'
            ) : (
              <>
                Analyzing{' '}
                <span className="font-semibold" style={{ color: C.purple }}>
                  {logs.length.toLocaleString()}
                </span>{' '}
                enrichment run{logs.length !== 1 ? 's' : ''}
                {selectedWorkflow && (
                  <> in <span className="font-semibold" style={{ color: C.text }}>{selectedWorkflow}</span></>
                )}
                {lastUpdated && (
                  <> · Last updated <span className="font-semibold">{timeAgo(lastUpdated)}</span></>
                )}
              </>
            )}
          </p>
        </div>

        {/* ── KPI row ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            label="Total Credits Used"
            value={loading ? '—' : totalCredits.toLocaleString()}
            accentColor={C.purple}
            subtitle={!loading && totalCredits > 50000 ? 'of 50,000 monthly budget' : undefined}
            subtitleColor={C.red}
          />
          <KpiCard
            label="Records Processed"
            value={loading ? '—' : totalRecords.toLocaleString()}
            accentColor={C.orange}
            subtitle={!loading ? `across ${providers.length} providers` : undefined}
            subtitleColor={C.muted}
          />
          <KpiCard
            label="Avg Hit Rate"
            value={loading ? '—' : `${(avgHitRate * 100).toFixed(1)}%`}
            accentColor={C.teal}
            subtitle="target: 85%"
            subtitleColor={C.muted}
          />
        </div>

        {/* ── Tabs ────────────────────────────────────────────────── */}
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="providers">Providers</TabsTrigger>
            <TabsTrigger value="waterfall">Waterfall</TabsTrigger>
            <TabsTrigger value="alerts">
              Alerts{failedLogs.length > 0 ? ` (${failedLogs.length})` : ''}
            </TabsTrigger>
          </TabsList>

          {/* ── Overview ────────────────────────────────────────── */}
          <TabsContent value="overview" className="space-y-4 mt-4 animate-fade-in">
            <Card style={{ borderColor: '#EDE9FF', boxShadow: '0 2px 16px rgba(108,92,231,0.08)' }}>
              <CardHeader>
                <CardTitle style={{ color: C.text }}>Credit Usage Over Time</CardTitle>
                <CardDescription>
                  Daily credits used and records matched
                  {selectedWorkflow ? ` · ${selectedWorkflow}` : ' · all workflows'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center h-[300px] text-sm" style={{ color: C.muted }}>
                    Loading…
                  </div>
                ) : (
                  <CreditChart logs={logs} />
                )}
              </CardContent>
            </Card>

            <Card style={{ borderColor: '#EDE9FF', boxShadow: '0 2px 16px rgba(108,92,231,0.08)' }}>
              <CardHeader>
                <CardTitle style={{ color: C.text }}>AI Recommendations</CardTitle>
                <CardDescription>
                  LangGraph + Claude analysis
                  {selectedWorkflow ? ` · ${selectedWorkflow}` : ''}
                </CardDescription>
                <CardAction>
                  <div className="flex items-center gap-2">
                    {(optimize || optimizeError) && (
                      <Button
                        variant="outline"
                        onClick={() => { setOptimize(null); setOptimizeError(false) }}
                        className="rounded-full px-4 text-sm"
                        style={{ borderColor: C.purple, color: C.purple }}
                      >
                        Reset
                      </Button>
                    )}
                    <Button
                      onClick={runOptimize}
                      disabled={optimizing || loading}
                      className="rounded-full px-5 font-semibold transition-opacity hover:opacity-90"
                      style={{ backgroundColor: C.orange, color: '#fff' }}
                    >
                      {optimizing ? 'Analyzing…' : '⚡ Run Analysis'}
                    </Button>
                  </div>
                </CardAction>
              </CardHeader>
              <CardContent>
                {optimizeError ? (
                  <p className="text-sm" style={{ color: C.muted }}>No recommendations yet.</p>
                ) : !optimize ? (
                  <p className="text-sm" style={{ color: C.muted }}>
                    Click &ldquo;Run Analysis&rdquo; to generate AI-powered recommendations.
                  </p>
                ) : (() => {
                  const recs = optimize.recommendations
                  const avgSavingsPct = recs.length
                    ? recs.reduce((s, r) => s + r.estimated_savings_pct, 0) / recs.length
                    : 0
                  const savedCredits = Math.round(totalCredits * avgSavingsPct / 100)
                  const savedDollars = Math.round(savedCredits * 0.03)
                  return (
                    <div className="space-y-3">
                      {/* Savings headline */}
                      <div
                        className="p-4 rounded-xl"
                        style={{
                          background: 'linear-gradient(135deg, #E0FDF4 0%, #F0FDF9 100%)',
                          border: '1px solid #6EE7C7',
                        }}
                      >
                        <p className="text-2xl font-bold" style={{ color: '#00A37A' }}>
                          Total Potential Savings: ~{avgSavingsPct.toFixed(1)}%
                        </p>
                        <p className="text-sm mt-0.5" style={{ color: C.muted }}>
                          Implementing all recommendations could save ~{savedCredits.toLocaleString()} credits/month
                          {savedDollars > 0 && ` (~$${savedDollars.toLocaleString()})`}
                        </p>
                      </div>

                      {recs.map((rec, i) => <RecCard key={i} rec={rec} i={i} />)}

                      {/* Powered-by badge */}
                      <div className="flex justify-end pt-1">
                        <span
                          className="text-xs px-3 py-1.5 rounded-full font-semibold"
                          style={{ backgroundColor: '#EDE9FF', color: C.purple }}
                        >
                          Powered by LangGraph + Claude
                        </span>
                      </div>
                    </div>
                  )
                })()}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Providers ───────────────────────────────────────── */}
          <TabsContent value="providers" className="mt-4 animate-fade-in">
            <Card style={{ borderColor: '#EDE9FF', boxShadow: '0 2px 16px rgba(108,92,231,0.08)' }}>
              <CardHeader>
                <CardTitle style={{ color: C.text }}>Provider Performance</CardTitle>
                <CardDescription>
                  Hit rate and cost per match — sorted by hit rate
                  {selectedWorkflow ? ` · ${selectedWorkflow}` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex items-center justify-center h-[300px] text-sm" style={{ color: C.muted }}>
                    Loading…
                  </div>
                ) : (
                  <ProviderPanel logs={logs} providers={providers} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Waterfall ───────────────────────────────────────── */}
          <TabsContent value="waterfall" className="mt-4 animate-fade-in">
            <Card style={{ borderColor: '#EDE9FF', boxShadow: '0 2px 16px rgba(108,92,231,0.08)' }}>
              <CardHeader>
                <CardTitle style={{ color: C.text }}>Waterfall Configuration</CardTitle>
                <CardDescription>
                  Drag providers to reorder lookup priority
                  {selectedWorkflow ? ` · ${selectedWorkflow}` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <p className="text-sm" style={{ color: C.muted }}>Loading…</p>
                ) : providers.length === 0 ? (
                  <p className="text-sm" style={{ color: C.muted }}>
                    No providers found.{' '}
                    <button
                      className="underline font-medium"
                      style={{ color: C.purple }}
                      onClick={() =>
                        fetch('/api/seed', { method: 'POST' }).then(() => window.location.reload())
                      }
                    >
                      Seed the database
                    </button>{' '}
                    first.
                  </p>
                ) : (
                  <WaterfallEditor providers={providers} onSave={saveWaterfall} />
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Alerts ──────────────────────────────────────────── */}
          <TabsContent value="alerts" className="mt-4 animate-fade-in">
            <Card style={{ borderColor: '#EDE9FF', boxShadow: '0 2px 16px rgba(108,92,231,0.08)' }}>
              <CardHeader>
                <CardTitle style={{ color: C.text }}>Failed &amp; Partial Enrichments</CardTitle>
                <CardDescription>
                  Runs that didn't complete — with estimated wasted credits
                  {selectedWorkflow ? ` · ${selectedWorkflow}` : ''}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <p className="text-sm" style={{ color: C.muted }}>Loading…</p>
                ) : failedLogs.length === 0 ? (
                  <div className="flex items-center gap-2 text-sm font-medium" style={{ color: C.teal }}>
                    ✓ No failed or partial enrichments — all good!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {failedLogs.map((log, i) => {
                      const wasted =
                        log.status === 'failed'
                          ? log.credits_used
                          : Math.round(log.credits_used * (1 - log.hit_rate))
                      const badgeStyle =
                        log.status === 'failed'
                          ? { bg: '#FFE5E8', color: C.red }
                          : { bg: '#FFF3CD', color: '#B8860B' }
                      return (
                        <div
                          key={log.id}
                          className="flex items-center gap-3 p-3 rounded-xl text-sm flex-wrap animate-fade-up"
                          style={{
                            animationDelay: `${i * 40}ms`,
                            border: '1px solid #EDE9FF',
                            backgroundColor: '#FDFCFF',
                          }}
                        >
                          <span
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold capitalize shrink-0"
                            style={{ backgroundColor: badgeStyle.bg, color: badgeStyle.color }}
                          >
                            {log.status}
                          </span>
                          <span className="font-semibold" style={{ color: C.text }}>
                            {log.provider_name}
                          </span>
                          <span style={{ color: C.muted }}>{log.enrichment_type}</span>
                          {log.workflow_name && (
                            <span
                              className="text-xs px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: '#EDE9FF', color: C.purple }}
                            >
                              {log.workflow_name}
                            </span>
                          )}
                          <span
                            className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
                            style={{ backgroundColor: '#FFE5E8', color: C.red }}
                          >
                            ~{wasted.toLocaleString()} credits wasted
                          </span>
                          <span className="text-xs shrink-0" style={{ color: C.muted }}>
                            {new Date(log.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* ── Footer ────────────────────────────────────────────────── */}
      <footer className="text-center py-5 text-xs" style={{ color: C.muted, borderTop: '1px solid #EDE9FF' }}>
        Built with{' '}
        <span className="font-semibold" style={{ color: C.purple }}>LangGraph</span>
        {' + '}
        <span className="font-semibold" style={{ color: C.orange }}>Claude API</span>
        {' · Portfolio by '}
        <span className="font-semibold" style={{ color: C.text }}>Srishti</span>
      </footer>
    </div>
  )
}

export default App
