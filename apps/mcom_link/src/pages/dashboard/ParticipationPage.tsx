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
    groups: Array<{
        id: string
        name: string
        slug?: string
        status: string
        membership?: { role?: string; status?: string }
        campaigns: Array<{
            id: string
            name: string
            status: string
            participants: Array<{
                id: string
                status: string
                promotionalItem?: { id: string; title: string; status: string }
            }>
        }>
    }>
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

const tileLabelStyle = {
    fontSize: '0.65rem',
    fontWeight: 800,
    color: '#94a3b8',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.04em',
    marginBottom: '0.35rem',
}

export default function ParticipationPage() {
    const [data, setData] = useState<Participation | null>(null)
    const [groupRows, setGroupRows] = useState<Participation['groups']>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const refresh = async () => {
        try {
            setError(null)
            const [participation, groups] = await Promise.all([
                coreApi.participation(),
                coreApi.groups.list(),
            ])
            setData(participation as Participation)
            setGroupRows(groups as unknown as Participation['groups'])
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

            <div className="db-card" style={{ marginBottom: '1.25rem', padding: '1rem 1.15rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem 1.5rem' }}>
                    <div title="Approved content is considered for the shared High Street rotator. 247GBS controls placement, weights and rotation.">
                        <div style={tileLabelStyle}>High Street</div>
                        {data?.highStreet ? (
                            <>
                                <div style={{ fontWeight: 800 }}>{data.highStreet.name}</div>
                                <div className="db-help">
                                    {[data.highStreet.borough, data.highStreet.city, data.highStreet.postcode].filter(Boolean).join(' · ') || 'Location confirmed'}
                                </div>
                                <div style={{ marginTop: '0.4rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <StatusBadge status={data.highStreet.status} />
                                    {data.rotator && <StatusBadge status={data.rotator.status} label={`Rotator ${data.rotator.status}`} />}
                                </div>
                                {data.rotator && <div className="db-help" style={{ marginTop: '0.3rem' }}>Shared rotator · {data.rotator.strategy}</div>}
                            </>
                        ) : (
                            <div className="db-help">No High Street linked yet.</div>
                        )}
                    </div>

                    <div>
                        <div style={tileLabelStyle}>Groups</div>
                        {groupRows.length ? (
                            <div style={{ display: 'grid', gap: '0.45rem', maxHeight: 128, overflowY: 'auto' }}>
                                {groupRows.map((group) => (
                                    <div key={group.id}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                                            <span style={{ fontWeight: 700, fontSize: '0.85rem' }}>{group.name}</span>
                                            <StatusBadge status={group.membership?.status ?? 'active'} />
                                        </div>
                                        {group.campaigns.length === 0 ? (
                                            <div className="db-help">No open campaign.</div>
                                        ) : group.campaigns.map((campaign) => (
                                            <div key={campaign.id} className="db-help">
                                                {campaign.name} · {campaign.status}
                                                {campaign.participants.length > 0 && ` · ${campaign.participants.length} nomination${campaign.participants.length === 1 ? '' : 's'}`}
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="db-help">No group memberships yet. 247GBS can add your business to a group.</div>
                        )}
                    </div>

                    <div title="Account Managers and field agents are managed in the 247GBS Affiliates platform. Your assigned team will appear here once the Central Hub integration is connected.">
                        <div style={tileLabelStyle}>Support team</div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>247GBS Affiliates</div>
                        <div className="db-help">Central Hub not connected yet</div>
                    </div>

                    <div>
                        <div style={tileLabelStyle}>QR &amp; Links</div>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <Link
                                to="/dashboard/qr-codes"
                                className="db-btn db-btn-ghost db-btn-sm"
                                style={{ textDecoration: 'none' }}
                            >
                                Open QR &amp; Links
                            </Link>
                            {data?.highStreet?.slug && (
                                <>
                                    <a
                                        className="db-btn db-btn-ghost db-btn-sm"
                                        style={{ textDecoration: 'none' }}
                                        href={`/h/${data.highStreet.slug}`}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        View High Street
                                    </a>
                                    <button
                                        className="db-btn db-btn-ghost db-btn-sm"
                                        onClick={() =>
                                            void navigator.clipboard.writeText(
                                                `${window.location.origin}/h/${data.highStreet?.slug}`,
                                            )
                                        }
                                    >
                                        Copy link
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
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

            <ContentReadiness data={data} />
        </DashboardLayout>
    )
}

function ContentReadiness({ data }: { data: Participation | null }) {
    const statusCounts = data?.contentByStatus ?? {}
    const items = data?.items ?? []
    const countFor = (statuses: string[]) =>
        statuses.reduce((total, status) => total + (statusCounts[status] ?? 0), 0)

    const draftCount = countFor(['draft'])
    const reviewCount = countFor(['submitted', 'under_review'])
    const changesCount = countFor(['changes_required', 'rejected'])
    const eligibleCount = countFor(['approved', 'scheduled', 'active'])
    const inRotatorCount = items.filter((item) => item.inclusion?.status === 'included').length
    const readyCount = Math.max(eligibleCount - inRotatorCount, 0)
    const totalCount = Object.values(statusCounts).reduce((total, count) => total + count, 0)

    const now = useState(() => Date.now())[0]
    const in14Days = now + 14 * 86_400_000
    const expiringSoon = items.filter((item) => {
        if (!item.endDate || !['approved', 'scheduled', 'active'].includes(item.status)) return false
        const end = new Date(item.endDate).getTime()
        return end >= now && end <= in14Days
    }).length

    const tiles = [
        { label: 'Drafts', value: draftCount, help: 'Not submitted yet', color: '#475569', background: '#f8fafc' },
        { label: 'In review', value: reviewCount, help: 'Waiting on 247GBS', color: '#1d4ed8', background: '#eff6ff' },
        { label: 'Needs changes', value: changesCount, help: 'Changes requested or rejected', color: '#b45309', background: '#fffbeb' },
        { label: 'Ready to nominate', value: readyCount, help: 'Approved but not in the rotator', color: '#047857', background: '#ecfdf5' },
        { label: 'In the rotator', value: inRotatorCount, help: 'Currently included', color: '#0f172a', background: '#f1f5f9' },
    ]

    const message = (() => {
        if (totalCount === 0) {
            return 'No promotional content yet. Add a promotion so it can be reviewed and nominated for the High Street rotator.'
        }
        if (expiringSoon > 0) {
            return `${expiringSoon} approved item${expiringSoon === 1 ? '' : 's'} expire within 14 days. Update or replace ${expiringSoon === 1 ? 'it' : 'them'} to stay in the rotator.`
        }
        if (readyCount > 0 && inRotatorCount === 0) {
            return `${readyCount} approved item${readyCount === 1 ? '' : 's'} can be nominated for the High Street rotator. Use “Promotions for consideration” above to put ${readyCount === 1 ? 'it' : 'them'} forward.`
        }
        if (reviewCount > 0) {
            return `${reviewCount} item${reviewCount === 1 ? ' is' : 's are'} waiting for 247GBS review.`
        }
        if (inRotatorCount > 0) {
            return `${inRotatorCount} item${inRotatorCount === 1 ? ' is' : 's are'} live in the Shared High Street rotator.`
        }
        return 'No content is currently ready for the rotator. Add or update a promotion to get started.'
    })()

    return (
        <div className="db-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div>
                    <h2 className="db-card-title" style={{ margin: 0 }}>Content readiness</h2>
                    <p className="db-help" style={{ margin: '0.3rem 0 0' }}>
                        Where your content sits between draft and live in the High Street rotator.
                    </p>
                </div>
                <Link to="/dashboard/promotions" className="db-btn db-btn-ghost db-btn-sm" style={{ textDecoration: 'none' }}>
                    Manage promotions
                </Link>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.55rem', marginTop: '0.9rem' }}>
                {tiles.map((tile) => (
                    <div
                        key={tile.label}
                        style={{
                            padding: '0.65rem 0.75rem',
                            borderRadius: '0.6rem',
                            border: '1px solid #e2e8f0',
                            background: tile.background,
                        }}
                    >
                        <div style={{ fontSize: '1.2rem', fontWeight: 900, color: tile.color, lineHeight: 1.2 }}>{tile.value}</div>
                        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#334155', marginTop: '0.15rem' }}>{tile.label}</div>
                        <div style={{ fontSize: '0.67rem', color: '#64748b', marginTop: '0.1rem' }}>{tile.help}</div>
                    </div>
                ))}
            </div>

            <p style={{ margin: '0.9rem 0 0', padding: '0.65rem 0.8rem', borderRadius: '0.6rem', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#475569', fontSize: '0.8rem', lineHeight: 1.5 }}>
                {message}
            </p>
        </div>
    )
}
