import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import DashboardLayout from '../../components/DashboardLayout'
import CampaignGalleryEditor from '../../components/CampaignGalleryEditor'
import CampaignPreview from '../../components/CampaignPreview'
import { useMembership } from '../../context/MembershipContext'
import { adminApi, coreApi, type CampaignInput } from '../../api/core'
import type {
    BusinessMe,
    Campaign,
    CampaignContentType,
    CampaignPlacement,
} from '../../types'

interface FormState {
    name: string
    contentType: CampaignContentType
    placement: CampaignPlacement
    title: string
    category: string
    duration: string
    description: string
    imageUrl: string
    imageUrls: string[]
    destinationUrl: string
    ctaLabel: string
    ctaType: string
    externalCouponCode: string
    offerType: string
    price: string
    originalPrice: string
    terms: string
    validityNotes: string
    steps: Array<{ title: string; body: string }>
    includedCampaignIds: string[]
    startDate: string
    endDate: string
}

const emptyForm: FormState = {
    name: '',
    contentType: 'PRODUCT',
    placement: 'HIGH_STREET',
    title: '',
    category: '',
    duration: '',
    description: '',
    imageUrl: '',
    imageUrls: [],
    destinationUrl: '',
    ctaLabel: 'Find out more',
    ctaType: 'redirect',
    externalCouponCode: '',
    offerType: 'GENERAL',
    price: '',
    originalPrice: '',
    terms: '',
    validityNotes: '',
    steps: [],
    includedCampaignIds: [],
    startDate: '',
    endDate: '',
}

function todayDateString() {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate(),
    ).padStart(2, '0')}`
}

const CONTENT_TYPES: Array<{ value: CampaignContentType; label: string }> = [
    { value: 'PRODUCT', label: 'Product campaign' },
    { value: 'SERVICE', label: 'Service campaign' },
    { value: 'COUPON', label: 'Coupon campaign' },
    { value: 'OFFER', label: 'Offer campaign' },
    { value: 'COLLECTION', label: 'Collection' },
]

const CONTENT_TYPE_EXPLANATIONS: Record<
    CampaignContentType,
    { title: string; body: string }
> = {
    PRODUCT: {
        title: 'Product campaign',
        body: 'Showcase a physical product with images, pricing and a clear call to action so customers can browse and buy.',
    },
    SERVICE: {
        title: 'Service campaign',
        body: 'Promote a service customers can book, call about or enquire about, with the details they need before getting in touch.',
    },
    COUPON: {
        title: 'Coupon campaign',
        body: 'Offer a redeemable code or in-store deal. Add the coupon code and redemption instructions so customers know exactly how to claim it.',
    },
    OFFER: {
        title: 'Offer campaign',
        body: 'Highlight a discount, fixed price, bundle or promotion. Show the offer price next to the original price so the saving is clear.',
    },
    COLLECTION: {
        title: 'Collection campaign',
        body: 'Curate existing campaigns into one shareable page with its own link and QR code. Customers browse the selected campaigns one at a time in a slider.',
    },
}

const PLACEMENT_QUOTA_KEYS: Record<CampaignPlacement, string> = {
    HIGH_STREET: 'maxHighStreetCampaigns',
    INDEPENDENT: 'maxIndependentCampaigns',
    GROUP: 'maxGroupCampaigns',
}

const PLACEMENT_LABELS: Record<CampaignPlacement, string> = {
    HIGH_STREET: 'High Street',
    INDEPENDENT: 'independent',
    GROUP: 'group',
}

export default function CampaignFormPage({ adminMode = false }: { adminMode?: boolean }) {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const isEdit = Boolean(id)
    const requestedPlacement = searchParams.get('placement')
    const forcedPlacement: CampaignPlacement | null =
        !adminMode &&
        !isEdit &&
        (requestedPlacement === 'HIGH_STREET' ||
            requestedPlacement === 'INDEPENDENT')
            ? requestedPlacement
            : null
    const Layout = adminMode ? AdminLayout : DashboardLayout
    const backPath = adminMode ? '/admin/campaigns' : '/dashboard/campaigns'
    const {
        quotas,
        isActive: membershipActive,
        isExpired: membershipExpired,
        loading: membershipLoading,
        ready: membershipReady,
    } = useMembership()
    // Admins can create campaigns for any business, so use a generous client
    // limit; the server still enforces the owner's actual plan allowance.
    const maxImages = adminMode
        ? 20
        : Math.max(1, Number(quotas.maxImagesPerCampaign ?? 3))
    const [business, setBusiness] = useState<BusinessMe | null>(null)
    const [adminBusinesses, setAdminBusinesses] = useState<BusinessMe[]>([])
    const [businessId, setBusinessId] = useState('')
    const [campaign, setCampaign] = useState<Campaign | null>(null)
    const [eligible, setEligible] = useState<Campaign[]>([])
    const [collectionDetails, setCollectionDetails] = useState<Record<string, Campaign>>({})
    const [usageByPlacement, setUsageByPlacement] = useState<Record<string, number>>({
        HIGH_STREET: 0,
        INDEPENDENT: 0,
        GROUP: 0,
    })
    const [form, setForm] = useState<FormState>(() =>
        forcedPlacement
            ? { ...emptyForm, placement: forcedPlacement }
            : emptyForm,
    )
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const planActive =
        !membershipReady || membershipLoading
            ? true
            : membershipActive && !membershipExpired
    const creationBlocked = !adminMode && !isEdit && !planActive

    const applyCampaignRow = (row: Campaign) => {
        setCampaign(row)
        setForm({
            name: row.name,
            contentType: row.contentType,
            placement: row.placement,
            title: row.title,
            category: row.category ?? '',
            duration: row.duration ?? '',
            description: row.shortDescription ?? '',
            imageUrl: row.imageUrl ?? '',
            imageUrls:
                row.imageUrls?.length
                    ? row.imageUrls
                    : row.imageUrl
                      ? [row.imageUrl]
                      : [],
            destinationUrl: row.destinationUrl ?? '',
            ctaLabel: row.ctaLabel,
            ctaType: row.ctaType,
            externalCouponCode: row.externalCouponCode ?? '',
            offerType: row.offerType ?? 'GENERAL',
            price: row.price != null ? String(row.price) : '',
            originalPrice:
                row.originalPrice != null ? String(row.originalPrice) : '',
            terms: row.terms ?? '',
            validityNotes: row.validityNotes ?? '',
            steps: row.steps ?? [],
            includedCampaignIds:
                row.collectionItems?.map((item) => item.includedCampaignId) ?? [],
            startDate: row.startDate?.slice(0, 10) ?? '',
            endDate: row.endDate?.slice(0, 10) ?? '',
        })
    }

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true)
                if (adminMode) {
                    const businesses = await adminApi.businesses.list()
                    setAdminBusinesses(businesses)
                    let selectedId = businessId
                    if (id) {
                        const row = await adminApi.campaigns.get(id)
                        applyCampaignRow(row)
                        selectedId = row.businessId
                        setBusinessId(row.businessId)
                    } else if (!selectedId && businesses.length) {
                        selectedId = businesses[0].id
                        setBusinessId(selectedId)
                    }
                } else {
                    const [me, campaignRows] = await Promise.all([
                        coreApi.me(),
                        coreApi.campaigns.list(),
                    ])
                    setBusiness(me)
                    setEligible(campaignRows.collectionEligible)
                    const counts: Record<string, number> = {
                        HIGH_STREET: 0,
                        INDEPENDENT: 0,
                        GROUP: 0,
                    }
                    campaignRows.campaigns.forEach((row) => {
                        if (row.status === 'cancelled') return
                        if (counts[row.placement] !== undefined) {
                            counts[row.placement] += 1
                        }
                    })
                    setUsageByPlacement(counts)

                    if (id) {
                        const row = await coreApi.campaigns.get(id)
                        applyCampaignRow(row)
                    }
                }
                setError(null)
            } catch (e) {
                setError((e as Error).message)
            } finally {
                setLoading(false)
            }
        }
        void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, adminMode])

    useEffect(() => {
        if (!adminMode || !businessId) return
        let cancelled = false
        adminApi.campaigns
            .list({ businessId })
            .then((rows) => {
                if (cancelled) return
                setEligible(
                    rows.filter(
                        (row) =>
                            ['active', 'scheduled'].includes(row.status) &&
                            row.contentType !== 'COLLECTION',
                    ),
                )
            })
            .catch((e) => {
                if (!cancelled) setError((e as Error).message)
            })
        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [adminMode, businessId])

    const isExternal =
        form.contentType === 'COUPON' || form.contentType === 'OFFER'
    const isProduct = form.contentType === 'PRODUCT'
    const isService = form.contentType === 'SERVICE'
    const isCollection = form.contentType === 'COLLECTION'
    const today = todayDateString()
    const minEndDate = form.startDate && form.startDate > today ? form.startDate : today
    const editable =
        adminMode ||
        !campaign ||
        ['pending', 'rejected', 'changes_required'].includes(campaign.status) ||
        (campaign.placement === 'HIGH_STREET' &&
            ['active', 'scheduled'].includes(campaign.status))

    // Each placement has its own enforced allowance. Collections always count
    // as independent campaigns, matching the backend.
    const effectivePlacement: CampaignPlacement = isCollection
        ? 'INDEPENDENT'
        : form.placement
    const placementQuotaKey = PLACEMENT_QUOTA_KEYS[effectivePlacement]
    const configuredPlacementLimit = quotas[placementQuotaKey]
    const placementLimit =
        typeof configuredPlacementLimit === 'number'
            ? configuredPlacementLimit
            : null
    const placementUsed = usageByPlacement[effectivePlacement] ?? 0
    const placementQuotaBlocked =
        !adminMode &&
        !isEdit &&
        planActive &&
        placementLimit !== null &&
        placementLimit !== -1 &&
        placementUsed >= placementLimit
    const placementLabel = PLACEMENT_LABELS[effectivePlacement]

    const collectionCampaigns = useMemo(() => {
        return form.includedCampaignIds
            .map((campaignId) => {
                const detail = collectionDetails[campaignId]
                if (detail) return detail
                return eligible.find((row) => row.id === campaignId)
            })
            .filter((row): row is Campaign => Boolean(row))
    }, [collectionDetails, eligible, form.includedCampaignIds])

    // The collection list endpoint can be leaner than the full campaign record.
    // When a selected campaign has no image in that payload, fetch its full
    // record so the preview can show the image it was created with.
    useEffect(() => {
        if (!isCollection) return
        const missingImageIds = form.includedCampaignIds.filter((campaignId) => {
            const row = eligible.find((item) => item.id === campaignId)
            return (
                !row ||
                (!row.imageUrl &&
                    !(row.imageUrls && row.imageUrls.length))
            )
        })
        if (!missingImageIds.length) return

        let cancelled = false
        Promise.all(
            missingImageIds.map((campaignId) =>
                coreApi.campaigns
                    .get(campaignId)
                    .catch(() => null),
            ),
        ).then((rows) => {
            if (cancelled) return
            setCollectionDetails((current) => {
                const next = { ...current }
                rows.forEach((row) => {
                    if (row) next[row.id] = row
                })
                return next
            })
        })
        return () => {
            cancelled = true
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isCollection, form.includedCampaignIds, eligible])

    const changeContentType = (contentType: CampaignContentType) => {
        if (forcedPlacement === 'HIGH_STREET' && contentType === 'COLLECTION') {
            setError(
                'Collections are independent campaigns. Start from the Independent tab to create one.',
            )
            return
        }
        setForm((current) => ({
            ...current,
            contentType,
            placement:
                contentType === 'COLLECTION'
                    ? 'INDEPENDENT'
                    : current.placement,
            ctaLabel:
                contentType === 'PRODUCT'
                    ? 'View product'
                    : contentType === 'SERVICE'
                      ? 'Book now'
                      : contentType === 'COUPON'
                        ? 'Use the coupon'
                        : current.ctaLabel,
            externalCouponCode:
                contentType === 'COUPON'
                    ? current.externalCouponCode
                    : '',
            // Coupons carry no pricing; offers use promo + original price.
            price: contentType === 'COUPON' ? '' : current.price,
            originalPrice:
                contentType === 'COUPON' ? '' : current.originalPrice,
        }))
    }

    const changePlacement = (placement: CampaignPlacement) => {
        if (forcedPlacement) return
        setForm((current) => ({
            ...current,
            placement,
        }))
    }

    const addStep = () =>
        setForm((current) => ({
            ...current,
            steps: [...current.steps, { title: '', body: '' }],
        }))

    const updateStep = (
        index: number,
        patch: Partial<{ title: string; body: string }>,
    ) =>
        setForm((current) => ({
            ...current,
            steps: current.steps.map((step, i) =>
                i === index ? { ...step, ...patch } : step,
            ),
        }))

    const removeStep = (index: number) =>
        setForm((current) => ({
            ...current,
            steps: current.steps.filter((_, i) => i !== index),
        }))

    const toggleCollectionCampaign = (campaignId: string) =>
        setForm((current) => ({
            ...current,
            includedCampaignIds: current.includedCampaignIds.includes(
                campaignId,
            )
                ? current.includedCampaignIds.filter(
                      (row) => row !== campaignId,
                  )
                : [...current.includedCampaignIds, campaignId],
        }))

    const buildPayload = async (): Promise<CampaignInput> => {
        const imageUrls = form.imageUrls.filter(Boolean)
        return {
            name: form.name.trim(),
            contentType: form.contentType,
            placement: form.placement,
            title: form.title.trim() || form.name.trim() || undefined,
            category: form.category || undefined,
            duration: form.duration || undefined,
            description: form.description || undefined,
            imageUrl: imageUrls[0] || undefined,
            imageUrls,
            destinationType: isExternal ? 'EXTERNAL' : undefined,
            destinationUrl: form.destinationUrl || undefined,
            ctaLabel: form.ctaLabel || undefined,
            ctaType: form.ctaType || undefined,
            externalCouponCode:
                form.contentType === 'COUPON'
                    ? form.externalCouponCode.trim() || undefined
                    : undefined,
            offerType: isExternal ? form.offerType : undefined,
            // Coupons are value-free; offers carry both the promo and original
            // price. Product/service campaigns keep their single price.
            price:
                form.contentType !== 'COUPON' && form.price
                    ? Number(form.price)
                    : undefined,
            originalPrice:
                form.contentType === 'OFFER' && form.originalPrice
                    ? Number(form.originalPrice)
                    : undefined,
            terms: form.terms || undefined,
            validityNotes: form.validityNotes || undefined,
            instructions: form.steps.filter((step) => step.title.trim()),
            includedCampaignIds: isCollection
                ? form.includedCampaignIds
                : undefined,
            startDate: form.startDate || undefined,
            endDate: form.endDate || undefined,
        }
    }

    const save = async () => {
        setError(null)
        if (adminMode && !businessId) {
            setError('Choose the business that owns this campaign')
            return
        }
        if (placementQuotaBlocked) {
            setError(
                `Your plan allows ${placementLimit} ${placementLabel} campaign${placementLimit === 1 ? '' : 's'} and you have used all of them. Cancel a campaign or upgrade your plan to create another one.`,
            )
            return
        }
        if (!form.name.trim()) {
            setError('A campaign name is required')
            return
        }
        const existingStart = campaign?.startDate?.slice(0, 10) ?? ''
        if (
            form.startDate &&
            form.startDate < today &&
            form.startDate !== existingStart
        ) {
            setError('Start date cannot be in the past')
            return
        }
        if (form.startDate && form.endDate && form.endDate <= form.startDate) {
            setError('End date must be later than the start date')
            return
        }
        if (!form.title.trim()) {
            setError(
                isProduct
                    ? 'A product name is required'
                    : isService
                      ? 'A service name is required'
                      : 'A campaign headline is required',
            )
            return
        }
        if (isExternal && !form.destinationUrl.trim()) {
            setError(
                'A destination URL is required for coupon and offer campaigns',
            )
            return
        }
        if (isCollection && form.includedCampaignIds.length === 0) {
            setError('Select at least one past campaign for this collection')
            return
        }

        setSaving(true)
        try {
            const payload = await buildPayload()
            if (id) {
                if (adminMode) {
                    await adminApi.campaigns.update(id, payload)
                } else {
                    await coreApi.campaigns.update(id, payload)
                }
            } else if (adminMode) {
                await adminApi.campaigns.create({ ...payload, businessId })
            } else {
                await coreApi.campaigns.create(payload)
            }
            navigate(backPath)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <Layout title={isEdit ? 'Edit campaign' : 'New campaign'}>
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>
                    Loading campaign form…
                </div>
            </Layout>
        )
    }

    if (creationBlocked) {
        return (
            <Layout title="New campaign">
                <div className="db-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🔒</div>
                    <h2 style={{ margin: '0 0 0.5rem' }}>Plan expired</h2>
                    <p style={{ color: '#64748b', marginBottom: '1rem', lineHeight: 1.6 }}>
                        Your plan has expired, so campaign creation is locked and your campaigns are hidden from public links and the High Street QLink. Renew your plan to continue.
                    </p>
                    <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                        <Link to="/dashboard/campaigns" className="db-btn db-btn-primary" style={{ textDecoration: 'none' }}>
                            View campaigns
                        </Link>
                        <Link to="/dashboard/billing" className="db-btn db-btn-ghost" style={{ textDecoration: 'none' }}>
                            Upgrade plan
                        </Link>
                    </div>
                </div>
            </Layout>
        )
    }

    if (!editable) {
        return (
            <Layout title="Campaign">
                <div className="db-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
                    <h2 style={{ margin: '0 0 0.5rem' }}>This campaign can no longer be edited</h2>
                    <p style={{ color: '#64748b', marginBottom: '1rem' }}>
                        Only pending, rejected or changes-required campaigns can be edited.
                    </p>
                    <Link to={backPath} className="db-btn db-btn-primary" style={{ textDecoration: 'none' }}>
                        Back to campaigns
                    </Link>
                </div>
            </Layout>
        )
    }

    return (
        <Layout title={isEdit ? 'Edit campaign' : 'New campaign'}>
            <div style={{ marginBottom: '1rem' }}>
                <Link to={backPath} style={{ fontSize: '0.85rem', fontWeight: 700, color: '#2563eb', textDecoration: 'none' }}>
                    ← Back to campaigns
                </Link>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(320px, 0.9fr)', gap: '1.25rem', alignItems: 'start' }}>
                <div style={{ display: 'grid', gap: '1rem' }}>
                    <div className="db-card">
                        <h2 className="db-card-title" style={{ margin: 0 }}>Campaign setup</h2>
                        <p className="db-help" style={{ margin: '0.35rem 0 0' }}>
                            Choose the campaign type and where it should appear. High Street
                            campaigns publish immediately into the High Street QLink.
                            Independent campaigns are reviewed by admin first, then you manage
                            their public link and QR code yourself. A collection is always an
                            independent campaign.
                        </p>
                        {adminMode && (
                            <label className="db-form-group" style={{ marginTop: '1rem' }}>
                                <span className="db-label">Campaign owner *</span>
                                <select
                                    className="db-input"
                                    value={businessId}
                                    onChange={(e) => {
                                        setBusinessId(e.target.value)
                                        setForm((current) => ({
                                            ...current,
                                            includedCampaignIds: [],
                                        }))
                                    }}
                                >
                                    <option value="">Choose a business</option>
                                    {adminBusinesses.map((row) => (
                                        <option key={row.id} value={row.id}>
                                            {row.name}
                                        </option>
                                    ))}
                                </select>
                                <span className="db-help">
                                    The business this campaign belongs to. Admin-created High Street
                                    campaigns go live immediately; independent campaigns still enter
                                    the approval queue.
                                </span>
                            </label>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <label className="db-form-group">
                                <span className="db-label">Campaign type *</span>
                                <select
                                    className="db-input"
                                    value={form.contentType}
                                    onChange={(e) =>
                                        changeContentType(
                                            e.target.value as CampaignContentType,
                                        )
                                    }
                                    disabled={Boolean(id)}
                                >
                                    {CONTENT_TYPES.map((type) => {
                                        const disabled =
                                            forcedPlacement === 'HIGH_STREET' &&
                                            type.value === 'COLLECTION'
                                        return (
                                            <option
                                                key={type.value}
                                                value={type.value}
                                                disabled={disabled}
                                            >
                                                {type.label}
                                                {disabled ? ' (independent only)' : ''}
                                            </option>
                                        )
                                    })}
                                </select>
                                <span
                                    className="db-help"
                                    style={{
                                        display: 'block',
                                        marginTop: '0.55rem',
                                        padding: '0.7rem 0.85rem',
                                        borderRadius: '0.6rem',
                                        border: '1px solid #e2e8f0',
                                        background: '#f8fafc',
                                        color: '#475569',
                                        fontWeight: 600,
                                        lineHeight: 1.5,
                                    }}
                                >
                                    <strong style={{ color: '#0f172a' }}>
                                        {CONTENT_TYPE_EXPLANATIONS[form.contentType].title}:
                                    </strong>{' '}
                                    {CONTENT_TYPE_EXPLANATIONS[form.contentType].body}
                                </span>
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Where it belongs *</span>
                                <select
                                    className="db-input"
                                    value={form.placement}
                                    onChange={(e) =>
                                        changePlacement(
                                            e.target.value as CampaignPlacement,
                                        )
                                    }
                                    disabled={Boolean(id) || isCollection || Boolean(forcedPlacement)}
                                >
                                    <option value="HIGH_STREET">High Street</option>
                                    <option value="INDEPENDENT">Independent</option>
                                    <option value="GROUP" disabled>Groups (coming soon)</option>
                                </select>
                                {forcedPlacement ? (
                                    <span
                                        className="db-help"
                                        style={{
                                            display: 'block',
                                            marginTop: '0.55rem',
                                            padding: '0.7rem 0.85rem',
                                            borderRadius: '0.6rem',
                                            border:
                                                forcedPlacement === 'HIGH_STREET'
                                                    ? '1px solid #bfdbfe'
                                                    : '1px solid #ddd6fe',
                                            background:
                                                forcedPlacement === 'HIGH_STREET'
                                                    ? '#eff6ff'
                                                    : '#f5f3ff',
                                            color:
                                                forcedPlacement === 'HIGH_STREET'
                                                    ? '#1e40af'
                                                    : '#5b21b6',
                                            fontWeight: 600,
                                            lineHeight: 1.5,
                                        }}
                                    >
                                        <strong>
                                            {forcedPlacement === 'HIGH_STREET'
                                                ? 'High Street campaign:'
                                                : 'Independent campaign:'}
                                        </strong>{' '}
                                        {forcedPlacement === 'HIGH_STREET'
                                            ? 'High Street campaigns are published immediately into your High Street QLink, so local shoppers browsing that High Street can discover them. The placement is fixed because you started from the High Street tab.'
                                            : 'Independent campaigns get their own public link and QR code after admin approval, and do not appear in the High Street QLink. The placement is fixed because you started from the Independent tab.'}
                                    </span>
                                ) : (
                                    <span className="db-help">
                                        {isCollection
                                            ? 'Collections are always independent and get their own link and QR code.'
                                            : form.placement === 'INDEPENDENT'
                                              ? 'Admin approves it, then you manage its public link and QR code yourself.'
                                              : 'Published into your High Street QLink immediately.'}
                                    </span>
                                )}
                                {!adminMode && !isEdit && placementLimit !== null && (
                                    <span
                                        className="db-help"
                                        style={{
                                            display: 'block',
                                            marginTop: '0.35rem',
                                            fontWeight: 700,
                                            color: placementQuotaBlocked ? '#b91c1c' : '#475569',
                                        }}
                                    >
                                        {placementLabel.charAt(0).toUpperCase() + placementLabel.slice(1)} allowance:{' '}
                                        {placementUsed} of{' '}
                                        {placementLimit === -1 ? 'Unlimited' : placementLimit} used
                                        {placementQuotaBlocked
                                            ? forcedPlacement
                                                ? ' — limit reached. Upgrade your plan to create another.'
                                                : ' — limit reached. Choose another placement or upgrade your plan.'
                                            : ''}
                                    </span>
                                )}
                            </label>
                        </div>
                        <label className="db-form-group" style={{ marginTop: '1rem' }}>
                            <span className="db-label">Campaign name *</span>
                            <input
                                className="db-input"
                                value={form.name}
                                onChange={(e) =>
                                    setForm({ ...form, name: e.target.value })
                                }
                                placeholder="Christmas coupon push"
                            />
                            <span className="db-help">
                                Internal name used in your dashboard.
                            </span>
                        </label>
                    </div>

                    {!isCollection && (
                        <div className="db-card">
                            <h2 className="db-card-title" style={{ margin: 0 }}>
                                {isProduct
                                    ? 'Product information'
                                    : isService
                                      ? 'Service information'
                                      : 'Campaign content'}
                            </h2>
                            <p className="db-help" style={{ margin: '0.35rem 0 0' }}>
                                This is what customers will see. You no longer need a separate
                                product or service record.
                            </p>
                            <div style={{ display: 'grid', gap: '1rem', marginTop: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">
                                        {isProduct
                                            ? 'Product name *'
                                            : isService
                                              ? 'Service name *'
                                              : 'Headline *'}
                                    </span>
                                    <input
                                        className="db-input"
                                        value={form.title}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                title: e.target.value,
                                            })
                                        }
                                        placeholder={
                                            isProduct
                                                ? 'Handmade leather tote'
                                                : isService
                                                  ? 'Personal styling session'
                                                  : '20% off this weekend'
                                        }
                                    />
                                </label>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <label className="db-form-group">
                                        <span className="db-label">
                                            {isProduct || isService
                                                ? 'Category'
                                                : 'Offer type'}
                                        </span>
                                        {isProduct || isService ? (
                                            <input
                                                className="db-input"
                                                value={form.category}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        category:
                                                            e.target.value,
                                                    })
                                                }
                                                placeholder="Bags / Repairs"
                                            />
                                        ) : (
                                            <select
                                                className="db-input"
                                                value={form.offerType}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        offerType:
                                                            e.target.value,
                                                    })
                                                }
                                            >
                                                <option value="GENERAL">General promotion</option>
                                                <option value="DISCOUNT">Discount</option>
                                                <option value="FIXED_PRICE">Fixed price</option>
                                                <option value="BOGO">Buy one get one</option>
                                                <option value="FREE_SERVICE">Free service</option>
                                                <option value="VOUCHER">Voucher</option>
                                                <option value="PACKAGE">Package</option>
                                            </select>
                                        )}
                                    </label>
                                    {isService ? (
                                        <label className="db-form-group">
                                            <span className="db-label">Duration</span>
                                            <input
                                                className="db-input"
                                                value={form.duration}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        duration:
                                                            e.target.value,
                                                    })
                                                }
                                                placeholder="45 minutes"
                                            />
                                        </label>
                                    ) : isProduct ? (
                                        <label className="db-form-group">
                                            <span className="db-label">Price (£)</span>
                                            <input
                                                className="db-input"
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={form.price}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        price: e.target.value,
                                                    })
                                                }
                                                placeholder="0.00"
                                            />
                                        </label>
                                    ) : null}
                                </div>

                                {isService && (
                                    <label className="db-form-group">
                                        <span className="db-label">Price (£)</span>
                                        <input
                                            className="db-input"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={form.price}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    price: e.target.value,
                                                })
                                            }
                                            placeholder="0.00"
                                        />
                                    </label>
                                )}

                                <label className="db-form-group">
                                    <span className="db-label">Description</span>
                                    <textarea
                                        className="db-input"
                                        rows={3}
                                        value={form.description}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                description:
                                                    e.target.value,
                                            })
                                        }
                                        placeholder="What the customer gets and any key conditions."
                                    />
                                </label>

                                <CampaignGalleryEditor
                                    imageUrls={form.imageUrls}
                                    maxImages={maxImages}
                                    onChange={(imageUrls) =>
                                        setForm((current) => ({
                                            ...current,
                                            imageUrls,
                                            imageUrl: imageUrls[0] ?? '',
                                        }))
                                    }
                                />

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <label className="db-form-group">
                                        <span className="db-label">CTA label</span>
                                        <input
                                            className="db-input"
                                            value={form.ctaLabel}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    ctaLabel:
                                                        e.target.value,
                                                })
                                            }
                                        />
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">
                                            Destination URL{isExternal ? ' *' : ''}
                                        </span>
                                        <input
                                            className="db-input"
                                            value={form.destinationUrl}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    destinationUrl:
                                                        e.target.value,
                                                })
                                            }
                                            placeholder="https://…"
                                        />
                                    </label>
                                </div>

                                {isExternal && (
                                    <>
                                        {form.contentType === 'OFFER' && (
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                                <label className="db-form-group">
                                                    <span className="db-label">Promotional price (£)</span>
                                                    <input
                                                        className="db-input"
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={form.price}
                                                        onChange={(e) =>
                                                            setForm({
                                                                ...form,
                                                                price: e.target.value,
                                                            })
                                                        }
                                                    />
                                                </label>
                                                <label className="db-form-group">
                                                    <span className="db-label">Original price (£)</span>
                                                    <input
                                                        className="db-input"
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        value={form.originalPrice}
                                                        onChange={(e) =>
                                                            setForm({
                                                                ...form,
                                                                originalPrice:
                                                                    e.target.value,
                                                            })
                                                        }
                                                    />
                                                </label>
                                            </div>
                                        )}
                                        {form.contentType === 'COUPON' && (
                                            <label className="db-form-group">
                                                <span className="db-label">Coupon code (optional)</span>
                                                <input
                                                    className="db-input"
                                                    value={form.externalCouponCode}
                                                    onChange={(e) =>
                                                        setForm({
                                                            ...form,
                                                            externalCouponCode:
                                                                e.target.value.toUpperCase(),
                                                        })
                                                    }
                                                    placeholder="XMAS2026"
                                                />
                                            </label>
                                        )}
                                        <label className="db-form-group">
                                            <span className="db-label">Terms</span>
                                            <textarea
                                                className="db-input"
                                                rows={2}
                                                value={form.terms}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        terms: e.target.value,
                                                    })
                                                }
                                                placeholder="One per customer. Minimum spend £50."
                                            />
                                        </label>
                                        <label className="db-form-group">
                                            <span className="db-label">Validity notes</span>
                                            <input
                                                className="db-input"
                                                value={form.validityNotes}
                                                onChange={(e) =>
                                                    setForm({
                                                        ...form,
                                                        validityNotes:
                                                            e.target.value,
                                                    })
                                                }
                                                placeholder="Valid until 31 December"
                                            />
                                        </label>
                                        <div className="db-form-group">
                                            <span className="db-label">How to claim — step by step</span>
                                            <div style={{ display: 'grid', gap: '0.65rem' }}>
                                                {form.steps.map((step, index) => (
                                                    <div
                                                        key={index}
                                                        style={{
                                                            border: '1px solid #e2e8f0',
                                                            borderRadius: '0.65rem',
                                                            padding: '0.7rem',
                                                            display: 'grid',
                                                            gap: '0.45rem',
                                                        }}
                                                    >
                                                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                                            <strong style={{ fontSize: '0.78rem', color: '#475569' }}>
                                                                Step {index + 1}
                                                            </strong>
                                                            <button
                                                                className="db-btn db-btn-ghost db-btn-sm"
                                                                style={{ marginLeft: 'auto', color: '#b91c1c' }}
                                                                onClick={() => removeStep(index)}
                                                            >
                                                                Remove
                                                            </button>
                                                        </div>
                                                        <input
                                                            className="db-input"
                                                            value={step.title}
                                                            onChange={(e) =>
                                                                updateStep(index, {
                                                                    title: e.target.value,
                                                                })
                                                            }
                                                            placeholder="Open the partner site"
                                                        />
                                                        <textarea
                                                            className="db-input"
                                                            rows={2}
                                                            value={step.body}
                                                            onChange={(e) =>
                                                                updateStep(index, {
                                                                    body: e.target.value,
                                                                })
                                                            }
                                                            placeholder="Enter the code at checkout…"
                                                        />
                                                    </div>
                                                ))}
                                                <button
                                                    className="db-btn db-btn-ghost db-btn-sm"
                                                    onClick={addStep}
                                                    style={{ justifySelf: 'flex-start' }}
                                                >
                                                    + Add step
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {isCollection && (
                        <div className="db-card">
                            <h2 className="db-card-title" style={{ margin: 0 }}>Collection details</h2>
                            <div style={{ display: 'grid', gap: '1rem', marginTop: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Collection headline *</span>
                                    <input
                                        className="db-input"
                                        value={form.title}
                                        onChange={(e) =>
                                            setForm({ ...form, title: e.target.value })
                                        }
                                        placeholder="Bella’s favourites"
                                    />
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">Description</span>
                                    <textarea
                                        className="db-input"
                                        rows={3}
                                        value={form.description}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                description: e.target.value,
                                            })
                                        }
                                    />
                                </label>
                                <CampaignGalleryEditor
                                    imageUrls={form.imageUrls}
                                    maxImages={maxImages}
                                    label="Collection images"
                                    onChange={(imageUrls) =>
                                        setForm((current) => ({
                                            ...current,
                                            imageUrls,
                                            imageUrl: imageUrls[0] ?? '',
                                        }))
                                    }
                                />
                                <div className="db-form-group">
                                    <span className="db-label">Campaigns in this collection *</span>
                                    <div style={{ display: 'grid', gap: '0.4rem', maxHeight: 240, overflowY: 'auto' }}>
                                        {eligible.length === 0 ? (
                                            <span className="db-help">
                                                No active campaigns available yet. Publish a High Street campaign first.
                                            </span>
                                        ) : (
                                            eligible.map((row) => (
                                                <label
                                                    key={row.id}
                                                    style={{
                                                        display: 'flex',
                                                        gap: '0.5rem',
                                                        alignItems: 'center',
                                                        fontSize: '0.82rem',
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={form.includedCampaignIds.includes(row.id)}
                                                        onChange={() => toggleCollectionCampaign(row.id)}
                                                    />
                                                    {row.title || row.name}
                                                </label>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="db-card">
                        <h2 className="db-card-title" style={{ margin: 0 }}>Schedule</h2>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem' }}>
                            <label className="db-form-group">
                                <span className="db-label">Start date</span>
                                <input
                                    className="db-input"
                                    type="date"
                                    min={today}
                                    value={form.startDate}
                                    onChange={(e) =>
                                        setForm({ ...form, startDate: e.target.value })
                                    }
                                />
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">End date</span>
                                <input
                                    className="db-input"
                                    type="date"
                                    min={minEndDate}
                                    value={form.endDate}
                                    onChange={(e) =>
                                        setForm({ ...form, endDate: e.target.value })
                                    }
                                />
                            </label>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                        <Link to="/dashboard/campaigns" className="db-btn db-btn-ghost" style={{ textDecoration: 'none' }}>
                            Cancel
                        </Link>
                        <button
                            className="db-btn db-btn-primary"
                            disabled={saving || placementQuotaBlocked}
                            onClick={() => void save()}
                        >
                            {saving
                                ? 'Saving…'
                                : isEdit
                                  ? 'Save changes'
                                  : adminMode
                                    ? 'Create campaign'
                                    : form.placement === 'HIGH_STREET'
                                      ? 'Publish campaign'
                                      : 'Submit for approval'}
                        </button>
                    </div>
                </div>

                <div className="db-card" style={{ position: 'sticky', top: '1rem' }}>
                    <CampaignPreview
                        draft={{
                            ...form,
                            imageUrl: form.imageUrls[0] || form.imageUrl,
                        }}
                        businessName={
                            adminMode
                                ? adminBusinesses.find((row) => row.id === businessId)?.name ?? ''
                                : business?.name ?? ''
                        }
                        includedCampaigns={collectionCampaigns}
                    />
                </div>
            </div>
        </Layout>
    )
}
