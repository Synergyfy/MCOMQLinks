import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'

interface ParticipationInclusion {
    rotatorItemId: string
    status: string
    position: number
    weight: number
    priority: number
    startDate?: string | null
    endDate?: string | null
    scarcityLimit?: number | null
    deliveredCount: number
    claimCount: number
    pausedAt?: string | null
    pauseReason?: string | null
}

interface Participation {
    highStreet: {
        id: string
        slug?: string
        name: string
        city?: string | null
        borough?: string | null
        postcode?: string | null
        status: string
    } | null
    rotator: {
        id: string
        slug: string
        name: string
        status: string
        strategy: string
    } | null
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
        inclusion: ParticipationInclusion | null
    }>
    performance: {
        impressions: number
        views: number
        clicks: number
        claims: number
        byRotator: Array<{
            rotatorId: string
            name: string
            impressions: number
            clicks: number
            claims: number
        }>
    }
    notes: string
}

function Metric({ label, value }: { label: string; value: number }) {
    return (
        <div
            style={{
                padding: '0.85rem 1rem',
                border: '1px solid #e2e8f0',
                borderRadius: '0.75rem',
                background: '#f8fafc',
            }}
        >
            <div
                style={{
                    fontSize: '0.68rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: '#64748b',
                    fontWeight: 800,
                }}
            >
                {label}
            </div>
            <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#0f172a' }}>
                {value.toLocaleString()}
            </div>
        </div>
    )
}

export default function ParticipationPage() {
    const [data, setData] = useState<Participation | null>(null)
    const [groupRows, setGroupRows] = useState<Array<Record<string, unknown>>>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const refresh = async () => {
        try {
            setError(null)
            const [participation, groups] = await Promise.all([
                coreApi.participation(),
                coreApi.groups.list(),
            ])
            setData(participation)
            setGroupRows(groups)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void refresh()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const nominate = async (id: string, interested: boolean) => {
        try {
            await coreApi.promotions.setParticipation(id, interested)
            await refresh()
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
                            <div style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.25rem' }}>
                                {[data.highStreet.borough, data.highStreet.city, data.highStreet.postcode].filter(Boolean).join(' · ') || 'Location confirmed'}
                            </div>
                            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <StatusBadge status={data.highStreet.status} />
                                {data.rotator && <StatusBadge status={data.rotator.status} label={`Rotator ${data.rotator.status}`} />}
                                {data.rotator && (
                                    <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, alignSelf: 'center' }}>
                                        Strategy: {data.rotator.strategy}
                                    </span>
                                )}
                            </div>
                            <p style={{ margin: '0.75rem 0 0', color: '#64748b', fontSize: '0.8rem', lineHeight: 1.5 }}>
                                Approved content is considered for the shared High Street rotator. 247GBS controls placement, weights and rotation.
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
                    {groupRows.length ? (
                        groupRows.map((group) => {
                            const membership = group.membership as Record<string, unknown> | undefined
                            return (
                                <div key={String(group.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', gap: '0.5rem' }}>
                                    <span style={{ fontWeight: 700 }}>{String(group.name ?? 'Group')}</span>
                                    <StatusBadge status={String(membership?.status ?? 'active')} />
                                </div>
                            )
                        })
                    ) : (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                            You are not a member of a group campaign yet. 247GBS can add your business to a group.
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
                        QR codes are created and owned by 247GBS. View, download and copy the codes assigned
                        to your High Street, group and business campaigns from the QR &amp; Links page.
                    </p>
                    <Link
                        to="/dashboard/qr-codes"
                        className="db-btn db-btn-ghost"
                        style={{ marginTop: '0.75rem', fontSize: '0.75rem', textDecoration: 'none', display: 'inline-flex' }}
                    >
                        Open QR &amp; Links
                    </Link>
                    {data?.highStreet?.slug && (
                        <div style={{ marginTop: '0.75rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <a
                                className="db-btn db-btn-ghost"
                                style={{ fontSize: '0.75rem', textDecoration: 'none' }}
                                href={`/h/${data.highStreet.slug}`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                View High Street
                            </a>
                            <button
                                className="db-btn db-btn-ghost"
                                style={{ fontSize: '0.75rem' }}
                                onClick={() =>
                                    void navigator.clipboard.writeText(
                                        `${window.location.origin}/h/${data.highStreet?.slug}`,
                                    )
                                }
                            >
                                Copy link
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title" style={{ marginBottom: '0.4rem' }}>High Street performance</h2>
                <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.85rem' }}>
                    Live delivery and engagement attributed to your business in the High Street rotator.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
                    <Metric label="Impressions" value={data?.performance.impressions ?? 0} />
                    <Metric label="Views" value={data?.performance.views ?? 0} />
                    <Metric label="Clicks" value={data?.performance.clicks ?? 0} />
                    <Metric label="Claims" value={data?.performance.claims ?? 0} />
                </div>
                {data?.performance.byRotator?.length ? (
                    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {data.performance.byRotator.map((row) => (
                            <div key={row.rotatorId} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', padding: '0.6rem 0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.6rem', fontSize: '0.8rem' }}>
                                <strong>{row.name}</strong>
                                <span style={{ color: '#64748b', fontWeight: 700 }}>
                                    {row.impressions} impressions · {row.clicks} clicks · {row.claims} claims
                                </span>
                            </div>
                        ))}
                    </div>
                ) : null}
            </div>

            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title" style={{ marginBottom: '0.4rem' }}>Promotions for consideration</h2>
                <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.85rem' }}>
                    Nominate approved or active promotions for the shared High Street rotator. 247GBS
                    makes the final placement decision and controls weight, priority and dates.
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
                                            {item.inclusion && <StatusBadge status={item.inclusion.status} label={`Rotator: ${item.inclusion.status}`} />}
                                        </div>
                                        <div style={{ marginTop: '0.25rem', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>
                                            {item.itemType}
                                            {item.endDate ? ` · ends ${new Date(item.endDate).toLocaleDateString()}` : ''}
                                            {item.participationInterest ? ' · nominated' : ''}
                                            {item.inclusion ? ` · delivered ${item.inclusion.deliveredCount} · claims ${item.inclusion.claimCount}` : ''}
                                            {item.inclusion?.pauseReason ? ` · ${item.inclusion.pauseReason}` : ''}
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
