import { useEffect, useMemo, useState } from 'react'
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

interface CampaignWithPerformance extends Campaign {
    performance?: {
        impressions: number
        views: number
        clicks: number
        leads: number
    }
}

type CampaignTableRow =
    | { kind: 'campaign'; campaign: CampaignWithPerformance; request?: CampaignRequest }
    | { kind: 'request'; request: CampaignRequest }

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
    const [liveCampaigns, setLiveCampaigns] = useState<CampaignWithPerformance[]>([])
    const [promotions, setPromotions] = useState<PromotionalItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [modalOpen, setModalOpen] = useState(false)
    const [form, setForm] = useState<FormState>(emptyForm)
    const [saving, setSaving] = useState(false)
    const [selected, setSelected] = useState<CampaignRequest | null>(null)

    const load = async () => {
        try {
            setLoading(true)
            const [requestRows, campaignRows, promotionRows] =
                await Promise.all([
                    coreApi.campaignRequests.list(),
                    coreApi.campaigns.list(),
                    coreApi.promotions.list(),
                ])
            setRequests(requestRows)
            setLiveCampaigns(campaignRows.businessCampaigns as CampaignWithPerformance[])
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

    const eligiblePromotions = useMemo(
        () => promotions.filter((item) => ['approved', 'active'].includes(item.status)),
        [promotions],
    )

    const rows = useMemo<CampaignTableRow[]>(() => {
        const requestByCampaign = new Map(
            requests
                .filter((request) => request.campaignId)
                .map((request) => [request.campaignId as string, request]),
        )
        const liveIds = new Set(liveCampaigns.map((campaign) => campaign.id))
        const result: CampaignTableRow[] = [
            ...liveCampaigns.map((campaign) => ({
                kind: 'campaign' as const,
                campaign,
                request: requestByCampaign.get(campaign.id),
            })),
            ...requests
                .filter((request) => !request.campaignId || !liveIds.has(request.campaignId))
                .map((request) => ({ kind: 'request' as const, request })),
        ]
        return result.sort((a, b) => {
            const aDate = a.kind === 'campaign' ? a.campaign.createdAt : a.request.createdAt
            const bDate = b.kind === 'campaign' ? b.campaign.createdAt : b.request.createdAt
            return new Date(bDate).getTime() - new Date(aDate).getTime()
        })
    }, [requests, liveCampaigns])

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
            setNotice('Campaign request saved as a draft.')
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
            setNotice(`"${request.title}" submitted for review.`)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const cancel = async (request: CampaignRequest) => {
        if (!window.confirm(`Cancel "${request.title}"?`)) return
        try {
            await coreApi.campaignRequests.cancel(request.id)
            setNotice(`"${request.title}" cancelled.`)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <DashboardLayout title="Campaigns">
            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ maxWidth: 760 }}>
                        <h2 className="db-card-title" style={{ margin: 0 }}>Campaigns</h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem', lineHeight: 1.6 }}>
                            Track campaign requests and live business campaigns in one place. Once a request is
                            approved, 247GBS configures and activates it.
                        </p>
                    </div>
                    <button className="db-btn db-btn-primary db-btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setModalOpen(true)}>
                        + Request a campaign
                    </button>
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}
            {notice && (
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '0.75rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {notice}
                </div>
            )}

            <div className="db-card">
                <h2 className="db-card-title">Your campaigns</h2>
                <p className="db-help" style={{ margin: '0.3rem 0 0', lineHeight: 1.55 }}>
                    Requests appear here until 247GBS converts them into a campaign. Converted requests and
                    campaigns are shown as a single row with their live status.
                </p>
                {loading ? (
                    <p style={{ marginTop: '1rem', color: '#64748b' }}>Loading campaigns…</p>
                ) : rows.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.4rem' }}>📣</div>
                        <h3 style={{ margin: '0 0 0.35rem' }}>No campaigns yet</h3>
                        <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: '1rem' }}>
                            Tell us what you want to achieve and we will review the best way to run it.
                        </p>
                        <button className="db-btn db-btn-primary db-btn-sm" onClick={() => setModalOpen(true)}>Request a campaign</button>
                    </div>
                ) : (
                    <div className="db-table-wrapper" style={{ marginTop: '1rem' }}>
                        <table className="db-table">
                            <thead>
                                <tr>
                                    <th>Campaign</th>
                                    <th>Status</th>
                                    <th>Dates</th>
                                    <th>Budget / performance</th>
                                    <th style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => {
                                    const isCampaign = row.kind === 'campaign'
                                    const status = isCampaign ? row.campaign.status : row.request.status
                                    const name = isCampaign ? row.campaign.name : row.request.title
                                    const objective = isCampaign ? row.campaign.objective : row.request.objective
                                    const startDate = isCampaign ? row.campaign.startDate : row.request.requestedStartDate
                                    const endDate = isCampaign ? row.campaign.endDate : row.request.requestedEndDate
                                    const request = row.request
                                    const canSubmit = !isCampaign && ['draft', 'changes_required'].includes(row.request.status)
                                    const canCancel = !isCampaign && ['draft', 'submitted', 'under_review', 'changes_required', 'approved'].includes(row.request.status)
                                    return (
                                        <tr key={isCampaign ? row.campaign.id : row.request.id}>
                                            <td>
                                                <div style={{ fontWeight: 700 }}>{name}</div>
                                                <div className="db-help" style={{ marginTop: '0.15rem', maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {isCampaign ? 'Business campaign' : 'Campaign request'}
                                                    {objective ? ` · ${objective}` : ''}
                                                </div>
                                            </td>
                                            <td>
                                                <StatusBadge status={status} />
                                                {isCampaign && request && (
                                                    <div className="db-help" style={{ marginTop: '0.2rem' }}>Request: {request.status}</div>
                                                )}
                                            </td>
                                            <td style={{ color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                                {formatDateRange(startDate, endDate)}
                                            </td>
                                            <td style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                                {isCampaign ? (
                                                    row.campaign.performance ? (
                                                        `${row.campaign.performance.impressions} impressions · ${row.campaign.performance.views} views · ${row.campaign.performance.clicks} clicks · ${row.campaign.performance.leads} leads`
                                                    ) : 'No delivery yet'
                                                ) : row.request.status === 'approved' ? (
                                                    'Approved — awaiting setup'
                                                ) : (
                                                    formatMoney(row.request.budget)
                                                )}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                                    {request && (
                                                        <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => setSelected(request)}>
                                                            Details
                                                        </button>
                                                    )}
                                                    {canSubmit && (
                                                        <button className="db-btn db-btn-primary db-btn-sm" onClick={() => void submit(row.request)}>
                                                            Submit
                                                        </button>
                                                    )}
                                                    {canCancel && (
                                                        <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} onClick={() => void cancel(row.request)}>
                                                            Cancel
                                                        </button>
                                                    )}
                                                    {isCampaign && (
                                                        <a className="db-btn db-btn-ghost db-btn-sm" style={{ textDecoration: 'none' }} href={`/c/${row.campaign.slug}`} target="_blank" rel="noreferrer">
                                                            View campaign
                                                        </a>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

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
                                    {eligiblePromotions.map((item) => {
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
                                    {eligiblePromotions.length === 0 && <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No approved content available yet.</span>}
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
                            <Detail label="Requested dates" value={formatDateRange(selected.requestedStartDate, selected.requestedEndDate)} />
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

function formatDateRange(start?: string | null, end?: string | null) {
    if (!start && !end) return '—'
    const format = (value: string) => new Date(value).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })
    if (start && end) return `${format(start)} → ${format(end)}`
    if (start) return `From ${format(start)}`
    return `Until ${format(end as string)}`
}

function formatMoney(value?: number | null) {
    return value != null ? `£${value.toFixed(2)}` : '—'
}

function Detail({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ marginTop: '0.2rem', color: '#334155', whiteSpace: 'pre-wrap' }}>{value}</div>
        </div>
    )
}
