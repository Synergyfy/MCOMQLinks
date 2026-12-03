import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { coreApi } from '../../api/core'
import type { Campaign, CampaignRequest, PromotionalItem } from '../../types'

interface FormState {
    title: string
    objective: string
    audience: string
    requestedStartDate: string
    requestedEndDate: string
    budget: string
    notes: string
    desiredOutcome: string
    promotionalItemIds: string[]
}

const emptyForm: FormState = {
    title: '',
    objective: '',
    audience: '',
    requestedStartDate: '',
    requestedEndDate: '',
    budget: '',
    notes: '',
    desiredOutcome: '',
    promotionalItemIds: [],
}

export default function CampaignsPage() {
    const [requests, setRequests] = useState<CampaignRequest[]>([])
    const [liveCampaigns, setLiveCampaigns] = useState<Campaign[]>([])
    const [groups, setGroups] = useState<Array<Record<string, unknown>>>([])
    const [promotions, setPromotions] = useState<PromotionalItem[]>([])
    const [nominationSelection, setNominationSelection] = useState<Record<string, string>>({})
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [form, setForm] = useState<FormState>(emptyForm)
    const [saving, setSaving] = useState(false)
    const [selected, setSelected] = useState<CampaignRequest | null>(null)

    const load = async () => {
        try {
            setLoading(true)
            const [requestRows, campaignRows, groupRows, promotionRows] =
                await Promise.all([
                    coreApi.campaignRequests.list(),
                    coreApi.campaigns.list(),
                    coreApi.groups.list(),
                    coreApi.promotions.list(),
                ])
            setRequests(requestRows)
            setLiveCampaigns(campaignRows.businessCampaigns)
            setGroups(groupRows)
            setPromotions(promotionRows)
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

    const create = async () => {
        if (!form.title.trim()) {
            setError('A title is required')
            return
        }
        setSaving(true)
        try {
            await coreApi.campaignRequests.create({
                title: form.title.trim(),
                objective: form.objective,
                audience: form.audience || undefined,
                requestedStartDate: form.requestedStartDate || undefined,
                requestedEndDate: form.requestedEndDate || undefined,
                budget: form.budget ? Number(form.budget) : undefined,
                notes: form.notes || undefined,
                desiredOutcome: form.desiredOutcome || undefined,
                promotionalItemIds:
                    form.promotionalItemIds.length > 0
                        ? form.promotionalItemIds
                        : undefined,
            })
            setModalOpen(false)
            setForm(emptyForm)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const submit = async (request: CampaignRequest) => {
        try {
            await coreApi.campaignRequests.submit(request.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const cancel = async (request: CampaignRequest) => {
        if (!window.confirm(`Cancel "${request.title}"?`)) return
        try {
            await coreApi.campaignRequests.cancel(request.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const nominate = async (groupId: string) => {
        const itemId = nominationSelection[groupId]
        if (!itemId) return
        try {
            await coreApi.groups.nominate(groupId, itemId)
            setNominationSelection({ ...nominationSelection, [groupId]: '' })
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <DashboardLayout title="Campaigns">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                        <h2 className="db-card-title">Campaign requests</h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem', lineHeight: 1.5, maxWidth: '680px' }}>
                            Request a dedicated business campaign. 247GBS reviews the objective, audience, dates and budget
                            before configuring and activating anything.
                        </p>
                    </div>
                    <button className="db-btn db-btn-primary" onClick={() => setModalOpen(true)}>+ Request a campaign</button>
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading campaign requests…</div>
            ) : requests.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📣</div>
                    <h3 style={{ margin: '0 0 0.5rem' }}>No campaign requests yet</h3>
                    <p style={{ color: '#64748b', marginBottom: '1.5rem' }}>
                        Tell us what you want to achieve and we will review the best way to run it.
                    </p>
                    <button className="db-btn db-btn-primary" onClick={() => setModalOpen(true)}>Request a campaign</button>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {requests.map((request) => (
                        <div key={request.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 320px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                        <StatusBadge status={request.status} />
                                        {request.budget != null && <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>£{request.budget.toFixed(2)} budget</span>}
                                    </div>
                                    <h3 style={{ margin: '0.6rem 0 0.35rem', fontSize: '1.05rem', fontWeight: 800 }}>{request.title}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem', lineHeight: 1.55 }}>{request.objective || 'No objective recorded.'}</p>
                                    <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.75rem', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                        {request.requestedStartDate && <span>From {new Date(request.requestedStartDate).toLocaleDateString()}</span>}
                                        {request.requestedEndDate && <span>To {new Date(request.requestedEndDate).toLocaleDateString()}</span>}
                                        {request.audience && <span>Audience: {request.audience}</span>}
                                    </div>
                                    {request.adminNotes && (
                                        <p style={{ margin: '0.75rem 0 0', padding: '0.6rem 0.8rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.5rem', color: '#334155', fontSize: '0.8rem' }}>
                                            <strong>247GBS note:</strong> {request.adminNotes}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => setSelected(request)}>View details</button>
                                    {['draft', 'changes_required'].includes(request.status) && (
                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => void submit(request)}>Submit for review</button>
                                    )}
                                    {['draft', 'submitted', 'under_review', 'changes_required', 'approved'].includes(request.status) && (
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => void cancel(request)}>Cancel</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {liveCampaigns.length > 0 && (
                <div className="db-card" style={{ marginTop: '1.5rem' }}>
                    <h2 className="db-card-title">Live business campaigns</h2>
                    <div style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
                        {liveCampaigns.map((campaign) => (
                            <div key={campaign.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '0.85rem 1rem', flexWrap: 'wrap' }}>
                                <div>
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <strong>{campaign.name}</strong>
                                        <StatusBadge status={campaign.status} />
                                    </div>
                                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.25rem' }}>{campaign.objective || 'No objective recorded.'}</div>
                                </div>
                                <a className="db-btn db-btn-ghost" style={{ fontSize: '0.75rem', textDecoration: 'none' }} href={`/c/${campaign.slug}`} target="_blank" rel="noreferrer">View campaign</a>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {groups.length > 0 && (
                <div className="db-card" style={{ marginTop: '1.5rem' }}>
                    <h2 className="db-card-title">My groups</h2>
                    <div style={{ display: 'grid', gap: '0.75rem', marginTop: '0.75rem' }}>
                        {groups.map((group) => {
                            const groupCampaigns = (group.campaigns as Array<Record<string, unknown>> | undefined) ?? []
                            return (
                                <div key={String(group.id)} style={{ border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '0.85rem 1rem' }}>
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <strong>{String(group.name ?? 'Group')}</strong>
                                        <StatusBadge status={String((group.membership as Record<string, unknown> | undefined)?.status ?? 'active')} />
                                    </div>
                                    {groupCampaigns.length > 0 ? groupCampaigns.map((campaign) => (
                                        <div key={String(campaign.id)} style={{ marginTop: '0.45rem', fontSize: '0.8rem', color: '#475569' }}>
                                            <div>{String(campaign.name ?? 'Group campaign')} · {String(campaign.status ?? '')}</div>
                                            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                                                <select
                                                    className="db-input"
                                                    style={{ maxWidth: 260, fontSize: '0.78rem' }}
                                                    value={nominationSelection[String(group.id)] ?? ''}
                                                    onChange={(e) => setNominationSelection({ ...nominationSelection, [String(group.id)]: e.target.value })}
                                                >
                                                    <option value="">Select approved content…</option>
                                                    {promotions.filter((item) => ['approved', 'active'].includes(item.status)).map((item) => (
                                                        <option key={item.id} value={item.id}>{item.title}</option>
                                                    ))}
                                                </select>
                                                <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void nominate(String(group.id))}>Nominate</button>
                                            </div>
                                        </div>
                                    )) : <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', color: '#94a3b8' }}>No group campaign is open right now.</div>}
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {modalOpen && (
                <div className="db-modal-overlay" onClick={() => setModalOpen(false)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '620px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>Request a campaign</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            <label className="db-form-group">
                                <span className="db-label">Campaign title *</span>
                                <input className="db-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Mother's Day boutique weekend" />
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Objective</span>
                                <textarea className="db-input" rows={3} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} placeholder="What should this campaign achieve?" />
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Audience</span>
                                    <input className="db-input" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} placeholder="Local shoppers" />
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">Budget (£)</span>
                                    <input className="db-input" type="number" min="0" step="0.01" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
                                </label>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                <label className="db-form-group">
                                    <span className="db-label">Requested start</span>
                                    <input className="db-input" type="date" value={form.requestedStartDate} onChange={(e) => setForm({ ...form, requestedStartDate: e.target.value })} />
                                </label>
                                <label className="db-form-group">
                                    <span className="db-label">Requested end</span>
                                    <input className="db-input" type="date" value={form.requestedEndDate} onChange={(e) => setForm({ ...form, requestedEndDate: e.target.value })} />
                                </label>
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">Desired outcome</span>
                                <input className="db-input" value={form.desiredOutcome} onChange={(e) => setForm({ ...form, desiredOutcome: e.target.value })} placeholder="More footfall, sales, bookings…" />
                            </label>
                            <div className="db-form-group">
                                <span className="db-label">Promotional content</span>
                                <div style={{ display: 'grid', gap: '0.4rem', maxHeight: 180, overflowY: 'auto' }}>
                                    {promotions.filter((item) => ['approved', 'active'].includes(item.status)).map((item) => {
                                        const checked = form.promotionalItemIds.includes(item.id)
                                        return (
                                            <label key={item.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.82rem' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() =>
                                                        setForm({
                                                            ...form,
                                                            promotionalItemIds: checked
                                                                ? form.promotionalItemIds.filter((id) => id !== item.id)
                                                                : [...form.promotionalItemIds, item.id],
                                                        })
                                                    }
                                                />
                                                {item.title}
                                            </label>
                                        )
                                    })}
                                    {promotions.length === 0 && <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No approved content available yet.</span>}
                                </div>
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">Notes</span>
                                <textarea className="db-input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Anything else we should know?" />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void create()}>
                                {saving ? 'Saving…' : 'Save draft'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {selected && (
                <div className="db-modal-overlay" onClick={() => setSelected(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>{selected.title}</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setSelected(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '0.85rem', fontSize: '0.88rem' }}>
                            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                <StatusBadge status={selected.status} />
                                {selected.budget != null && <span style={{ fontWeight: 700, color: '#64748b' }}>£{selected.budget.toFixed(2)} budget</span>}
                            </div>
                            <Detail label="Objective" value={selected.objective || '—'} />
                            <Detail label="Audience" value={selected.audience || '—'} />
                            <Detail label="Requested dates" value={`${selected.requestedStartDate ? new Date(selected.requestedStartDate).toLocaleDateString() : '—'} → ${selected.requestedEndDate ? new Date(selected.requestedEndDate).toLocaleDateString() : '—'}`} />
                            <Detail label="Notes" value={selected.notes || '—'} />
                            <Detail label="247GBS notes" value={selected.adminNotes || 'No decision yet.'} />
                            <Detail label="Submitted" value={selected.submittedAt ? new Date(selected.submittedAt).toLocaleString() : 'Draft'} />
                        </div>
                    </div>
                </div>
            )}
        </DashboardLayout>
    )
}

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ marginTop: '0.2rem', color: '#334155', whiteSpace: 'pre-wrap' }}>{value}</div>
        </div>
    )
}
