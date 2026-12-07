import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import { api } from '../../api/apiClient'
import LoadingScreen from '../LoadingScreen'

interface AdminStats {
    totalBusinesses: number
    activeBusinesses: number
    businessesWithApprovedPromotions: number
    activeHighStreetRotators: number
    activeGroupRotators: number
    activeBusinessCampaigns: number
    activeBrandCampaigns: number
    pendingCampaignRequests: number
    pendingApprovals: number
    impressions: number
    views: number
    clicks: number
    scans: number
    leads: number
    conversions: number
    conversionValueCents: number
    systemStatus: string
}

export default function AdminDashboard() {
    const [stats, setStats] = useState<AdminStats | null>(null)
    const [alerts, setAlerts] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        Promise.all([api.get<AdminStats>('/admin/stats'), api.get<any[]>('/admin/alerts')])
            .then(([statsData, alertsData]) => {
                setStats(statsData)
                setAlerts(alertsData || [])
            })
            .catch((err) => setError(err?.message || 'Could not load admin summary'))
            .finally(() => setLoading(false))
    }, [])

    if (loading) return <LoadingScreen />

    const cards = [
        { label: 'Registered businesses', value: stats?.totalBusinesses ?? 0, hint: `${stats?.activeBusinesses ?? 0} active` },
        { label: 'With approved promotions', value: stats?.businessesWithApprovedPromotions ?? 0, hint: 'Businesses ready for rotation' },
        { label: 'Active High Street rotators', value: stats?.activeHighStreetRotators ?? 0, hint: 'Live customer experiences' },
        { label: 'Active group rotators', value: stats?.activeGroupRotators ?? 0, hint: 'Group campaigns' },
        { label: 'Active business campaigns', value: stats?.activeBusinessCampaigns ?? 0, hint: 'Dedicated business campaigns' },
        { label: 'Active brand campaigns', value: stats?.activeBrandCampaigns ?? 0, hint: 'Brand / partner campaigns' },
        { label: 'Pending campaign requests', value: stats?.pendingCampaignRequests ?? 0, hint: 'Awaiting review' },
        { label: 'Pending approvals', value: stats?.pendingApprovals ?? 0, hint: 'Content decisions' },
    ]

    const performance = [
        { label: 'Impressions', value: stats?.impressions ?? 0 },
        { label: 'Offer views', value: stats?.views ?? 0 },
        { label: 'Clicks', value: stats?.clicks ?? 0 },
        { label: 'QR scans', value: stats?.scans ?? 0 },
        { label: 'Leads', value: stats?.leads ?? 0 },
        { label: 'Confirmed sales', value: stats?.conversions ?? 0 },
    ]

    return (
        <AdminLayout title="Global Overview">
            {error && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}

            <div className="db-stats-grid" style={{ marginBottom: '1.5rem' }}>
                {cards.map((card) => (
                    <div key={card.label} className="db-stat-card">
                        <div className="db-stat-label">{card.label}</div>
                        <div className="db-stat-value">{card.value.toLocaleString()}</div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.35rem' }}>{card.hint}</div>
                    </div>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 1fr)', gap: '1.25rem' }}>
                <div className="db-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <div>
                            <h2 className="db-card-title" style={{ marginBottom: '0.35rem' }}>Network performance (24h)</h2>
                            <p style={{ margin: 0, color: '#64748b', fontSize: '0.82rem' }}>Canonical TrackingEvent metrics. Impressions are deliveries, not people.</p>
                        </div>
                        <Link to="/admin/analytics" className="db-btn db-btn-ghost" style={{ fontSize: '0.78rem', textDecoration: 'none' }}>Open analytics</Link>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.6rem', marginTop: '1rem' }}>
                        {performance.map((row) => (
                            <div key={row.label} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.65rem', background: '#f8fafc' }}>
                                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{row.label}</div>
                                <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>{row.value.toLocaleString()}</div>
                            </div>
                        ))}
                    </div>
                    <div style={{ marginTop: '0.8rem', fontSize: '0.78rem', color: '#64748b' }}>
                        Confirmed sales value: £{((stats?.conversionValueCents ?? 0) / 100).toFixed(2)}
                    </div>
                </div>

                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Operations</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <Link to="/admin/approvals" className="db-btn db-btn-ghost" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
                            <span>Content approvals</span><strong>{stats?.pendingApprovals ?? 0}</strong>
                        </Link>
                        <Link to="/admin/campaign-requests" className="db-btn db-btn-ghost" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
                            <span>Campaign requests</span><strong>{stats?.pendingCampaignRequests ?? 0}</strong>
                        </Link>
                        <Link to="/admin/rotators" className="db-btn db-btn-ghost" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
                            <span>High Street rotators</span><strong>{stats?.activeHighStreetRotators ?? 0}</strong>
                        </Link>
                        <Link to="/admin/campaigns" className="db-btn db-btn-ghost" style={{ justifyContent: 'space-between', textDecoration: 'none' }}>
                            <span>Campaigns</span><strong>{(stats?.activeBusinessCampaigns ?? 0) + (stats?.activeBrandCampaigns ?? 0) + (stats?.activeGroupRotators ?? 0)}</strong>
                        </Link>
                    </div>
                    <div style={{ marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid #f1f5f9', fontSize: '0.82rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>Network status</span>
                            <strong style={{ color: stats?.systemStatus === 'Operational' ? '#10b981' : '#ef4444' }}>{stats?.systemStatus ?? 'Unknown'}</strong>
                        </div>
                    </div>
                </div>
            </div>

            <div className="db-card" style={{ marginTop: '1.25rem' }}>
                <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Critical system alerts</h2>
                {alerts.length === 0 ? (
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No critical alerts found.</p>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {alerts.map((alert) => (
                            <div key={alert.id} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.65rem', fontSize: '0.82rem' }}>
                                <strong>{alert.message}</strong>
                                <div style={{ color: '#64748b', marginTop: '0.2rem' }}>{alert.type} · {alert.source}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </AdminLayout>
    )
}
