import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/apiClient'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'

interface DashboardStats {
    impressions: number
    views: number
    clicks: number
    leads: number
    conversions: number
    conversionValueCents: number
    activeCampaigns: number
    pendingCampaigns: number
    groupCount: number
    campaignCount: number
    qrCodeCount: number
    highStreet: { id: string; name: string; slug: string } | null
    rotator: { id: string; slug: string; name: string; status: string; strategy: string } | null
    liveCampaign: {
        id: string
        title: string
        description: string
        imageUrl: string | null
        contentType: string
        placement: string
        status: string
        startDate: string | null
        endDate: string | null
        price: number | null
        originalPrice: number | null
        externalCouponCode: string | null
    } | null
    quickActions: Array<{ label: string; link: string; type: string; icon?: string }>
}

export default function DashboardHome() {
    const [stats, setStats] = useState<DashboardStats | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        api.get<DashboardStats>('/dashboard/stats')
            .then(setStats)
            .catch((e) => setError(e?.message || 'Could not load dashboard'))
            .finally(() => setLoading(false))
    }, [])

    if (loading) {
        return (
            <DashboardLayout title="Loading Dashboard...">
                <div style={{ padding: '2rem', textAlign: 'center' }}>Loading your performance data...</div>
            </DashboardLayout>
        )
    }

    if (!stats) {
        return (
            <DashboardLayout title="Dashboard Unavailable">
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>Unable to load your dashboard</h2>
                    <p style={{ color: '#64748b' }}>{error || 'Please retry in a moment.'}</p>
                    <button className="db-btn db-btn-primary" onClick={() => window.location.reload()}>Retry</button>
                </div>
            </DashboardLayout>
        )
    }

    const metrics = [
        { label: 'Impressions', value: stats.impressions },
        { label: 'Campaign views', value: stats.views },
        { label: 'Clicks', value: stats.clicks },
        { label: 'Leads', value: stats.leads },
        { label: 'Confirmed sales', value: stats.conversions },
    ]

    return (
        <DashboardLayout title="Dashboard Overview">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900 }}>Welcome to McomQLink</h1>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem', maxWidth: 760 }}>
                    Your campaign hub for reaching customers through 247GBS. Create product, service,
                    coupon and offer campaigns, publish them to your High Street or as an independent
                    campaign and track the results.
                </p>
            </div>

            <div className="db-stats-grid" style={{ marginBottom: '1.5rem' }}>
                {metrics.map((metric) => (
                    <div key={metric.label} className="db-stat-card">
                        <div className="db-stat-label">{metric.label}</div>
                        <div className="db-stat-value">{metric.value.toLocaleString()}</div>
                    </div>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 1fr)', gap: '1.25rem' }}>
                <div className="db-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <h2 className="db-card-title" style={{ margin: 0 }}>Latest live campaign</h2>
                        <Link to="/dashboard/campaigns" className="db-btn db-btn-ghost" style={{ fontSize: '0.78rem', textDecoration: 'none' }}>View all</Link>
                    </div>
                    {stats.liveCampaign ? (
                        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 160px) 1fr', gap: '1rem', marginTop: '1rem', alignItems: 'start' }}>
                            {stats.liveCampaign.imageUrl ? (
                                <img src={stats.liveCampaign.imageUrl} alt={stats.liveCampaign.title} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: '0.65rem' }} />
                            ) : (
                                <div style={{ width: '100%', aspectRatio: '16/9', background: '#f1f5f9', borderRadius: '0.65rem' }} />
                            )}
                            <div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <StatusBadge status={stats.liveCampaign.status} />
                                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b' }}>{stats.liveCampaign.contentType}</span>
                                </div>
                                <h3 style={{ margin: '0.5rem 0 0.3rem', fontSize: '1.05rem', fontWeight: 850 }}>{stats.liveCampaign.title}</h3>
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.5 }}>{stats.liveCampaign.description || 'No description.'}</p>
                                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.7rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                    {stats.liveCampaign.price != null && <span>£{stats.liveCampaign.price.toFixed(2)}</span>}
                                    {stats.liveCampaign.externalCouponCode && <span>Code {stats.liveCampaign.externalCouponCode}</span>}
                                    {stats.liveCampaign.endDate && <span>Ends {new Date(stats.liveCampaign.endDate).toLocaleDateString()}</span>}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div style={{ padding: '2rem', textAlign: 'center', background: '#f8fafc', borderRadius: '0.75rem', marginTop: '1rem' }}>
                            <p style={{ color: '#64748b', fontWeight: 600, margin: 0 }}>No live campaigns yet. Create and submit a campaign to get started.</p>
                            <Link to="/dashboard/campaigns" className="db-btn db-btn-primary" style={{ marginTop: '0.75rem', textDecoration: 'none', display: 'inline-flex' }}>Create campaign</Link>
                        </div>
                    )}
                </div>

                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Your participation</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
                            <span style={{ color: '#64748b' }}>High Street</span>
                            <strong style={{ textAlign: 'right' }}>{stats.highStreet?.name ?? 'Not linked'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
                            <span style={{ color: '#64748b' }}>QLink</span>
                            <strong style={{ textAlign: 'right' }}>{stats.rotator ? `${stats.rotator.name.replace(/rotator/gi, 'QLink')} (${stats.rotator.status})` : 'Not configured'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>Groups</span><strong>{stats.groupCount}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>Campaigns</span><strong>{stats.campaignCount}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>QR codes</span><strong>{stats.qrCodeCount}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>Active campaigns</span><strong>{stats.activeCampaigns}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#64748b' }}>Awaiting review</span><strong>{stats.pendingCampaigns}</strong>
                        </div>
                    </div>
                    <div style={{ marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid #f1f5f9', fontSize: '0.75rem', color: '#64748b' }}>
                        Confirmed sales value: £{(stats.conversionValueCents / 100).toFixed(2)}
                    </div>
                </div>
            </div>

            <div className="db-card" style={{ marginTop: '1.25rem' }}>
                <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Quick actions</h2>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                    {stats.quickActions.map((action) => (
                        <Link key={action.link} to={action.link} className={`db-btn ${action.type === 'primary' ? 'db-btn-primary' : 'db-btn-ghost'}`} style={{ textDecoration: 'none', fontSize: '0.8rem' }}>
                            {action.icon === 'plus' ? '+ ' : ''}{action.label}
                        </Link>
                    ))}
                </div>
            </div>
        </DashboardLayout>
    )
}
