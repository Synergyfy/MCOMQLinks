import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/apiClient'
import { type Offer } from '../../types'
import DashboardLayout from '../../components/DashboardLayout'
import OfferCard from '../../components/OfferCard'
import { useActiveMembership } from '../../hooks/useActiveMembership'

function toDateTimeInput(value?: string) {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    const offset = date.getTimezoneOffset() * 60_000
    return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function emptyOffer(): Partial<Offer> {
    return {
        headline: '',
        description: '',
        ctaType: 'claim',
        ctaLabel: 'Claim This Offer',
        redirectUrl: '',
        googleMapsLocation: '',
        redemptionCode: '',
        mediaType: 'image',
        imageUrl: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=600&h=400&fit=crop',
        videoUrl: '',
        startDate: new Date().toISOString().slice(0, 16),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
        businessName: '',
        isPremium: false,
        season: 'all',
        visibility: 'hyperlocal',
        exposureType: 'hyperlocal',
        targetPostcode: '',
        targetRadius: 5,
        redemptionInstructions: '',
    }
}

export default function OffersPage() {
    const [filter, setFilter] = useState('all')
    const [showModal, setShowModal] = useState(false)
    const [editingOfferId, setEditingOfferId] = useState<string | null>(null)
    const [uploadMode, setUploadMode] = useState<'url' | 'file'>('url')
    const [selectedOfferForStats, setSelectedOfferForStats] = useState<Offer | null>(null)
    const [offers, setOffers] = useState<Offer[]>([])
    const [loading, setLoading] = useState(true)
    const [statsLoading, setStatsLoading] = useState(false)
    const [engagementStats, setEngagementStats] = useState<any>(null)
    const [mockActivities, setMockActivities] = useState<any[]>([])

    const {
        isActive,
        isExpired,
        quotas,
    } = useActiveMembership()

    const maxOffers = quotas?.maxOffers
    const isUnlimited = maxOffers === undefined || maxOffers === null || maxOffers === -1
    const isQuotaReached = !isUnlimited && offers.length >= (maxOffers as number)
    const isCreateDisabled = !isActive || isExpired || isQuotaReached

    const fetchOffers = async () => {
        setLoading(true)
        try {
            const data = await api.get<Offer[]>(`/dashboard/offers${filter !== 'all' ? `?status=${filter}` : ''}`)
            if (Array.isArray(data)) {
                setOffers(data)
            } else {
                setOffers([])
            }
        } catch (err) {
            console.error('Failed to fetch offers:', err)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchOffers()
    }, [filter])

    const openStats = async (offer: Offer) => {
        setSelectedOfferForStats(offer)
        setStatsLoading(true)
        try {
            const stats = await api.get<any>(`/dashboard/offers/${offer.id}/engagement`)
            setEngagementStats(stats)
            setMockActivities(stats.activities || [])
        } catch (err) {
            console.error('Failed to fetch stats:', err)
            setMockActivities([])
        } finally {
            setStatsLoading(false)
        }
    }

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            const url = URL.createObjectURL(file)
            if (newOffer.mediaType === 'image') {
                setNewOffer({ ...newOffer, imageUrl: url })
            } else {
                setNewOffer({ ...newOffer, videoUrl: url })
            }
        }
    }

    // New / edited offer form state
    const [newOffer, setNewOffer] = useState<Partial<Offer>>(emptyOffer())

    const openCreate = () => {
        setEditingOfferId(null)
        setNewOffer(emptyOffer())
        setShowModal(true)
    }

    const openEdit = (offer: Offer) => {
        setEditingOfferId(offer.id)
        setNewOffer({
            ...emptyOffer(),
            headline: offer.headline,
            description: offer.description,
            mediaType: offer.mediaType,
            imageUrl: offer.mediaType === 'image' ? offer.imageUrl : emptyOffer().imageUrl,
            videoUrl: offer.videoUrl || (offer.mediaType === 'video' ? offer.imageUrl : ''),
            ctaType: offer.ctaType,
            ctaLabel: offer.ctaLabel,
            redirectUrl: offer.ctaType === 'redirect' ? (offer.leadDestination || offer.redirectUrl || '') : '',
            redemptionCode: offer.redemptionCode || '',
            redemptionInstructions: offer.redemptionInstructions || (offer.ctaType === 'claim' ? offer.leadDestination || '' : ''),
            googleMapsLocation: offer.googleMapsLocation || '',
            startDate: toDateTimeInput(offer.startDate),
            endDate: toDateTimeInput(offer.endDate),
            businessName: offer.businessName,
            isPremium: offer.isPremium,
            season: offer.season || 'all',
            visibility: offer.visibility || 'hyperlocal',
            exposureType: offer.exposureType || offer.visibility || 'hyperlocal',
            targetPostcode: offer.targetPostcode || '',
            targetRadius: offer.targetRadius || 5,
            status: offer.status,
        })
        setShowModal(true)
    }

    const closeModal = () => {
        setShowModal(false)
        setUploadMode('url')
        setEditingOfferId(null)
    }

    const myOffers = offers
    const filteredOffers = myOffers

    const submitOffer = async (status: 'draft' | 'submitted') => {
        if (isCreateDisabled && !editingOfferId) {
            alert(
                isExpired
                    ? 'Your subscription has expired. Please renew your plan to create offers.'
                    : isQuotaReached
                    ? `Offer limit reached for your plan (${offers.length}/${maxOffers}). Upgrade your plan to create more offers.`
                    : 'Active subscription required.'
            )
            return
        }

        if (!newOffer.headline?.trim() || !newOffer.description?.trim()) {
            alert('Please add a headline and description before saving.')
            return
        }

        const mediaUrl = newOffer.mediaType === 'image' ? newOffer.imageUrl : newOffer.videoUrl
        if (!mediaUrl?.trim()) {
            alert(newOffer.mediaType === 'image' ? 'Please add an image URL.' : 'Please add a video URL.')
            return
        }

        const start = new Date(newOffer.startDate || Date.now())
        const end = new Date(newOffer.endDate || Date.now())
        if (status === 'submitted' && end <= start) {
            alert('Validation Error: End Date must be after Start Date.')
            return
        }

        if (status === 'submitted' && (newOffer.exposureType === 'hyperlocal' || newOffer.exposureType === 'nearby') && newOffer.targetPostcode) {
            const postcodeClean = newOffer.targetPostcode.trim().toUpperCase()
            const isValidUkPostcode = /^[A-Z]{1,2}[0-9][A-Z0-9]?\s?[0-9][A-Z]{2}$/i.test(postcodeClean)
            if (!isValidUkPostcode) {
                alert('Validation Error: Please enter a valid UK postcode format (e.g. W1F 0AA).')
                return
            }
        }

        const payload: any = {
            headline: newOffer.headline,
            description: newOffer.description,
            mediaType: newOffer.mediaType,
            imageUrl: mediaUrl,
            startDate: newOffer.startDate ? new Date(newOffer.startDate).toISOString() : undefined,
            endDate: newOffer.endDate ? new Date(newOffer.endDate).toISOString() : new Date().toISOString(),
            ctaLabel: newOffer.ctaLabel,
            ctaType: newOffer.ctaType,
            googleMapsLocation: newOffer.googleMapsLocation,
            redemptionCode: newOffer.ctaType === 'redeem' ? newOffer.redemptionCode : undefined,
            redemptionInstructions: newOffer.redemptionInstructions,
            exposureType: newOffer.exposureType,
            targetPostcode: newOffer.targetPostcode,
            targetRadius: newOffer.targetRadius,
            isPremium: newOffer.isPremium,
            season: newOffer.season,
            status,
        }

        if (newOffer.ctaType === 'redirect') {
            payload.leadDestination = newOffer.redirectUrl
        } else {
            payload.leadDestination = newOffer.redemptionInstructions
        }

        try {
            if (editingOfferId) {
                await api.patch(`/dashboard/offers/${editingOfferId}`, payload)
            } else {
                await api.post('/dashboard/offers', payload)
            }

            alert(
                status === 'draft'
                    ? 'Draft saved. You can submit it for approval when ready.'
                    : 'Offer submitted successfully! It is now pending approval from our administration team. Once approved, it will automatically go live in the rotator.'
            )

            closeModal()
            setNewOffer(emptyOffer())
            fetchOffers()
        } catch (err: any) {
            console.error('Failed to save offer:', err)
            const msg = err?.response?.data?.message || err?.message || 'Error saving offer'
            alert(msg)
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        await submitOffer('submitted')
    }

    return (
        <DashboardLayout title="Offer Management">
            {/* Quota & Plan Status Banner if quota reached or near limit */}
            {isQuotaReached && (
                <div style={{
                    background: '#fffbeb',
                    border: '1px solid #fef3c7',
                    borderRadius: '0.75rem',
                    padding: '0.85rem 1.25rem',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    flexWrap: 'wrap',
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#92400e', fontSize: '0.875rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>🔒</span>
                        <span>
                            <strong>Offer Quota Reached ({offers.length}/{maxOffers}):</strong> You have published the maximum number of offers allowed on your current plan. Upgrade to increase your limit.
                        </span>
                    </div>
                    <Link
                        to="/dashboard/billing"
                        style={{
                            background: '#d97706',
                            color: '#ffffff',
                            padding: '0.4rem 0.9rem',
                            borderRadius: '0.5rem',
                            fontWeight: 800,
                            fontSize: '0.8rem',
                            textDecoration: 'none',
                        }}
                    >
                        Upgrade Plan →
                    </Link>
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.5rem', maxWidth: '100%', whiteSpace: 'nowrap', alignItems: 'center' }}>
                    {['all', 'approved', 'submitted', 'draft', 'rejected', 'expired'].map((s) => (
                        <button
                            key={s}
                            onClick={() => setFilter(s)}
                            className={`db-btn db-btn-ghost ${filter === s ? 'active' : ''}`}
                            style={{ padding: '0.4rem 0.85rem', fontSize: '0.8rem', textTransform: 'capitalize', flexShrink: 0 }}
                        >
                            {s}
                        </button>
                    ))}

                    {/* Quota Pill Badge */}
                    <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.35rem 0.75rem',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        background: isQuotaReached ? '#fee2e2' : '#f1f5f9',
                        color: isQuotaReached ? '#991b1b' : '#475569',
                        border: isQuotaReached ? '1px solid #fca5a5' : '1px solid #e2e8f0',
                        marginLeft: '0.5rem',
                    }}>
                        <span>📋</span>
                        <span>
                            Offers: <strong>{offers.length}</strong> / {isUnlimited ? '∞' : maxOffers}
                        </span>
                    </div>
                </div>

                <button
                    className="db-btn db-btn-primary"
                    onClick={() => {
                        if (isCreateDisabled) {
                            if (isExpired) {
                                alert('Your subscription has expired. Please renew your plan.');
                            } else if (isQuotaReached) {
                                alert(`Offer quota limit reached (${offers.length}/${maxOffers}). Upgrade your plan to create more offers.`);
                            }
                            return;
                        }
                        openCreate();
                    }}
                    style={isCreateDisabled ? { opacity: 0.6, cursor: 'not-allowed', background: '#94a3b8' } : {}}
                    title={
                        isExpired
                            ? 'Subscription expired. Renew to create offers.'
                            : isQuotaReached
                            ? `Quota reached (${offers.length}/${maxOffers}). Upgrade to create more.`
                            : 'Create a new offer'
                    }
                >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
                    Create Offer
                    {isQuotaReached && <span style={{ marginLeft: '0.3rem', fontSize: '0.7rem' }}>🔒</span>}
                </button>
            </div>

            <div className="db-card desktop-only" style={{ padding: 0 }}>
                <div className="db-table-wrapper">
                    <table className="db-table">
                        <thead>
                            <tr>
                                <th>Offer Details</th>
                                <th>Status</th>
                                <th>Type</th>
                                <th>Performance</th>
                                <th>Schedule</th>
                                <th style={{ textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                                        Loading offers...
                                    </td>
                                </tr>
                            ) : filteredOffers.map((offer) => (
                                <tr key={offer.id}>
                                    <td>
                                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                            <div style={{ position: 'relative' }}>
                                                {offer.mediaType === 'video' ? (
                                                    <div style={{ width: '48px', height: '48px', borderRadius: '0.5rem', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                                                    </div>
                                                ) : (
                                                    <img
                                                        src={offer.imageUrl}
                                                        alt={offer.headline}
                                                        style={{ width: '48px', height: '48px', borderRadius: '0.5rem', objectFit: 'cover' }}
                                                    />
                                                )}
                                                {offer.mediaType === 'video' && (
                                                    <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', background: '#2563eb', borderRadius: '50%', padding: '2px' }}>
                                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" /></svg>
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{offer.headline}</div>
                                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>ID: {offer.id}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className={`db-badge db-badge-${offer.status}`}>
                                            {offer.status}
                                        </span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                            {offer.exposureType === 'hyperlocal' ? (
                                                <span style={{ fontSize: '0.8rem' }}>📍</span>
                                            ) : offer.exposureType === 'nearby' ? (
                                                <span style={{ fontSize: '0.8rem' }}>🚀</span>
                                            ) : (
                                                <span style={{ fontSize: '0.8rem' }}>🌐</span>
                                            )}
                                            <span style={{ fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', color: '#64748b' }}>
                                                {offer.exposureType || 'LOCAL'}
                                            </span>
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 600, textTransform: 'capitalize', marginTop: '0.2rem' }}>{offer.ctaType}</div>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '1rem' }}>
                                            <div title="Scans">
                                                <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>S:</span> {offer.scans ?? offer.performance?.scans ?? 0}
                                            </div>
                                            <div title="Claims">
                                                <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>C:</span> {offer.claims ?? offer.performance?.claims ?? 0}
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                                            {new Date(offer.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} - {new Date(offer.endDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                        </div>
                                    </td>
                                    <td style={{ textAlign: 'right' }}>
                                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                            <button className="db-btn db-btn-ghost" style={{ padding: '0.4rem' }} onClick={() => openEdit(offer)} title="Edit offer">
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                                            </button>
                                            <button className="db-btn db-btn-ghost" style={{ padding: '0.4rem' }} onClick={() => openStats(offer)}>
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredOffers.length === 0 && (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                                        No offers found in this category.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="mobile-only">
                {loading ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>Loading offers...</div>
                ) : filteredOffers.map((offer) => (
                    <div key={offer.id} className="db-offer-card-mobile animate-fade-in">
                        <div className="db-offer-card-mobile-header">
                            <div style={{ position: 'relative' }}>
                                {offer.mediaType === 'video' ? (
                                    <div style={{ width: '60px', height: '60px', borderRadius: '0.75rem', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff" stroke="currentColor" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3" /></svg>
                                    </div>
                                ) : (
                                    <img
                                        src={offer.imageUrl}
                                        alt={offer.headline}
                                        style={{ width: '60px', height: '60px', borderRadius: '0.75rem', objectFit: 'cover' }}
                                    />
                                )}
                            </div>
                            <div className="db-offer-card-mobile-info">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.25rem' }}>
                                    <div style={{ fontWeight: 800, fontSize: '1rem', lineHeight: '1.2' }}>{offer.headline}</div>
                                    <span className={`db-badge db-badge-${offer.status}`} style={{ fontSize: '0.65rem' }}>
                                        {offer.status}
                                    </span>
                                </div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                    {new Date(offer.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} - {new Date(offer.endDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                </div>
                            </div>
                        </div>

                        <div className="db-offer-card-mobile-stats">
                            <div>
                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Type</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700, textTransform: 'capitalize' }}>{offer.ctaType}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Scans</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>{offer.scans ?? offer.performance?.scans ?? 0}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>Claims</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>{offer.claims ?? offer.performance?.claims ?? 0}</div>
                            </div>
                        </div>

                        <div className="db-offer-card-mobile-actions">
                            <button className="db-btn db-btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={() => openEdit(offer)}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
                                Edit
                            </button>
                            <button className="db-btn db-btn-ghost" style={{ flex: 1, justifyContent: 'center' }} onClick={() => openStats(offer)}>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
                                Engagement
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {filteredOffers.some(o => o.status === 'rejected') && (
                <div style={{ marginTop: '2rem', padding: '1.25rem', background: 'rgba(244, 63, 94, 0.05)', borderRadius: '1rem', border: '1px solid rgba(244, 63, 94, 0.15)' }}>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                        <span style={{ color: '#e11d48', fontSize: '1.2rem' }}>⚠️</span>
                        <div>
                            <h4 style={{ margin: '0 0 0.25rem 0', fontWeight: 800, color: '#e11d48' }}>Attention Required</h4>
                            <p style={{ margin: 0, fontSize: '0.85rem', color: '#e11d48', opacity: 0.8, lineHeight: '1.5' }}>
                                One or more of your offers were rejected by the Admin. Please check the rejection reasons and resubmit your changes.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {showModal && (
                <div className="db-modal-overlay" onClick={closeModal}>
                    <div className="db-modal" onClick={e => e.stopPropagation()}>
                        <div className="db-modal-header">
                            <h2 className="db-card-title">{editingOfferId ? 'Edit Offer' : 'Create New Campaign'}</h2>
                            <button className="db-btn-close" onClick={closeModal}>&times;</button>
                        </div>

                        <div className="db-modal-content">
                            <div className="db-grid-stack" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: '2rem' }}>
                                <form id="offerForm" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                    <div className="db-form-group">
                                        <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            Offer Headline
                                            <span className="db-info-tooltip" title="A clear, catchy title for your offer. e.g. '50% off Pizzas'">ⓘ</span>
                                        </label>
                                        <input
                                            type="text"
                                            className="db-input"
                                            placeholder="e.g. 50% Off Your First Visit"
                                            value={newOffer.headline}
                                            onChange={(e) => setNewOffer({ ...newOffer, headline: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="db-form-group">
                                        <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            Offer Description
                                            <span className="db-info-tooltip" title="Briefly describe what the customer gets and any terms.">ⓘ</span>
                                        </label>
                                        <textarea
                                            className="db-input"
                                            style={{ height: '60px', resize: 'none' }}
                                            placeholder="Details about the offer..."
                                            value={newOffer.description}
                                            onChange={(e) => setNewOffer({ ...newOffer, description: e.target.value })}
                                            required
                                        ></textarea>
                                    </div>

                                    <div className="db-form-group">
                                        <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            Business Location (Address or Postcode)
                                            <span className="db-info-tooltip" title="This will be used for the 'Getting Here' button to provide Google Maps navigation.">ⓘ</span>
                                        </label>
                                        <input
                                            type="text"
                                            className="db-input"
                                            placeholder="e.g. 123 High St, London or SW1A 1AA"
                                            value={newOffer.googleMapsLocation}
                                            onChange={(e) => setNewOffer({ ...newOffer, googleMapsLocation: e.target.value })}
                                            required
                                        />
                                    </div>


                                    <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '1rem', border: '1px solid #e2e8f0' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                            <label className="db-label" style={{ margin: 0, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                Offer Visual
                                                <span className="db-info-tooltip" title="Upload a photo or video of your offer. Motion videos get 40% more scans!">ⓘ</span>
                                            </label>
                                            <div style={{ display: 'flex', gap: '0.25rem', padding: '0.2rem', background: '#e2e8f0', borderRadius: '0.5rem' }}>
                                                <button type="button" onClick={() => setUploadMode('url')} style={{ padding: '0.25rem 0.5rem', border: 'none', background: uploadMode === 'url' ? '#fff' : 'transparent', borderRadius: '0.4rem', fontSize: '0.65rem', fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s' }}>🔗 Link</button>
                                                <button type="button" onClick={() => setUploadMode('file')} style={{ padding: '0.25rem 0.5rem', border: 'none', background: uploadMode === 'file' ? '#fff' : 'transparent', borderRadius: '0.4rem', fontSize: '0.65rem', fontWeight: 800, cursor: 'pointer', transition: 'all 0.2s' }}>📁 Upload</button>
                                            </div>
                                        </div>
                                        
                                        {/* ... rest of the visual logic kept below label ... */}
                                        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem' }}>
                                            <button
                                                type="button"
                                                onClick={() => setNewOffer({ ...newOffer, mediaType: 'image' })}
                                                className={`db-btn ${newOffer.mediaType === 'image' ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                                style={{ flex: 1, padding: '0.5rem' }}
                                            >
                                                📷 Static Image
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setNewOffer({ ...newOffer, mediaType: 'video' })}
                                                className={`db-btn ${newOffer.mediaType === 'video' ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                                style={{ flex: 1, padding: '0.5rem' }}
                                            >
                                                🎥 Motion Video
                                            </button>
                                        </div>

                                        {uploadMode === 'url' ? (
                                            <div className="db-form-group" style={{ margin: 0 }}>
                                                <input
                                                    type="url"
                                                    className="db-input"
                                                    placeholder={newOffer.mediaType === 'image' ? "Enter Image URL (e.g. Unsplash link)" : "Enter Video URL (MP4/YouTube)"}
                                                    value={newOffer.mediaType === 'image' ? newOffer.imageUrl : newOffer.videoUrl}
                                                    onChange={(e) => setNewOffer((prev: any) => newOffer.mediaType === 'image' ? { ...prev, imageUrl: e.target.value } : { ...prev, videoUrl: e.target.value })}
                                                    required
                                                />
                                            </div>
                                        ) : (
                                            <div className="db-form-group" style={{ margin: 0 }}>
                                                <label className="db-input" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', cursor: 'pointer', background: '#fff', border: '2px dashed #cbd5e1' }}>
                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>
                                                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{newOffer.mediaType === 'image' ? 'Upload Image' : 'Upload Video'}</span>
                                                    <input
                                                        type="file"
                                                        accept={newOffer.mediaType === 'image' ? "image/*" : "video/*"}
                                                        style={{ display: 'none' }}
                                                        onChange={handleFileUpload}
                                                    />
                                                </label>
                                            </div>
                                        )}
                                    </div>

                                    <div className="db-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                CTA Action
                                                <span className="db-info-tooltip" title="What should happen when they click the big button?">ⓘ</span>
                                            </label>
                                            <select
                                                className="db-input"
                                                value={newOffer.ctaType}
                                                onChange={(e) => setNewOffer({ ...newOffer, ctaType: e.target.value as any })}
                                            >
                                                <option value="claim">Claim Coupon (Lead)</option>
                                                <option value="redeem">Redeem Instantly (Code)</option>
                                                <option value="redirect">External Website</option>
                                            </select>
                                        </div>
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                Button Label
                                                <span className="db-info-tooltip" title="The text displayed on the main call-to-action button.">ⓘ</span>
                                            </label>
                                            <input
                                                type="text"
                                                className="db-input"
                                                value={newOffer.ctaLabel}
                                                onChange={(e) => setNewOffer({ ...newOffer, ctaLabel: e.target.value })}
                                            />
                                        </div>
                                    </div>

                                    {newOffer.ctaType === 'redirect' && (
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                Target Website URL
                                                <span className="db-info-tooltip" title="Where should the customer be sent?">ⓘ</span>
                                            </label>
                                            <input
                                                type="url"
                                                className="db-input"
                                                placeholder="https://yourwebsite.com/offer"
                                                value={newOffer.redirectUrl}
                                                onChange={(e) => setNewOffer({ ...newOffer, redirectUrl: e.target.value })}
                                                required
                                            />
                                        </div>
                                    )}

                                    {newOffer.ctaType === 'redeem' && (
                                        <>
                                            <div className="db-form-group">
                                                <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                    Redemption Code
                                                    <span className="db-info-tooltip" title="A secret code they can show you in person or use online.">ⓘ</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    className="db-input"
                                                    placeholder="e.g. SUMMER25"
                                                    value={newOffer.redemptionCode}
                                                    onChange={(e) => setNewOffer({ ...newOffer, redemptionCode: e.target.value.toUpperCase() })}
                                                    required
                                                />
                                            </div>
                                            <div className="db-form-group">
                                                <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                    Where to Use Instruction
                                                    <span className="db-info-tooltip" title="Tell customers how to redeem this code.">ⓘ</span>
                                                </label>
                                                <textarea
                                                    className="db-input"
                                                    style={{ height: '60px', resize: 'none' }}
                                                    placeholder="e.g. Present this code at the checkout counter or enter it on our website."
                                                    value={newOffer.redemptionInstructions}
                                                    onChange={(e) => setNewOffer({ ...newOffer, redemptionInstructions: e.target.value })}
                                                    required
                                                ></textarea>
                                            </div>
                                        </>
                                    )}

                                    {newOffer.ctaType === 'claim' && (
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                Lead Destination (Email/Phone)
                                                <span className="db-info-tooltip" title="Enter the email address or phone number where we should send customer leads.">ⓘ</span>
                                            </label>
                                            <input
                                                type="text"
                                                className="db-input"
                                                placeholder="Where should leads be sent?"
                                                value={newOffer.redemptionInstructions}
                                                onChange={(e) => setNewOffer({ ...newOffer, redemptionInstructions: e.target.value })}
                                                required
                                            />
                                        </div>
                                    )}

                                    <div className="db-form-group">
                                        <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                            Campaign Season
                                            <span className="db-info-tooltip" title="Select the season this offer belongs to for better rotator placement.">ⓘ</span>
                                        </label>
                                        <select
                                            className="db-input"
                                            value={newOffer.season}
                                            onChange={(e) => setNewOffer({ ...newOffer, season: e.target.value as any })}
                                        >
                                            <option value="all">All Seasons (Default)</option>
                                            <option value="spring">Spring Collection</option>
                                            <option value="summer">Summer Specials</option>
                                            <option value="autumn">Autumn Deals</option>
                                            <option value="winter">Winter / Festive</option>
                                        </select>
                                    </div>

                                    <div className="db-grid-stack" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                Start Date & Time
                                                <span className="db-info-tooltip" title="When should the offer start appearing?">ⓘ</span>
                                            </label>
                                            <input
                                                type="datetime-local"
                                                className="db-input"
                                                value={newOffer.startDate}
                                                onChange={(e) => setNewOffer({ ...newOffer, startDate: e.target.value })}
                                            />
                                        </div>
                                        <div className="db-form-group">
                                            <label className="db-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                End Date & Time
                                                <span className="db-info-tooltip" title="When should the offer automatically expire?">ⓘ</span>
                                            </label>
                                            <input
                                                type="datetime-local"
                                                className="db-input"
                                                value={newOffer.endDate}
                                                onChange={(e) => setNewOffer({ ...newOffer, endDate: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                </form>

                                <div className="desktop-only" style={{ background: '#f8fafc', padding: '1.5rem', borderRadius: '1rem', border: '1px solid #e2e8f0', minWidth: 0 }}>
                                    <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', textAlign: 'center' }}>
                                        Live Preview
                                    </h4>
                                    <div style={{ transform: 'scale(0.85)', transformOrigin: 'top center' }}>
                                        <OfferCard offer={newOffer as any} />
                                    </div>
                                    <p style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.75rem', color: '#94a3b8' }}>
                                        This is how it looks to customers.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="db-modal-footer" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                            <button type="button" className="db-btn db-btn-ghost" onClick={() => { void submitOffer('draft') }} style={{ flex: 1, justifyContent: 'center' }}>Save Draft</button>
                            <button type="submit" form="offerForm" className="db-btn db-btn-primary" style={{ flex: 1, justifyContent: 'center' }}>
                                {editingOfferId ? 'Save & Submit for Approval' : 'Submit for Approval'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Engagement Stats Modal */}
            {selectedOfferForStats && (
                <div className="db-modal-overlay" onClick={() => setSelectedOfferForStats(null)}>
                    <div className="db-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                        <div className="db-modal-header" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: '1.25rem' }}>
                            <div>
                                <h3 className="db-card-title" style={{ margin: 0 }}>Engagement Gold Dust</h3>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.25rem' }}>Real-time activity for: <b>{selectedOfferForStats.headline}</b></p>
                            </div>
                            <button onClick={() => setSelectedOfferForStats(null)} className="db-btn-close">&times;</button>
                        </div>

                        <div className="db-modal-content" style={{ padding: '0 0 1.5rem 0' }}>
                            {/* Intent Summary */}
                            {statsLoading ? (
                                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>Loading engagement data...</div>
                            ) : (
                                <>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', padding: '1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                                        <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '1rem' }}>
                                            <div style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>Interest Score</div>
                                            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981' }}>{engagementStats?.interestScoreLabel || 'N/A'}</div>
                                        </div>
                                        <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '1rem', paddingLeft: '0.5rem' }}>
                                            <div style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>Avg. View Time</div>
                                            <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{engagementStats?.avgViewTime || 'N/A'}</div>
                                        </div>
                                        <div style={{ paddingLeft: '0.5rem' }}>
                                            <div style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>Repeat Scanners</div>
                                            <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>{engagementStats?.repeatScannerRate || 'N/A'}</div>
                                        </div>
                                    </div>

                                    {/* Activity Feed */}
                                    <div style={{ padding: '1.5rem 1.5rem 0 1.5rem' }}>
                                        <h4 style={{ fontSize: '0.85rem', fontWeight: 800, color: '#0f172a', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            Live Interaction Feed
                                            <span style={{ padding: '2px 8px', background: '#ecfdf5', color: '#10b981', fontSize: '0.65rem', borderRadius: '10px' }}>Real-time</span>
                                        </h4>

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                            {mockActivities.length === 0 ? (
                                                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '1rem' }}>No recent activity.</div>
                                            ) : mockActivities.map((act) => (
                                                <div key={act.id} style={{
                                                    display: 'flex',
                                                    justifyContent: 'space-between',
                                                    alignItems: 'center',
                                                    padding: '1rem',
                                                    background: act.interestScore === 'verified' ? 'rgba(37, 99, 235, 0.04)' : '#fff',
                                                    borderRadius: '1rem',
                                                    border: act.interestScore === 'verified' ? '1px solid rgba(37, 99, 235, 0.1)' : '1px solid #f1f5f9',
                                                    transition: 'all 0.2s hover',
                                                    cursor: 'default'
                                                }}>
                                                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                                        <div style={{
                                                            width: '40px',
                                                            height: '40px',
                                                            borderRadius: '50%',
                                                            background: act.interestScore === 'verified' ? '#2563eb' : '#f1f5f9',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontSize: '1rem'
                                                        }}>
                                                            {act.interestScore === 'verified' ? '👤' : '👻'}
                                                        </div>
                                                        <div>
                                                            <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{act.visitorId}</div>
                                                            <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', gap: '0.5rem' }}>
                                                                <span>{act.device}</span>
                                                                <span>•</span>
                                                                <span>{new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div style={{ textAlign: 'right' }}>
                                                        <div style={{
                                                            fontSize: '0.7rem',
                                                            fontWeight: 800,
                                                            color: act.interestScore === 'verified' ? '#2563eb' : act.interestScore === 'high' ? '#f59e0b' : '#94a3b8',
                                                            textTransform: 'uppercase',
                                                            marginBottom: '0.25rem'
                                                        }}>
                                                            {act.type === 'view' ? 'Page Viewed' :
                                                                act.type === 'click' ? 'Clicked CTA' :
                                                                    act.type === 'directions' ? 'Got Directions' :
                                                                        act.type === 'claim' ? 'Claimed Lead' : 'Saved Offer'}
                                                        </div>
                                                        <div style={{
                                                            fontSize: '0.65rem',
                                                            padding: '2px 8px',
                                                            borderRadius: '4px',
                                                            background: act.interestScore === 'verified' ? '#dbeafe' : act.interestScore === 'high' ? '#fef3c7' : '#f1f5f9',
                                                            color: act.interestScore === 'verified' ? '#1e40af' : act.interestScore === 'high' ? '#92400e' : '#64748b',
                                                            fontWeight: 700
                                                        }}>
                                                            {act.interestScore?.toUpperCase() || 'LOW'} {act.interestScore === 'verified' ? '👑' : act.interestScore === 'high' ? '🔥' : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="db-modal-footer">
                            <p style={{ fontSize: '0.75rem', color: '#94a3b8', margin: 0, fontStyle: 'italic' }}>
                                * Visitor IDs are anonymized using secure device fingerprinting to protect consumer privacy while providing business value.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}

