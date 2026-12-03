import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AgentLayout from '../../components/AgentLayout'
import StatusBadge from '../../components/StatusBadge'
import { workflowApi } from '../../api/core'
import type {
    BusinessProduct,
    BusinessService,
    CampaignRequest,
    PromotionalItem,
    TaskItem,
} from '../../types'

interface WorkspaceBusinessDetail {
    id: string
    name: string
    description: string
    contactEmail: string
    contactPhone?: string | null
    address?: string | null
    status: string
    plan: string
    highStreet?: { id: string; name: string; city?: string | null } | null
    assignments?: Array<{ id: string; role: string; isPrimary: boolean; user?: { id: string; name?: string; email: string } }>
    products?: BusinessProduct[]
    services?: BusinessService[]
    promotionalItems?: PromotionalItem[]
    campaignRequests?: CampaignRequest[]
    tasks?: TaskItem[]
}

export default function WorkspaceBusinessDetailPage() {
    const { id } = useParams<{ id: string }>()
    const [business, setBusiness] = useState<WorkspaceBusinessDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!id) return
        workflowApi.businesses
            .get(id)
            .then((data) => setBusiness(data as unknown as WorkspaceBusinessDetail))
            .catch((e) => setError((e as Error).message))
            .finally(() => setLoading(false))
    }, [id])

    if (loading) {
        return <AgentLayout title="Business Workspace"><div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading business…</div></AgentLayout>
    }

    if (!business) {
        return (
            <AgentLayout title="Business Workspace">
                <div className="db-card" style={{ textAlign: 'center', padding: '2.5rem', color: '#991b1b' }}>{error || 'Business not found.'}</div>
            </AgentLayout>
        )
    }

    return (
        <AgentLayout title={business.name}>
            <div style={{ marginBottom: '1rem' }}>
                <Link to="/agent/businesses" style={{ fontSize: '0.85rem', fontWeight: 700, color: '#2563eb', textDecoration: 'none' }}>← Back to businesses</Link>
            </div>

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                            <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900 }}>{business.name}</h2>
                            <StatusBadge status={business.status} />
                        </div>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.88rem' }}>{business.description}</p>
                        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.75rem', fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                            <span>{business.contactEmail}</span>
                            {business.contactPhone && <span>{business.contactPhone}</span>}
                            {business.highStreet && <span>{business.highStreet.name}</span>}
                            <span>Plan: {business.plan}</span>
                        </div>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a', marginBottom: '0.4rem' }}>Assigned team</div>
                        {business.assignments?.length
                            ? business.assignments.map((a) => (
                                <div key={a.id}>{a.user?.name || a.user?.email} · {a.role.replace('_', ' ')}{a.isPrimary ? ' (primary)' : ''}</div>
                            ))
                            : <div>No assignments</div>}
                    </div>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <Section title={`Products (${business.products?.length || 0})`}>
                    {business.products?.length ? business.products.map((p) => (
                        <Row key={p.id} title={p.name} status={p.status} detail={p.price != null ? `£${p.price.toFixed(2)}` : undefined} />
                    )) : <Muted label="No products yet." />}
                </Section>
                <Section title={`Services (${business.services?.length || 0})`}>
                    {business.services?.length ? business.services.map((s) => (
                        <Row key={s.id} title={s.name} status={s.status} detail={s.duration || (s.price != null ? `£${s.price.toFixed(2)}` : undefined)} />
                    )) : <Muted label="No services yet." />}
                </Section>
                <Section title={`Promotions (${business.promotionalItems?.length || 0})`}>
                    {business.promotionalItems?.length ? business.promotionalItems.map((p) => (
                        <Row key={p.id} title={p.title} status={p.status} detail={p.itemType} />
                    )) : <Muted label="No promotions yet." />}
                </Section>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1.5rem' }} className="db-grid-stack">
                <Section title={`Campaign requests (${business.campaignRequests?.length || 0})`} card>
                    {business.campaignRequests?.length ? business.campaignRequests.map((c) => (
                        <Row key={c.id} title={c.title} status={c.status} detail={c.budget != null ? `£${c.budget.toFixed(2)}` : undefined} />
                    )) : <Muted label="No campaign requests yet." />}
                </Section>
                <Section title={`Tasks (${business.tasks?.length || 0})`} card>
                    {business.tasks?.length ? business.tasks.map((t) => (
                        <Row key={t.id} title={t.title} status={t.status} detail={t.priority} />
                    )) : <Muted label="No tasks yet." />}
                </Section>
            </div>
        </AgentLayout>
    )
}

function Section({ title, children, card = true }: { title: string; children: React.ReactNode; card?: boolean }) {
    const content = (
        <>
            <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>{title}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>{children}</div>
        </>
    )
    return card ? <div className="db-card">{content}</div> : <div>{content}</div>
}

function Row({ title, status, detail }: { title: string; status: string; detail?: string }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center', padding: '0.45rem 0', borderBottom: '1px solid #f1f5f9' }}>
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
