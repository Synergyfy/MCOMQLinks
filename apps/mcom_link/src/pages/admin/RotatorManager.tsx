import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import LoadingScreen from '../LoadingScreen'
import { api } from '../../api/apiClient'
import { apiAssetUrl } from '../../api/tracking'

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

interface CentralCity {
    id: string
    name: string
    region?: string | null
    country: string
}

interface CentralBorough {
    id: string
    cityId: string | null
    name: string
}

interface CentralHighStreetOption {
    id: string
    name: string
    cityId: string | null
    boroughId: string | null
    cityName: string | null
    boroughName: string
    country: string
    postcodes: string[]
    alreadyAdded: boolean
    hasRotator: boolean
    localMalls: Array<{
        id: string
        name: string
        slug: string
        status: string
        postcodes: string[]
    }>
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
    activation?: {
        canActivate: boolean
        eligibleItemCount: number
        includedItemCount: number
        linkedBusinessCount: number
        reason: string | null
    }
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
    const [activationError, setActivationError] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [createOpen, setCreateOpen] = useState(false)
    const [preview, setPreview] = useState<PreviewResponse | null>(null)
    const [previewOpen, setPreviewOpen] = useState(false)
    const [fallbackTest, setFallbackTest] = useState<string | null>(null)
    const [centralCities, setCentralCities] = useState<CentralCity[]>([])
    const [centralBoroughs, setCentralBoroughs] = useState<CentralBorough[]>([])
    const [centralHighStreets, setCentralHighStreets] = useState<
        CentralHighStreetOption[]
    >([])
    const [centralLoading, setCentralLoading] = useState(false)
    const [selectedCityId, setSelectedCityId] = useState('')
    const [selectedBoroughId, setSelectedBoroughId] = useState('')
    const [selectedHighStreetId, setSelectedHighStreetId] = useState('')
    const [campaignName, setCampaignName] = useState('')

    const selectedCentralHighStreet = useMemo(
        () =>
            centralHighStreets.find(
                (highStreet) => highStreet.id === selectedHighStreetId,
            ) ?? null,
        [centralHighStreets, selectedHighStreetId],
    )

    const rotator = detail?.rotators[0] ?? null
    const activeItemCount =
        rotator?.items.filter((item) => item.status === 'included').length ?? 0
    const linkedBusinessCount =
        eligible?.businesses.length ??
        detail?.activation?.linkedBusinessCount ??
        detail?.businesses.length ??
        0
    const availableApprovedCount =
        eligible?.businesses
            .flatMap((business) => business.items)
            .filter((item) => item.eligible).length ?? 0
    const eligibleItemCount = detail?.activation?.eligibleItemCount ?? 0
    const canActivate =
        detail?.activation?.canActivate ?? eligibleItemCount > 0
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
            setActivationError(null)
            await api.post(`/admin/rotators/${rotator.id}/${action}`, {})
            await refresh()
        } catch (e) {
            if (action === 'activate') {
                setActivationError((e as Error).message)
            } else {
                setError((e as Error).message)
            }
        } finally {
            setSaving(false)
        }
    }

    const scrollToAddContent = () => {
        document
            .getElementById('add-approved-content')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

    const openCreate = () => {
        setCreateOpen(true)
        setError(null)
        setCentralBoroughs([])
        setCentralHighStreets([])
        setSelectedCityId('')
        setSelectedBoroughId('')
        setSelectedHighStreetId('')
        setCampaignName('')
    }

    useEffect(() => {
        if (!createOpen) return
        let cancelled = false
        setCentralLoading(true)
        void api
            .get<CentralCity[]>('/admin/central/cities')
            .then((cities) => {
                if (!cancelled) {
                    setCentralCities(Array.isArray(cities) ? cities : [])
                }
            })
            .catch((e: Error) => {
                if (!cancelled) setError(e.message)
            })
            .finally(() => {
                if (!cancelled) setCentralLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [createOpen])

    useEffect(() => {
        if (!createOpen || !selectedCityId) {
            setCentralBoroughs([])
            return
        }
        let cancelled = false
        setCentralLoading(true)
        void api
            .get<CentralBorough[]>(
                `/admin/central/boroughs?cityId=${encodeURIComponent(selectedCityId)}`,
            )
            .then((boroughs) => {
                if (!cancelled) {
                    setCentralBoroughs(Array.isArray(boroughs) ? boroughs : [])
                }
            })
            .catch((e: Error) => {
                if (!cancelled) setError(e.message)
            })
            .finally(() => {
                if (!cancelled) setCentralLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [createOpen, selectedCityId])

    useEffect(() => {
        if (!createOpen || !selectedBoroughId) {
            setCentralHighStreets([])
            return
        }
        let cancelled = false
        setCentralLoading(true)
        void api
            .get<CentralHighStreetOption[]>(
                `/admin/central/high-streets?boroughId=${encodeURIComponent(
                    selectedBoroughId,
                )}&limit=500`,
            )
            .then((highStreets) => {
                if (!cancelled) {
                    setCentralHighStreets(
                        Array.isArray(highStreets) ? highStreets : [],
                    )
                }
            })
            .catch((e: Error) => {
                if (!cancelled) setError(e.message)
            })
            .finally(() => {
                if (!cancelled) setCentralLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [createOpen, selectedBoroughId])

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
        if (!selectedHighStreetId) {
            setError('Select a High Street from Central Hub first')
            return
        }
        try {
            setSaving(true)
            setError(null)
            const created = await api.post<{ id: string }>(
                '/admin/high-streets',
                {
                    centralHighStreetId: selectedHighStreetId,
                    campaignName: campaignName.trim() || undefined,
                },
            )
            setCreateOpen(false)
            setSelectedCityId('')
            setSelectedBoroughId('')
            setSelectedHighStreetId('')
            setCampaignName('')
            await loadRows(false)
            if (created?.id) setSelectedId(created.id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const createRotatorForSelected = async () => {
        if (!detail) return
        try {
            setSaving(true)
            setError(null)
            await api.post(`/admin/high-streets/${detail.id}/rotator`, {})
            await Promise.all([loadRows(true), loadDetail(detail.id)])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const copy = (value: string) => {
        void navigator.clipboard.writeText(value)
    }

    const downloadQR = async (slug: string, highStreetId?: string) => {
        try {
            const response = await api.get<any>(
                `/admin/qr-codes?highStreetId=${encodeURIComponent(highStreetId || '')}&limit=1`,
            )
            const managed = response?.items?.[0]
            if (managed?.artworkPngPath) {
                window.open(apiAssetUrl(managed.artworkPngPath), '_blank')
                return
            }
        } catch {
            // Fall back to the canonical public High Street URL.
        }
        window.open(`${window.location.origin}/h/${slug}`, '_blank')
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
                        onClick={openCreate}
                    >
                        + Add High Street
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
                            No High Streets yet. Add one from Central Hub.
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
                    {detail && !rotator && (
                        <div className="db-card">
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
                                    <h3 style={{ margin: 0, fontSize: '1.05rem' }}>
                                        {detail.name}
                                    </h3>
                                    <div
                                        style={{
                                            marginTop: '0.35rem',
                                            fontSize: '0.78rem',
                                            color: '#64748b',
                                        }}
                                    >
                                        {[detail.borough, detail.city, detail.postcode]
                                            .filter(Boolean)
                                            .join(' · ') || 'No location set'}
                                    </div>
                                </div>
                                <Badge value={detail.status} />
                            </div>
                            <div
                                style={{
                                    marginTop: '1rem',
                                    padding: '0.9rem',
                                    borderRadius: '0.7rem',
                                    background: '#fffbeb',
                                    border: '1px solid #fde68a',
                                    color: '#854d0e',
                                    fontSize: '0.85rem',
                                    lineHeight: 1.6,
                                }}
                            >
                                <strong>This High Street has no rotator yet.</strong>
                                <p style={{ margin: '0.4rem 0 0' }}>
                                    It was imported from Central Hub, but no delivery
                                    rotator has been created. Create one to configure
                                    the rotation, add approved promotions and activate
                                    the customer experience.
                                </p>
                                <button
                                    className="db-btn db-btn-primary"
                                    style={{ marginTop: '0.75rem', fontSize: '0.8rem' }}
                                    onClick={() => void createRotatorForSelected()}
                                    disabled={saving}
                                >
                                    {saving ? 'Creating…' : 'Create rotator'}
                                </button>
                            </div>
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
                                                onClick={() => void downloadQR(detail.slug, detail.id)}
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

                            {activationError && (
                                <div
                                    className="db-card"
                                    style={{
                                        marginBottom: '1.25rem',
                                        border: '1px solid #fecaca',
                                        background: '#fef2f2',
                                    }}
                                >
                                    <h3
                                        style={{
                                            marginTop: 0,
                                            fontSize: '0.95rem',
                                            color: '#991b1b',
                                        }}
                                    >
                                        This rotator cannot be activated yet
                                    </h3>
                                    <p
                                        style={{
                                            margin: '0 0 0.75rem',
                                            fontSize: '0.82rem',
                                            color: '#991b1b',
                                            lineHeight: 1.6,
                                        }}
                                    >
                                        {activationError}
                                    </p>
                                    <button
                                        className="db-btn db-btn-ghost"
                                        style={{ fontSize: '0.78rem' }}
                                        onClick={scrollToAddContent}
                                    >
                                        Go to approved content
                                    </button>
                                </div>
                            )}

                            <div
                                className="db-card"
                                style={{ marginBottom: '1.25rem' }}
                            >
                                <h3 style={{ marginTop: 0, fontSize: '0.95rem' }}>
                                    Before you can activate
                                </h3>
                                <p
                                    style={{
                                        margin: '0 0 0.9rem',
                                        color: '#64748b',
                                        fontSize: '0.82rem',
                                        lineHeight: 1.6,
                                    }}
                                >
                                    Activation is only allowed when at least one
                                    approved, currently valid promotion is
                                    actually in the rotator.
                                </p>
                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns:
                                            'repeat(auto-fit, minmax(180px, 1fr))',
                                        gap: '0.6rem',
                                    }}
                                >
                                    {[
                                        {
                                            ok: linkedBusinessCount > 0,
                                            title: '1. Businesses linked',
                                            detail:
                                                linkedBusinessCount > 0
                                                    ? `${linkedBusinessCount} business${linkedBusinessCount === 1 ? '' : 'es'} assigned to this High Street by Central Hub`
                                                    : 'No businesses are assigned to this High Street yet',
                                        },
                                        {
                                            ok: availableApprovedCount > 0,
                                            title: '2. Get content approved',
                                            detail:
                                                availableApprovedCount > 0
                                                    ? `${availableApprovedCount} approved promotion${availableApprovedCount === 1 ? '' : 's'} available`
                                                    : 'No approved, currently valid promotions are available',
                                        },
                                        {
                                            ok: activeItemCount > 0,
                                            title: '3. Add it to the rotator',
                                            detail:
                                                activeItemCount > 0
                                                    ? `${activeItemCount} active item${activeItemCount === 1 ? '' : 's'} in the rotator`
                                                    : 'No promotions have been added to the rotator yet',
                                        },
                                        {
                                            ok: eligibleItemCount > 0,
                                            title: '4. Activate',
                                            detail:
                                                eligibleItemCount > 0
                                                    ? `${eligibleItemCount} eligible item${eligibleItemCount === 1 ? '' : 's'} ready`
                                                    : 'Blocked until an eligible item is in the rotator',
                                        },
                                    ].map((step) => (
                                        <div
                                            key={step.title}
                                            style={{
                                                border: '1px solid #e2e8f0',
                                                borderRadius: '0.65rem',
                                                padding: '0.65rem 0.75rem',
                                                background: step.ok
                                                    ? '#f0fdf4'
                                                    : '#fff7ed',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    gap: '0.4rem',
                                                    alignItems: 'center',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 800,
                                                    color: step.ok
                                                        ? '#166534'
                                                        : '#9a3412',
                                                }}
                                            >
                                                <span>{step.ok ? '✓' : '•'}</span>
                                                <span>{step.title}</span>
                                            </div>
                                            <div
                                                style={{
                                                    marginTop: '0.25rem',
                                                    fontSize: '0.72rem',
                                                    color: '#64748b',
                                                    lineHeight: 1.5,
                                                }}
                                            >
                                                {step.detail}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {!canActivate && (
                                    <div
                                        style={{
                                            marginTop: '0.9rem',
                                            padding: '0.75rem 0.85rem',
                                            borderRadius: '0.6rem',
                                            background: '#fffbeb',
                                            border: '1px solid #fde68a',
                                            color: '#854d0e',
                                            fontSize: '0.8rem',
                                            lineHeight: 1.6,
                                        }}
                                    >
                                        <strong>What to do next:</strong>{' '}
                                        {linkedBusinessCount === 0
                                            ? 'This High Street has no businesses assigned yet. Assignments normally come from Central Hub. Open the business and use “Refresh from Central Hub”, or update its location in Central Hub.'
                                            : detail.activation?.reason ??
                                              'Add at least one approved promotion to the rotator.'}
                                        <div
                                            style={{
                                                display: 'flex',
                                                gap: '0.45rem',
                                                flexWrap: 'wrap',
                                                marginTop: '0.65rem',
                                            }}
                                        >
                                            {linkedBusinessCount === 0 && (
                                                <a
                                                    href="/admin/businesses"
                                                    className="db-btn db-btn-ghost"
                                                    style={{ fontSize: '0.75rem' }}
                                                >
                                                    Go to Businesses
                                                </a>
                                            )}
                                            {linkedBusinessCount > 0 &&
                                                availableApprovedCount === 0 && (
                                                    <a
                                                        href="/admin/approvals"
                                                        className="db-btn db-btn-ghost"
                                                        style={{ fontSize: '0.75rem' }}
                                                    >
                                                        Go to Approvals
                                                    </a>
                                                )}
                                            {linkedBusinessCount > 0 &&
                                                activeItemCount === 0 && (
                                                    <button
                                                        className="db-btn db-btn-primary"
                                                        style={{ fontSize: '0.75rem' }}
                                                        onClick={scrollToAddContent}
                                                    >
                                                        Add approved content
                                                    </button>
                                                )}
                                            {linkedBusinessCount > 0 &&
                                                activeItemCount > 0 &&
                                                eligibleItemCount === 0 && (
                                                    <button
                                                        className="db-btn db-btn-ghost"
                                                        style={{ fontSize: '0.75rem' }}
                                                        onClick={() =>
                                                            document
                                                                .getElementById(
                                                                    'rotator-items',
                                                                )
                                                                ?.scrollIntoView({
                                                                    behavior: 'smooth',
                                                                    block: 'start',
                                                                })
                                                        }
                                                    >
                                                        Check rotator items
                                                    </button>
                                                )}
                                        </div>
                                    </div>
                                )}
                                {canActivate && (
                                    <div
                                        style={{
                                            marginTop: '0.9rem',
                                            padding: '0.7rem 0.85rem',
                                            borderRadius: '0.6rem',
                                            background: '#f0fdf4',
                                            border: '1px solid #bbf7d0',
                                            color: '#166534',
                                            fontSize: '0.8rem',
                                            fontWeight: 700,
                                        }}
                                    >
                                        Ready to activate. Customers will see
                                        this High Street’s approved promotions.
                                    </div>
                                )}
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

                            <div
                                className="db-card"
                                id="rotator-items"
                                style={{ marginBottom: '1.25rem' }}
                            >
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
                                    <div
                                        style={{
                                            padding: '0.85rem',
                                            borderRadius: '0.6rem',
                                            background: '#f8fafc',
                                            border: '1px solid #e2e8f0',
                                            color: '#475569',
                                            fontSize: '0.82rem',
                                            lineHeight: 1.6,
                                        }}
                                    >
                                        <strong>This rotator is empty.</strong>
                                        <ol style={{ margin: '0.5rem 0 0.75rem', paddingLeft: '1.2rem' }}>
                                            <li>Businesses must be assigned to this High Street by Central Hub.</li>
                                            <li>Make sure each promotion is approved and inside its dates.</li>
                                            <li>Add the approved promotions below.</li>
                                        </ol>
                                        <button
                                            className="db-btn db-btn-primary"
                                            style={{ fontSize: '0.78rem' }}
                                            onClick={scrollToAddContent}
                                        >
                                            Add approved content
                                        </button>
                                    </div>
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

                            <div className="db-card" id="add-approved-content">
                                <h3 style={{ marginTop: 0, fontSize: '0.95rem' }}>
                                    Add approved promotions to this rotator
                                </h3>
                                <p style={{ margin: '0 0 0.6rem', color: '#64748b', fontSize: '0.8rem' }}>
                                    A promotion can be added only when its status is{' '}
                                    <strong>Approved</strong>, <strong>Scheduled</strong> or{' '}
                                    <strong>Active</strong>, and it is inside its start and end
                                    dates. Draft, Submitted, Changes requested and Rejected
                                    promotions cannot be added yet.
                                </p>
                                <p style={{ margin: '0 0 0.6rem', color: '#475569', fontSize: '0.8rem', fontWeight: 600 }}>
                                    Click <strong>Add</strong> next to a promotion to put it into
                                    the rotator.
                                </p>
                                <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.8rem' }}>
                                    Businesses listed here are assigned to this High Street.
                                    “Nominated” means the business asked for the promotion to be
                                    considered.
                                </p>
                                {eligible?.businesses.length === 0 && (
                                    <div
                                        style={{
                                            padding: '0.85rem',
                                            borderRadius: '0.6rem',
                                            background: '#fffbeb',
                                            border: '1px solid #fde68a',
                                            color: '#854d0e',
                                            fontSize: '0.82rem',
                                            lineHeight: 1.6,
                                        }}
                                    >
                                        No businesses are assigned to this High Street
                                        yet. Assignments normally come from Central Hub.
                                        Open a business and use “Refresh from Central Hub”,
                                        or update its location in Central Hub. Its approved
                                        promotions will then appear here.
                                        <div style={{ marginTop: '0.6rem' }}>
                                            <a
                                                href="/admin/businesses"
                                                className="db-btn db-btn-ghost"
                                                style={{ fontSize: '0.75rem' }}
                                            >
                                                Go to Businesses
                                            </a>
                                        </div>
                                    </div>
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
                                                    No promotions from this business yet. Once
                                                    they create and submit a promotion and it is
                                                    approved, it will appear here with an Add
                                                    button.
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
                            <h3 className="db-card-title">
                                Add High Street from Central Hub
                            </h3>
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
                                    <p
                                        style={{
                                            margin: 0,
                                            fontSize: '0.8rem',
                                            color: '#64748b',
                                            lineHeight: 1.55,
                                        }}
                                    >
                                        High Streets are managed in Central Hub.
                                        Select the city, borough and High Street
                                        to import it and create its rotator.
                                    </p>
                                    <label className="db-form-group">
                                        <span className="db-label">City *</span>
                                        <select
                                            className="db-input"
                                            required
                                            value={selectedCityId}
                                            onChange={(event) => {
                                                setSelectedCityId(
                                                    event.target.value,
                                                )
                                                setSelectedBoroughId('')
                                                setSelectedHighStreetId('')
                                                setCampaignName('')
                                                setCentralHighStreets([])
                                            }}
                                        >
                                            <option value="">
                                                Select a city
                                            </option>
                                            {centralCities.map((city) => (
                                                <option
                                                    key={city.id}
                                                    value={city.id}
                                                >
                                                    {city.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">
                                            Borough *
                                        </span>
                                        <select
                                            className="db-input"
                                            required
                                            disabled={
                                                !selectedCityId ||
                                                centralLoading
                                            }
                                            value={selectedBoroughId}
                                            onChange={(event) => {
                                                setSelectedBoroughId(
                                                    event.target.value,
                                                )
                                                setSelectedHighStreetId('')
                                                setCampaignName('')
                                            }}
                                        >
                                            <option value="">
                                                {selectedCityId
                                                    ? 'Select a borough'
                                                    : 'Select a city first'}
                                            </option>
                                            {centralBoroughs.map((borough) => (
                                                <option
                                                    key={borough.id}
                                                    value={borough.id}
                                                >
                                                    {borough.name}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">
                                            High Street *
                                        </span>
                                        <select
                                            className="db-input"
                                            required
                                            disabled={
                                                !selectedBoroughId ||
                                                centralLoading
                                            }
                                            value={selectedHighStreetId}
                                            onChange={(event) => {
                                                const id =
                                                    event.target.value
                                                setSelectedHighStreetId(id)
                                                const selected =
                                                    centralHighStreets.find(
                                                        (highStreet) =>
                                                            highStreet.id ===
                                                            id,
                                                    )
                                                setCampaignName(
                                                    selected
                                                        ? `Discover ${selected.name}`
                                                        : '',
                                                )
                                            }}
                                        >
                                            <option value="">
                                                {selectedBoroughId
                                                    ? centralLoading
                                                        ? 'Loading High Streets…'
                                                        : 'Select a High Street'
                                                    : 'Select a borough first'}
                                            </option>
                                            {centralHighStreets.map(
                                                (highStreet) => (
                                                    <option
                                                        key={highStreet.id}
                                                        value={highStreet.id}
                                                        disabled={
                                                            highStreet.hasRotator
                                                        }
                                                    >
                                                        {highStreet.name}
                                                        {highStreet.hasRotator
                                                            ? ' (already has a rotator)'
                                                            : highStreet.alreadyAdded
                                                              ? ' (ready to create rotator)'
                                                              : ''}
                                                    </option>
                                                ),
                                            )}
                                        </select>
                                    </label>
                                    {selectedCentralHighStreet && (
                                        <div
                                            style={{
                                                padding: '0.75rem 0.85rem',
                                                borderRadius: '0.6rem',
                                                background: '#f8fafc',
                                                border: '1px solid #e2e8f0',
                                                fontSize: '0.78rem',
                                                color: '#475569',
                                                lineHeight: 1.7,
                                            }}
                                        >
                                            <strong>
                                                {
                                                    selectedCentralHighStreet.name
                                                }
                                            </strong>
                                            <div>
                                                {[
                                                    selectedCentralHighStreet.cityName,
                                                    selectedCentralHighStreet.boroughName,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </div>
                                            {selectedCentralHighStreet
                                                .localMalls.length > 0 && (
                                                <div>
                                                    Local mall:{' '}
                                                    {selectedCentralHighStreet.localMalls
                                                        .map((mall) => mall.name)
                                                        .join(', ')}
                                                </div>
                                            )}
                                            {selectedCentralHighStreet
                                                .postcodes.length > 0 && (
                                                <div>
                                                    Postcodes:{' '}
                                                    {selectedCentralHighStreet.postcodes
                                                        .slice(0, 4)
                                                        .join(', ')}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    <label className="db-form-group">
                                        <span className="db-label">
                                            Campaign name
                                        </span>
                                        <input
                                            className="db-input"
                                            value={campaignName}
                                            onChange={(event) =>
                                                setCampaignName(
                                                    event.target.value,
                                                )
                                            }
                                            placeholder="e.g. Discover Peckham"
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
                                    disabled={
                                        saving ||
                                        !selectedHighStreetId ||
                                        selectedCentralHighStreet?.hasRotator
                                    }
                                >
                                    {saving ? 'Adding…' : 'Add High Street'}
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
