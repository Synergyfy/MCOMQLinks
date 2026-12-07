import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { api } from '../../api/apiClient'
import { adminApi } from '../../api/core'
import type {
    BusinessProduct,
    BusinessService,
    CampaignRequest,
    PromotionalItem,
} from '../../types'

interface BusinessDetail {
    id: string
    name: string
    description: string
    contactEmail: string
    contactPhone?: string | null
    address?: string | null
    borough?: string | null
    city?: string | null
    postcode?: string | null
    plan: string
    status: string
    subscriptionStatus: string
    highStreet?: { id: string; name: string; city?: string | null } | null
    user?: { id: string; name?: string; email: string; role: string }
    products?: BusinessProduct[]
    services?: BusinessService[]
    promotionalItems?: PromotionalItem[]
    campaignRequests?: CampaignRequest[]
}

export default function AdminBusinessDetailPage() {
    const { id } = useParams<{ id: string }>()
    const [business, setBusiness] = useState<BusinessDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [status, setStatus] = useState('')
    const [syncing, setSyncing] = useState(false)
    const [performance, setPerformance] = useState<{
        impressions?: number
        views?: number
        clicks?: number
        leads?: number
        conversions?: number
    } | null>(null)

    const load = async () => {
        if (!id) return
        try {
            setLoading(true)
            const [data, overview] = await Promise.all([
                adminApi.businesses.get(id),
                api.get<any>(`/admin/analytics/overview?businessId=${encodeURIComponent(id)}`).catch(() => null),
            ])
            setBusiness(data as unknown as BusinessDetail)
            setStatus((data as unknown as BusinessDetail).status)
            setPerformance(overview)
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
    }, [id])

    const updateStatus = async () => {
        if (!business) return
        try {
            await adminApi.businesses.update(business.id, {
                status,
                subscriptionStatus: status === 'active' ? 'active' : status,
            })
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const syncFromCentral = async () => {
        if (!business) return
        try {
            setSyncing(true)
            setError(null)
            const updated = await api.post<BusinessDetail>(
                `/admin/businesses/${business.id}/sync-central`,
                {},
            )
            setBusiness(updated)
            setStatus(updated.status)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSyncing(false)
        }
    }

    if (loading) {
        return <AdminLayout title="Business Detail"><div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading business…</div></AdminLayout>
    }
    if (!business) {
        return <AdminLayout title="Business Detail"><div className="db-card" style={{ textAlign: 'center', color: '#991b1b' }}>{error || 'Business not found.'}</div></AdminLayout>
    }

    return (
        <AdminLayout title={business.name}>
            <div style={{ marginBottom: '1rem' }}>
                <Link to="/admin/businesses" style={{ fontSize: '0.85rem', fontWeight: 700, color: '#2563eb', textDecoration: 'none' }}>← Back to businesses</Link>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1.5rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 420px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900 }}>{business.name}</h2>
                            <StatusBadge status={business.status} />
                            <StatusBadge status={business.subscriptionStatus} label={`Billing ${business.subscriptionStatus}`} />
                        </div>
                        <p style={{ margin: '0.5rem 0', color: '#64748b', fontSize: '0.9rem', lineHeight: 1.55 }}>{business.description}</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem', fontSize: '0.82rem', color: '#475569' }}>
                            <Info label="Contact" value={business.contactEmail} />
                            <Info label="Phone" value={business.contactPhone || '—'} />
                            <Info label="Address" value={[business.address, business.borough, business.city, business.postcode].filter(Boolean).join(', ') || '—'} />
                            <Info label="High Street" value={business.highStreet?.name || 'Not linked'} />
                            <Info label="Plan" value={business.plan} />
                            <Info label="Owner account" value={business.user?.email || '—'} />
                        </div>
                    </div>
                    <div style={{ flex: '0 0 220px' }}>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Account status</div>
                        <select className="db-input" value={status} onChange={(e) => setStatus(e.target.value)}>
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                            <option value="pending">Pending</option>
                            <option value="archived">Archived</option>
                        </select>
                        <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', margin: '0.9rem 0 0.4rem' }}>High Street</div>
                        <div
                            className="db-input"
                            style={{
                                background: '#f8fafc',
                                color: business.highStreet?.name ? '#0f172a' : '#64748b',
                                fontWeight: 700,
                            }}
                        >
                            {business.highStreet?.name || 'Not assigned by Central Hub yet'}
                        </div>
                        <p style={{ margin: '0.4rem 0 0', fontSize: '0.7rem', color: '#64748b', lineHeight: 1.5 }}>
                            High Street is assigned by Central Hub from the business location. Refresh to pull the latest assignment.
                        </p>
                        <button
                            className="db-btn db-btn-ghost"
                            style={{ width: '100%', marginTop: '0.5rem', justifyContent: 'center' }}
                            onClick={() => void syncFromCentral()}
                            disabled={syncing}
                        >
                            {syncing ? 'Refreshing…' : 'Refresh from Central Hub'}
                        </button>
                        <button className="db-btn db-btn-primary" style={{ width: '100%', marginTop: '0.6rem', justifyContent: 'center' }} onClick={() => void updateStatus()}>
                            Save business
                        </button>
                    </div>
                </div>
            </div>

            <div className="db-stats-grid" style={{ marginBottom: '1.5rem' }}>
                <Stat label="Products" value={business.products?.length ?? 0} />
                <Stat label="Services" value={business.services?.length ?? 0} />
                <Stat label="Promotions" value={business.promotionalItems?.length ?? 0} />
                <Stat label="Campaign requests" value={business.campaignRequests?.length ?? 0} />
            </div>

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>Promotional performance</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.6rem' }}>
                    <Metric label="Impressions" value={performance?.impressions ?? 0} />
                    <Metric label="Views" value={performance?.views ?? 0} />
                    <Metric label="Clicks" value={performance?.clicks ?? 0} />
                    <Metric label="Leads" value={performance?.leads ?? 0} />
                    <Metric label="Confirmed sales" value={performance?.conversions ?? 0} />
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                <Section title="Products">
                    {business.products?.length ? business.products.map((item) => (
                        <Row key={item.id} title={item.name} status={item.status} detail={item.price != null ? `£${item.price.toFixed(2)}` : undefined} />
                    )) : <Muted label="No products." />}
                </Section>
                <Section title="Services">
                    {business.services?.length ? business.services.map((item) => (
                        <Row key={item.id} title={item.name} status={item.status} detail={item.duration || undefined} />
                    )) : <Muted label="No services." />}
                </Section>
                <Section title="Promotions">
                    {business.promotionalItems?.length ? business.promotionalItems.map((item) => (
                        <Row key={item.id} title={item.title} status={item.status} detail={`${item.itemType}${item.version ? ` · v${item.version}` : ''}`} />
                    )) : <Muted label="No promotions." />}
                </Section>
                <Section title="Campaign requests">
                    {business.campaignRequests?.length ? business.campaignRequests.map((item) => (
                        <Row key={item.id} title={item.title} status={item.status} detail={item.budget != null ? `£${item.budget.toFixed(2)}` : undefined} />
                    )) : <Muted label="No campaign requests." />}
                </Section>
            </div>
        </AdminLayout>
    )
}

function Info({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ marginTop: '0.15rem', color: '#334155' }}>{value}</div>
        </div>
    )
}

function Stat({ label, value }: { label: string; value: number }) {
    return (
        <div className="db-stat-card">
            <div className="db-stat-label">{label}</div>
            <div className="db-stat-value">{value}</div>
        </div>
    )
}

function Metric({ label, value }: { label: string; value: number }) {
    return (
        <div style={{ padding: '0.7rem', border: '1px solid #e2e8f0', borderRadius: '0.6rem', background: '#f8fafc' }}>
            <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>{label}</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 900 }}>{value.toLocaleString()}</div>
        </div>
    )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="db-card">
            <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>{title}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>{children}</div>
        </div>
    )
}

function Row({ title, status, detail }: { title: string; status: string; detail?: string }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center', padding: '0.4rem 0', borderBottom: '1px solid #f1f5f9' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{title}</span>
            <span style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {detail && <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>{detail}</span>}
                <StatusBadge status={status} />
            </span>
        </div>
    )
}

function Muted({ label }: { label: string }) {
    return <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.82rem' }}>{label}</p>
}
