import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { api } from '../../api/apiClient'
import { adminApi } from '../../api/core'
import type { Brand, Campaign, Group } from '../../types'

interface EligibleItem {
    id: string
    title: string
    itemType: string
    status: string
    eligible?: boolean
    eligibilityReason?: string | null
    participant?: { id: string; status: string; source: string } | null
    inclusion?: { id: string; status: string; position: number } | null
}

interface EligibleBusiness {
    id: string
    name: string
    status: string
    items: EligibleItem[]
}

interface CampaignDetail extends Campaign {
    rotators?: Array<{
        id: string
        slug: string
        name: string
        status: string
        strategy: string
        items?: Array<Record<string, unknown>>
    }>
    participants?: Array<{
        id: string
        status: string
        businessId?: string | null
        brandId?: string | null
        business?: { id: string; name: string; ownerName?: string | null; contactEmail?: string | null } | null
        brand?: { id: string; name: string } | null
        promotionalItem?: { id: string; title: string; status: string }
    }>
}

const TYPES = [
    { value: 'GROUP', label: 'Group campaign' },
    { value: 'BUSINESS', label: 'Individual business campaign' },
    { value: 'BRAND', label: 'Brand / partner campaign' },
]

export default function AdminCampaignsPage() {
    const [searchParams] = useSearchParams()
    const [campaigns, setCampaigns] = useState<Campaign[]>([])
    const [groups, setGroups] = useState<Group[]>([])
    const [brands, setBrands] = useState<Brand[]>([])
    const [businesses, setBusinesses] = useState<Array<{ id: string; name: string }>>([])
    const [highStreets, setHighStreets] = useState<Array<{ id: string; name: string; rotator?: { id: string } | null }>>([])
    const [targetHighStreetId, setTargetHighStreetId] = useState('')
    const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('campaign'))
    const [detail, setDetail] = useState<CampaignDetail | null>(null)
    const [eligible, setEligible] = useState<{ businesses: EligibleBusiness[] } | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [createOpen, setCreateOpen] = useState(false)
    const [preview, setPreview] = useState<Array<{ title: string; businessName: string }>>([])
    const [editForm, setEditForm] = useState({
        objective: '',
        disclosure: '',
        startDate: '',
        endDate: '',
        strategy: 'sequential',
    })
    const [form, setForm] = useState({
        name: '',
        campaignType: 'GROUP',
        ownerId: '',
        objective: '',
        disclosure: '',
        startDate: '',
        endDate: '',
    })

    const load = async () => {
        try {
            setLoading(true)
            const [campaignRows, groupRows, brandRows, businessRows, highStreetRows] = await Promise.all([
                adminApi.campaigns.list(),
                adminApi.groups.list(),
                adminApi.brands.list(),
                adminApi.businesses.list(),
                api.get<Array<{ id: string; name: string; rotator?: { id: string } | null }>>('/admin/high-streets'),
            ])
            setCampaigns(campaignRows)
            setGroups(groupRows)
            setBrands(brandRows)
            setBusinesses(businessRows.map((b) => ({ id: b.id, name: b.name })))
            setHighStreets(highStreetRows)
            if (!selectedId && campaignRows[0]) setSelectedId(campaignRows[0].id)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    const loadDetail = async (id: string) => {
        try {
            const [campaign, content] = await Promise.all([
                adminApi.campaigns.get(id),
                adminApi.campaigns.eligibleContent(id),
            ])
            const row = campaign as CampaignDetail
            setDetail(row)
            setEditForm({
                objective: row.objective ?? '',
                disclosure: row.disclosure ?? '',
                startDate: row.startDate ? row.startDate.slice(0, 10) : '',
                endDate: row.endDate ? row.endDate.slice(0, 10) : '',
                strategy: row.rotators?.[0]?.strategy ?? 'sequential',
            })
            setEligible(content as { businesses: EligibleBusiness[] })
        } catch (e) {
            setError((e as Error).message)
        }
    }

    useEffect(() => {
        void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (selectedId) {
            setPreview([])
            void loadDetail(selectedId)
        }
    }, [selectedId])

    const ownerOptions = useMemo(() => {
        if (form.campaignType === 'GROUP') return groups.map((g) => ({ id: g.id, name: g.name }))
        if (form.campaignType === 'BRAND') return brands.map((b) => ({ id: b.id, name: b.name }))
        return businesses
    }, [form.campaignType, groups, brands, businesses])

    const createCampaign = async () => {
        if (!form.name.trim() || !form.ownerId) {
            setError('A campaign name and owner are required')
            return
        }
        setSaving(true)
        try {
            const payload: Record<string, unknown> = {
                name: form.name.trim(),
                campaignType: form.campaignType,
                objective: form.objective,
                disclosure: form.disclosure || undefined,
                startDate: form.startDate || undefined,
                endDate: form.endDate || undefined,
            }
            if (form.campaignType === 'GROUP') payload.groupId = form.ownerId
            if (form.campaignType === 'BRAND') payload.brandId = form.ownerId
            if (form.campaignType === 'BUSINESS') payload.businessId = form.ownerId
            const created = await adminApi.campaigns.create(payload)
            setCreateOpen(false)
            setForm({ name: '', campaignType: 'GROUP', ownerId: '', objective: '', disclosure: '', startDate: '', endDate: '' })
            await load()
            setSelectedId(created.id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const addItem = async (itemId: string) => {
        if (!selectedId) return
        try {
            await adminApi.campaigns.addParticipants(selectedId, [itemId])
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const saveSettings = async () => {
        if (!selectedId) return
        setSaving(true)
        try {
            await adminApi.campaigns.update(selectedId, {
                objective: editForm.objective,
                disclosure: editForm.disclosure || undefined,
                startDate: editForm.startDate || undefined,
                endDate: editForm.endDate || undefined,
            })
            const rotatorId = detail?.rotators?.[0]?.id
            if (rotatorId) {
                await api.patch(`/admin/rotators/${rotatorId}`, {
                    strategy: editForm.strategy,
                })
            }
            await loadDetail(selectedId)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const lifecycle = async (action: 'activate' | 'pause' | 'resume' | 'complete' | 'cancel') => {
        if (!selectedId) return
        try {
            await adminApi.campaigns[action](selectedId)
            await load()
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const addTarget = async () => {
        if (!selectedId || !targetHighStreetId) return
        try {
            await adminApi.campaigns.addTarget(selectedId, { highStreetId: targetHighStreetId })
            setTargetHighStreetId('')
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const placeBrandItem = async (promotionalItemId: string) => {
        if (!selectedId) return
        const targets = (detail?.targets as Array<{ highStreet?: { id: string } | null }> | undefined) ?? []
        const targetHighStreet = targets.find((target) => target.highStreet)?.highStreet
        const highStreet = highStreets.find((row) => row.id === targetHighStreet?.id)
        const rotatorId = highStreet?.rotator?.id
        if (!rotatorId) {
            setError('Add a High Street target with an active rotator first')
            return
        }
        try {
            await adminApi.campaigns.placeItem(selectedId, rotatorId, promotionalItemId)
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const runPreview = async () => {
        if (!selectedId) return
        try {
            const result = await adminApi.campaigns.preview(selectedId, 8) as { items: Array<{ title: string; businessName: string }> }
            setPreview(result.items ?? [])
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const publicPath = detail
        ? detail.campaignType === 'GROUP'
            ? detail.group
                ? `/g/${detail.group.slug}`
                : null
            : detail.campaignType === 'BRAND'
              ? detail.brand
                  ? `/b/${detail.brand.slug}`
                  : null
              : `/c/${detail.slug}`
        : null

    return (
        <AdminLayout title="Campaigns">
            {error && <Banner message={error} />}
            <div className="db-card" style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div>
                    <h2 className="db-card-title">Campaigns</h2>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem', maxWidth: 760 }}>
                        Group, business and brand campaigns share the Phase 2 rotator engine but keep separate content, destinations and tracking.
                    </p>
                </div>
                <button className="db-btn db-btn-primary db-btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setCreateOpen(true)}>+ Create campaign</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 0.8fr) minmax(0, 2fr)', gap: '1.25rem' }}>
                <div className="db-card">
                    <h3 className="db-card-title">All campaigns</h3>
                    {loading ? <p>Loading…</p> : campaigns.length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No campaigns yet.</p> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.75rem' }}>
                            {campaigns.map((campaign) => (
                                <button key={campaign.id} className={`db-btn db-btn-sm ${selectedId === campaign.id ? 'db-btn-primary' : 'db-btn-ghost'}`} style={{ justifyContent: 'space-between', textAlign: 'left', width: '100%' }} onClick={() => setSelectedId(campaign.id)}>
                                    <span>
                                        <strong style={{ display: 'block' }}>{campaign.name}</strong>
                                        <span style={{ fontSize: '0.68rem', opacity: 0.8 }}>{campaign.campaignType}</span>
                                    </span>
                                    <StatusBadge status={campaign.status} />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {!detail ? <div className="db-card" style={{ color: '#64748b' }}>Select a campaign to configure it.</div> : (
                        <>
                            <div className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <h2 className="db-card-title" style={{ margin: 0 }}>{detail.name}</h2>
                                            <StatusBadge status={detail.status} />
                                            <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#64748b' }}>{detail.campaignType}</span>
                                        </div>
                                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>{detail.objective || 'No objective recorded.'}</p>
                                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                                            {detail.group?.name ?? detail.business?.name ?? detail.brand?.name} · {detail.rotators?.[0]?.name ?? 'No rotator'}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start' }}>
                                        {publicPath && <a className="db-btn db-btn-ghost db-btn-sm" href={publicPath} target="_blank" rel="noreferrer">View public</a>}
                                        <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void runPreview()}>Preview</button>
                                        {['draft', 'configured', 'paused'].includes(detail.status) && <button className="db-btn db-btn-primary db-btn-sm" onClick={() => void lifecycle('activate')}>Activate</button>}
                                        {['active', 'scheduled'].includes(detail.status) && <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void lifecycle('pause')}>Pause</button>}
                                        {detail.status === 'paused' && <button className="db-btn db-btn-primary db-btn-sm" onClick={() => void lifecycle('resume')}>Resume</button>}
                                        {!['completed', 'cancelled'].includes(detail.status) && <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} onClick={() => void lifecycle('complete')}>Complete</button>}
                                    </div>
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Campaign settings</h3>
                                <p className="db-help" style={{ margin: '0.3rem 0 0', lineHeight: 1.55 }}>
                                    These settings control the campaign window and how its rotator serves content. Save the settings before activating the campaign.
                                </p>
                                <div className="db-form-grid">
                                    <label className="db-form-span-2">
                                        Objective
                                        <textarea className="db-input" rows={2} value={editForm.objective} onChange={(event) => setEditForm({ ...editForm, objective: event.target.value })} />
                                    </label>
                                    <label className="db-form-span-2">
                                        Disclosure
                                        <input className="db-input" value={editForm.disclosure} onChange={(event) => setEditForm({ ...editForm, disclosure: event.target.value })} placeholder="e.g. Paid partnership with…" />
                                    </label>
                                    <label>
                                        Start date
                                        <input type="date" className="db-input" value={editForm.startDate} onChange={(event) => setEditForm({ ...editForm, startDate: event.target.value })} />
                                    </label>
                                    <label>
                                        End date
                                        <input type="date" className="db-input" value={editForm.endDate} onChange={(event) => setEditForm({ ...editForm, endDate: event.target.value })} />
                                    </label>
                                    <label className="db-form-span-2">
                                        Rotation strategy
                                        <select className="db-input" value={editForm.strategy} onChange={(event) => setEditForm({ ...editForm, strategy: event.target.value })}>
                                            {['sequential', 'random', 'scarcity', 'split'].map((value) => <option key={value} value={value}>{value}</option>)}
                                        </select>
                                    </label>
                                </div>
                                <button className="db-btn db-btn-primary db-btn-sm" style={{ marginTop: '0.9rem' }} disabled={saving} onClick={() => void saveSettings()}>
                                    {saving ? 'Saving…' : 'Save campaign settings'}
                                </button>
                            </div>

                            {preview.length > 0 && (
                                <div className="db-card">
                                    <h3 className="db-card-title">Preview</h3>
                                    <ol style={{ margin: '0.75rem 0 0', paddingLeft: '1.2rem', color: '#334155', fontSize: '0.86rem' }}>
                                        {preview.map((item, index) => <li key={`${item.title}-${index}`}>{item.title} — {item.businessName}</li>)}
                                    </ol>
                                </div>
                            )}

                            {detail.campaignType === 'BRAND' && (
                                <div className="db-card">
                                    <h3 className="db-card-title">Targeting</h3>
                                    <p style={{ margin: '0.35rem 0 0.75rem', color: '#64748b', fontSize: '0.82rem' }}>
                                        Brand content can be placed into a targeted High Street rotator after it is included in this campaign.
                                    </p>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                                        <select className="db-input" style={{ maxWidth: 320 }} value={targetHighStreetId} onChange={(e) => setTargetHighStreetId(e.target.value)}>
                                            <option value="">Select High Street…</option>
                                            {highStreets.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
                                        </select>
                                        <button className="db-btn db-btn-ghost" onClick={() => void addTarget()}>Add target</button>
                                    </div>
                                    {((detail.targets as Array<Record<string, unknown>> | undefined) ?? []).length > 0 && (
                                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                            {((detail.targets as Array<Record<string, unknown>> | undefined) ?? []).map((target) => {
                                                const hs = target.highStreet as { name?: string } | null
                                                const rot = target.rotator as { name?: string } | null
                                                return <span key={String(target.id)} style={{ padding: '0.25rem 0.5rem', borderRadius: '999px', background: '#f1f5f9', fontSize: '0.72rem', fontWeight: 700 }}>{hs?.name ?? rot?.name ?? 'Target'}</span>
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="db-card">
                                <h3 className="db-card-title">Content</h3>
                                {!eligible || eligible.businesses.length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No eligible content. Approve content first, or check membership and dates.</p> : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.75rem' }}>
                                        {eligible.businesses.map((business) => (
                                            <div key={business.id}>
                                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.4rem' }}>
                                                    <strong>{business.name}</strong>
                                                    <StatusBadge status={business.status} />
                                                </div>
                                                <div style={{ display: 'grid', gap: '0.4rem' }}>
                                                    {business.items.map((item) => {
                                                        const included = item.participant?.status === 'included' || item.inclusion?.status === 'included'
                                                        return (
                                                            <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '0.6rem 0.75rem' }}>
                                                                <div>
                                                                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{item.title}</div>
                                                                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{item.itemType} · {item.status} {item.participant ? `· ${item.participant.status}` : ''}</div>
                                                                </div>
                                                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} disabled={included} onClick={() => void addItem(item.id)}>{included ? 'Included' : 'Add to campaign'}</button>
                                                                    {detail?.campaignType === 'BRAND' && included && (
                                                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void placeBrandItem(item.id)}>Place in High Street</button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Participants</h3>
                                {(detail.participants ?? []).length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No participants yet.</p> : (
                                    <div className="db-table-wrapper" style={{ marginTop: '0.75rem' }}>
                                        <table className="db-table">
                                            <thead><tr><th>Content</th><th>Status</th><th>Owner</th><th /></tr></thead>
                                            <tbody>
                                                {(detail.participants ?? []).map((participant) => (
                                                    <tr key={participant.id}>
                                                        <td style={{ fontWeight: 700 }}>{participant.promotionalItem?.title ?? 'Content'}</td>
                                                        <td><StatusBadge status={participant.status} /></td>
                                                        <td style={{ fontSize: '0.8rem' }}>
                                                            {participant.business?.name ?? participant.brand?.name ?? '—'}
                                                            <div className="db-help" style={{ marginTop: '0.1rem' }}>
                                                                {participant.business
                                                                    ? [participant.business.ownerName, participant.business.contactEmail].filter(Boolean).join(' · ') || 'Business'
                                                                    : participant.brand
                                                                        ? 'Brand'
                                                                        : 'Unassigned'}
                                                            </div>
                                                        </td>
                                                        <td style={{ whiteSpace: 'nowrap' }}>
                                                            {participant.status !== 'paused' && participant.status !== 'removed' && (
                                                                <button
                                                                    className="db-btn db-btn-ghost"
                                                                    style={{ fontSize: '0.7rem' }}
                                                                    onClick={async () => {
                                                                        if (!selectedId) return
                                                                        await adminApi.campaigns.updateParticipant(selectedId, participant.id, { status: 'paused', notes: 'Paused by admin' })
                                                                        await loadDetail(selectedId)
                                                                    }}
                                                                >
                                                                    Pause
                                                                </button>
                                                            )}
                                                            {participant.status === 'paused' && (
                                                                <button
                                                                    className="db-btn db-btn-ghost"
                                                                    style={{ fontSize: '0.7rem' }}
                                                                    onClick={async () => {
                                                                        if (!selectedId) return
                                                                        await adminApi.campaigns.updateParticipant(selectedId, participant.id, { status: 'included' })
                                                                        await loadDetail(selectedId)
                                                                    }}
                                                                >
                                                                    Resume
                                                                </button>
                                                            )}
                                                            <button
                                                                className="db-btn db-btn-ghost"
                                                                style={{ fontSize: '0.7rem', color: '#b91c1c' }}
                                                                onClick={async () => {
                                                                    if (!selectedId || !window.confirm('Remove this content from the campaign?')) return
                                                                    await adminApi.campaigns.removeParticipant(selectedId, participant.id)
                                                                    await loadDetail(selectedId)
                                                                }}
                                                            >
                                                                Remove
                                                            </button>
                                                        </td>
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
                <Modal title="Create campaign" onClose={() => setCreateOpen(false)}>
                    <Field label="Campaign name"><input className="db-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                    <Field label="Type">
                        <select className="db-input" value={form.campaignType} onChange={(e) => setForm({ ...form, campaignType: e.target.value, ownerId: '' })}>
                            {TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                        </select>
                    </Field>
                    <Field label="Owner">
                        <select className="db-input" value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
                            <option value="">Select…</option>
                            {ownerOptions.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Objective"><textarea className="db-input" rows={2} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} /></Field>
                    {form.campaignType === 'BRAND' && <Field label="Disclosure"><input className="db-input" value={form.disclosure} onChange={(e) => setForm({ ...form, disclosure: e.target.value })} placeholder="Paid partnership with…" /></Field>}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                        <Field label="Start date"><input className="db-input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
                        <Field label="End date"><input className="db-input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
                    </div>
                    <ModalActions saving={saving} onCancel={() => setCreateOpen(false)} onSave={() => void createCampaign()} label="Create campaign" />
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
    return <div className="db-modal-overlay" onClick={onClose}><div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}><div className="db-modal-header"><h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>{title}</h2><button className="db-btn db-btn-ghost" onClick={onClose}>✕</button></div><div className="db-modal-content" style={{ display: 'grid', gap: '0.85rem' }}>{children}</div></div></div>
}

function ModalActions({ saving, onCancel, onSave, label }: { saving: boolean; onCancel: () => void; onSave: () => void; label: string }) {
    return <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}><button className="db-btn db-btn-ghost" onClick={onCancel}>Cancel</button><button className="db-btn db-btn-primary" disabled={saving} onClick={onSave}>{saving ? 'Saving…' : label}</button></div>
}
