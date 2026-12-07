import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import type { CampaignRequest } from '../../types'

export default function CampaignRequestsPage() {
    const [rows, setRows] = useState<CampaignRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [target, setTarget] = useState<CampaignRequest | null>(null)
    const [decision, setDecision] = useState('approved')
    const [notes, setNotes] = useState('')
    const [saving, setSaving] = useState(false)

    const load = async () => {
        try {
            setLoading(true)
            setRows(await adminApi.campaignRequests.list())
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

    const open = (request: CampaignRequest, preset = 'approved') => {
        setTarget(request)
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
            await adminApi.campaignRequests.decide(target.id, decision, notes || undefined)
            setTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const configure = async (request: CampaignRequest) => {
        const name = window.prompt('Campaign name', request.title)
        if (!name) return
        try {
            await adminApi.campaignRequests.configure(request.id, { name })
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const pending = rows.filter((r) => ['submitted', 'under_review'].includes(r.status))
    const decided = rows.filter((r) => !['submitted', 'under_review'].includes(r.status))

    return (
        <AdminLayout title="Campaign Requests">
            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading campaign requests…</div>
            ) : (
                <>
                    <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                        <h2 className="db-card-title">Waiting for review ({pending.length})</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                            {pending.length === 0 && <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>Nothing waiting right now.</p>}
                            {pending.map((request) => (
                                <div key={request.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.9rem', padding: '1rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                        <div style={{ flex: '1 1 340px' }}>
                                            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                                <StatusBadge status={request.status} />
                                                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>{request.business?.name}</span>
                                            </div>
                                            <h3 style={{ margin: '0.5rem 0 0.3rem', fontSize: '1rem', fontWeight: 800 }}>{request.title}</h3>
                                            <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>{request.objective}</p>
                                            {request.desiredOutcome && <p style={{ margin: '0.35rem 0 0', color: '#334155', fontSize: '0.8rem' }}><strong>Outcome:</strong> {request.desiredOutcome}</p>}
                                            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '0.5rem', fontSize: '0.73rem', color: '#94a3b8', fontWeight: 700 }}>
                                                {request.audience && <span>Audience: {request.audience}</span>}
                                                {request.budget != null && <span>Budget £{request.budget.toFixed(2)}</span>}
                                                {request.requestedStartDate && <span>From {new Date(request.requestedStartDate).toLocaleDateString()}</span>}
                                                {request.requestedEndDate && <span>To {new Date(request.requestedEndDate).toLocaleDateString()}</span>}
                                                {request.items?.length ? <span>{request.items.length} content item(s)</span> : null}
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => open(request, 'approved')}>Approve</button>
                                            <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem' }} onClick={() => open(request, 'changes_required')}>Request changes</button>
                                            <button className="db-btn db-btn-ghost" style={{ fontSize: '0.8rem', color: '#b91c1c' }} onClick={() => open(request, 'rejected')}>Reject</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="db-card">
                        <h2 className="db-card-title" style={{ marginBottom: '1rem' }}>History</h2>
                        {decided.length === 0 ? (
                            <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No decisions yet.</p>
                        ) : (
                            <div className="db-table-wrapper">
                                <table className="db-table">
                                    <thead>
                                        <tr><th>Request</th><th>Business</th><th>Status</th><th>Decision note</th><th>Actions</th></tr>
                                    </thead>
                                    <tbody>
                                        {decided.map((request) => (
                                            <tr key={request.id}>
                                                <td style={{ fontWeight: 700 }}>{request.title}</td>
                                                <td>{request.business?.name}</td>
                                                <td><StatusBadge status={request.status} /></td>
                                                <td style={{ fontSize: '0.8rem', color: '#64748b' }}>{request.adminNotes || '—'}</td>
                                                <td>
                                                    {request.status === 'approved' && !request.campaignId ? (
                                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.72rem' }} onClick={() => void configure(request)}>Configure</button>
                                                    ) : request.campaignId ? (
                                                        <a className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem', textDecoration: 'none' }} href={`/admin/campaigns?campaign=${request.campaignId}`}>Open campaign</a>
                                                    ) : '—'}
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

            {target && (
                <div className="db-modal-overlay" onClick={() => setTarget(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>Review “{target.title}”</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {['approved', 'changes_required', 'rejected'].map((d) => (
                                    <button key={d} className={`db-btn ${decision === d ? 'db-btn-primary' : 'db-btn-ghost'}`} style={{ fontSize: '0.8rem', textTransform: 'capitalize' }} onClick={() => setDecision(d)}>
                                        {d.replace('_', ' ')}
                                    </button>
                                ))}
                            </div>
                            <label className="db-form-group">
                                <span className="db-label">{decision === 'approved' ? 'Notes (optional)' : 'Reason *'}</span>
                                <textarea className="db-input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void apply()}>{saving ? 'Saving…' : 'Confirm'}</button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
