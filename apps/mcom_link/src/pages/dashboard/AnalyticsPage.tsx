import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../components/DashboardLayout'
import { useActiveMembership } from '../../hooks/useActiveMembership'
import {
    downloadAnalyticsCsv,
    getBusinessBreakdown,
    getBusinessFunnel,
    getBusinessOverview,
    getBusinessTimeseries,
    type AnalyticsFunnel,
    type AnalyticsOverview,
} from '../../api/analytics'

function isoDate(daysAgo: number): string {
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    return date.toISOString().slice(0, 10)
}

const BREAKDOWN_LABELS: Record<string, string> = {
    item: 'Promotion',
    rotator: 'Rotator',
    campaign: 'Campaign',
    qrCode: 'QR code',
}

const METRICS: Array<{ key: keyof AnalyticsOverview; label: string }> = [
    { key: 'scans', label: 'QR scans' },
    { key: 'impressions', label: 'Impressions' },
    { key: 'views', label: 'Offer views' },
    { key: 'clicks', label: 'Clicks' },
    { key: 'saves', label: 'Saves' },
    { key: 'uniqueSessions', label: 'Unique sessions' },
    { key: 'identifiedCustomers', label: 'Signed-in customers' },
    { key: 'leads', label: 'Leads' },
    { key: 'redemptions', label: 'Redemptions' },
    { key: 'couponRedemptions', label: 'Coupon redemptions' },
    { key: 'conversions', label: 'Confirmed sales' },
]

export default function AnalyticsPage() {
    const [from, setFrom] = useState(isoDate(30))
    const [to, setTo] = useState(isoDate(0))
    const [dimension, setDimension] = useState('item')
    const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
    const [series, setSeries] = useState<any[]>([])
    const [breakdown, setBreakdown] = useState<any>(null)
    const [funnel, setFunnel] = useState<AnalyticsFunnel | null>(null)
    const [advancedLocked, setAdvancedLocked] = useState(false)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const { flags } = useActiveMembership()
    const advanced = Boolean(flags?.advancedAnalytics)

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true)
                const overviewData = await getBusinessOverview({ from, to })
                setOverview(overviewData)
                setError(null)

                if (advanced) {
                    try {
                        const [seriesData, breakdownData, funnelData] = await Promise.all([
                            getBusinessTimeseries({ from, to, interval: 'day' }),
                            getBusinessBreakdown({ from, to, dimension }),
                            getBusinessFunnel({ from, to }),
                        ])
                        setSeries(seriesData)
                        setBreakdown(breakdownData)
                        setFunnel(funnelData)
                        setAdvancedLocked(false)
                    } catch {
                        setSeries([])
                        setBreakdown(null)
                        setFunnel(null)
                        setAdvancedLocked(true)
                    }
                } else {
                    setSeries([])
                    setBreakdown(null)
                    setFunnel(null)
                    setAdvancedLocked(true)
                }
            } catch (e) {
                setError((e as Error).message)
            } finally {
                setLoading(false)
            }
        }
        void load()
    }, [from, to, dimension, advanced])

    const chartMax = Math.max(
        1,
        ...series.map((row) => Math.max(row.impressions, row.clicks, row.scans)),
    )

    return (
        <DashboardLayout title="Performance Analytics">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900 }}>Your promotional performance</h1>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                        Impressions are deliveries, not unique people. Every rate is shown with its denominator.
                    </p>
                </div>
                {!advancedLocked && (
                    <button
                        className="db-btn db-btn-ghost"
                        onClick={() =>
                            void downloadAnalyticsCsv(
                                '/dashboard/analytics/export',
                                { from, to, dimension },
                                `mcomlinks-performance-${to || 'today'}.csv`,
                            ).catch(() => setAdvancedLocked(true))
                        }
                    >
                        Export CSV
                    </button>
                )}
            </div>

            {error && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}

            {advancedLocked && (
                <div style={{ background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)', borderRadius: '1rem', padding: '1.25rem 1.5rem', marginBottom: '1rem', color: '#fff', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Unlock trends, breakdowns and CSV export</h3>
                        <p style={{ margin: '0.25rem 0 0', color: '#94a3b8', fontSize: '0.8rem' }}>Advanced analytics is available on higher plans.</p>
                    </div>
                    <Link to="/dashboard/billing" className="db-btn db-btn-primary" style={{ textDecoration: 'none', alignSelf: 'center' }}>View plans</Link>
                </div>
            )}

            <div className="db-card" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'end' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        From
                        <input type="date" className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={from} onChange={(event) => setFrom(event.target.value)} />
                    </label>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        To
                        <input type="date" className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={to} onChange={(event) => setTo(event.target.value)} />
                    </label>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        Breakdown
                        <select className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={dimension} onChange={(event) => setDimension(event.target.value)}>
                            {['item', 'rotator', 'campaign', 'qrCode'].map((value) => (
                                <option key={value} value={value}>{value}</option>
                            ))}
                        </select>
                    </label>
                </div>
            </div>

            {loading ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>Loading analytics...</div>
            ) : (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
                        {METRICS.map((metric) => (
                            <div key={metric.key} className="db-card" style={{ padding: '0.85rem' }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{metric.label}</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '0.2rem' }}>
                                    {Number(overview?.[metric.key] ?? 0).toLocaleString()}
                                </div>
                            </div>
                        ))}
                    </div>

                    {!advancedLocked && (
                        <>
                            {funnel && (
                                <div className="db-card" style={{ marginBottom: '1rem' }}>
                                    <h2 className="db-card-title">Customer funnel</h2>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.5rem' }}>
                                        {funnel.steps.map((step) => (
                                            <div key={step.key} style={{ padding: '0.7rem', background: '#f8fafc', borderRadius: '0.6rem' }}>
                                                <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 800 }}>{step.label}</div>
                                                <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>{step.value.toLocaleString()}</div>
                                            </div>
                                        ))}
                                    </div>
                                    <p style={{ fontSize: '0.7rem', color: '#94a3b8', marginBottom: 0 }}>
                                        Redemptions are recorded coupon uses, not confirmed sales.
                                    </p>
                                </div>
                            )}

                            <div className="db-card" style={{ marginBottom: '1rem' }}>
                                <h2 className="db-card-title">Daily trend</h2>
                                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.35rem', height: 180, overflowX: 'auto', paddingTop: '0.5rem' }}>
                                    {series.length === 0 ? (
                                        <div style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No events in this range.</div>
                                    ) : series.map((row) => (
                                        <div key={row.date} style={{ minWidth: 28, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'end', gap: 2, height: 140 }}>
                                                <div title={`${row.impressions} impressions`} style={{ width: 8, height: `${(row.impressions / chartMax) * 130}px`, background: '#2563eb', borderRadius: 3 }} />
                                                <div title={`${row.clicks} clicks`} style={{ width: 8, height: `${(row.clicks / chartMax) * 130}px`, background: '#10b981', borderRadius: 3 }} />
                                                <div title={`${row.scans} scans`} style={{ width: 8, height: `${(row.scans / chartMax) * 130}px`, background: '#f59e0b', borderRadius: 3 }} />
                                            </div>
                                            <span style={{ fontSize: '0.55rem', color: '#94a3b8', writingMode: 'vertical-rl' }}>{row.date.slice(5)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="db-card">
                                <h2 className="db-card-title">Breakdown by {breakdown?.dimension ?? dimension}</h2>
                                {!breakdown?.rows?.length ? (
                                    <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No attributed rows in this range.</p>
                                ) : (
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                            <thead>
                                                <tr style={{ textAlign: 'left', color: '#64748b' }}>
                                                    <th style={{ padding: '0.6rem' }}>{BREAKDOWN_LABELS[dimension] ?? 'Item'}</th>
                                                    <th style={{ padding: '0.6rem' }}>Scans</th>
                                                    <th style={{ padding: '0.6rem' }}>Impressions</th>
                                                    <th style={{ padding: '0.6rem' }}>Views</th>
                                                    <th style={{ padding: '0.6rem' }}>Clicks</th>
                                                    <th style={{ padding: '0.6rem' }}>Leads</th>
                                                    <th style={{ padding: '0.6rem' }}>Sales</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {breakdown.rows.map((row: any) => (
                                                    <tr key={row.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                                        <td style={{ padding: '0.6rem', fontWeight: 600 }}>{row.label ?? 'Unknown item'}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.scans}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.impressions}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.views}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.clicks}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.leads}</td>
                                                        <td style={{ padding: '0.6rem' }}>{row.conversions}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </>
            )}
        </DashboardLayout>
    )
}
