import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'

interface Participation {
    highStreet: { id: string; name: string; city?: string | null; status: string } | null
    groups: Array<{ id: string; name: string; status: string }>
    assignments: Array<{
        id: string
        role: string
        isPrimary: boolean
        user?: { id: string; name?: string; email: string; role: string }
    }>
    contentByStatus: Record<string, number>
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
                    <h2 className="db-card-title" style={{ marginBottom: '0.75rem' }}>Your team</h2>
                    {data?.assignments?.length ? (
                        data.assignments.map((assignment) => (
                            <div key={assignment.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                                <div>
                                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{assignment.user?.name || assignment.user?.email}</div>
                                    <div style={{ color: '#64748b', fontSize: '0.75rem' }}>{assignment.role.replace('_', ' ')}{assignment.isPrimary ? ' · Primary' : ''}</div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                            No Account Manager or Agent assigned yet.
                        </p>
                    )}
                </div>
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
