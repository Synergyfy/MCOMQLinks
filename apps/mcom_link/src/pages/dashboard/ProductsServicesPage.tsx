import { useEffect, useMemo, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import ImageSelector from '../../components/ImageSelector'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'
import type { BusinessProduct, BusinessService } from '../../types'

type Tab = 'products' | 'services'
type Item = BusinessProduct | BusinessService

interface FormState {
    name: string
    description: string
    category: string
    price: string
    imageUrl: string
    duration: string
    linkUrl: string
}

const emptyForm: FormState = {
    name: '',
    description: '',
    category: '',
    price: '',
    imageUrl: '',
    duration: '',
    linkUrl: '',
}

export default function ProductsServicesPage() {
    const [tab, setTab] = useState<Tab>('products')
    const [products, setProducts] = useState<BusinessProduct[]>([])
    const [services, setServices] = useState<BusinessService[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [editing, setEditing] = useState<Item | null>(null)
    const [form, setForm] = useState<FormState>(emptyForm)
    const [imageFile, setImageFile] = useState<File | null>(null)
    const [imageRemoved, setImageRemoved] = useState(false)
    const [saving, setSaving] = useState(false)

    const load = async () => {
        try {
            setLoading(true)
            const [productList, serviceList] = await Promise.all([
                coreApi.products.list(),
                coreApi.services.list(),
            ])
            setProducts(productList)
            setServices(serviceList)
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

    const items = useMemo<Item[]>(
        () => (tab === 'products' ? products : services),
        [tab, products, services],
    )

    const openCreate = () => {
        setEditing(null)
        setForm(emptyForm)
        setImageFile(null)
        setImageRemoved(false)
        setModalOpen(true)
    }

    const openEdit = (item: Item) => {
        setEditing(item)
        setForm({
            name: item.name,
            description: item.description || '',
            category: item.category || '',
            price: item.price != null ? String(item.price) : '',
            imageUrl: item.imageUrl || '',
            duration: (item as BusinessService).duration || '',
            linkUrl: item.linkUrl || '',
        })
        setImageFile(null)
        setImageRemoved(false)
        setModalOpen(true)
    }

    const save = async () => {
        if (!form.name.trim()) {
            setError('Name is required')
            return
        }
        setSaving(true)
        setError(null)
        try {
            let imageUrl: string | null | undefined = form.imageUrl || undefined
            if (imageFile) {
                const uploaded = await coreApi.uploads.image(imageFile)
                imageUrl = uploaded.url
            } else if (imageRemoved) {
                imageUrl = null
            }

            const linkUrl = form.linkUrl.trim()
            const payload: Partial<BusinessProduct> & Partial<BusinessService> = {
                name: form.name.trim(),
                description: form.description,
                category: form.category.trim() || undefined,
                price: form.price ? Number(form.price) : undefined,
                imageUrl,
                linkUrl: linkUrl || (editing ? null : undefined),
            }
            if (tab === 'services') {
                payload.duration = form.duration || undefined
                if (editing) {
                    await coreApi.services.update(editing.id, payload)
                } else {
                    await coreApi.services.create(payload)
                }
            } else if (editing) {
                await coreApi.products.update(editing.id, payload)
            } else {
                await coreApi.products.create(payload)
            }
            setModalOpen(false)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const remove = async (item: Item) => {
        if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) {
            return
        }
        try {
            if (tab === 'services') {
                await coreApi.services.remove(item.id)
            } else {
                await coreApi.products.remove(item.id)
            }
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <DashboardLayout title="Products & Services">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <h2 className="db-card-title">Your catalog</h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem', lineHeight: 1.5 }}>
                            Products and services are the reusable building blocks for your promotions.
                            Approved items can be proposed for High Street or group participation.
                        </p>
                    </div>
                    <button className="db-btn db-btn-primary" onClick={openCreate}>
                        + Add {tab === 'products' ? 'product' : 'service'}
                    </button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
                    {(['products', 'services'] as Tab[]).map((t) => (
                        <button
                            key={t}
                            onClick={() => setTab(t)}
                            className={`db-btn ${tab === t ? 'db-btn-primary' : 'db-btn-ghost'}`}
                            style={{ textTransform: 'capitalize' }}
                        >
                            {t} ({t === 'products' ? products.length : services.length})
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
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading catalog…</div>
            ) : items.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📦</div>
                    <h3 style={{ margin: '0 0 0.5rem' }}>No {tab} yet</h3>
                    <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
                        Add your first {tab === 'products' ? 'product' : 'service'} so it can be used in promotions.
                    </p>
                    <button className="db-btn db-btn-primary" onClick={openCreate}>
                        Add {tab === 'products' ? 'product' : 'service'}
                    </button>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
                    {items.map((item) => (
                        <div key={item.id} className="db-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {item.imageUrl ? (
                                <img src={item.imageUrl} alt={item.name} style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: '0.6rem' }} />
                            ) : (
                                <div style={{ width: '100%', aspectRatio: '16/9', borderRadius: '0.6rem', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontWeight: 700 }}>
                                    No image
                                </div>
                            )}
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>{item.name}</h3>
                                <StatusBadge status={item.status} />
                            </div>
                            <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.5, flex: 1 }}>
                                {item.description || 'No description yet.'}
                            </p>
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                                <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                                    {item.price != null ? `£${item.price.toFixed(2)}` : 'No price'}
                                    {(item as BusinessService).duration ? ` · ${(item as BusinessService).duration}` : ''}
                                </span>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                    <button className="db-btn db-btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }} onClick={() => openEdit(item)}>
                                        Edit
                                    </button>
                                    <button className="db-btn db-btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem', color: '#b91c1c' }} onClick={() => void remove(item)}>
                                        Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {modalOpen && (
                <div className="db-modal-overlay" onClick={() => setModalOpen(false)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>
                                {editing ? 'Edit' : 'Add'} {tab === 'products' ? 'product' : 'service'}
                            </h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            {error && (
                                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.75rem 0.9rem', borderRadius: '0.65rem', fontSize: '0.8rem', fontWeight: 600 }}>
                                    {error}
                                </div>
                            )}
                            <label className="db-form-group">
                                <span className="db-label">Name *</span>
                                <input className="db-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Handmade leather tote" />
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Description</span>
                                <textarea className="db-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What makes this worth promoting?" />
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Category</span>
                                    <input className="db-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Accessories" />
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">Price (£)</span>
                                    <input className="db-input" type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="0.00" />
                                </label>
                            </div>
                            {tab === 'services' && (
                                <label className="db-form-group">
                                    <span className="db-label">Duration</span>
                                    <input className="db-input" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="45 minutes" />
                                </label>
                            )}
                            <ImageSelector
                                file={imageFile}
                                imageUrl={form.imageUrl}
                                title={`Crop ${tab === 'products' ? 'product' : 'service'} image`}
                                onChange={(file) => {
                                    setImageFile(file)
                                    setImageRemoved(false)
                                }}
                                onUrlChange={(url) => {
                                    setImageFile(null)
                                    setImageRemoved(false)
                                    setForm((current) => ({ ...current, imageUrl: url }))
                                }}
                                onRemove={() => {
                                    setImageFile(null)
                                    setImageRemoved(true)
                                    setForm((current) => ({ ...current, imageUrl: '' }))
                                }}
                            />
                            <label className="db-form-group">
                                <span className="db-label">{tab === 'products' ? 'Product' : 'Service'} link</span>
                                <input
                                    className="db-input"
                                    type="url"
                                    value={form.linkUrl}
                                    onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
                                    placeholder={tab === 'products' ? 'https://your-store.com/product' : 'https://your-store.com/service'}
                                />
                                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                    Optional link to the {tab === 'products' ? 'product' : 'service'} page on your website.
                                </span>
                            </label>
                            <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                                New items start as a draft. 247GBS reviews them before they can appear in a rotator.
                            </p>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void save()}>
                                {saving ? 'Saving…' : 'Save'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}
