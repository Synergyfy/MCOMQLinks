import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import ImageSelector from '../../components/ImageSelector'
import StatusBadge from '../../components/StatusBadge'
import { adminApi, coreApi } from '../../api/core'
import type { Brand, Campaign, PromotionalItem } from '../../types'
import { isValidHttpUrl } from '../../utils/url'

interface BrandDetail extends Brand {
    promotionalItems?: PromotionalItem[]
    campaigns?: Campaign[]
}

export default function AdminBrandsPage() {
    const [brands, setBrands] = useState<Brand[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [detail, setDetail] = useState<BrandDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [createOpen, setCreateOpen] = useState(false)
    const [itemOpen, setItemOpen] = useState(false)
    const [campaignOpen, setCampaignOpen] = useState(false)
    const [brandForm, setBrandForm] = useState({ name: '', description: '', disclosure: '' })
    const [itemForm, setItemForm] = useState({ title: '', shortDescription: '', imageUrl: '', itemType: 'ANNOUNCEMENT', destinationUrl: '', ctaLabel: 'Find out more' })
    const [itemImageFile, setItemImageFile] = useState<File | null>(null)
    const [campaignForm, setCampaignForm] = useState({ name: '', objective: '', startDate: '', endDate: '' })

    const load = async () => {
        try {
            setLoading(true)
            const rows = await adminApi.brands.list()
            setBrands(rows)
            if (!selectedId && rows[0]) setSelectedId(rows[0].id)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    const loadDetail = async (id: string) => {
        try {
            setDetail(await adminApi.brands.get(id) as BrandDetail)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    useEffect(() => {
        void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (selectedId) void loadDetail(selectedId)
    }, [selectedId])

    const createBrand = async () => {
        if (!brandForm.name.trim()) {
            setError('A brand name is required')
            return
        }
        setSaving(true)
        try {
            const created = await adminApi.brands.create(brandForm)
            setCreateOpen(false)
            setBrandForm({ name: '', description: '', disclosure: '' })
            await load()
            setSelectedId(created.id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const updateBrandStatus = async (status: string) => {
        if (!selectedId) return
        try {
            await adminApi.brands.update(selectedId, { status })
            await load()
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const createItem = async () => {
        if (!selectedId || !itemForm.title.trim()) {
            setError('A content title is required')
            return
        }
        if (!itemImageFile && itemForm.imageUrl && !isValidHttpUrl(itemForm.imageUrl)) {
            setError('Image URL must be a valid http(s) URL')
            return
        }
        setSaving(true)
        try {
            let imageUrl = itemForm.imageUrl || undefined
            if (itemImageFile) {
                const uploaded = await coreApi.uploads.image(itemImageFile)
                imageUrl = uploaded.url
            }
            await adminApi.brands.createItem(selectedId, {
                itemType: itemForm.itemType,
                title: itemForm.title.trim(),
                shortDescription: itemForm.shortDescription,
                imageUrl,
                destinationUrl: itemForm.destinationUrl,
                ctaLabel: itemForm.ctaLabel,
                ctaType: 'redirect',
                status: 'approved',
            })
            setItemOpen(false)
            setItemImageFile(null)
            setItemForm({ title: '', shortDescription: '', imageUrl: '', itemType: 'ANNOUNCEMENT', destinationUrl: '', ctaLabel: 'Find out more' })
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const createCampaign = async () => {
        if (!selectedId || !campaignForm.name.trim()) {
            setError('A campaign name is required')
            return
        }
        setSaving(true)
        try {
            await adminApi.campaigns.create({
                name: campaignForm.name.trim(),
                campaignType: 'BRAND',
                brandId: selectedId,
                objective: campaignForm.objective,
                disclosure: detail?.disclosure,
                startDate: campaignForm.startDate || undefined,
                endDate: campaignForm.endDate || undefined,
            })
            setCampaignOpen(false)
            setCampaignForm({ name: '', objective: '', startDate: '', endDate: '' })
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <AdminLayout title="Brands">
            {error && <Banner message={error} />}
            <div className="db-card" style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                    <h2 className="db-card-title">Brand & partner campaigns</h2>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem', maxWidth: 760 }}>
                        Brands own their content and campaigns. A brand campaign can target approved High Streets or rotators and must carry a sponsor disclosure.
                    </p>
                </div>
                <button className="db-btn db-btn-primary" onClick={() => setCreateOpen(true)}>+ Create brand</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 0.8fr) minmax(0, 2fr)', gap: '1.25rem' }}>
                <div className="db-card">
                    <h3 className="db-card-title">All brands</h3>
                    {loading ? <p>Loading…</p> : brands.length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No brands yet.</p> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.75rem' }}>
                            {brands.map((brand) => (
                                <button key={brand.id} className={`db-btn ${selectedId === brand.id ? 'db-btn-primary' : 'db-btn-ghost'}`} style={{ justifyContent: 'space-between', textAlign: 'left' }} onClick={() => setSelectedId(brand.id)}>
                                    <span>{brand.name}</span>
                                    <StatusBadge status={brand.status} />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {!detail ? <div className="db-card" style={{ color: '#64748b' }}>Select a brand to manage it.</div> : (
                        <>
                            <div className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <h2 className="db-card-title" style={{ margin: 0 }}>{detail.name}</h2>
                                            <StatusBadge status={detail.status} />
                                            <span style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 800 }}>{detail.partnerType}</span>
                                        </div>
                                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>{detail.description || 'No description.'}</p>
                                        {detail.disclosure && <p style={{ margin: '0.3rem 0 0', color: '#92400e', fontSize: '0.78rem', fontWeight: 700 }}>{detail.disclosure}</p>}
                                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>/b/{detail.slug}</div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <a className="db-btn db-btn-ghost" href={`/b/${detail.slug}`} target="_blank" rel="noreferrer">View public</a>
                                        {detail.status === 'active' ? (
                                            <button className="db-btn db-btn-ghost" onClick={() => void updateBrandStatus('paused')}>Pause brand</button>
                                        ) : (
                                            <button className="db-btn db-btn-ghost" onClick={() => void updateBrandStatus('active')}>Activate brand</button>
                                        )}
                                        <button className="db-btn db-btn-ghost" onClick={() => { setItemImageFile(null); setItemOpen(true) }}>+ Content</button>
                                        <button className="db-btn db-btn-primary" onClick={() => setCampaignOpen(true)}>+ Campaign</button>
                                    </div>
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Brand content</h3>
                                {(detail.promotionalItems ?? []).length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No brand content yet.</p> : (
                                    <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.75rem' }}>
                                        {(detail.promotionalItems ?? []).map((item) => (
                                            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '0.65rem 0.8rem' }}>
                                                <div>
                                                    <strong style={{ fontSize: '0.88rem' }}>{item.title}</strong>
                                                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{item.itemType} · {item.status}</div>
                                                </div>
                                                <StatusBadge status={item.status} />
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Brand campaigns</h3>
                                {(detail.campaigns ?? []).length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No campaigns yet.</p> : (
                                    <div className="db-table-wrapper" style={{ marginTop: '0.75rem' }}>
                                        <table className="db-table">
                                            <thead><tr><th>Campaign</th><th>Status</th><th>Rotator</th><th>Actions</th></tr></thead>
                                            <tbody>
                                                {(detail.campaigns ?? []).map((campaign) => (
                                                    <tr key={campaign.id}>
                                                        <td style={{ fontWeight: 700 }}>{campaign.name}</td>
                                                        <td><StatusBadge status={campaign.status} /></td>
                                                        <td>{campaign.rotators?.[0]?.status ?? '—'}</td>
                                                        <td><a className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem', textDecoration: 'none' }} href={`/admin/campaigns?campaign=${campaign.id}`}>Configure</a></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {createOpen && (
                <Modal title="Create brand" onClose={() => setCreateOpen(false)}>
                    <Field label="Brand name"><input className="db-input" value={brandForm.name} onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })} /></Field>
                    <Field label="Description"><textarea className="db-input" rows={2} value={brandForm.description} onChange={(e) => setBrandForm({ ...brandForm, description: e.target.value })} /></Field>
                    <Field label="Disclosure"><input className="db-input" value={brandForm.disclosure} onChange={(e) => setBrandForm({ ...brandForm, disclosure: e.target.value })} placeholder="Paid partnership with…" /></Field>
                    <ModalActions saving={saving} onCancel={() => setCreateOpen(false)} onSave={() => void createBrand()} label="Create brand" />
                </Modal>
            )}

            {itemOpen && (
                <Modal title="Add brand content" onClose={() => setItemOpen(false)}>
                    <Field label="Type">
                        <select className="db-input" value={itemForm.itemType} onChange={(e) => setItemForm({ ...itemForm, itemType: e.target.value })}>
                            {['ANNOUNCEMENT', 'OFFER', 'COUPON', 'PRODUCT', 'SERVICE'].map((value) => <option key={value} value={value}>{value}</option>)}
                        </select>
                    </Field>
                    <Field label="Title"><input className="db-input" value={itemForm.title} onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })} /></Field>
                    <Field label="Short description"><textarea className="db-input" rows={2} value={itemForm.shortDescription} onChange={(e) => setItemForm({ ...itemForm, shortDescription: e.target.value })} /></Field>
                    <ImageSelector
                        file={itemImageFile}
                        imageUrl={itemForm.imageUrl}
                        title="Crop brand content image"
                        onChange={(file) => setItemImageFile(file)}
                        onUrlChange={(url) => setItemForm((current) => ({ ...current, imageUrl: url }))}
                        onRemove={() => {
                            setItemImageFile(null)
                            setItemForm((current) => ({ ...current, imageUrl: '' }))
                        }}
                    />
                    <Field label="Destination URL"><input className="db-input" value={itemForm.destinationUrl} onChange={(e) => setItemForm({ ...itemForm, destinationUrl: e.target.value })} /></Field>
                    <Field label="CTA label"><input className="db-input" value={itemForm.ctaLabel} onChange={(e) => setItemForm({ ...itemForm, ctaLabel: e.target.value })} /></Field>
                    <ModalActions saving={saving} onCancel={() => setItemOpen(false)} onSave={() => void createItem()} label="Add content" />
                </Modal>
            )}

            {campaignOpen && (
                <Modal title="Create brand campaign" onClose={() => setCampaignOpen(false)}>
                    <Field label="Campaign name"><input className="db-input" value={campaignForm.name} onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })} /></Field>
                    <Field label="Objective"><textarea className="db-input" rows={2} value={campaignForm.objective} onChange={(e) => setCampaignForm({ ...campaignForm, objective: e.target.value })} /></Field>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <Field label="Start date"><input className="db-input" type="date" value={campaignForm.startDate} onChange={(e) => setCampaignForm({ ...campaignForm, startDate: e.target.value })} /></Field>
                        <Field label="End date"><input className="db-input" type="date" value={campaignForm.endDate} onChange={(e) => setCampaignForm({ ...campaignForm, endDate: e.target.value })} /></Field>
                    </div>
                    <ModalActions saving={saving} onCancel={() => setCampaignOpen(false)} onSave={() => void createCampaign()} label="Create campaign" />
                </Modal>
            )}
        </AdminLayout>
    )
}

function Banner({ message }: { message: string }) {
    return <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>{message}</div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return <label className="db-form-group" style={{ display: 'grid', gap: '0.3rem' }}><span className="db-label">{label}</span>{children}</label>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    return <div className="db-modal-overlay" onClick={onClose}><div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}><div className="db-modal-header"><h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>{title}</h2><button className="db-btn db-btn-ghost" onClick={onClose}>✕</button></div><div className="db-modal-content" style={{ display: 'grid', gap: '0.85rem' }}>{children}</div></div></div>
}

function ModalActions({ saving, onCancel, onSave, label }: { saving: boolean; onCancel: () => void; onSave: () => void; label: string }) {
    return <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}><button className="db-btn db-btn-ghost" onClick={onCancel}>Cancel</button><button className="db-btn db-btn-primary" disabled={saving} onClick={onSave}>{saving ? 'Saving…' : label}</button></div>
}
