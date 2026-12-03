import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AgentLayout from '../../components/AgentLayout'
import StatusBadge from '../../components/StatusBadge'
import { workflowApi } from '../../api/core'
import type { BusinessMe } from '../../types'

export default function WorkspaceBusinessesPage() {
    const [businesses, setBusinesses] = useState<BusinessMe[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        workflowApi.businesses
            .list()
            .then(setBusinesses)
            .catch((e) => setError((e as Error).message))
            .finally(() => setLoading(false))
    }, [])

    return (
        <AgentLayout title="My Businesses">
            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}
            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading businesses…</div>
            ) : businesses.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
                    You have no assigned businesses yet. An Admin or Account Manager can assign one.
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                    {businesses.map((business) => {
                        const counts = (business as BusinessMe & { _count?: Record<string, number> })._count
                        return (
                            <Link key={business.id} to={`/agent/businesses/${business.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                                <div className="db-card" style={{ height: '100%' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'flex-start' }}>
                                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{business.name}</h3>
                                        <StatusBadge status={business.status} />
                                    </div>
                                    <p style={{ margin: '0.4rem 0 0.75rem', fontSize: '0.8rem', color: '#64748b' }}>
                                        {business.highStreet?.name || 'No high street linked'}
                                    </p>
                                    <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#475569', fontWeight: 700 }}>
                                        <span>{counts?.products ?? 0} products</span>
                                        <span>{counts?.services ?? 0} services</span>
                                        <span>{counts?.promotionalItems ?? 0} promotions</span>
                                    </div>
                                    <div style={{ marginTop: '1rem', color: '#2563eb', fontWeight: 800, fontSize: '0.8rem' }}>Open workspace →</div>
                                </div>
                            </Link>
                        )
                    })}
                </div>
            )}
        </AgentLayout>
    )
}
