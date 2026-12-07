import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import type { BusinessProduct, BusinessService, PromotionalItem } from '../../types'

type Tab = 'promotions' | 'live' | 'products' | 'services'
type Decision = 'approved' | 'rejected' | 'changes_required'

export default function ApprovalsPage() {
    const [tab, setTab] = useState<Tab>('promotions')
    const [promotions, setPromotions] = useState<PromotionalItem[]>([])
    const [products, setProducts] = useState<BusinessProduct[]>([])
    const [services, setServices] = useState<BusinessService[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [target, setTarget] = useState<{
        kind: 'promotion' | 'product' | 'service'
        id: string
        title: string
    } | null>(null)
    const [decision, setDecision] = useState<Decision>('approved')
    const [notes, setNotes] = useState('')
    const [saving, setSaving] = useState(false)
    const [pauseTarget, setPauseTarget] = useState<PromotionalItem | null>(null)
    const [pauseReason, setPauseReason] = useState('')

    const load = async () => {
        try {
            setLoading(true)
            const [promo, prod, serv] = await Promise.all([
                adminApi.promotions.list(),
                adminApi.products.list(),
                adminApi.services.list(),
            ])
            setPromotions(promo)
            setProducts(prod)
            setServices(serv)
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

    const pendingPromotions = promotions.filter((item) =>
        ['submitted', 'under_review'].includes(item.status),
    )
    const pendingProducts = products.filter((item) => item.status === 'draft')
    const pendingServices = services.filter((item) => item.status === 'draft')
    const livePromotions = promotions.filter((item) =>
        ['approved', 'scheduled', 'active', 'paused'].includes(item.status),
    )

    const openDecision = (
        kind: 'promotion' | 'product' | 'service',
        id: string,
        title: string,
        preset: Decision = 'approved',
    ) => {
        setTarget({ kind, id, title })
        setDecision(preset)
        setNotes('')
    }

    const apply = async () => {
        if (!target) return
        if (decision !== 'approved' && !notes.trim()) {
            setError('A reason is required when rejecting or requesting changes')
            return
        }
        setSaving(true)
        try {
            if (target.kind === 'promotion') {
                await adminApi.promotions.decide(target.id, decision, notes || undefined)
            } else if (target.kind === 'product') {
                await adminApi.products.setStatus(
                    target.id,
                    decision === 'approved' ? 'approved' : 'rejected',
                )
            } else {
                await adminApi.services.setStatus(
                    target.id,
                    decision === 'approved' ? 'approved' : 'rejected',
                )
            }
            setTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const counts: Record<Tab, number> = {
        promotions: pendingPromotions.length,
        live: livePromotions.length,
        products: pendingProducts.length,
        services: pendingServices.length,
    }

    const pause = async (item: PromotionalItem) => {
        setPauseTarget(item)
        setPauseReason('')
    }

    const confirmPause = async () => {
        if (!pauseTarget) return
        try {
            await adminApi.promotions.pause(pauseTarget.id, pauseReason || undefined)
            setPauseTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const resume = async (item: PromotionalItem) => {
        try {
            await adminApi.promotions.resume(item.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const archive = async (item: PromotionalItem) => {
        if (!window.confirm(`Archive "${item.title}"? It will stop appearing in rotators.`)) return
        try {
            await adminApi.promotions.archive(item.id, 'Archived by admin')
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="Approvals">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title">Review queue</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
                    Approve, reject or request changes. Every decision writes an audit record and notifies the business.
                </p>
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
                    {(['promotions', 'live', 'products', 'services'] as Tab[]).map((t) => (
                        <button
                            key={t}
                            className={`db-btn ${tab === t ? 'db-btn-primary' : 'db-btn-ghost'}`}
                            style={{ textTransform: 'capitalize' }}
                            onClick={() => setTab(t)}
                        >
                            {t} ({counts[t]})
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
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading review queue…</div>
            ) : tab === 'promotions' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {pendingPromotions.length === 0 && <Empty label="No promotions are waiting for review." />}
                    {pendingPromotions.map((item) => (
                        <div key={item.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 380px' }}>
                                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{item.itemType}</span>
                                        <StatusBadge status={item.status} />
                                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>{item.business?.name}</span>
                                    </div>
                                    <h3 style={{ margin: '0.6rem 0 0.35rem', fontSize: '1.05rem', fontWeight: 800 }}>{item.title}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.55 }}>{item.shortDescription}</p>
                                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.75rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                        <span>Starts {new Date(item.startDate).toLocaleDateString()}</span>
                                        {item.endDate && <span>Ends {new Date(item.endDate).toLocaleDateString()}</span>}
                                        {item.coupon?.code && <span>Code {item.coupon.code}</span>}
                                        {item.offerDetail?.price != null && <span>£{item.offerDetail.price.toFixed(2)}</span>}
                                        {item.destinationUrl && <span>{item.destinationUrl}</span>}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => openDecision('promotion', item.id, item.title, 'approved')}>Approve</button>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => openDecision('promotion', item.id, item.title, 'changes_required')}>Request changes</button>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => openDecision('promotion', item.id, item.title, 'rejected')}>Reject</button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : tab === 'live' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {livePromotions.length === 0 && <Empty label="No live promotions yet." />}
                    {livePromotions.map((item) => (
                        <div key={item.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 380px' }}>
                                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{item.itemType}</span>
                                        <StatusBadge status={item.status} />
                                        {item.version > 0 && <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>v{item.version}</span>}
                                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>{item.business?.name}</span>
                                        {item.participationInterest && <span style={{ fontSize: '0.72rem', color: '#166534', fontWeight: 700 }}>Nominated</span>}
                                    </div>
                                    <h3 style={{ margin: '0.6rem 0 0.35rem', fontSize: '1.05rem', fontWeight: 800 }}>{item.title}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.55 }}>{item.shortDescription}</p>
                                    {item.pauseReason && (
                                        <p style={{ margin: '0.6rem 0 0', padding: '0.5rem 0.7rem', background: '#fefce8', border: '1px solid #fde68a', borderRadius: '0.5rem', color: '#854d0e', fontSize: '0.8rem' }}>
                                            Paused: {item.pauseReason}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    {item.status === 'paused' ? (
                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => void resume(item)}>Resume</button>
                                    ) : (
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => void pause(item)}>Pause</button>
                                    )}
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => void archive(item)}>Archive</button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {(tab === 'products' ? pendingProducts : pendingServices).length === 0 && (
                        <Empty label={`No ${tab} are waiting for review.`} />
                    )}
                    {(tab === 'products' ? pendingProducts : pendingServices).map((item) => (
                        <div key={item.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 380px' }}>
                                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                                        <StatusBadge status={item.status} />
                                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>{(item as BusinessProduct & { business?: { name: string } }).business?.name}</span>
                                    </div>
                                    <h3 style={{ margin: '0.6rem 0 0.35rem', fontSize: '1.05rem', fontWeight: 800 }}>{item.name}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.55 }}>{item.description}</p>
                                    <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                        {item.category || 'Uncategorised'}{item.price != null ? ` · £${item.price.toFixed(2)}` : ''}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => openDecision(tab === 'products' ? 'product' : 'service', item.id, item.name, 'approved')}>Approve</button>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => openDecision(tab === 'products' ? 'product' : 'service', item.id, item.name, 'rejected')}>Reject</button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {target && (
                <div className="db-modal-overlay" onClick={() => setTarget(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>Review “{target.title}”</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {(['approved', 'changes_required', 'rejected'] as Decision[]).map((d) => (
                                    <button
                                        key={d}
                                        className={`db-btn ${decision === d ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                        style={{ fontSize: '0.8rem', textTransform: 'capitalize' }}
                                        onClick={() => setDecision(d)}
                                    >
                                        {d.replace('_', ' ')}
                                    </button>
                                ))}
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">{decision === 'approved' ? 'Notes (optional)' : 'Reason *'}</span>
                                <textarea className="db-input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={decision === 'approved' ? 'Anything to pass back?' : 'Explain what needs to change.'} />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void apply()}>{saving ? 'Saving…' : 'Confirm'}</button>
                        </div>
                    </div>
                </div>
            )}

            {pauseTarget && (
                <div className="db-modal-overlay" onClick={() => setPauseTarget(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>Pause “{pauseTarget.title}”</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setPauseTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content">
                            <label className="db-form-group">
                                <span className="db-label">Reason (optional)</span>
                                <textarea className="db-input" rows={3} value={pauseReason} onChange={(e) => setPauseReason(e.target.value)} placeholder="Why is this promotion being paused?" />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setPauseTarget(null)}>Cancel</button>
                            <button className="db-btn db-btn-primary" onClick={() => void confirmPause()}>Pause promotion</button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}

function Empty({ label }: { label: string }) {
    return (
        <div className="db-card" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>
            {label}
        </div>
    )
}
