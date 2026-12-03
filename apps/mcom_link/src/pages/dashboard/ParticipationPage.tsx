import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'

interface Participation {
    highStreet: { id: string; name: string; city?: string | null; status: string } | null
    groups: Array<{ id: string; name: string; status: string }>
    contentByStatus: Record<string, number>
    items: Array<{
        id: string
        title: string
        itemType: string
        status: string
        version: number
        participationInterest: boolean
        participationUpdatedAt?: string | null
        endDate?: string | null
    }>
    notes: string
}

export default function ParticipationPage() {
    const [data, setData] = useState<Participation | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        coreApi
            .participation()
            .then(setData)
            .catch((e) => setError((e as Error).message))
            .finally(() => setLoading(false))
    }, [])

    const nominate = async (id: string, interested: boolean) => {
        try {
            await coreApi.promotions.setParticipation(id, interested)
            const refreshed = await coreApi.participation()
            setData(refreshed)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    if (loading) {
        return (
            <DashboardLayout title="Rotator Participation">
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading participation…</div>
            </DashboardLayout>
        )
    }

    return (
        <DashboardLayout title="Rotator Participation">
            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>High Street</h2>
                    {data?.highStreet ? (
                        <>
                            <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{data.highStreet.name}</div>
                            <div style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.25rem' }}>{data.highStreet.city || 'Location confirmed'}</div>
                            <div style={{ marginTop: '0.75rem' }}>
                                <StatusBadge status="submitted" label="Participation requested" />
                            </div>
                            <p style={{ margin: '0.75rem 0 0', color: '#64748b', fontSize: '0.8rem', lineHeight: 1.5 }}>
                                Approved content is considered for the shared High Street rotator. 247GBS controls placement and rotation.
                            </p>
                        </>
                    ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                            No High Street is linked yet. Your Account Manager or 247GBS can assign one.
                        </p>
                    )}
                </div>

                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Groups</h2>
                    {data?.groups?.length ? (
                        data.groups.map((group) => (
                            <div key={group.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0' }}>
                                <span style={{ fontWeight: 700 }}>{group.name}</span>
                                <StatusBadge status={group.status} />
                            </div>
                        ))
                    ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                            You are not a member of a group campaign yet. Group participation opens in Phase 3.
                        </p>
                    )}
                </div>

                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Your support team</h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.55 }}>
                        Account Managers and field agents are managed in the 247GBS Affiliates platform.
                        Your assigned team and any delegated work will appear here through the Central Hub
                        integration once it is connected.
                    </p>
                </div>

                <div className="db-card">
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>QR & Links</h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.55 }}>
                        QR codes are created and owned by 247GBS. Dynamic links and campaign attribution
                        arrive in Phase 4; until then, your live content is reached through the existing
                        High Street links.
                    </p>
                    <div style={{ marginTop: '0.75rem' }}>
                        <StatusBadge status="scheduled" label="Available in Phase 4" />
                    </div>
                </div>
            </div>

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title" style={{ marginBottom: '0.4rem' }}>Promotions for consideration</h2>
                <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.85rem' }}>
                    Nominate approved or active promotions for the shared High Street rotator. 247GBS
                    makes the final placement decision; “included” status arrives with Phase 2 rotator items.
                </p>
                {(!data?.items || data.items.length === 0) ? (
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No promotional content yet.</p>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                        {data.items.map((item) => {
                            const canNominate = ['approved', 'active'].includes(item.status)
                            return (
                                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.75rem' }}>
                                    <div>
                                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <strong style={{ fontSize: '0.9rem' }}>{item.title}</strong>
                                            <StatusBadge status={item.status} />
                                            {item.version > 0 && <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>v{item.version}</span>}
                                        </div>
                                        <div style={{ marginTop: '0.25rem', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>
                                            {item.itemType}
                                            {item.endDate ? ` · ends ${new Date(item.endDate).toLocaleDateString()}` : ''}
                                            {item.participationInterest ? ' · nominated' : ''}
                                        </div>
                                    </div>
                                    {canNominate ? (
                                        <button
                                            className={`db-btn ${item.participationInterest ? 'db-btn-ghost' : 'db-btn-primary'}`}
                                            style={{ fontSize: '0.78rem' }}
                                            onClick={() => void nominate(item.id, !item.participationInterest)}
                                        >
                                            {item.participationInterest ? 'Withdraw nomination' : 'Nominate for rotation'}
                                        </button>
                                    ) : (
                                        <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>
                                            {item.status === 'submitted' || item.status === 'under_review'
                                                ? 'Awaiting approval'
                                                : 'Not eligible yet'}
                                        </span>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>

            <div className="db-card">
                <h2 className="db-card-title" style={{ marginBottom: '1rem' }}>Content readiness</h2>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {Object.entries(data?.contentByStatus || {}).length === 0 && (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No promotional content yet.</p>
                    )}
                    {Object.entries(data?.contentByStatus || {}).map(([status, count]) => (
                        <div key={status} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 0.9rem', border: '1px solid #e2e8f0', borderRadius: '0.75rem' }}>
                            <StatusBadge status={status} />
                            <strong>{count}</strong>
                        </div>
                    ))}
                </div>
                <p style={{ margin: '1rem 0 0', color: '#64748b', fontSize: '0.8rem', lineHeight: 1.5 }}>{data?.notes}</p>
            </div>
        </DashboardLayout>
        )
    }
