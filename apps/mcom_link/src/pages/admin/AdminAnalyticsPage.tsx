import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import { api } from '../../api/apiClient'
import {
    downloadAnalyticsCsv,
    getAdminBreakdown,
    getAdminConversions,
    getAdminFunnel,
    getAdminLeads,
    getAdminOverview,
    getAdminTimeseries,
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
    business: 'Business',
    highStreet: 'High Street',
    group: 'Group',
    campaign: 'Campaign',
    brand: 'Brand',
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
    { key: 'returningCustomers', label: 'Returning customers' },
    { key: 'leads', label: 'Leads' },
    { key: 'redemptions', label: 'Redemptions' },
    { key: 'couponRedemptions', label: 'Coupon redemptions' },
    { key: 'conversions', label: 'Confirmed sales' },
]

export default function AdminAnalyticsPage() {
    const [from, setFrom] = useState(isoDate(30))
    const [to, setTo] = useState(isoDate(0))
    const [dimension, setDimension] = useState('item')
    const [overview, setOverview] = useState<AnalyticsOverview | null>(null)
    const [series, setSeries] = useState<any[]>([])
    const [breakdown, setBreakdown] = useState<any>(null)
    const [funnel, setFunnel] = useState<AnalyticsFunnel | null>(null)
    const [leads, setLeads] = useState<any[]>([])
    const [conversions, setConversions] = useState<any[]>([])
    const [tab, setTab] = useState<'overview' | 'leads' | 'conversions'>('overview')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [conversionForm, setConversionForm] = useState({
        businessId: '',
        campaignId: '',
        qrCodeId: '',
        valueCents: '',
        source: 'MANUAL',
        externalReference: '',
    })
    const [scope, setScope] = useState({
        city: '',
        borough: '',
        highStreetId: '',
        businessId: '',
        groupId: '',
        campaignId: '',
        brandId: '',
        rotatorId: '',
        qrCodeId: '',
    })
    const [options, setOptions] = useState<{
        highStreets: Array<{ id: string; name: string }>
        businesses: Array<{ id: string; name: string }>
        groups: Array<{ id: string; name: string }>
        campaigns: Array<{ id: string; name: string }>
        brands: Array<{ id: string; name: string }>
        rotators: Array<{ id: string; name: string }>
        qrCodes: Array<{ id: string; label: string }>
    }>({
        highStreets: [],
        businesses: [],
        groups: [],
        campaigns: [],
        brands: [],
        rotators: [],
        qrCodes: [],
    })

    const filters = useMemo(
        () => ({
            from,
            to,
            dimension,
            ...(scope.city ? { city: scope.city } : {}),
            ...(scope.borough ? { borough: scope.borough } : {}),
            ...(scope.highStreetId ? { highStreetId: scope.highStreetId } : {}),
            ...(scope.businessId ? { businessId: scope.businessId } : {}),
            ...(scope.groupId ? { groupId: scope.groupId } : {}),
            ...(scope.campaignId ? { campaignId: scope.campaignId } : {}),
            ...(scope.brandId ? { brandId: scope.brandId } : {}),
            ...(scope.rotatorId ? { rotatorId: scope.rotatorId } : {}),
            ...(scope.qrCodeId ? { qrCodeId: scope.qrCodeId } : {}),
        }),
        [from, to, dimension, scope],
    )

    useEffect(() => {
        Promise.all([
            api.get<any>('/admin/high-streets'),
            api.get<any>('/admin/businesses'),
            api.get<any>('/admin/groups'),
            api.get<any>('/admin/campaigns'),
            api.get<any>('/admin/brands'),
            api.get<any>('/admin/rotators'),
            api.get<any>('/admin/qr-codes?limit=100'),
        ])
            .then(([streets, businesses, groups, campaigns, brands, rotators, qrCodes]) => {
                const rows = (value: any) => (Array.isArray(value) ? value : value?.items ?? [])
                const map = (value: any) =>
                    rows(value)
                        .filter((row: any) => row?.id)
                        .map((row: any) => ({
                            id: row.id,
                            name: row.name || row.label || row.id,
                        }))
                setOptions({
                    highStreets: map(streets),
                    businesses: rows(businesses).map((row: any) => ({ id: row.id, name: row.name })),
                    groups: map(groups),
                    campaigns: map(campaigns),
                    brands: map(brands),
                    rotators: map(rotators),
                    qrCodes: rows(qrCodes).map((row: any) => ({ id: row.id, label: row.label })),
                })
            })
            .catch(() => undefined)
    }, [])

    const load = async () => {
        try {
            setLoading(true)
            const [overviewData, seriesData, breakdownData, funnelData, leadData, conversionData] =
                await Promise.all([
                    getAdminOverview(filters),
                    getAdminTimeseries({ ...filters, interval: 'day' }),
                    getAdminBreakdown(filters),
                    getAdminFunnel(filters),
                    getAdminLeads({
                        from,
                        to,
                        limit: 50,
                        ...(scope.businessId ? { businessId: scope.businessId } : {}),
                        ...(scope.campaignId ? { campaignId: scope.campaignId } : {}),
                    }),
                    getAdminConversions({
                        from,
                        to,
                        ...(scope.businessId ? { businessId: scope.businessId } : {}),
                        ...(scope.campaignId ? { campaignId: scope.campaignId } : {}),
                    }),
                ])
            setOverview(overviewData)
            setSeries(seriesData)
            setBreakdown(breakdownData)
            setFunnel(funnelData)
            setLeads(leadData.items ?? [])
            setConversions(conversionData)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters])

    const chartMax = Math.max(
        1,
        ...series.map((row) => Math.max(row.impressions, row.clicks, row.scans)),
    )

    const createConversion = async () => {
        try {
            await api.post('/admin/analytics/conversions', {
                businessId: conversionForm.businessId || undefined,
                campaignId: conversionForm.campaignId || undefined,
                qrCodeId: conversionForm.qrCodeId || undefined,
                valueCents: conversionForm.valueCents
                    ? Number(conversionForm.valueCents)
                    : undefined,
                source: conversionForm.source,
                externalReference:
                    conversionForm.externalReference || undefined,
            })
            setConversionForm({
                businessId: '',
                campaignId: '',
                qrCodeId: '',
                valueCents: '',
                source: 'MANUAL',
                externalReference: '',
            })
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="Analytics">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                <div>
                    <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 900 }}>Network analytics</h1>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                        Impressions are deliveries, not unique people. Every rate shows its denominator.
                    </p>
                </div>
                <button
                    className="db-btn db-btn-ghost"
                    onClick={() =>
                        void downloadAnalyticsCsv(
                            '/admin/analytics/export',
                            { ...filters },
                            `mcomlinks-analytics-${to || 'today'}.csv`,
                        ).catch((e) => setError((e as Error).message))
                    }
                >
                    Export CSV
                </button>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {error}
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
                            {['item', 'rotator', 'business', 'highStreet', 'group', 'campaign', 'brand', 'qrCode'].map((value) => (
                                <option key={value} value={value}>{value}</option>
                            ))}
                        </select>
                    </label>
                    <div style={{ display: 'flex', gap: '0.25rem', marginLeft: 'auto' }}>
                        {(['overview', 'leads', 'conversions'] as const).map((value) => (
                            <button
                                key={value}
                                className={`db-btn ${tab === value ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                onClick={() => setTab(value)}
                                style={{ textTransform: 'capitalize' }}
                            >
                                {value}
                            </button>
                        ))}
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem', marginTop: '0.75rem' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        City
                        <input className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={scope.city} onChange={(event) => setScope({ ...scope, city: event.target.value })} placeholder="e.g. London" />
                    </label>
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        Borough
                        <input className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={scope.borough} onChange={(event) => setScope({ ...scope, borough: event.target.value })} placeholder="e.g. Southwark" />
                    </label>
                    <ScopeSelect label="High Street" value={scope.highStreetId} onChange={(highStreetId) => setScope({ ...scope, highStreetId })} options={options.highStreets} />
                    <ScopeSelect label="Business" value={scope.businessId} onChange={(businessId) => setScope({ ...scope, businessId })} options={options.businesses} />
                    <ScopeSelect label="Group" value={scope.groupId} onChange={(groupId) => setScope({ ...scope, groupId })} options={options.groups} />
                    <ScopeSelect label="Campaign" value={scope.campaignId} onChange={(campaignId) => setScope({ ...scope, campaignId })} options={options.campaigns} />
                    <ScopeSelect label="Brand" value={scope.brandId} onChange={(brandId) => setScope({ ...scope, brandId })} options={options.brands} />
                    <ScopeSelect label="Rotator" value={scope.rotatorId} onChange={(rotatorId) => setScope({ ...scope, rotatorId })} options={options.rotators} />
                    <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        QR code
                        <select className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={scope.qrCodeId} onChange={(event) => setScope({ ...scope, qrCodeId: event.target.value })}>
                            <option value="">All QR codes</option>
                            {options.qrCodes.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
                        </select>
                    </label>
                </div>
            </div>

            {loading ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>Loading analytics...</div>
            ) : tab === 'overview' ? (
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
                        <div style={{ display: 'flex', gap: '1rem', fontSize: '0.7rem', color: '#64748b', marginTop: '0.5rem' }}>
                            <span>■ Impressions</span>
                            <span style={{ color: '#10b981' }}>■ Clicks</span>
                            <span style={{ color: '#f59e0b' }}>■ QR scans</span>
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
            ) : tab === 'leads' ? (
                <div className="db-card">
                    <h2 className="db-card-title">Leads</h2>
                    {leads.length === 0 ? (
                        <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No leads in this range.</p>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', color: '#64748b' }}>
                                        <th style={{ padding: '0.6rem' }}>Name</th>
                                        <th style={{ padding: '0.6rem' }}>Email</th>
                                        <th style={{ padding: '0.6rem' }}>Status</th>
                                        <th style={{ padding: '0.6rem' }}>Consent</th>
                                        <th style={{ padding: '0.6rem' }}>Created</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {leads.map((lead) => (
                                        <tr key={lead.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                            <td style={{ padding: '0.6rem' }}>{lead.name || '—'}</td>
                                            <td style={{ padding: '0.6rem' }}>{lead.email || '—'}</td>
                                            <td style={{ padding: '0.6rem' }}>{lead.status}</td>
                                            <td style={{ padding: '0.6rem' }}>{lead.consentState}</td>
                                            <td style={{ padding: '0.6rem' }}>{new Date(lead.createdAt).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: '1rem', alignItems: 'start' }}>
                    <div className="db-card">
                        <h2 className="db-card-title">Confirmed sales</h2>
                        {conversions.length === 0 ? (
                            <p style={{ color: '#94a3b8', fontSize: '0.85rem' }}>No confirmed conversions in this range.</p>
                        ) : (
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', color: '#64748b' }}>
                                        <th style={{ padding: '0.6rem' }}>Source</th>
                                        <th style={{ padding: '0.6rem' }}>Value</th>
                                        <th style={{ padding: '0.6rem' }}>Status</th>
                                        <th style={{ padding: '0.6rem' }}>Reference</th>
                                        <th style={{ padding: '0.6rem' }}>Occurred</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {conversions.map((conversion) => (
                                        <tr key={conversion.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                                            <td style={{ padding: '0.6rem' }}>{conversion.source}</td>
                                            <td style={{ padding: '0.6rem' }}>{conversion.valueCents != null ? `£${(conversion.valueCents / 100).toFixed(2)}` : '—'}</td>
                                            <td style={{ padding: '0.6rem' }}>{conversion.status}</td>
                                            <td style={{ padding: '0.6rem' }}>{conversion.externalReference || '—'}</td>
                                            <td style={{ padding: '0.6rem' }}>{new Date(conversion.occurredAt).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                    <div className="db-card">
                        <h2 className="db-card-title">Record conversion</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                            <label className="db-form-group">
                                <span className="db-label">Business (optional)</span>
                                <select className="db-input" value={conversionForm.businessId} onChange={(event) => setConversionForm({ ...conversionForm, businessId: event.target.value })}>
                                    <option value="">No business</option>
                                    {options.businesses.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                                </select>
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Campaign (optional)</span>
                                <select className="db-input" value={conversionForm.campaignId} onChange={(event) => setConversionForm({ ...conversionForm, campaignId: event.target.value })}>
                                    <option value="">No campaign</option>
                                    {options.campaigns.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                                </select>
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">QR code (optional)</span>
                                <select className="db-input" value={conversionForm.qrCodeId} onChange={(event) => setConversionForm({ ...conversionForm, qrCodeId: event.target.value })}>
                                    <option value="">No QR code</option>
                                    {options.qrCodes.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
                                </select>
                            </label>
                            <input className="db-input" placeholder="Value in pence" value={conversionForm.valueCents} onChange={(event) => setConversionForm({ ...conversionForm, valueCents: event.target.value })} />
                            <input className="db-input" placeholder="External reference" value={conversionForm.externalReference} onChange={(event) => setConversionForm({ ...conversionForm, externalReference: event.target.value })} />
                            <button className="db-btn db-btn-primary" onClick={() => void createConversion()}>Record confirmed sale</button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}

function ScopeSelect({
    label,
    value,
    onChange,
    options,
}: {
    label: string
    value: string
    onChange: (value: string) => void
    options: Array<{ id: string; name: string }>
}) {
    return (
        <label style={{ fontSize: '0.75rem', fontWeight: 800 }}>
            {label}
            <select className="db-input" style={{ display: 'block', marginTop: '0.25rem' }} value={value} onChange={(event) => onChange(event.target.value)}>
                <option value="">All</option>
                {options.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
        </label>
    )
}
