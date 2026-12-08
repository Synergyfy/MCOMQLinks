import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import CampaignPreview from '../../components/CampaignPreview'
import {
    adminApi,
    type CampaignLocationDetail,
    type CampaignLocationTree,
    type RotatorPreviewResult,
} from '../../api/core'
import { apiAssetUrl } from '../../api/tracking'
import type { Campaign } from '../../types'

function formatDate(value?: string | null) {
    return value ? new Date(value).toLocaleDateString() : null
}

function CountCircle({ value, tone = 'blue' }: { value: number; tone?: 'blue' | 'grey' }) {
    return (
        <span
            style={{
                minWidth: 26,
                height: 26,
                padding: '0 0.35rem',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.72rem',
                fontWeight: 900,
                background: value === 0 ? '#f1f5f9' : tone === 'blue' ? '#2563eb' : '#e2e8f0',
                color: value === 0 ? '#94a3b8' : tone === 'blue' ? '#fff' : '#334155',
                flexShrink: 0,
            }}
        >
            {value}
        </span>
    )
}

function PendingPill({ value }: { value: number }) {
    if (!value) return null
    return (
        <span
            style={{
                fontSize: '0.62rem',
                fontWeight: 900,
                color: '#b45309',
                background: '#fffbeb',
                border: '1px solid #fde68a',
                padding: '0.1rem 0.35rem',
                borderRadius: 999,
            }}
        >
            {value} pending
        </span>
    )
}

function CampaignMeta({ campaign }: { campaign: Campaign }) {
    const start = formatDate(campaign.startDate)
    const end = formatDate(campaign.endDate)
    return (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>
            {start && <span>Starts {start}</span>}
            {end && <span>Ends {end}</span>}
            {campaign.externalCouponCode && <span>Code {campaign.externalCouponCode}</span>}
            {campaign.category && <span>{campaign.category}</span>}
            {campaign.duration && <span>{campaign.duration}</span>}
        </div>
    )
}

export default function AdminCampaignsPage() {
    const [segment, setSegment] = useState<'locations' | 'independent'>('locations')
    const [tree, setTree] = useState<CampaignLocationTree | null>(null)
    const [treeLoading, setTreeLoading] = useState(true)
    const [selectedCity, setSelectedCity] = useState<string | null>(null)
    const [selectedBorough, setSelectedBorough] = useState<string | null>(null)
    const [selectedHighStreetId, setSelectedHighStreetId] = useState<string | null>(null)
    const [detail, setDetail] = useState<CampaignLocationDetail | null>(null)
    const [detailLoading, setDetailLoading] = useState(false)
    const [pendingSelection, setPendingSelection] = useState<Record<string, boolean>>({})
    const [bulkLoading, setBulkLoading] = useState(false)

    const [independent, setIndependent] = useState<Campaign[]>([])
    const [independentLoading, setIndependentLoading] = useState(false)

    const [modalCampaign, setModalCampaign] = useState<Campaign | null>(null)
    const [modalLoading, setModalLoading] = useState(false)
    const [previewCampaign, setPreviewCampaign] = useState<Campaign | null>(null)
    const [previewLoading, setPreviewLoading] = useState(false)
    const [rotatorPreview, setRotatorPreview] = useState<RotatorPreviewResult | null>(null)
    const [rotatorPreviewOpen, setRotatorPreviewOpen] = useState(false)
    const [rotatorPreviewLoading, setRotatorPreviewLoading] = useState(false)
    const [shareLoading, setShareLoading] = useState(false)
    const [notes, setNotes] = useState('')
    const [saving, setSaving] = useState(false)

    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)

    const loadTree = async () => {
        try {
            setTreeLoading(true)
            const data = await adminApi.campaigns.locations()
            setTree(data)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setTreeLoading(false)
        }
    }

    const loadDetail = async (highStreetId: string) => {
        try {
            setDetailLoading(true)
            const data = await adminApi.campaigns.locationDetail(highStreetId)
            setDetail(data)
            setPendingSelection({})
            setError(null)
        } catch (e) {
            setError((e as Error).message)
            setDetail(null)
        } finally {
            setDetailLoading(false)
        }
    }

    const loadIndependent = async () => {
        try {
            setIndependentLoading(true)
            const rows = await adminApi.campaigns.list({ placement: 'INDEPENDENT' })
            setIndependent(rows)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setIndependentLoading(false)
        }
    }

    useEffect(() => {
        void loadTree()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (selectedHighStreetId) void loadDetail(selectedHighStreetId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedHighStreetId])

    useEffect(() => {
        if (segment === 'independent') void loadIndependent()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [segment])

    const pendingIds = useMemo(
        () => detail?.pending.map((campaign) => campaign.id) ?? [],
        [detail],
    )
    const selectedPendingIds = pendingIds.filter((id) => pendingSelection[id])
    const allPendingSelected =
        pendingIds.length > 0 && selectedPendingIds.length === pendingIds.length

    const independentPending = independent.filter((campaign) => campaign.status === 'pending')
    const independentActive = independent.filter((campaign) =>
        ['active', 'scheduled'].includes(campaign.status),
    )

    const currentCity = useMemo(
        () => tree?.cities.find((city) => city.name === selectedCity) ?? null,
        [tree, selectedCity],
    )
    const currentBorough = useMemo(
        () =>
            currentCity?.boroughs.find(
                (borough) => borough.name === selectedBorough,
            ) ?? null,
        [currentCity, selectedBorough],
    )

    const goToCities = () => {
        setSelectedCity(null)
        setSelectedBorough(null)
        setSelectedHighStreetId(null)
    }
    const goToCity = (cityName: string) => {
        setSelectedCity(cityName)
        setSelectedBorough(null)
        setSelectedHighStreetId(null)
    }
    const goToBorough = (boroughName: string) => {
        setSelectedBorough(boroughName)
        setSelectedHighStreetId(null)
    }

    const approvePending = async (campaignIds?: string[]) => {
        if (!selectedHighStreetId) return
        if (campaignIds && campaignIds.length === 0) return
        try {
            setBulkLoading(true)
            setError(null)
            const result = await adminApi.campaigns.bulkApprove({
                highStreetId: selectedHighStreetId,
                ...(campaignIds ? { campaignIds } : {}),
            })
            setNotice(
                `${result.approved} campaign${result.approved === 1 ? '' : 's'} approved${
                    result.skipped ? ` · ${result.skipped} skipped` : ''
                }.`,
            )
            setPendingSelection({})
            await Promise.all([loadTree(), loadDetail(selectedHighStreetId)])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setBulkLoading(false)
        }
    }

    const approveIndependent = async (campaign: Campaign) => {
        try {
            setSaving(true)
            setError(null)
            await adminApi.campaigns.approve(campaign.id)
            setNotice(`"${campaign.name}" approved.`)
            await Promise.all([loadIndependent(), loadTree()])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const openCampaign = async (campaign: Campaign) => {
        setModalCampaign(campaign)
        setNotes('')
        setModalLoading(true)
        try {
            const fresh = await adminApi.campaigns.get(campaign.id)
            setModalCampaign(fresh)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setModalLoading(false)
        }
    }

    const closeCampaign = () => {
        setModalCampaign(null)
        setNotes('')
        setModalLoading(false)
    }

    const openPreview = async (campaign: Campaign) => {
        setPreviewCampaign(campaign)
        setPreviewLoading(true)
        try {
            const fresh = await adminApi.campaigns.get(campaign.id)
            setPreviewCampaign(fresh)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setPreviewLoading(false)
        }
    }

    const closePreview = () => {
        setPreviewCampaign(null)
        setPreviewLoading(false)
    }

    const copyHighStreetLink = async () => {
        if (!detail) return
        try {
            await navigator.clipboard.writeText(
                `${window.location.origin}/h/${detail.highStreet.slug}`,
            )
            setNotice('High Street link copied.')
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const downloadHighStreetQr = async () => {
        if (!detail) return
        setShareLoading(true)
        setError(null)
        try {
            const share = await adminApi.campaigns.highStreetShare(
                detail.highStreet.id,
            )
            if (!share.qr?.artworkPngPath) {
                throw new Error(
                    share.message ?? 'QR code is not ready for this High Street yet.',
                )
            }
            const response = await fetch(
                apiAssetUrl(share.qr.artworkPngPath),
            )
            if (!response.ok) {
                throw new Error('Could not download the QR artwork.')
            }
            const blob = await response.blob()
            const objectUrl = URL.createObjectURL(blob)
            const anchor = document.createElement('a')
            anchor.href = objectUrl
            anchor.download = `${detail.highStreet.slug}-qr.png`
            document.body.appendChild(anchor)
            anchor.click()
            anchor.remove()
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
            setNotice('High Street QR code downloaded.')
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setShareLoading(false)
        }
    }

    const openRotatorPreview = async () => {
        if (!detail) return
        if (!detail.rotator?.id) {
            setError('This High Street does not have a QLink yet.')
            return
        }
        setError(null)
        setRotatorPreviewOpen(true)
        setRotatorPreviewLoading(true)
        setRotatorPreview(null)
        try {
            const data = await adminApi.campaigns.previewHighStreetRotator(
                detail.rotator.id,
                12,
            )
            setRotatorPreview(data)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setRotatorPreviewLoading(false)
        }
    }

    const closeRotatorPreview = () => {
        setRotatorPreviewOpen(false)
        setRotatorPreviewLoading(false)
        setRotatorPreview(null)
    }

    const decide = async (action: 'approve' | 'reject' | 'requestChanges') => {
        if (!modalCampaign) return
        try {
            setSaving(true)
            setError(null)
            if (action === 'approve') {
                await adminApi.campaigns.approve(modalCampaign.id, notes || undefined)
                setNotice('Campaign approved.')
            } else if (action === 'reject') {
                if (!notes.trim()) throw new Error('A reason is required to reject a campaign')
                await adminApi.campaigns.reject(modalCampaign.id, notes)
                setNotice('Campaign rejected.')
            } else {
                if (!notes.trim()) throw new Error('A note is required when requesting changes')
                await adminApi.campaigns.requestChanges(modalCampaign.id, notes)
                setNotice('Changes requested.')
            }
            closeCampaign()
            await Promise.all([
                loadTree(),
                segment === 'independent' ? loadIndependent() : Promise.resolve(),
                selectedHighStreetId ? loadDetail(selectedHighStreetId) : Promise.resolve(),
            ])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const lifecycle = async (action: 'pause' | 'resume' | 'complete' | 'cancel') => {
        if (!modalCampaign) return
        try {
            setSaving(true)
            await adminApi.campaigns[action](modalCampaign.id)
            setNotice(`Campaign ${action}d.`)
            closeCampaign()
            await Promise.all([
                loadTree(),
                segment === 'independent' ? loadIndependent() : Promise.resolve(),
                selectedHighStreetId ? loadDetail(selectedHighStreetId) : Promise.resolve(),
            ])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const togglePending = (campaignId: string) =>
        setPendingSelection((current) => ({
            ...current,
            [campaignId]: !current[campaignId],
        }))

    const toggleAllPending = () =>
        setPendingSelection(
            allPendingSelected
                ? {}
                : Object.fromEntries(pendingIds.map((id) => [id, true])),
        )

    return (
        <AdminLayout title="Campaigns">
            <div className="db-card" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <h2 className="db-card-title" style={{ margin: 0 }}>Campaign review</h2>
                        <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem', maxWidth: 760 }}>
                            Browse campaigns by city, borough and High Street, review what is live, and
                            clear the approval queue for each location.
                        </p>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
                        {tree && segment === 'locations' && (
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                <span className="db-badge db-badge-approved">{tree.totals.campaignCount} live</span>
                                <span className="db-badge db-badge-pending">{tree.totals.pendingCount} pending</span>
                                <span className="db-badge db-badge-draft">{tree.totals.highStreets} High Streets</span>
                            </div>
                        )}
                        <Link
                            to="/admin/campaigns/new"
                            className="db-btn db-btn-primary db-btn-sm"
                            style={{ textDecoration: 'none' }}
                        >
                            + New campaign
                        </Link>
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    <button
                        className={`db-btn ${segment === 'locations' ? 'db-btn-primary' : 'db-btn-ghost'}`}
                        style={{ fontSize: '0.8rem' }}
                        onClick={() => setSegment('locations')}
                    >
                        Locations
                    </button>
                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', opacity: 0.55 }} disabled>
                        Groups
                    </button>
                    <button
                        className={`db-btn ${segment === 'independent' ? 'db-btn-primary' : 'db-btn-ghost'}`}
                        style={{ fontSize: '0.8rem' }}
                        onClick={() => setSegment('independent')}
                    >
                        Independent
                    </button>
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

            {segment === 'locations' ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 320px) minmax(0, 1fr)', gap: '1rem', alignItems: 'start' }}>
                    <div className="db-card" style={{ padding: '0.65rem', position: 'sticky', top: '1rem', maxHeight: 'calc(100vh - 7rem)', overflowY: 'auto' }}>
                        <div style={{ padding: '0.35rem 0.4rem 0.55rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.9rem' }}>Locations</strong>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>
                                {tree?.totals.highStreets ?? 0} High Streets
                            </span>
                        </div>

                        <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', flexWrap: 'wrap', padding: '0.45rem 0.4rem', marginBottom: '0.45rem', background: '#f8fafc', borderRadius: '0.55rem', fontSize: '0.72rem' }}>
                            <button
                                onClick={goToCities}
                                style={{ border: 0, background: 'none', padding: 0, color: !selectedCity ? '#1d4ed8' : '#64748b', fontWeight: !selectedCity ? 900 : 700, cursor: 'pointer' }}
                            >
                                All cities
                            </button>
                            {currentCity && (
                                <>
                                    <span style={{ color: '#cbd5e1' }}>›</span>
                                    <button
                                        onClick={() => goToCity(currentCity.name)}
                                        style={{ border: 0, background: 'none', padding: 0, color: !selectedBorough ? '#1d4ed8' : '#64748b', fontWeight: !selectedBorough ? 900 : 700, cursor: 'pointer' }}
                                    >
                                        {currentCity.name}
                                    </button>
                                </>
                            )}
                            {currentBorough && (
                                <>
                                    <span style={{ color: '#cbd5e1' }}>›</span>
                                    <span style={{ color: '#1d4ed8', fontWeight: 900 }}>{currentBorough.name}</span>
                                </>
                            )}
                        </div>

                        {treeLoading ? (
                            <p style={{ color: '#94a3b8', fontSize: '0.82rem', padding: '0.5rem' }}>Loading locations…</p>
                        ) : !tree?.cities.length ? (
                            <p style={{ color: '#94a3b8', fontSize: '0.82rem', padding: '0.5rem' }}>No locations yet.</p>
                        ) : !selectedCity || !currentCity ? (
                            <div style={{ display: 'grid', gap: '0.35rem' }}>
                                <div style={{ padding: '0 0.4rem 0.15rem', fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.06em', color: '#94a3b8', textTransform: 'uppercase' }}>
                                    Cities
                                </div>
                                {tree.cities.map((city) => (
                                    <button
                                        key={city.name}
                                        onClick={() => goToCity(city.name)}
                                        style={{
                                            width: '100%',
                                            display: 'flex',
                                            gap: '0.5rem',
                                            alignItems: 'center',
                                            padding: '0.62rem 0.55rem',
                                            borderRadius: '0.6rem',
                                            border: '1px solid #e2e8f0',
                                            background: '#fff',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                        }}
                                    >
                                        <span style={{ width: 28, height: 28, borderRadius: '0.45rem', background: '#eff6ff', color: '#2563eb', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 900, flexShrink: 0 }}>
                                            {city.name.slice(0, 1).toUpperCase()}
                                        </span>
                                        <span style={{ flex: 1, minWidth: 0 }}>
                                            <span style={{ display: 'block', fontSize: '0.84rem', fontWeight: 850 }}>{city.name}</span>
                                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>
                                                {city.boroughs.length} borough{city.boroughs.length === 1 ? '' : 's'}
                                            </span>
                                        </span>
                                        <CountCircle value={city.campaignCount} />
                                        <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>›</span>
                                    </button>
                                ))}
                            </div>
                        ) : !selectedBorough || !currentBorough ? (
                            <div style={{ display: 'grid', gap: '0.35rem' }}>
                                <div style={{ padding: '0.55rem 0.55rem', background: '#eff6ff', border: '1px solid #dbeafe', borderRadius: '0.6rem', marginBottom: '0.15rem' }}>
                                    <div style={{ fontSize: '0.62rem', fontWeight: 900, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>City</div>
                                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginTop: '0.15rem' }}>
                                        <strong style={{ flex: 1, fontSize: '0.9rem', color: '#1e3a8a' }}>{currentCity.name}</strong>
                                        <CountCircle value={currentCity.campaignCount} />
                                    </div>
                                </div>
                                <div style={{ padding: '0 0.4rem 0.15rem', fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.06em', color: '#94a3b8', textTransform: 'uppercase' }}>
                                    Boroughs
                                </div>
                                {currentCity.boroughs.map((borough) => (
                                    <button
                                        key={borough.name}
                                        onClick={() => goToBorough(borough.name)}
                                        style={{
                                            width: '100%',
                                            display: 'flex',
                                            gap: '0.5rem',
                                            alignItems: 'center',
                                            padding: '0.58rem 0.55rem',
                                            borderRadius: '0.6rem',
                                            border: '1px solid #e2e8f0',
                                            background: '#fff',
                                            cursor: 'pointer',
                                            textAlign: 'left',
                                        }}
                                    >
                                        <span style={{ flex: 1, minWidth: 0 }}>
                                            <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 800 }}>{borough.name}</span>
                                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>
                                                {borough.highStreets.length} High Street{borough.highStreets.length === 1 ? '' : 's'}
                                            </span>
                                        </span>
                                        {borough.pendingCount > 0 && <PendingPill value={borough.pendingCount} />}
                                        <CountCircle value={borough.campaignCount} tone="grey" />
                                        <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>›</span>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div style={{ display: 'grid', gap: '0.35rem' }}>
                                <div style={{ padding: '0.55rem 0.55rem', background: '#eff6ff', border: '1px solid #dbeafe', borderRadius: '0.6rem', marginBottom: '0.15rem' }}>
                                    <div style={{ fontSize: '0.62rem', fontWeight: 900, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Borough</div>
                                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginTop: '0.15rem' }}>
                                        <strong style={{ flex: 1, fontSize: '0.9rem', color: '#1e3a8a' }}>{currentBorough.name}</strong>
                                        <CountCircle value={currentBorough.campaignCount} />
                                    </div>
                                </div>
                                <div style={{ padding: '0 0.4rem 0.15rem', fontSize: '0.65rem', fontWeight: 900, letterSpacing: '0.06em', color: '#94a3b8', textTransform: 'uppercase' }}>
                                    High Streets
                                </div>
                                {currentBorough.highStreets.map((highStreet) => {
                                    const selected = highStreet.id === selectedHighStreetId
                                    return (
                                        <button
                                            key={highStreet.id}
                                            onClick={() => setSelectedHighStreetId(highStreet.id)}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                gap: '0.45rem',
                                                alignItems: 'center',
                                                padding: '0.58rem 0.55rem',
                                                borderRadius: '0.6rem',
                                                border: selected ? '1px solid #2563eb' : '1px solid #e2e8f0',
                                                background: selected ? '#eff6ff' : '#fff',
                                                color: selected ? '#1d4ed8' : '#0f172a',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            <span style={{ flex: 1, minWidth: 0 }}>
                                                <span style={{ display: 'block', fontSize: '0.82rem', fontWeight: 850, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{highStreet.name}</span>
                                                <span style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>{highStreet.campaignCount} active</span>
                                                {highStreet.pendingCount > 0 && (
                                                    <span style={{ display: 'block', marginTop: '0.18rem' }}>
                                                        <PendingPill value={highStreet.pendingCount} />
                                                    </span>
                                                )}
                                            </span>
                                            <CountCircle value={highStreet.campaignCount} tone={selected ? 'blue' : 'grey'} />
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>

                    <div style={{ display: 'grid', gap: '1rem' }}>
                        {!selectedHighStreetId ? (
                            <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem', color: '#64748b' }}>
                                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📍</div>
                                <h3 style={{ margin: '0 0 0.35rem', color: '#0f172a' }}>Select a High Street</h3>
                                <p style={{ margin: 0, fontSize: '0.85rem' }}>Choose a city, then a borough, then a High Street to review it.</p>
                            </div>
                        ) : detailLoading ? (
                            <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading High Street campaigns…</div>
                        ) : detail ? (
                            <>
                                <div className="db-card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                        <div>
                                            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                                {[detail.highStreet.city, detail.highStreet.borough].filter(Boolean).join(' · ') || 'High Street'}
                                            </div>
                                            <h2 style={{ margin: '0.25rem 0 0', fontSize: '1.25rem', fontWeight: 900 }}>{detail.highStreet.name}</h2>
                                            <div style={{ marginTop: '0.45rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                <span className="db-badge db-badge-approved">{detail.counts.active} live</span>
                                                <span className="db-badge db-badge-pending">{detail.counts.pending} awaiting approval</span>
                                                <StatusBadge status={detail.highStreet.status} />
                                                {detail.rotator && (
                                                    <span className="db-badge db-badge-draft">
                                                        {detail.rotator.strategy} QLink
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignSelf: 'flex-start' }}>
                                            <button
                                                className="db-btn db-btn-primary db-btn-sm"
                                                onClick={() => void openRotatorPreview()}
                                            >
                                                Preview QLink
                                            </button>
                                            <button
                                                className="db-btn db-btn-ghost db-btn-sm"
                                                onClick={() => void copyHighStreetLink()}
                                            >
                                                Copy link
                                            </button>
                                            <button
                                                className="db-btn db-btn-ghost db-btn-sm"
                                                disabled={shareLoading}
                                                onClick={() => void downloadHighStreetQr()}
                                            >
                                                {shareLoading ? 'Preparing QR…' : 'Download QR'}
                                            </button>
                                            <Link
                                                to={`/h/${detail.highStreet.slug}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="db-btn db-btn-ghost db-btn-sm"
                                                style={{ textDecoration: 'none' }}
                                            >
                                                Open live
                                            </Link>
                                        </div>
                                    </div>
                                </div>

                                <div className="db-card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 900 }}>Active campaigns</h3>
                                            <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>Currently live or scheduled in this High Street QLink.</p>
                                        </div>
                                        <CountCircle value={detail.active.length} />
                                    </div>
                                    {!detail.active.length ? (
                                        <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>No active campaigns in this High Street yet.</p>
                                    ) : (
                                        <div style={{ display: 'grid', gap: '0.5rem' }}>
                                            {detail.active.map((campaign) => (
                                                <div
                                                    key={campaign.id}
                                                    style={{
                                                        border: '1px solid #e2e8f0',
                                                        borderRadius: '0.7rem',
                                                        padding: '0.65rem 0.75rem',
                                                        background: '#fff',
                                                        display: 'flex',
                                                        gap: '0.65rem',
                                                        alignItems: 'center',
                                                        flexWrap: 'wrap',
                                                    }}
                                                >
                                                    {campaign.imageUrl ? (
                                                        <img src={campaign.imageUrl} alt={campaign.title} style={{ width: 58, height: 44, objectFit: 'cover', borderRadius: '0.45rem', flexShrink: 0 }} />
                                                    ) : (
                                                        <div style={{ width: 58, height: 44, borderRadius: '0.45rem', background: '#f1f5f9', flexShrink: 0 }} />
                                                    )}
                                                    <div style={{ flex: 1, minWidth: 180 }}>
                                                        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                            <span style={{ fontSize: '0.62rem', fontWeight: 900, color: '#2563eb', background: '#eff6ff', padding: '0.12rem 0.35rem', borderRadius: '0.28rem' }}>{campaign.contentType}</span>
                                                            <StatusBadge status={campaign.status} />
                                                        </div>
                                                        <div style={{ marginTop: '0.25rem', fontSize: '0.84rem', fontWeight: 850, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{campaign.name}</div>
                                                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{campaign.business?.name ?? 'Business'} · {campaign.title}</div>
                                                        <CampaignMeta campaign={campaign} />
                                                    </div>
                                                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                        <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openPreview(campaign)}>
                                                            Preview
                                                        </button>
                                                        <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openCampaign(campaign)}>
                                                            Review
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="db-card">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'start', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 900 }}>Approval queue</h3>
                                            <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>Approve everything, select a subset, or approve one campaign at a time.</p>
                                        </div>
                                        <PendingPill value={detail.pending.length} />
                                    </div>

                                    {!detail.pending.length ? (
                                        <p style={{ margin: 0, color: '#15803d', fontSize: '0.84rem', fontWeight: 700 }}>All clear — nothing waiting for approval here.</p>
                                    ) : (
                                        <>
                                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', padding: '0.55rem 0.65rem', background: '#f8fafc', borderRadius: '0.6rem', marginBottom: '0.6rem' }}>
                                                <label style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', fontSize: '0.76rem', fontWeight: 800, color: '#475569', cursor: 'pointer' }}>
                                                    <input type="checkbox" checked={allPendingSelected} onChange={toggleAllPending} />
                                                    Select all
                                                </label>
                                                <button
                                                    className="db-btn db-btn-primary db-btn-sm"
                                                    disabled={bulkLoading || selectedPendingIds.length === 0}
                                                    onClick={() => void approvePending(selectedPendingIds)}
                                                >
                                                    {bulkLoading ? 'Approving…' : `Approve selected (${selectedPendingIds.length})`}
                                                </button>
                                                <button
                                                    className="db-btn db-btn-ghost db-btn-sm"
                                                    disabled={bulkLoading}
                                                    onClick={() => void approvePending()}
                                                >
                                                    {bulkLoading ? 'Approving…' : `Approve all (${detail.pending.length})`}
                                                </button>
                                            </div>
                                            <div style={{ display: 'grid', gap: '0.5rem' }}>
                                                {detail.pending.map((campaign) => (
                                                    <div
                                                        key={campaign.id}
                                                        style={{
                                                            border: pendingSelection[campaign.id] ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                                                            background: pendingSelection[campaign.id] ? '#eff6ff' : '#fff',
                                                            borderRadius: '0.7rem',
                                                            padding: '0.6rem 0.7rem',
                                                            display: 'flex',
                                                            gap: '0.55rem',
                                                            alignItems: 'center',
                                                            flexWrap: 'wrap',
                                                        }}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={Boolean(pendingSelection[campaign.id])}
                                                            onChange={() => togglePending(campaign.id)}
                                                        />
                                                        {campaign.imageUrl ? (
                                                            <img src={campaign.imageUrl} alt={campaign.title} style={{ width: 50, height: 38, objectFit: 'cover', borderRadius: '0.4rem', flexShrink: 0 }} />
                                                        ) : (
                                                            <div style={{ width: 50, height: 38, borderRadius: '0.4rem', background: '#f1f5f9', flexShrink: 0 }} />
                                                        )}
                                                        <div style={{ flex: 1, minWidth: 180 }}>
                                                            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                                <span style={{ fontSize: '0.62rem', fontWeight: 900, color: '#7c3aed', background: '#f5f3ff', padding: '0.12rem 0.35rem', borderRadius: '0.28rem' }}>{campaign.contentType}</span>
                                                                <span style={{ fontSize: '0.74rem', fontWeight: 850 }}>{campaign.name}</span>
                                                            </div>
                                                            <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{campaign.business?.name ?? 'Business'} · {campaign.title}</div>
                                                            <CampaignMeta campaign={campaign} />
                                                        </div>
                                                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                            <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openPreview(campaign)}>
                                                                Preview
                                                            </button>
                                                            <button className="db-btn db-btn-primary db-btn-sm" disabled={bulkLoading} onClick={() => void approvePending([campaign.id])}>
                                                                Approve
                                                            </button>
                                                            <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openCampaign(campaign)}>
                                                                Review
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </div>
                            </>
                        ) : null}
                    </div>
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '1rem' }}>
                    <div className="db-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'start', flexWrap: 'wrap' }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>Independent campaigns</h3>
                                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.82rem' }}>
                                    Approved independent campaigns get their own public link and trackable QR code.
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <span className="db-badge db-badge-approved">{independentActive.length} live</span>
                                <span className="db-badge db-badge-pending">{independentPending.length} pending</span>
                            </div>
                        </div>
                    </div>

                    {independentLoading ? (
                        <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading independent campaigns…</div>
                    ) : (
                        <>
                            <div className="db-card">
                                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', fontWeight: 900 }}>Approval queue</h3>
                                {!independentPending.length ? (
                                    <p style={{ margin: 0, color: '#15803d', fontSize: '0.84rem', fontWeight: 700 }}>All clear — no independent campaigns pending.</p>
                                ) : (
                                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                                        {independentPending.map((campaign) => (
                                            <div key={campaign.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.7rem', padding: '0.6rem 0.7rem', display: 'flex', gap: '0.55rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                <div style={{ flex: 1, minWidth: 200 }}>
                                                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                        <span style={{ fontSize: '0.62rem', fontWeight: 900, color: '#2563eb', background: '#eff6ff', padding: '0.12rem 0.35rem', borderRadius: '0.28rem' }}>{campaign.contentType}</span>
                                                        <span style={{ fontSize: '0.78rem', fontWeight: 850 }}>{campaign.name}</span>
                                                    </div>
                                                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{campaign.business?.name ?? 'Business'} · {campaign.title}</div>
                                                    <CampaignMeta campaign={campaign} />
                                                </div>
                                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openPreview(campaign)}>
                                                        Preview
                                                    </button>
                                                    <button className="db-btn db-btn-primary db-btn-sm" disabled={saving} onClick={() => void approveIndependent(campaign)}>
                                                        Approve
                                                    </button>
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openCampaign(campaign)}>
                                                        Review
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 900 }}>Live independent campaigns</h3>
                                    <CountCircle value={independentActive.length} />
                                </div>
                                {!independentActive.length ? (
                                    <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>No live independent campaigns yet.</p>
                                ) : (
                                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                                        {independentActive.map((campaign) => (
                                            <div
                                                key={campaign.id}
                                                style={{ border: '1px solid #e2e8f0', borderRadius: '0.7rem', padding: '0.65rem 0.75rem', background: '#fff', display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}
                                            >
                                                {campaign.imageUrl ? (
                                                    <img src={campaign.imageUrl} alt={campaign.title} style={{ width: 58, height: 44, objectFit: 'cover', borderRadius: '0.45rem', flexShrink: 0 }} />
                                                ) : (
                                                    <div style={{ width: 58, height: 44, borderRadius: '0.45rem', background: '#f1f5f9', flexShrink: 0 }} />
                                                )}
                                                <div style={{ flex: 1, minWidth: 180 }}>
                                                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                        <span style={{ fontSize: '0.62rem', fontWeight: 900, color: '#2563eb', background: '#eff6ff', padding: '0.12rem 0.35rem', borderRadius: '0.28rem' }}>{campaign.contentType}</span>
                                                        <StatusBadge status={campaign.status} />
                                                    </div>
                                                    <div style={{ marginTop: '0.25rem', fontSize: '0.84rem', fontWeight: 850 }}>{campaign.name}</div>
                                                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{campaign.business?.name ?? 'Business'} · {campaign.title}</div>
                                                    <CampaignMeta campaign={campaign} />
                                                </div>
                                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openPreview(campaign)}>
                                                        Preview
                                                    </button>
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void openCampaign(campaign)}>
                                                        Review
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}

            {modalCampaign && (
                <div className="db-modal-overlay" onClick={closeCampaign}>
                    <div className="db-modal" style={{ maxWidth: 620 }} onClick={(event) => event.stopPropagation()}>
                        <div className="db-modal-header">
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>{modalCampaign.name}</h2>
                                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>{modalCampaign.business?.name ?? 'Business'}</p>
                            </div>
                            <button className="db-btn db-btn-ghost" onClick={closeCampaign}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '0.85rem' }}>
                            {modalLoading ? (
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>Loading campaign details…</p>
                            ) : (
                                <>
                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                        <StatusBadge status={modalCampaign.status} />
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#7c3aed' }}>{modalCampaign.contentType}</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb' }}>{modalCampaign.placement}</span>
                                    </div>
                                    {modalCampaign.imageUrl && (
                                        <img src={modalCampaign.imageUrl} alt={modalCampaign.title} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: '0.7rem' }} />
                                    )}
                                    <div>
                                        <div style={{ fontWeight: 850 }}>{modalCampaign.title}</div>
                                        <p style={{ margin: '0.25rem 0 0', color: '#475569', fontSize: '0.85rem' }}>{modalCampaign.shortDescription}</p>
                                    </div>
                                    <CampaignMeta campaign={modalCampaign} />
                                    {modalCampaign.steps?.length ? (
                                        <div>
                                            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>How to claim</div>
                                            <ol style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem', display: 'grid', gap: '0.35rem' }}>
                                                {modalCampaign.steps.map((step, index) => (
                                                    <li key={index} style={{ fontSize: '0.82rem', color: '#475569' }}>
                                                        <strong>{step.title}</strong>
                                                        {step.body ? <div>{step.body}</div> : null}
                                                    </li>
                                                ))}
                                            </ol>
                                        </div>
                                    ) : null}
                                    {modalCampaign.collectionItems?.length ? (
                                        <div>
                                            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>Collection</div>
                                            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem', fontSize: '0.82rem', color: '#475569' }}>
                                                {modalCampaign.collectionItems.map((row) => (
                                                    <li key={row.includedCampaignId}>{row.includedCampaign?.title ?? row.includedCampaign?.name ?? row.includedCampaignId}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    ) : null}

                                    {modalCampaign.status === 'pending' && (
                                        <div style={{ display: 'grid', gap: '0.6rem', borderTop: '1px solid #f1f5f9', paddingTop: '0.8rem' }}>
                                            <textarea className="db-input" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Decision notes (required to reject or request changes)" />
                                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                <button className="db-btn db-btn-primary db-btn-sm" disabled={saving} onClick={() => void decide('approve')}>Approve</button>
                                                <button className="db-btn db-btn-ghost db-btn-sm" disabled={saving} onClick={() => void decide('requestChanges')}>Request changes</button>
                                                <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} disabled={saving} onClick={() => void decide('reject')}>Reject</button>
                                            </div>
                                        </div>
                                    )}

                                    {['active', 'scheduled', 'paused'].includes(modalCampaign.status) && (
                                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', borderTop: '1px solid #f1f5f9', paddingTop: '0.8rem' }}>
                                            {modalCampaign.status !== 'paused' && (
                                                <button className="db-btn db-btn-ghost db-btn-sm" disabled={saving} onClick={() => void lifecycle('pause')}>Pause</button>
                                            )}
                                            {modalCampaign.status === 'paused' && (
                                                <button className="db-btn db-btn-primary db-btn-sm" disabled={saving} onClick={() => void lifecycle('resume')}>Resume</button>
                                            )}
                                            <button className="db-btn db-btn-ghost db-btn-sm" disabled={saving} onClick={() => void lifecycle('complete')}>Complete</button>
                                            <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} disabled={saving} onClick={() => void lifecycle('cancel')}>Cancel</button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {rotatorPreviewOpen && detail && (
                <div className="db-modal-overlay" onClick={closeRotatorPreview}>
                    <div
                        className="db-modal"
                        style={{ maxWidth: 760 }}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="db-modal-header">
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>
                                    High Street QLink preview
                                </h2>
                                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>
                                    {detail.highStreet.name}
                                    {detail.rotator ? ` · ${detail.rotator.strategy} strategy` : ''}
                                </p>
                            </div>
                            <button className="db-btn db-btn-ghost" onClick={closeRotatorPreview}>
                                ✕
                            </button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '0.75rem' }}>
                            {rotatorPreviewLoading ? (
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                                    Loading QLink preview…
                                </p>
                            ) : rotatorPreview ? (
                                <>
                                    <div
                                        style={{
                                            padding: '0.75rem 0.85rem',
                                            borderRadius: '0.65rem',
                                            border:
                                                ['split', 'random'].includes(rotatorPreview.strategy)
                                                    ? '1px solid #bbf7d0'
                                                    : '1px solid #fde68a',
                                            background:
                                                ['split', 'random'].includes(rotatorPreview.strategy)
                                                    ? '#f0fdf4'
                                                    : '#fffbeb',
                                            color:
                                                ['split', 'random'].includes(rotatorPreview.strategy)
                                                    ? '#166534'
                                                    : '#92400e',
                                            fontSize: '0.78rem',
                                            lineHeight: 1.5,
                                        }}
                                    >
                                        <strong>
                                            {['split', 'random'].includes(rotatorPreview.strategy)
                                                ? 'Weighted QLink active.'
                                                : 'This QLink is not using a weighted strategy.'}
                                        </strong>{' '}
                                        {['split', 'random'].includes(rotatorPreview.strategy)
                                            ? 'The sequence below uses each business’s current subscription priority (1–10) as its QLink weight, so higher-priority plans appear more often.'
                                            : 'Priority weights are shown below, but sequential and scarcity strategies only control order. Use Split or Random to apply subscription priority to frequency.'}
                                    </div>

                                    {!rotatorPreview.items.length ? (
                                        <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>
                                            No eligible campaigns are currently in this QLink.
                                        </p>
                                    ) : (
                                        <div style={{ display: 'grid', gap: '0.55rem' }}>
                                            {rotatorPreview.items.map((item, index) => {
                                                const priority = item.planPriority ?? item.effectiveWeight
                                                const weightPercent = Math.min(
                                                    100,
                                                    Math.max(0, (item.effectiveWeight / 10) * 100),
                                                )
                                                return (
                                                    <div
                                                        key={`${item.rotatorItemId}-${index}`}
                                                        style={{
                                                            display: 'flex',
                                                            gap: '0.65rem',
                                                            alignItems: 'center',
                                                            padding: '0.6rem 0.7rem',
                                                            border: '1px solid #e2e8f0',
                                                            borderRadius: '0.7rem',
                                                            background: '#fff',
                                                        }}
                                                    >
                                                        <span
                                                            style={{
                                                                width: 26,
                                                                height: 26,
                                                                borderRadius: 999,
                                                                background: '#eff6ff',
                                                                color: '#1d4ed8',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                fontSize: '0.7rem',
                                                                fontWeight: 900,
                                                                flexShrink: 0,
                                                            }}
                                                        >
                                                            {index + 1}
                                                        </span>
                                                        {item.imageUrl || item.imageUrls?.[0] ? (
                                                            <img
                                                                src={item.imageUrls?.[0] || item.imageUrl || ''}
                                                                alt={item.title}
                                                                style={{
                                                                    width: 54,
                                                                    height: 42,
                                                                    objectFit: 'cover',
                                                                    borderRadius: '0.4rem',
                                                                    flexShrink: 0,
                                                                }}
                                                            />
                                                        ) : (
                                                            <div
                                                                style={{
                                                                    width: 54,
                                                                    height: 42,
                                                                    borderRadius: '0.4rem',
                                                                    background: '#f1f5f9',
                                                                    flexShrink: 0,
                                                                }}
                                                            />
                                                        )}
                                                        <div style={{ flex: 1, minWidth: 180 }}>
                                                            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                                <span
                                                                    style={{
                                                                        fontSize: '0.6rem',
                                                                        fontWeight: 900,
                                                                        color: '#2563eb',
                                                                        background: '#eff6ff',
                                                                        padding: '0.1rem 0.35rem',
                                                                        borderRadius: '0.28rem',
                                                                    }}
                                                                >
                                                                    {item.contentType}
                                                                </span>
                                                                <span style={{ fontSize: '0.82rem', fontWeight: 850 }}>
                                                                    {item.title}
                                                                </span>
                                                            </div>
                                                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                                                {item.businessName}
                                                            </div>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.3rem' }}>
                                                                <span
                                                                    style={{
                                                                        fontSize: '0.66rem',
                                                                        fontWeight: 800,
                                                                        color: '#475569',
                                                                    }}
                                                                >
                                                                    Priority {priority}/10
                                                                </span>
                                                                <span
                                                                    style={{
                                                                        fontSize: '0.66rem',
                                                                        fontWeight: 700,
                                                                        color: '#94a3b8',
                                                                    }}
                                                                >
                                                                    weight {item.effectiveWeight}
                                                                </span>
                                                                <span
                                                                    style={{
                                                                        flex: 1,
                                                                        minWidth: 60,
                                                                        height: 6,
                                                                        borderRadius: 999,
                                                                        background: '#e2e8f0',
                                                                        overflow: 'hidden',
                                                                    }}
                                                                >
                                                                    <span
                                                                        style={{
                                                                            display: 'block',
                                                                            width: `${weightPercent}%`,
                                                                            height: '100%',
                                                                            background: '#2563eb',
                                                                        }}
                                                                    />
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>
                                    Preview could not be loaded.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {previewCampaign && (
                <div className="db-modal-overlay" onClick={closePreview}>
                    <div className="db-modal" style={{ maxWidth: 560 }} onClick={(event) => event.stopPropagation()}>
                        <div className="db-modal-header">
                            <div>
                                <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>Customer preview</h2>
                                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.78rem' }}>
                                    {previewCampaign.name} · {previewCampaign.status.replace('_', ' ')}
                                </p>
                            </div>
                            <button className="db-btn db-btn-ghost" onClick={closePreview}>✕</button>
                        </div>
                        <div className="db-modal-content">
                            {previewLoading ? (
                                <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>Loading preview…</p>
                            ) : (
                                <CampaignPreview
                                    draft={{
                                        name: previewCampaign.name,
                                        contentType: previewCampaign.contentType,
                                        placement: previewCampaign.placement,
                                        title: previewCampaign.title,
                                        description: previewCampaign.shortDescription ?? '',
                                        imageUrl: previewCampaign.imageUrl ?? '',
                                        ctaLabel: previewCampaign.ctaLabel,
                                        category: previewCampaign.category ?? '',
                                        duration: previewCampaign.duration ?? '',
                                        price:
                                            previewCampaign.price != null
                                                ? String(previewCampaign.price)
                                                : '',
                                        originalPrice:
                                            previewCampaign.originalPrice != null
                                                ? String(previewCampaign.originalPrice)
                                                : '',
                                        externalCouponCode:
                                            previewCampaign.externalCouponCode ?? '',
                                        destinationUrl:
                                            previewCampaign.destinationUrl ?? '',
                                        steps: previewCampaign.steps ?? [],
                                    }}
                                    businessName={previewCampaign.business?.name ?? ''}
                                    includedCampaigns={
                                        (previewCampaign.collectionItems ?? [])
                                            .map((row) => row.includedCampaign)
                                            .filter(Boolean) as unknown as Campaign[]
                                    }
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
