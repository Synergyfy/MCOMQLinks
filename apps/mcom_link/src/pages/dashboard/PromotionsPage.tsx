import { useEffect, useMemo, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'
import type { ContentStatus, ItemType, PromotionalItem } from '../../types'

interface FormState {
    itemType: ItemType
    title: string
    shortDescription: string
    imageUrl: string
    destinationType: string
    destinationUrl: string
    ctaLabel: string
    ctaType: string
    startDate: string
    endDate: string
    price: string
    terms: string
    redemptionInstructions: string
    couponCode: string
    maxRedemptions: string
}

const today = new Date().toISOString().slice(0, 10)

const emptyForm: FormState = {
    itemType: 'OFFER',
    title: '',
    shortDescription: '',
    imageUrl: '',
    destinationType: 'EXTERNAL',
    destinationUrl: '',
    ctaLabel: 'Claim offer',
    ctaType: 'claim',
    startDate: today,
    endDate: '',
    price: '',
    terms: '',
    redemptionInstructions: '',
    couponCode: '',
    maxRedemptions: '',
}

const FILTERS: Array<{ label: string; value: string }> = [
    { label: 'All', value: '' },
    { label: 'Drafts', value: 'draft' },
    { label: 'Submitted', value: 'submitted' },
    { label: 'Changes', value: 'changes_required' },
    { label: 'Approved', value: 'approved' },
    { label: 'Rejected', value: 'rejected' },
]

export default function PromotionsPage() {
    const [items, setItems] = useState<PromotionalItem[]>([])
    const [filter, setFilter] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [editing, setEditing] = useState<PromotionalItem | null>(null)
    const [form, setForm] = useState<FormState>(emptyForm)
    const [saving, setSaving] = useState(false)
    const [previewItem, setPreviewItem] = useState<PromotionalItem | null>(null)
    const [historyItem, setHistoryItem] = useState<PromotionalItem | null>(null)
    const [historyData, setHistoryData] = useState<{
        currentVersion: number
        versions: import('../../types').PromotionVersion[]
    } | null>(null)
    const [historyLoading, setHistoryLoading] = useState(false)

    const load = async () => {
        try {
            setLoading(true)
            setItems(await coreApi.promotions.list())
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

    const visible = useMemo(
        () => (filter ? items.filter((item) => item.status === filter) : items),
        [items, filter],
    )

    const counts = useMemo(() => {
        return items.reduce<Record<string, number>>((acc, item) => {
            acc[item.status] = (acc[item.status] || 0) + 1
            return acc
        }, {})
    }, [items])

    const openCreate = () => {
        setEditing(null)
        setForm(emptyForm)
        setModalOpen(true)
    }

    const openEdit = (item: PromotionalItem) => {
        setEditing(item)
        setForm({
            itemType: item.itemType,
            title: item.title,
            shortDescription: item.shortDescription || '',
            imageUrl: item.imageUrl || '',
            destinationType: item.destinationType || 'EXTERNAL',
            destinationUrl: item.destinationUrl || '',
            ctaLabel: item.ctaLabel || 'Claim offer',
            ctaType: item.ctaType || 'claim',
            startDate: item.startDate?.slice(0, 10) || today,
            endDate: item.endDate?.slice(0, 10) || '',
            price:
                item.offerDetail?.price != null
                    ? String(item.offerDetail.price)
                    : '',
            terms: item.offerDetail?.terms || item.coupon?.terms || '',
            redemptionInstructions:
                item.offerDetail?.redemptionInstructions || '',
            couponCode: item.coupon?.code || '',
            maxRedemptions:
                item.coupon?.maxRedemptions != null
                    ? String(item.coupon.maxRedemptions)
                    : '',
        })
        setModalOpen(true)
    }

    const buildPayload = () => {
        const payload: Record<string, unknown> = {
            itemType: form.itemType,
            title: form.title.trim(),
            shortDescription: form.shortDescription,
            imageUrl: form.imageUrl || undefined,
            destinationType: form.destinationType,
            destinationUrl: form.destinationUrl || undefined,
            ctaLabel: form.ctaLabel,
            ctaType: form.ctaType,
            startDate: form.startDate || undefined,
            endDate: form.endDate || undefined,
        }
        if (form.itemType === 'OFFER' || form.itemType === 'COUPON') {
            payload.offer = {
                price: form.price ? Number(form.price) : undefined,
                terms: form.terms || undefined,
                redemptionInstructions:
                    form.redemptionInstructions || undefined,
            }
        }
        if (form.itemType === 'COUPON') {
            payload.coupon = {
                code: form.couponCode.trim(),
                maxRedemptions: form.maxRedemptions
                    ? Number(form.maxRedemptions)
                    : undefined,
                terms: form.terms || undefined,
            }
        }
        return payload
    }

    const save = async () => {
        if (!form.title.trim()) {
            setError('A title is required')
            return
        }
        if (form.itemType === 'COUPON' && !form.couponCode.trim()) {
            setError('A coupon code is required')
            return
        }
        setSaving(true)
        try {
            const payload = buildPayload()
            if (editing) {
                await coreApi.promotions.update(editing.id, payload)
            } else {
                await coreApi.promotions.create(payload)
            }
            setModalOpen(false)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const submit = async (item: PromotionalItem) => {
        try {
            await coreApi.promotions.submit(item.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const remove = async (item: PromotionalItem) => {
        if (!window.confirm(`Delete "${item.title}"?`)) return
        try {
            await coreApi.promotions.remove(item.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const editable = (status: ContentStatus) =>
        [
            'draft',
            'changes_required',
            'rejected',
            'approved',
            'scheduled',
            'active',
            'paused',
        ].includes(status)

    const canSubmit = (status: ContentStatus) =>
        ['draft', 'changes_required', 'rejected'].includes(status)

    const openHistory = async (item: PromotionalItem) => {
        setHistoryItem(item)
        setHistoryData(null)
        setHistoryLoading(true)
        try {
            setHistoryData(await coreApi.promotions.history(item.id))
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setHistoryLoading(false)
        }
    }

    return (
        <DashboardLayout title="Offers & Coupons">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <h2 className="db-card-title">Promotions</h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem', lineHeight: 1.5, maxWidth: '680px' }}>
                            Create offers, coupons and announcement-style promotions. Submit them for 247GBS review.
                            Approved offers are published to the rotator and carry the full approval history.
                        </p>
                    </div>
                    <button className="db-btn db-btn-primary" onClick={openCreate}>+ New promotion</button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1.5rem' }}>
                    {FILTERS.map((f) => (
                        <button
                            key={f.value}
                            className={`db-btn ${filter === f.value ? 'db-btn-primary' : 'db-btn-ghost'}`}
                            style={{ fontSize: '0.8rem' }}
                            onClick={() => setFilter(f.value)}
                        >
                            {f.label}
                            {f.value && counts[f.value] ? ` (${counts[f.value]})` : ''}
                        </button>
                    ))}
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading promotions…</div>
            ) : visible.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🏷️</div>
                    <h3 style={{ margin: '0 0 0.5rem' }}>Nothing here yet</h3>
                    <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
                        Build an offer or coupon, then submit it for approval.
                    </p>
                    <button className="db-btn db-btn-primary" onClick={openCreate}>Create promotion</button>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {visible.map((item) => (
                        <div key={item.id} className="db-card">
                            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{item.itemType}</span>
                                        <StatusBadge status={item.status} />
                                        {item.version > 0 && <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b' }}>v{item.version}</span>}
                                        {item.participationInterest && <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#166534' }}>Nominated for rotation</span>}
                                    </div>
                                    <h3 style={{ margin: '0.6rem 0 0.35rem', fontSize: '1.05rem', fontWeight: 800 }}>{item.title}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.55 }}>
                                        {item.shortDescription || 'No description'}
                                    </p>
                                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.75rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                        <span>Starts {new Date(item.startDate).toLocaleDateString()}</span>
                                        {item.endDate && <span>Ends {new Date(item.endDate).toLocaleDateString()}</span>}
                                        {item.coupon?.code && <span>Code: {item.coupon.code}</span>}
                                        {item.offerDetail?.price != null && <span>£{item.offerDetail.price.toFixed(2)}</span>}
                                    </div>
                                    {item.status === 'rejected' && item.rejectionReason && (
                                        <p style={{ margin: '0.75rem 0 0', padding: '0.6rem 0.8rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '0.5rem', color: '#991b1b', fontSize: '0.8rem' }}>
                                            <strong>Rejected:</strong> {item.rejectionReason}
                                        </p>
                                    )}
                                    {item.status === 'changes_required' && item.changesRequested && (
                                        <p style={{ margin: '0.75rem 0 0', padding: '0.6rem 0.8rem', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '0.5rem', color: '#9a3412', fontSize: '0.8rem' }}>
                                            <strong>Changes requested:</strong> {item.changesRequested}
                                        </p>
                                    )}
                                    {item.status === 'paused' && (
                                        <p style={{ margin: '0.75rem 0 0', padding: '0.6rem 0.8rem', background: '#fefce8', border: '1px solid #fde68a', borderRadius: '0.5rem', color: '#854d0e', fontSize: '0.8rem' }}>
                                            <strong>Paused by 247GBS:</strong> {item.pauseReason || 'No reason supplied'}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => setPreviewItem(item)}>Preview</button>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => void openHistory(item)}>History</button>
                                    {editable(item.status) && (
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => openEdit(item)}>Edit</button>
                                    )}
                                    {canSubmit(item.status) && (
                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => void submit(item)}>Submit for review</button>
                                    )}
                                    {['draft', 'rejected'].includes(item.status) && item.version === 0 && (
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => void remove(item)}>Delete</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {modalOpen && (
                <div className="db-modal-overlay" onClick={() => setModalOpen(false)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>
                                {editing ? 'Edit promotion' : 'New promotion'}
                            </h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Type *</span>
                                    <select className="db-input" value={form.itemType} onChange={(e) => setForm({ ...form, itemType: e.target.value as ItemType })} disabled={Boolean(editing)}>
                                        <option value="OFFER">Offer</option>
                                        <option value="COUPON">Coupon</option>
                                        <option value="PRODUCT">Product promotion</option>
                                        <option value="SERVICE">Service promotion</option>
                                        <option value="ANNOUNCEMENT">Announcement</option>
                                    </select>
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">CTA type</span>
                                    <select className="db-input" value={form.ctaType} onChange={(e) => setForm({ ...form, ctaType: e.target.value })}>
                                        <option value="claim">Claim</option>
                                        <option value="redeem">Redeem</option>
                                        <option value="redirect">Redirect</option>
                                    </select>
                                </label>
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">Title *</span>
                                <input className="db-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="20% off spring accessories" />
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Short description</span>
                                <textarea className="db-input" rows={3} value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} placeholder="What the customer gets and any key conditions." />
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Image URL</span>
                                <input className="db-input" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://…" />
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Start date</span>
                                    <input className="db-input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">End date</span>
                                    <input className="db-input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                                </label>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Destination type</span>
                                    <select className="db-input" value={form.destinationType} onChange={(e) => setForm({ ...form, destinationType: e.target.value })}>
                                        <option value="INTERNAL">Internal page</option>
                                        <option value="EXTERNAL">External URL</option>
                                        <option value="PHONE">Phone</option>
                                        <option value="EMAIL">Email</option>
                                        <option value="BOOKING">Booking</option>
                                    </select>
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">Destination</span>
                                    <input className="db-input" value={form.destinationUrl} onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })} placeholder="https://… or +44…" />
                                </label>
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">CTA label</span>
                                <input className="db-input" value={form.ctaLabel} onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })} />
                            </label>

                            {(form.itemType === 'OFFER' || form.itemType === 'COUPON') && (
                                <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '1rem', display: 'grid', gap: '1rem' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <label className="db-form-group">
                                            <span className="db-label">Offer price (£)</span>
                                            <input className="db-input" type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                                        </label>
                                        {form.itemType === 'COUPON' ? (
                                            <label className="db-form-group">
                                                <span className="db-label">Coupon code *</span>
                                                <input className="db-input" value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} placeholder="SPRING20" />
                                            </label>
                                        ) : (
                                            <label className="db-form-group">
                                                <span className="db-label">Redemption instructions</span>
                                                <input className="db-input" value={form.redemptionInstructions} onChange={(e) => setForm({ ...form, redemptionInstructions: e.target.value })} placeholder="Show this at the till" />
                                            </label>
                                        )}
                                    </div>
                                    {form.itemType === 'COUPON' && (
                                        <label className="db-form-group">
                                            <span className="db-label">Max redemptions</span>
                                            <input className="db-input" type="number" min="1" value={form.maxRedemptions} onChange={(e) => setForm({ ...form, maxRedemptions: e.target.value })} placeholder="Unlimited" />
                                        </label>
                                    )}
                                    <label className="db-form-group">
                                        <span className="db-label">Terms</span>
                                        <textarea className="db-input" rows={2} value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })} placeholder="One per customer. Minimum spend £50." />
                                    </label>
                                </div>
                            )}
                            {editing && ['approved','scheduled','active','paused'].includes(editing.status) && (
                                <p style={{ margin: 0, padding: '0.7rem 0.85rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '0.5rem', color: '#1d4ed8', fontSize: '0.8rem' }}>
                                    Saving starts a new approval version. The currently live version stays visible until 247GBS approves the changes.
                                </p>
                            )}
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void save()}>
                                {saving ? 'Saving…' : 'Save draft'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {previewItem && (
                <div className="db-modal-overlay" onClick={() => setPreviewItem(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px', padding: 0, overflow: 'hidden' }}>
                        {previewItem.imageUrl ? (
                            <img src={previewItem.imageUrl} alt={previewItem.title} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover' }} />
                        ) : (
                            <div style={{ width: '100%', aspectRatio: '16/9', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontWeight: 700 }}>No image</div>
                        )}
                        <div style={{ padding: '1.25rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{previewItem.itemType}</span>
                                <StatusBadge status={previewItem.status} />
                            </div>
                            <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.3rem', fontWeight: 900 }}>{previewItem.title}</h2>
                            <p style={{ margin: '0 0 1rem', color: '#475569', fontSize: '0.9rem', lineHeight: 1.55 }}>{previewItem.shortDescription || 'No description'}</p>
                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                                <span>Starts {new Date(previewItem.startDate).toLocaleDateString()}</span>
                                {previewItem.endDate && <span>Ends {new Date(previewItem.endDate).toLocaleDateString()}</span>}
                                {previewItem.offerDetail?.price != null && <span>£{previewItem.offerDetail.price.toFixed(2)}</span>}
                                {previewItem.coupon?.code && <span>Code {previewItem.coupon.code}</span>}
                            </div>
                            {previewItem.offerDetail?.terms && (
                                <p style={{ margin: '0.85rem 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>{previewItem.offerDetail.terms}</p>
                            )}
                            <button className="db-btn db-btn-primary" style={{ width: '100%', marginTop: '1.25rem', justifyContent: 'center' }} onClick={() => setPreviewItem(null)}>
                                {previewItem.ctaLabel || 'Find out more'}
                            </button>
                            <p style={{ margin: '0.6rem 0 0', textAlign: 'center', fontSize: '0.7rem', color: '#94a3b8' }}>Preview only — this is how customers will see it.</p>
                        </div>
                    </div>
                </div>
            )}

            {historyItem && (
                <div className="db-modal-overlay" onClick={() => setHistoryItem(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px', maxHeight: '80vh', overflowY: 'auto' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>Approval history · {historyItem.title}</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setHistoryItem(null)}>✕</button>
                        </div>
                        <div className="db-modal-content">
                            {historyLoading ? (
                                <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Loading history…</p>
                            ) : historyData?.versions?.length ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                    {historyData.versions.map((version) => (
                                        <div key={version.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '0.85rem' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                                <strong style={{ fontSize: '0.85rem' }}>Version {version.version}</strong>
                                                <StatusBadge status={version.status} label={version.status.replace('_', ' ')} />
                                            </div>
                                            <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: '#64748b' }}>
                                                Submitted {new Date(version.createdAt).toLocaleString()}
                                                {version.decidedAt ? ` · Decided ${new Date(version.decidedAt).toLocaleString()}` : ''}
                                            </div>
                                            {version.notes && <p style={{ margin: '0.45rem 0 0', fontSize: '0.8rem', color: '#9a3412' }}>{version.notes}</p>}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No approval history yet.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
