import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { useMembership } from '../../context/MembershipContext'
import { coreApi } from '../../api/core'
import { apiAssetUrl } from '../../api/tracking'
import type { Campaign } from '../../types'

interface CampaignShareData {
    link: string
    placement: string
    ready: boolean
    message: string | null
    qr: {
        id: string
        publicCode: string
        publicUrl: string
        artworkPath: string
        artworkPngPath: string
        status: string
        scanCount: number
        lastScanAt: string | null
    } | null
}

type CampaignTab = 'HIGH_STREET' | 'INDEPENDENT' | 'GROUP'

const CAMPAIGN_TABS: Array<{
    id: CampaignTab
    label: string
    locked?: boolean
}> = [
    { id: 'HIGH_STREET', label: 'High Street' },
    { id: 'INDEPENDENT', label: 'Independent' },
    { id: 'GROUP', label: 'Groups', locked: true },
]

export default function CampaignsPage() {
    const {
        quotas,
        isActive: membershipActive,
        isExpired: membershipExpired,
        loading: membershipLoading,
        ready: membershipReady,
    } = useMembership()
    const [campaigns, setCampaigns] = useState<Campaign[]>([])
    const [activeTab, setActiveTab] = useState<CampaignTab>('HIGH_STREET')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [shareCampaign, setShareCampaign] = useState<Campaign | null>(null)
    const [shareData, setShareData] = useState<CampaignShareData | null>(null)
    const [shareLoading, setShareLoading] = useState(false)
    const [shareError, setShareError] = useState<string | null>(null)

    const load = async () => {
        try {
            setLoading(true)
            const rows = await coreApi.campaigns.list()
            setCampaigns(rows.campaigns)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void load()
    }, [])

    const visibleCampaigns = useMemo(
        () =>
            activeTab === 'GROUP'
                ? []
                : campaigns.filter(
                      (row) => row.placement === activeTab,
                  ),
        [campaigns, activeTab],
    )

    const tabCounts = useMemo(() => {
        const counts: Record<CampaignTab, number> = {
            HIGH_STREET: 0,
            INDEPENDENT: 0,
            GROUP: 0,
        }
        campaigns.forEach((row) => {
            if (counts[row.placement as CampaignTab] !== undefined) {
                counts[row.placement as CampaignTab] += 1
            }
        })
        return counts
    }, [campaigns])

    const stats = useMemo(
        () => ({
            total: visibleCampaigns.length,
            pending: visibleCampaigns.filter(
                (row) => row.status === 'pending',
            ).length,
            active: visibleCampaigns.filter(
                (row) => row.status === 'active',
            ).length,
        }),
        [visibleCampaigns],
    )

    const allowances = useMemo(() => {
        // Match the backend: cancelled campaigns do not consume a placement's
        // allowance, and each placement has its own independent quota.
        const usedByPlacement: Record<string, number> = {
            HIGH_STREET: 0,
            INDEPENDENT: 0,
            GROUP: 0,
        }
        campaigns.forEach((row) => {
            if (row.status === 'cancelled') return
            if (usedByPlacement[row.placement] !== undefined) {
                usedByPlacement[row.placement] += 1
            }
        })

        const rows = [
            {
                placement: 'HIGH_STREET',
                label: 'High Street',
                quotaKey: 'maxHighStreetCampaigns',
                color: '#2563eb',
            },
            {
                placement: 'INDEPENDENT',
                label: 'Independent',
                quotaKey: 'maxIndependentCampaigns',
                color: '#8b5cf6',
            },
            {
                placement: 'GROUP',
                label: 'Group',
                quotaKey: 'maxGroupCampaigns',
                color: '#0ea5e9',
            },
        ].map((row) => {
            const configured = quotas[row.quotaKey]
            const unlimited = configured === -1
            const max =
                typeof configured === 'number' && configured >= 0
                    ? configured
                    : null
            const used = usedByPlacement[row.placement] ?? 0
            const remaining = max === null ? null : Math.max(0, max - used)
            return {
                ...row,
                used,
                max,
                unlimited,
                remaining,
                available: unlimited || max === null || used < max,
            }
        })

        // Group campaigns are not creatable yet, so only High Street and
        // Independent decide whether the "New campaign" button is enabled.
        const creatableRows = rows.filter((row) => row.placement !== 'GROUP')
        // Until the membership lookup settles, do not briefly lock the button.
        const planActive =
            !membershipReady || membershipLoading
                ? true
                : membershipActive && !membershipExpired
        return {
            rows,
            planActive,
            canCreate:
                planActive && creatableRows.some((row) => row.available),
        }
    }, [
        campaigns,
        quotas.maxHighStreetCampaigns,
        quotas.maxIndependentCampaigns,
        quotas.maxGroupCampaigns,
        membershipActive,
        membershipExpired,
        membershipLoading,
        membershipReady,
    ])

    const activeAllowance = allowances.rows.find(
        (row) => row.placement === activeTab,
    )
    const canCreateActive =
        allowances.planActive && Boolean(activeAllowance?.available)

    const cancelCampaign = async (campaign: Campaign) => {
        if (!window.confirm(`Cancel "${campaign.name}"?`)) return
        try {
            await coreApi.campaigns.cancel(campaign.id)
            setNotice('Campaign cancelled.')
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const publicLink = (campaign: Campaign) => {
        if (
            campaign.placement === 'HIGH_STREET' &&
            campaign.highStreet?.slug
        ) {
            return `${window.location.origin}/h/${campaign.highStreet.slug}`
        }
        return `${window.location.origin}/i/${campaign.slug}`
    }

    const copyPublicLink = async (campaign: Campaign) => {
        await navigator.clipboard.writeText(publicLink(campaign))
        setNotice(
            campaign.placement === 'HIGH_STREET'
                ? 'High Street QLink copied.'
                : 'Independent campaign link copied.',
        )
    }

    const openShare = async (campaign: Campaign) => {
        setShareCampaign(campaign)
        setShareData(null)
        setShareError(null)
        setShareLoading(true)
        try {
            const data = await coreApi.campaigns.qr(campaign.id)
            setShareData(data)
        } catch (e) {
            setShareError((e as Error).message)
        } finally {
            setShareLoading(false)
        }
    }

    const closeShare = () => {
        setShareCampaign(null)
        setShareData(null)
        setShareError(null)
    }

    const isLive = (campaign: Campaign) =>
        ['active', 'scheduled'].includes(campaign.status) &&
        campaign.placement !== 'GROUP'

    const editable = (campaign: Campaign) =>
        ['pending', 'rejected', 'changes_required'].includes(campaign.status) ||
        (campaign.placement === 'HIGH_STREET' &&
            ['active', 'scheduled'].includes(campaign.status))

    return (
        <DashboardLayout title="Campaigns">
            <div
                role="tablist"
                aria-label="Campaign placement"
                style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}
            >
                {CAMPAIGN_TABS.map((tab) => {
                    const selected = activeTab === tab.id
                    const locked = Boolean(tab.locked)
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-disabled={locked}
                            title={locked ? 'Group campaigns are coming soon' : undefined}
                            onClick={() => {
                                if (!locked) setActiveTab(tab.id)
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                padding: '0.6rem 1.25rem',
                                borderRadius: '0.75rem',
                                border: selected
                                    ? '1px solid #2563eb'
                                    : '1px solid #e2e8f0',
                                background: selected ? '#2563eb' : '#fff',
                                color: selected
                                    ? '#fff'
                                    : locked
                                      ? '#94a3b8'
                                      : '#334155',
                                fontWeight: 800,
                                fontSize: '0.85rem',
                                cursor: locked ? 'not-allowed' : 'pointer',
                                opacity: locked ? 0.65 : 1,
                            }}
                        >
                            <span>{tab.label}</span>
                            {locked ? (
                                <span aria-hidden="true">🔒</span>
                            ) : (
                                <span
                                    style={{
                                        fontSize: '0.7rem',
                                        fontWeight: 800,
                                        padding: '0.1rem 0.45rem',
                                        borderRadius: '999px',
                                        background: selected
                                            ? 'rgba(255,255,255,0.18)'
                                            : '#f1f5f9',
                                        color: selected ? '#fff' : '#64748b',
                                    }}
                                >
                                    {tabCounts[tab.id]}
                                </span>
                            )}
                        </button>
                    )
                })}
            </div>

            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '1rem',
                        flexWrap: 'wrap',
                    }}
                >
                    <div style={{ maxWidth: 760 }}>
                        <h2 className="db-card-title" style={{ margin: 0 }}>
                            Campaigns
                        </h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem', lineHeight: 1.6 }}>
                            Create product, service, coupon, offer or collection campaigns. High
                            Street campaigns are published immediately into the High Street QLink.
                            Independent campaigns are reviewed by admin, then you manage their own
                            public link and trackable QR code.
                        </p>
                    </div>
                    {canCreateActive ? (
                        <Link
                            to={`/dashboard/campaigns/new?placement=${activeTab}`}
                            className="db-btn db-btn-primary db-btn-sm"
                            style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
                        >
                            + New {activeAllowance?.label} campaign
                        </Link>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
                            <button
                                type="button"
                                className="db-btn db-btn-primary db-btn-sm"
                                disabled
                                title={
                                    allowances.planActive
                                        ? `Your plan has no ${activeAllowance?.label ?? 'campaign'} allowance left.`
                                        : 'Your plan has expired. Renew it to create campaigns.'
                                }
                                style={{ opacity: 0.55, cursor: 'not-allowed', alignSelf: 'flex-start' }}
                            >
                                {allowances.planActive
                                    ? `🔒 ${activeAllowance?.label ?? 'Campaign'} limit reached`
                                    : '🔒 Plan expired — renew to create'}
                            </button>
                            <Link
                                to="/dashboard/billing"
                                style={{ fontSize: '0.72rem', fontWeight: 800, color: '#2563eb', textDecoration: 'none' }}
                            >
                                Upgrade plan →
                            </Link>
                        </div>
                    )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <span className="db-badge db-badge-pending">{stats.pending} pending</span>
                    <span className="db-badge db-badge-approved">{stats.active} active</span>
                    <span className="db-badge db-badge-draft">{stats.total} total</span>
                </div>

                <div
                    style={{
                        marginTop: '1rem',
                        padding: '0.85rem 1rem',
                        borderRadius: '0.85rem',
                        border: canCreateActive ? '1px solid #dbeafe' : '1px solid #fecaca',
                        background: canCreateActive ? '#eff6ff' : '#fef2f2',
                    }}
                >
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: canCreateActive ? '#1e40af' : '#991b1b', marginBottom: '0.65rem' }}>
                        {activeAllowance?.label ?? 'Campaign'} allowance
                    </div>
                    {activeAllowance && (() => {
                        const row = activeAllowance
                        const detail = row.unlimited
                            ? `${row.used} created · Unlimited`
                            : row.max === null
                              ? `${row.used} created`
                              : row.used > row.max
                                ? `${row.used} of ${row.max} used · over limit`
                                : row.remaining && row.remaining > 0
                                  ? `${row.used} of ${row.max} used · ${row.remaining} left`
                                  : `${row.used} of ${row.max} used · limit reached`
                        return (
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'baseline' }}>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: row.available ? '#1e40af' : '#991b1b' }}>
                                        {row.label} campaigns
                                    </span>
                                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: row.available ? '#1d4ed8' : '#b91c1c' }}>
                                        {detail}
                                    </span>
                                </div>
                                {!row.unlimited && row.max !== null && row.max > 0 && (
                                    <div
                                        role="progressbar"
                                        aria-valuemin={0}
                                        aria-valuemax={row.max}
                                        aria-valuenow={Math.min(row.used, row.max)}
                                        aria-label={`${row.label} campaign allowance used`}
                                        style={{
                                            marginTop: '0.4rem',
                                            height: 8,
                                            borderRadius: 999,
                                            background: row.available ? '#dbeafe' : '#fee2e2',
                                            overflow: 'hidden',
                                        }}
                                    >
                                        <div
                                            style={{
                                                width: `${Math.min(100, (row.used / row.max) * 100)}%`,
                                                height: '100%',
                                                borderRadius: 999,
                                                background: row.available ? row.color : '#dc2626',
                                                transition: 'width 0.25s ease',
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                        )
                    })()}

                    {!canCreateActive && (
                        <p style={{ margin: '0.7rem 0 0', fontSize: '0.76rem', color: '#991b1b', lineHeight: 1.5 }}>
                            {allowances.planActive
                                ? `You have used all ${activeAllowance?.label ?? ''} campaign allowance on your current plan. Cancel a campaign or upgrade your plan to create another one.`
                                : 'Your plan has expired, so campaign creation is locked and your campaigns are hidden from public links and the High Street QLink. Renew your plan to continue.'}
                        </p>
                    )}
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}
            {notice && (
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '0.75rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {notice}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>
                    Loading campaigns…
                </div>
            ) : visibleCampaigns.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>
                        {activeTab === 'HIGH_STREET'
                            ? '🏬'
                            : activeTab === 'INDEPENDENT'
                              ? '📣'
                              : '🔒'}
                    </div>
                    <h3 style={{ margin: '0 0 0.5rem' }}>
                        {activeTab === 'HIGH_STREET'
                            ? 'No High Street campaigns yet'
                            : activeTab === 'INDEPENDENT'
                              ? 'No independent campaigns yet'
                              : 'Group campaigns are locked'}
                    </h3>
                    <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
                        {activeTab === 'HIGH_STREET'
                            ? 'Create a High Street campaign to publish it into your High Street QLink.'
                            : activeTab === 'INDEPENDENT'
                              ? 'Create an independent campaign, submit it for admin review, then share its own link and QR code.'
                              : 'Group campaigns are coming soon and will be unlocked in a future update.'}
                    </p>
                    {activeTab !== 'GROUP' && canCreateActive ? (
                        <Link
                            to={`/dashboard/campaigns/new?placement=${activeTab}`}
                            className="db-btn db-btn-primary"
                            style={{ textDecoration: 'none' }}
                        >
                            Create {activeAllowance?.label} campaign
                        </Link>
                    ) : activeTab !== 'GROUP' ? (
                        <div style={{ display: 'grid', gap: '0.5rem', justifyItems: 'center' }}>
                            <button className="db-btn db-btn-primary" disabled style={{ opacity: 0.55, cursor: 'not-allowed' }}>
                                🔒 Campaign limit reached
                            </button>
                            <Link to="/dashboard/billing" style={{ fontSize: '0.78rem', fontWeight: 800, color: '#2563eb', textDecoration: 'none' }}>
                                Upgrade plan →
                            </Link>
                        </div>
                    ) : null}
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '1rem' }}>
                    {visibleCampaigns.map((campaign) => (
                        <div key={campaign.id} className="db-card">
                            <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 340px', minWidth: 0 }}>
                                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>
                                            {campaign.contentType}
                                        </span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#7c3aed', background: '#f5f3ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>
                                            {campaign.placement}
                                        </span>
                                        <StatusBadge status={campaign.status} />
                                    </div>
                                    <h3 style={{ margin: '0.55rem 0 0.3rem', fontSize: '1.05rem', fontWeight: 800 }}>
                                        {campaign.name}
                                    </h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.86rem', lineHeight: 1.55 }}>
                                        {campaign.title !== campaign.name
                                            ? campaign.title
                                            : campaign.shortDescription || 'No description'}
                                    </p>
                                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.55rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                        <span>
                                            {campaign.startDate
                                                ? new Date(campaign.startDate).toLocaleDateString()
                                                : campaign.status === 'active'
                                                  ? 'Live now'
                                                  : 'Starts when approved'}
                                        </span>
                                        {campaign.endDate && (
                                            <span>Ends {new Date(campaign.endDate).toLocaleDateString()}</span>
                                        )}
                                        {campaign.externalCouponCode && (
                                            <span>Code: {campaign.externalCouponCode}</span>
                                        )}
                                        {campaign.category && <span>{campaign.category}</span>}
                                        {campaign.duration && <span>{campaign.duration}</span>}
                                        {campaign.collectionItems?.length ? (
                                            <span>{campaign.collectionItems.length} campaigns</span>
                                        ) : null}
                                    </div>
                                    {campaign.reviewNotes && ['rejected', 'changes_required'].includes(campaign.status) && (
                                        <p style={{ margin: '0.7rem 0 0', padding: '0.6rem 0.8rem', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '0.5rem', color: '#9a3412', fontSize: '0.8rem' }}>
                                            <strong>Admin note:</strong> {campaign.reviewNotes}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    {editable(campaign) && (
                                        <Link
                                            to={`/dashboard/campaigns/${campaign.id}/edit`}
                                            className="db-btn db-btn-ghost"
                                            style={{ fontSize: '0.8rem', textDecoration: 'none' }}
                                        >
                                            Edit
                                        </Link>
                                    )}
                                    {isLive(campaign) && (
                                        <>
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.8rem' }}
                                                onClick={() => void copyPublicLink(campaign)}
                                            >
                                                {campaign.placement === 'HIGH_STREET'
                                                    ? 'Copy QLink'
                                                    : 'Copy link'}
                                            </button>
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.8rem' }}
                                                onClick={() => void openShare(campaign)}
                                            >
                                                QR code
                                            </button>
                                        </>
                                    )}
                                    {!isLive(campaign) &&
                                        !['completed', 'cancelled', 'rejected'].includes(
                                            campaign.status,
                                        ) && (
                                            <span
                                                style={{
                                                    fontSize: '0.72rem',
                                                    fontWeight: 700,
                                                    color: '#94a3b8',
                                                }}
                                            >
                                                Link &amp; QR after approval
                                            </span>
                                        )}
                                    {!['completed', 'cancelled'].includes(campaign.status) && (
                                        <button
                                            className="db-btn db-btn-ghost"
                                            style={{ fontSize: '0.8rem', color: '#b91c1c' }}
                                            onClick={() => void cancelCampaign(campaign)}
                                        >
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {shareCampaign && (
                <div className="db-modal-overlay" onClick={closeShare}>
                    <div
                        className="db-modal"
                        style={{ maxWidth: 480 }}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="db-modal-header">
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>
                                    Share “{shareCampaign.name}”
                                </h2>
                                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>
                                    {shareCampaign.placement === 'HIGH_STREET'
                                        ? 'This code opens the High Street QLink that includes your campaign.'
                                        : 'This code opens your independent campaign.'}
                                </p>
                            </div>
                            <button className="db-btn db-btn-ghost" onClick={closeShare}>
                                ✕
                            </button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            {shareLoading ? (
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                                    Preparing your link and QR code…
                                </p>
                            ) : shareError ? (
                                <p style={{ margin: 0, color: '#b91c1c', fontSize: '0.85rem' }}>
                                    {shareError}
                                </p>
                            ) : shareData?.qr ? (
                                <>
                                    <div style={{ textAlign: 'center', background: '#f8fafc', borderRadius: '0.75rem', padding: '0.85rem' }}>
                                        <img
                                            src={apiAssetUrl(shareData.qr.artworkPath)}
                                            alt={`QR code for ${shareCampaign.name}`}
                                            style={{ width: 220, height: 220, maxWidth: '100%' }}
                                        />
                                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#64748b' }}>
                                            {shareData.qr.scanCount} scans ·{' '}
                                            {shareData.qr.lastScanAt
                                                ? `last ${new Date(shareData.qr.lastScanAt).toLocaleString()}`
                                                : 'no scans yet'}
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                                        <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>
                                            Trackable QR link
                                        </div>
                                        <div style={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                                            {shareData.qr.publicUrl}
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                                        <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>
                                            {shareCampaign.placement === 'HIGH_STREET'
                                                ? 'High Street QLink link'
                                                : 'Campaign link'}
                                        </div>
                                        <div style={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '0.76rem' }}>
                                            {`${window.location.origin}${shareData.link}`}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <button
                                            className="db-btn db-btn-primary db-btn-sm"
                                            onClick={() =>
                                                void navigator.clipboard
                                                    .writeText(shareData.qr?.publicUrl ?? '')
                                                    .then(() => setNotice('Trackable QR link copied.'))
                                            }
                                        >
                                            Copy QR link
                                        </button>
                                        <button
                                            className="db-btn db-btn-ghost db-btn-sm"
                                            onClick={() =>
                                                void navigator.clipboard
                                                    .writeText(
                                                        `${window.location.origin}${shareData.link}`,
                                                    )
                                                    .then(() =>
                                                        setNotice(
                                                            shareCampaign.placement === 'HIGH_STREET'
                                                                ? 'High Street QLink copied.'
                                                                : 'Independent campaign link copied.',
                                                        ),
                                                    )
                                            }
                                        >
                                            Copy link
                                        </button>
                                        <a
                                            className="db-btn db-btn-ghost db-btn-sm"
                                            style={{ textDecoration: 'none' }}
                                            href={apiAssetUrl(shareData.qr.artworkPngPath)}
                                            download
                                        >
                                            Download PNG
                                        </a>
                                        <a
                                            className="db-btn db-btn-ghost db-btn-sm"
                                            style={{ textDecoration: 'none' }}
                                            href={apiAssetUrl(shareData.qr.artworkPath)}
                                            download
                                        >
                                            Download SVG
                                        </a>
                                    </div>
                                </>
                            ) : (
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                                    {shareData?.message ??
                                        'This campaign does not have a public link yet.'}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
