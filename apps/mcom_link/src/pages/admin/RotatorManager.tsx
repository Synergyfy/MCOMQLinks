import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import LoadingScreen from '../LoadingScreen'
import { api } from '../../api/apiClient'

interface RotatorSummary {
    id: string
    slug: string
    name: string
    status: string
    strategy: string
    fallbackBehavior: string
    customLink?: string | null
    startDate?: string | null
    endDate?: string | null
}

interface HighStreetRow {
    id: string
    slug: string
    name: string
    campaignName: string
    city?: string | null
    borough?: string | null
    postcode?: string | null
    country?: string | null
    scope: string
    status: string
    isActive: boolean
    businessCount: number
    rotatorCount: number
    activeItemCount: number
    rotator: RotatorSummary | null
}

interface RotatorItem {
    id: string
    promotionalItemId: string
    businessId: string
    position: number
    weight: number
    priority: number
    status: string
    startDate?: string | null
    endDate?: string | null
    scarcityLimit?: number | null
    deliveredCount: number
    claimCount: number
    pauseReason?: string | null
    promotionalItem: {
        id: string
        title: string
        itemType: string
        status: string
        imageUrl?: string | null
        shortDescription?: string
    }
    business: {
        id: string
        name: string
        status: string
        subscriptionStatus: string
    }
}

interface HighStreetDetail {
    id: string
    slug: string
    name: string
    campaignName: string
    address?: string
    city?: string | null
    borough?: string | null
    postcode?: string | null
    country?: string | null
    scope: string
    status: string
    isActive: boolean
    businesses: Array<{
        id: string
        name: string
        status: string
        subscriptionStatus: string
        postcode?: string | null
    }>
    rotators: Array<RotatorSummary & { items: RotatorItem[] }>
}

interface EligibleItem {
    id: string
    title: string
    itemType: string
    status: string
    imageUrl?: string | null
    shortDescription?: string
    participationInterest: boolean
    eligible: boolean
    eligibilityReason?: string | null
    inclusion: {
        rotatorItemId: string
        status: string
        position: number
        weight: number
        priority: number
        scarcityLimit?: number | null
        deliveredCount: number
        claimCount: number
    } | null
}

interface EligibleBusiness {
    id: string
    name: string
    status: string
    subscriptionStatus: string
    postcode?: string | null
    items: EligibleItem[]
}

interface EligibleContent {
    highStreet: { id: string; name: string; slug: string; status: string }
    rotator: RotatorSummary | null
    businesses: EligibleBusiness[]
}

interface PreviewResponse {
    strategy: string
    items: Array<{
        rotatorItemId: string
        title: string
        businessName: string
        itemType: string
    }>
    fallback: { type: string; message?: string; url?: string }
    totalEligible: number
}

const STRATEGIES = [
    { value: 'sequential', label: 'Sequential (stable order)' },
    { value: 'random', label: 'Weighted random' },
    { value: 'scarcity', label: 'Scarcity (delivery limited)' },
    { value: 'split', label: 'Split (weighted cycle)' },
]

const FALLBACKS = [
    { value: 'default', label: 'Branded default' },
    { value: 'link', label: 'Custom URL redirect' },
    { value: 'expired', label: 'Offer ended notice' },
]

const STATUS_COLORS: Record<string, { background: string; color: string }> = {
    active: { background: '#dcfce7', color: '#166534' },
    scheduled: { background: '#dbeafe', color: '#1d4ed8' },
    draft: { background: '#f1f5f9', color: '#475569' },
    configured: { background: '#e0e7ff', color: '#3730a3' },
    paused: { background: '#fef3c7', color: '#92400e' },
    closed: { background: '#fee2e2', color: '#991b1b' },
    archived: { background: '#e2e8f0', color: '#475569' },
    included: { background: '#dcfce7', color: '#166534' },
    removed: { background: '#fee2e2', color: '#991b1b' },
}

function Badge({ value }: { value: string }) {    const colors = STATUS_COLORS[value] ?? STATUS_COLORS.draft
    return (
        <span
            style={{
                ...colors,
                padding: '0.15rem 0.5rem',
                borderRadius: '999px',
                fontSize: '0.68rem',
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
            }}
        >
            {value.replace(/_/g, ' ')}
        </span>
    )
}

function toDateInput(value?: string | null): string {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    return date.toISOString().slice(0, 10)
}

export default function RotatorManager() {
    const [rows, setRows] = useState<HighStreetRow[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [detail, setDetail] = useState<HighStreetDetail | null>(null)
    const [eligible, setEligible] = useState<EligibleContent | null>(null)
    const [loading, setLoading] = useState(true)
    const [detailLoading, setDetailLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [createOpen, setCreateOpen] = useState(false)
    const [preview, setPreview] = useState<PreviewResponse | null>(null)
    const [previewOpen, setPreviewOpen] = useState(false)
    const [fallbackTest, setFallbackTest] = useState<string | null>(null)
    const [newHighStreet, setNewHighStreet] = useState({
        name: '',
        campaignName: '',
        city: 'London',
        borough: '',
        postcode: '',
    })

    const rotator = detail?.rotators[0] ?? null
    const activeItemCount =
        rotator?.items.filter((item) => item.status === 'included').length ?? 0
    const includedItemIds = useMemo(
        () =>
            new Set(
                (rotator?.items ?? [])
                    .filter((item) => item.status === 'included')
                    .map((item) => item.promotionalItemId),
            ),
        [rotator],
    )

    const loadRows = async (keepSelection = true) => {
        try {
            setLoading(true)
            setError(null)
            const params = new URLSearchParams()
            if (search.trim()) params.set('search', search.trim())
            if (statusFilter) params.set('status', statusFilter)
            const suffix = params.toString() ? `?${params.toString()}` : ''
            const data = await api.get<HighStreetRow[]>(
                `/admin/high-streets${suffix}`,
            )
            const safeRows = Array.isArray(data) ? data : []
            setRows(safeRows)
            if (!keepSelection || !selectedId) {
                const preferred =
                    safeRows.find(
                        (row) =>
                            row.rotator?.status === 'active' &&
                            row.activeItemCount > 0,
                    )?.id ??
                    safeRows.find((row) => row.rotator)?.id ??
                    safeRows[0]?.id ??
                    null
                setSelectedId(preferred)
            } else if (!safeRows.some((row) => row.id === selectedId)) {
                setSelectedId(safeRows[0]?.id ?? null)
            }
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    const loadDetail = async (id: string) => {
        try {
            setDetailLoading(true)
            setError(null)
            const [detailData, eligibleData] = await Promise.all([
                api.get<HighStreetDetail>(`/admin/high-streets/${id}`),
                api.get<EligibleContent>(
                    `/admin/high-streets/${id}/eligible-content`,
                ),
            ])
            setDetail(detailData)
            setEligible(eligibleData)
        } catch (e) {
            setError((e as Error).message)
            setDetail(null)
            setEligible(null)
        } finally {
            setDetailLoading(false)
        }
    }

    useEffect(() => {
        void loadRows(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (selectedId) void loadDetail(selectedId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId])

    const refresh = async () => {
        if (!selectedId) return
        await Promise.all([loadRows(true), loadDetail(selectedId)])
    }

    const updateRotator = async (patch: Record<string, unknown>) => {
        if (!rotator) return
        try {
            setSaving(true)
            setError(null)
            await api.patch(`/admin/rotators/${rotator.id}`, patch)
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const lifecycle = async (
        action: 'activate' | 'pause' | 'resume' | 'close',
    ) => {
        if (!rotator) return
        if (
            action === 'close' &&
            !window.confirm(
                'Close this rotator? Customers will see the fallback until it is activated again.',
            )
        ) {
            return
        }
        try {
            setSaving(true)
            setError(null)
            await api.post(`/admin/rotators/${rotator.id}/${action}`, {})
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const updateItem = async (
        itemId: string,
        patch: Record<string, unknown>,
    ) => {
        if (!rotator) return
        try {
            setSaving(true)
            setError(null)
            await api.patch(
                `/admin/rotators/${rotator.id}/items/${itemId}`,
                patch,
            )
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const removeItem = async (itemId: string) => {
        if (!rotator) return
        if (!window.confirm('Remove this item from the rotator?')) return
        try {
            setSaving(true)
            setError(null)
            await api.delete(`/admin/rotators/${rotator.id}/items/${itemId}`)
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const moveItem = async (index: number, direction: -1 | 1) => {
        if (!rotator) return
        const items = [...rotator.items].sort(
            (a, b) => a.position - b.position,
        )
        const target = index + direction
        if (target < 0 || target >= items.length) return
        const current = items[index]
        const other = items[target]
        try {
            setSaving(true)
            setError(null)
            await api.post(`/admin/rotators/${rotator.id}/items/reorder`, {
                items: [
                    { id: current.id, position: other.position },
                    { id: other.id, position: current.position },
                ],
            })
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const addItem = async (promotionalItemId: string) => {
        if (!rotator) return
        try {
            setSaving(true)
            setError(null)
            await api.post(`/admin/rotators/${rotator.id}/items`, {
                promotionalItemId,
            })
            await refresh()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const runPreview = async () => {
        if (!rotator) return
        try {
            setSaving(true)
            setError(null)
            const result = await api.post<PreviewResponse>(
                `/admin/rotators/${rotator.id}/preview`,
                { count: 8 },
            )
            setPreview(result)
            setPreviewOpen(true)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const createHighStreet = async (event: React.FormEvent) => {
        event.preventDefault()
        try {
            setSaving(true)
            setError(null)
            const created = await api.post<{ id: string }>(
                '/admin/high-streets',
                {
                    name: newHighStreet.name,
                    campaignName:
                        newHighStreet.campaignName || newHighStreet.name,
                    city: newHighStreet.city || undefined,
                    borough: newHighStreet.borough || undefined,
                    postcode: newHighStreet.postcode || undefined,
                },
            )
            setCreateOpen(false)
            setNewHighStreet({
                name: '',
                campaignName: '',
                city: 'London',
                borough: '',
                postcode: '',
            })
            await loadRows(false)
            if (created?.id) setSelectedId(created.id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const copy = (value: string) => {
        void navigator.clipboard.writeText(value)
    }

    const downloadQR = async (slug: string) => {
        const url = `https://api.qrserver.com/v1/create-qr-code/?size=1000x1000&data=${encodeURIComponent(`${window.location.origin}/h/${slug}`)}`
        try {
            const response = await fetch(url)
            const blob = await response.blob()
            const blobUrl = window.URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = blobUrl
            link.download = `QR_high_street_${slug}.png`
            document.body.appendChild(link)
            link.click()
            document.body.removeChild(link)
            window.URL.revokeObjectURL(blobUrl)
        } catch (error) {
            console.error('QR download failed', error)
            window.open(url, '_blank')
        }
    }

    const runFallbackTest = async () => {
        if (!rotator) return
        try {
            setSaving(true)
            setError(null)
            const result = await api.post<{
                type: string
                url?: string
                message?: string
            }>(`/admin/rotators/${rotator.id}/fallback-test`, {})
            setFallbackTest(
                result.type === 'link'
                    ? `Fallback link → ${result.url}`
                    : result.type === 'expired'
                      ? `Fallback notice → ${result.message ?? 'Offer ended'}`
                      : 'Fallback → branded default page',
            )
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    if (loading) return <LoadingScreen />

    return (
        <AdminLayout title="High Street Rotators">
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '1rem',
                    flexWrap: 'wrap',
                    marginBottom: '1.5rem',
                }}
            >
                <div>
                    <h2 className="db-card-title" style={{ marginBottom: '0.25rem' }}>
                        High Street Rotators
                    </h2>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                        Create a High Street, select approved business content, configure
                        the rotation strategy and activate the customer experience.
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input
                        className="db-input"
                        placeholder="Search High Streets..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        style={{ width: '220px' }}
                    />
                    <select
                        className="db-input"
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        style={{ width: '150px' }}
                    >
                        <option value="">All statuses</option>
                        <option value="active">Active</option>
                        <option value="draft">Draft</option>
                        <option value="paused">Paused</option>
                        <option value="closed">Closed</option>
                        <option value="archived">Archived</option>
                    </select>
                    <button
                        className="db-btn db-btn-ghost"
                        onClick={() => void loadRows(true)}
                    >
                        Search
                    </button>
                    <button
                        className="db-btn db-btn-primary"
                        onClick={() => setCreateOpen(true)}
                    >
                        + New High Street
                    </button>
                </div>
            </div>

            {error && (
                <div
                    style={{
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        color: '#991b1b',
                        padding: '0.85rem 1rem',
                        borderRadius: '0.75rem',
                        marginBottom: '1rem',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                    }}
                >
                    {error}
                </div>
            )}

            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: '320px minmax(0, 1fr)',
                    gap: '1.25rem',
                    alignItems: 'start',
                }}
                className="db-grid-stack"
            >
                <div className="db-card" style={{ padding: '0.75rem' }}>
                    {rows.length === 0 && (
                        <p style={{ margin: '1rem', color: '#64748b', fontSize: '0.85rem' }}>
                            No High Streets yet. Create the first one.
                        </p>
                    )}
                    {rows.map((row) => (
                        <button
                            key={row.id}
                            onClick={() => setSelectedId(row.id)}
                            style={{
                                width: '100%',
                                textAlign: 'left',
                                border:
                                    row.id === selectedId
                                        ? '1px solid #2563eb'
                                        : '1px solid transparent',
                                background:
                                    row.id === selectedId ? '#eff6ff' : 'transparent',
                                borderRadius: '0.75rem',
                                padding: '0.75rem',
                                cursor: 'pointer',
                                marginBottom: '0.35rem',
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                }}
                            >
                                <strong style={{ fontSize: '0.9rem' }}>{row.name}</strong>
                                <Badge value={row.status} />
                            </div>
                            <div
                                style={{
                                    fontSize: '0.72rem',
                                    color: '#64748b',
                                    marginTop: '0.25rem',
                                }}
                            >
                                {[row.borough, row.city, row.postcode]
                                    .filter(Boolean)
                                    .join(' · ') || 'No location set'}
                            </div>
                            <div
                                style={{
                                    display: 'flex',
                                    gap: '0.75rem',
                                    marginTop: '0.5rem',
                                    fontSize: '0.7rem',
                                    color: '#475569',
                                    fontWeight: 700,
                                }}
                            >
                                <span>{row.businessCount} businesses</span>
                                <span>{row.activeItemCount} items</span>
                                <span>
                                    {row.rotator ? row.rotator.status : 'no rotator'}
                                </span>
                            </div>
                        </button>
                    ))}
                </div>

                <div>
                    {detailLoading && <LoadingScreen />}
                    {!detailLoading && !detail && (
                        <div className="db-card" style={{ color: '#64748b' }}>
                            Select a High Street to configure its rotator.
                        </div>
                    )}
                    {detail && rotator && (
                        <>
                            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        gap: '1rem',
                                        flexWrap: 'wrap',
                                        alignItems: 'flex-start',
                                    }}
                                >
                                    <div>
                                        <div
                                            style={{
                                                display: 'flex',
                                                gap: '0.5rem',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                            }}
                                        >
                                            <h3 style={{ margin: 0, fontSize: '1.2rem' }}>
                                                {detail.name}
                                            </h3>
                                            <Badge value={detail.status} />
                                            <Badge value={rotator.status} />
                                        </div>
                                        <div
                                            style={{
                                                fontSize: '0.75rem',
                                                color: '#64748b',
                                                marginTop: '0.35rem',
                                            }}
                                        >
                                            {[detail.borough, detail.city, detail.postcode]
                                                .filter(Boolean)
                                                .join(' · ') || 'No location set'}
                                        </div>
                                        <div
                                            style={{
                                                display: 'flex',
                                                gap: '0.5rem',
                                                marginTop: '0.6rem',
                                                flexWrap: 'wrap',
                                            }}
                                        >
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.72rem' }}
                                                onClick={() =>
                                                    copy(
                                                        `${window.location.origin}/h/${detail.slug}`,
                                                    )
                                                }
                                            >
                                                Copy /h/{detail.slug}
                                            </button>
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.72rem' }}
                                                onClick={() =>
                                                    copy(
                                                        `${window.location.origin}/r/${detail.id}`,
                                                    )
                                                }
                                            >
                                                Copy legacy /r/{detail.id}
                                            </button>
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.72rem' }}
                                                onClick={() => void downloadQR(detail.slug)}
                                            >
                                                Download QR
                                            </button>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <button
                                            className="db-btn db-btn-ghost"
                                            onClick={() => void runPreview()}
                                            disabled={saving}
                                        >
                                            Preview
                                        </button>
                                        <button
                                            className="db-btn db-btn-ghost"
                                            onClick={() => void runFallbackTest()}
                                            disabled={saving}
                                        >
                                            Test fallback
                                        </button>
                                        {(rotator.status === 'draft' ||
                                            rotator.status === 'configured' ||
                                            rotator.status === 'closed') && (
                                            <button
                                                className="db-btn db-btn-primary"
                                                onClick={() => void lifecycle('activate')}
                                                disabled={saving}
                                            >
                                                Activate
                                            </button>
                                        )}
                                        {(rotator.status === 'active' ||
                                            rotator.status === 'scheduled') && (
                                            <button
                                                className="db-btn db-btn-ghost"
                                                onClick={() => void lifecycle('pause')}
                                                disabled={saving}
                                            >
                                                Pause
                                            </button>
                                        )}
                                        {rotator.status === 'paused' && (
                                            <button
                                                className="db-btn db-btn-primary"
                                                onClick={() => void lifecycle('resume')}
                                                disabled={saving}
                                            >
                                                Resume
                                            </button>
                                        )}
                                        {rotator.status !== 'closed' && (
                                            <button
                                                className="db-btn db-btn-ghost"
                                                style={{ color: '#b91c1c' }}
                                                onClick={() => void lifecycle('close')}
                                                disabled={saving}
                                            >
                                                Close
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                                <h3 style={{ marginTop: 0, fontSize: '0.95rem' }}>
                                    Rotator settings
                                </h3>
                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                                        gap: '0.9rem',
                                    }}
                                >
                                    <label className="db-form-group">
                                        <span className="db-label">Strategy</span>
                                        <select
                                            className="db-input"
                                            value={rotator.strategy}
                                            onChange={(event) =>
                                                void updateRotator({
                                                    strategy: event.target.value,
                                                })
                                            }
                                            disabled={saving}
                                        >
                                            {STRATEGIES.map((strategy) => (
                                                <option key={strategy.value} value={strategy.value}>
                                                    {strategy.label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">Fallback</span>
                                        <select
                                            className="db-input"
                                            value={rotator.fallbackBehavior}
                                            onChange={(event) =>
                                                void updateRotator({
                                                    fallbackBehavior: event.target.value,
                                                })
                                            }
                                            disabled={saving}
                                        >
                                            {FALLBACKS.map((fallback) => (
                                                <option key={fallback.value} value={fallback.value}>
                                                    {fallback.label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    {rotator.fallbackBehavior === 'link' && (
                                        <label className="db-form-group">
                                            <span className="db-label">Custom URL</span>
                                            <input
                                                className="db-input"
                                                defaultValue={rotator.customLink ?? ''}
                                                placeholder="https://..."
                                                onBlur={(event) =>
                                                    void updateRotator({
                                                        customLink: event.target.value,
                                                    })
                                                }
                                            />
                                        </label>
                                    )}
                                    <label className="db-form-group">
                                        <span className="db-label">Start date</span>
                                        <input
                                            className="db-input"
                                            type="date"
                                            defaultValue={toDateInput(rotator.startDate)}
                                            onBlur={(event) =>
                                                void updateRotator({
                                                    startDate: event.target.value
                                                        ? new Date(
                                                              `${event.target.value}T00:00:00`,
                                                          ).toISOString()
                                                        : null,
                                                })
                                            }
                                        />
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">End date</span>
                                        <input
                                            className="db-input"
                                            type="date"
                                            defaultValue={toDateInput(rotator.endDate)}
                                            onBlur={(event) =>
                                                void updateRotator({
                                                    endDate: event.target.value
                                                        ? new Date(
                                                              `${event.target.value}T23:59:59`,
                                                          ).toISOString()
                                                        : null,
                                                })
                                            }
                                        />
                                    </label>
                                </div>
                                {fallbackTest && (
                                    <p
                                        style={{
                                            margin: '0.75rem 0 0',
                                            fontSize: '0.72rem',
                                            color: '#1d4ed8',
                                            fontWeight: 700,
                                        }}
                                    >
                                        {fallbackTest}
                                    </p>
                                )}
                                <p
                                    style={{
                                        margin: '0.75rem 0 0',
                                        fontSize: '0.72rem',
                                        color: '#64748b',
                                    }}
                                >
                                    {rotator.strategy === 'sequential' &&
                                        'Items are delivered in position order. The next item continues after the last one shown.'}
                                    {rotator.strategy === 'random' &&
                                        'Each display is weighted by item weight (and plan priority boost).'}
                                    {rotator.strategy === 'scarcity' &&
                                        'Items are delivered in order until their scarcity limit is reached.'}
                                    {rotator.strategy === 'split' &&
                                        'Weights define each item\'s share of the delivery cycle.'}
                                </p>
                            </div>

                            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: '1rem',
                                        flexWrap: 'wrap',
                                        marginBottom: '0.75rem',
                                    }}
                                >
                                    <h3 style={{ margin: 0, fontSize: '0.95rem' }}>
                                        Rotator items ({activeItemCount} active /{' '}
                                        {rotator.items.length} total)
                                    </h3>
                                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                        Delivered / claims are live counters
                                    </span>
                                </div>
                                {rotator.items.length === 0 ? (
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                                        No items yet. Add approved content below, then preview and
                                        activate.
                                    </p>
                                ) : (
                                    <div className="db-table-wrapper">
                                        <table className="db-table">
                                            <thead>
                                                <tr>
                                                    <th>#</th>
                                                    <th>Content</th>
                                                    <th>Business</th>
                                                    <th>Status</th>
                                                    <th>Weight</th>
                                                    <th>Priority</th>
                                                    <th>Limit</th>
                                                    <th>Delivered / claims</th>
                                                    <th style={{ textAlign: 'right' }}>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {[...rotator.items]
                                                    .sort((a, b) => a.position - b.position)
                                                    .map((item, index) => (
                                                        <tr key={item.id}>
                                                            <td style={{ fontWeight: 800 }}>
                                                                {item.position + 1}
                                                            </td>
                                                            <td>
                                                                <div style={{ fontWeight: 700 }}>
                                                                    {item.promotionalItem.title}
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '0.68rem',
                                                                        color: '#94a3b8',
                                                                        fontWeight: 700,
                                                                    }}
                                                                >
                                                                    {item.promotionalItem.itemType}
                                                                </div>
                                                            </td>
                                                            <td>
                                                                <div style={{ fontWeight: 700 }}>
                                                                    {item.business.name}
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '0.68rem',
                                                                        color: '#94a3b8',
                                                                    }}
                                                                >
                                                                    {item.business.subscriptionStatus}
                                                                </div>
                                                            </td>
                                                            <td>
                                                                <Badge value={item.status} />
                                                                {item.pauseReason && (
                                                                    <div
                                                                        style={{
                                                                            fontSize: '0.62rem',
                                                                            color: '#94a3b8',
                                                                            marginTop: '0.2rem',
                                                                        }}
                                                                    >
                                                                        {item.pauseReason}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td>
                                                                <input
                                                                    className="db-input"
                                                                    type="number"
                                                                    min={1}
                                                                    defaultValue={item.weight}
                                                                    style={{ width: '64px', padding: '0.2rem 0.35rem' }}
                                                                    onBlur={(event) => {
                                                                        const value = Number(event.target.value)
                                                                        if (value !== item.weight) {
                                                                            void updateItem(item.id, {
                                                                                weight: Math.max(1, value),
                                                                            })
                                                                        }
                                                                    }}
                                                                />
                                                            </td>
                                                            <td>
                                                                <input
                                                                    className="db-input"
                                                                    type="number"
                                                                    defaultValue={item.priority}
                                                                    style={{ width: '64px', padding: '0.2rem 0.35rem' }}
                                                                    onBlur={(event) => {
                                                                        const value = Number(event.target.value)
                                                                        if (value !== item.priority) {
                                                                            void updateItem(item.id, {
                                                                                priority: value,
                                                                            })
                                                                        }
                                                                    }}
                                                                />
                                                            </td>
                                                            <td>
                                                                <input
                                                                    className="db-input"
                                                                    type="number"
                                                                    min={0}
                                                                    defaultValue={item.scarcityLimit ?? 0}
                                                                    style={{ width: '64px', padding: '0.2rem 0.35rem' }}
                                                                    onBlur={(event) => {
                                                                        const value = Number(event.target.value)
                                                                        if (
                                                                            value !== (item.scarcityLimit ?? 0)
                                                                        ) {
                                                                            void updateItem(item.id, {
                                                                                scarcityLimit: Math.max(0, value),
                                                                            })
                                                                        }
                                                                    }}
                                                                />
                                                            </td>
                                                            <td style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                                                                {item.deliveredCount} / {item.claimCount}
                                                            </td>
                                                            <td style={{ textAlign: 'right' }}>
                                                                <div
                                                                    style={{
                                                                        display: 'flex',
                                                                        gap: '0.25rem',
                                                                        justifyContent: 'flex-end',
                                                                        flexWrap: 'wrap',
                                                                    }}
                                                                >
                                                                    <button
                                                                        className="db-btn db-btn-ghost"
                                                                        style={{ padding: '0.2rem 0.45rem' }}
                                                                        onClick={() => void moveItem(index, -1)}
                                                                        disabled={index === 0 || saving}
                                                                    >
                                                                        ↑
                                                                    </button>
                                                                    <button
                                                                        className="db-btn db-btn-ghost"
                                                                        style={{ padding: '0.2rem 0.45rem' }}
                                                                        onClick={() => void moveItem(index, 1)}
                                                                        disabled={
                                                                            index === rotator.items.length - 1 ||
                                                                            saving
                                                                        }
                                                                    >
                                                                        ↓
                                                                    </button>
                                                                    {item.status === 'included' && (
                                                                        <button
                                                                            className="db-btn db-btn-ghost"
                                                                            style={{ fontSize: '0.7rem' }}
                                                                            onClick={() =>
                                                                                void updateItem(item.id, {
                                                                                    status: 'paused',
                                                                                    pauseReason: 'Paused by admin',
                                                                                })
                                                                            }
                                                                            disabled={saving}
                                                                        >
                                                                            Pause
                                                                        </button>
                                                                    )}
                                                                    {(item.status === 'paused' ||
                                                                        item.status === 'removed') && (
                                                                        <button
                                                                            className="db-btn db-btn-ghost"
                                                                            style={{ fontSize: '0.7rem' }}
                                                                            onClick={() =>
                                                                                void updateItem(item.id, {
                                                                                    status: 'included',
                                                                                })
                                                                            }
                                                                            disabled={saving}
                                                                        >
                                                                            Restore
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        className="db-btn db-btn-ghost"
                                                                        style={{ fontSize: '0.7rem', color: '#b91c1c' }}
                                                                        onClick={() => void removeItem(item.id)}
                                                                        disabled={saving || item.status === 'removed'}
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            <div className="db-card">
                                <h3 style={{ marginTop: 0, fontSize: '0.95rem' }}>
                                    Add approved content
                                </h3>
                                <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.8rem' }}>
                                    Only approved or live content can be added. Businesses are
                                    identified from the High Street records. Nominated items are
                                    marked.
                                </p>
                                {eligible?.businesses.length === 0 && (
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>
                                        No businesses are linked to this High Street yet.
                                    </p>
                                )}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    {eligible?.businesses.map((business) => (
                                        <div
                                            key={business.id}
                                            style={{
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '0.75rem',
                                                padding: '0.85rem',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    gap: '0.5rem',
                                                    flexWrap: 'wrap',
                                                    marginBottom: '0.5rem',
                                                }}
                                            >
                                                <strong style={{ fontSize: '0.9rem' }}>
                                                    {business.name}
                                                </strong>
                                                <span
                                                    style={{
                                                        fontSize: '0.7rem',
                                                        color:
                                                            business.subscriptionStatus === 'active'
                                                                ? '#166534'
                                                                : '#b91c1c',
                                                        fontWeight: 800,
                                                    }}
                                                >
                                                    {business.subscriptionStatus}
                                                </span>
                                            </div>
                                            {business.items.length === 0 && (
                                                <p
                                                    style={{
                                                        margin: 0,
                                                        fontSize: '0.78rem',
                                                        color: '#94a3b8',
                                                    }}
                                                >
                                                    No content submitted yet.
                                                </p>
                                            )}
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '0.45rem',
                                                }}
                                            >
                                                {business.items.map((item) => {
                                                    const included = includedItemIds.has(item.id)
                                                    const disabled =
                                                        !item.eligible || included || saving
                                                    return (
                                                        <div
                                                            key={item.id}
                                                            style={{
                                                                display: 'flex',
                                                                justifyContent: 'space-between',
                                                                alignItems: 'center',
                                                                gap: '0.75rem',
                                                                flexWrap: 'wrap',
                                                                padding: '0.5rem 0.65rem',
                                                                borderRadius: '0.5rem',
                                                                background: '#f8fafc',
                                                            }}
                                                        >
                                                            <div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '0.8rem',
                                                                        fontWeight: 700,
                                                                    }}
                                                                >
                                                                    {item.title}
                                                                    {item.participationInterest && (
                                                                        <span
                                                                            style={{
                                                                                marginLeft: '0.4rem',
                                                                                fontSize: '0.62rem',
                                                                                background: '#fef3c7',
                                                                                color: '#92400e',
                                                                                padding: '0.1rem 0.35rem',
                                                                                borderRadius: '999px',
                                                                                fontWeight: 800,
                                                                            }}
                                                                        >
                                                                            NOMINATED
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '0.68rem',
                                                                        color: '#94a3b8',
                                                                    }}
                                                                >
                                                                    {item.itemType} · {item.status}
                                                                    {item.eligibilityReason
                                                                        ? ` · ${item.eligibilityReason}`
                                                                        : ''}
                                                                </div>
                                                            </div>
                                                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                                <Badge
                                                                    value={
                                                                        item.inclusion?.status ??
                                                                        (item.eligible ? 'eligible' : 'draft')
                                                                    }
                                                                />
                                                                {!included && (
                                                                    <button
                                                                        className="db-btn db-btn-primary"
                                                                        style={{
                                                                            padding: '0.2rem 0.55rem',
                                                                            fontSize: '0.7rem',
                                                                            opacity: disabled ? 0.4 : 1,
                                                                            cursor: disabled ? 'not-allowed' : 'pointer',
                                                                        }}
                                                                        onClick={() => void addItem(item.id)}
                                                                        disabled={disabled}
                                                                    >
                                                                        Add
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {createOpen && (
                <div className="db-modal-overlay">
                    <div className="db-modal" style={{ maxWidth: '560px' }}>
                        <div className="db-modal-header">
                            <h3 className="db-card-title">New High Street</h3>
                            <button
                                className="db-btn-close"
                                onClick={() => setCreateOpen(false)}
                            >
                                &times;
                            </button>
                        </div>
                        <form onSubmit={createHighStreet}>
                            <div className="db-modal-content">
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                                    <label className="db-form-group">
                                        <span className="db-label">High Street name *</span>
                                        <input
                                            className="db-input"
                                            required
                                            value={newHighStreet.name}
                                            onChange={(event) =>
                                                setNewHighStreet((previous) => ({
                                                    ...previous,
                                                    name: event.target.value,
                                                }))
                                            }
                                            placeholder="e.g. Peckham High Street"
                                        />
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">Campaign name</span>
                                        <input
                                            className="db-input"
                                            value={newHighStreet.campaignName}
                                            onChange={(event) =>
                                                setNewHighStreet((previous) => ({
                                                    ...previous,
                                                    campaignName: event.target.value,
                                                }))
                                            }
                                            placeholder="e.g. Discover Peckham"
                                        />
                                    </label>
                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 1fr',
                                            gap: '0.75rem',
                                        }}
                                    >
                                        <label className="db-form-group">
                                            <span className="db-label">Borough</span>
                                            <input
                                                className="db-input"
                                                value={newHighStreet.borough}
                                                onChange={(event) =>
                                                    setNewHighStreet((previous) => ({
                                                        ...previous,
                                                        borough: event.target.value,
                                                    }))
                                                }
                                                placeholder="Southwark"
                                            />
                                        </label>
                                        <label className="db-form-group">
                                            <span className="db-label">City</span>
                                            <input
                                                className="db-input"
                                                value={newHighStreet.city}
                                                onChange={(event) =>
                                                    setNewHighStreet((previous) => ({
                                                        ...previous,
                                                        city: event.target.value,
                                                    }))
                                                }
                                            />
                                        </label>
                                    </div>
                                    <label className="db-form-group">
                                        <span className="db-label">Postcode</span>
                                        <input
                                            className="db-input"
                                            value={newHighStreet.postcode}
                                            onChange={(event) =>
                                                setNewHighStreet((previous) => ({
                                                    ...previous,
                                                    postcode: event.target.value.toUpperCase(),
                                                }))
                                            }
                                            placeholder="SE15"
                                        />
                                    </label>
                                </div>
                            </div>
                            <div className="db-modal-footer">
                                <button
                                    type="button"
                                    className="db-btn db-btn-ghost"
                                    onClick={() => setCreateOpen(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="db-btn db-btn-primary"
                                    disabled={saving}
                                >
                                    Create High Street
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {previewOpen && preview && (
                <div className="db-modal-overlay">
                    <div className="db-modal" style={{ maxWidth: '640px' }}>
                        <div className="db-modal-header">
                            <div>
                                <h3 className="db-card-title">Rotator preview</h3>
                                <p
                                    style={{
                                        margin: 0,
                                        fontSize: '0.72rem',
                                        color: '#64748b',
                                    }}
                                >
                                    {preview.strategy} · {preview.totalEligible} eligible
                                </p>
                            </div>
                            <button
                                className="db-btn-close"
                                onClick={() => setPreviewOpen(false)}
                            >
                                &times;
                            </button>
                        </div>
                        <div className="db-modal-content">
                            {preview.items.length === 0 ? (
                                <p style={{ margin: 0, color: '#64748b' }}>
                                    No eligible items. Add approved content and try again.
                                </p>
                            ) : (
                                <ol style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                    {preview.items.map((item, index) => (
                                        <li
                                            key={`${item.rotatorItemId}-${index}`}
                                            style={{
                                                padding: '0.4rem 0',
                                                fontSize: '0.85rem',
                                            }}
                                        >
                                            <strong>{item.title}</strong>
                                            <span style={{ color: '#64748b' }}>
                                                {' '}
                                                · {item.businessName}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>
                        <div className="db-modal-footer">
                            <button
                                className="db-btn db-btn-primary"
                                onClick={() => setPreviewOpen(false)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
