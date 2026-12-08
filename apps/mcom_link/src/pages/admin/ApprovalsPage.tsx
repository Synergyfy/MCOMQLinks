import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import type { Campaign } from '../../types'

type Decision = 'approved' | 'rejected' | 'changes_required'

export default function ApprovalsPage() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [target, setTarget] = useState<Campaign | null>(null)
    const [decision, setDecision] = useState<Decision>('approved')
    const [notes, setNotes] = useState('')
    const [saving, setSaving] = useState(false)

    const load = async () => {
        try {
            setLoading(true)
            setCampaigns(await adminApi.campaigns.list({ status: 'pending' }))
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

    const openDecision = (campaign: Campaign, preset: Decision) => {
        setTarget(campaign)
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
            if (decision === 'approved') {
                await adminApi.campaigns.approve(target.id, notes || undefined)
            } else if (decision === 'rejected') {
                await adminApi.campaigns.reject(target.id, notes)
            } else {
                await adminApi.campaigns.requestChanges(target.id, notes)
            }
            setTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <AdminLayout title="Approvals">
            <div className="db-card" style={{ marginBottom: '1rem' }}>
                <h2 className="db-card-title" style={{ margin: 0 }}>Campaign review queue</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                    Approving a High Street campaign adds it to the rotator immediately.
                    Independent campaigns go live with their own link and QR code.
                </p>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading approvals…</div>
            ) : campaigns.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>
                    No campaigns awaiting approval.
                </div>
            ) : (
                <div style={{ display: 'grid', gap: '0.75rem' }}>
                    {campaigns.map((campaign) => (
                        <div key={campaign.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div>
                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', background: '#eff6ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{campaign.contentType}</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#7c3aed', background: '#f5f3ff', padding: '0.2rem 0.5rem', borderRadius: '0.35rem' }}>{campaign.placement}</span>
                                        <StatusBadge status={campaign.status} />
                                    </div>
                                    <h3 style={{ margin: '0.5rem 0 0.2rem', fontSize: '1rem', fontWeight: 800 }}>{campaign.name}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.83rem' }}>
                                        {campaign.business?.name ?? 'Business'} · {campaign.title}
                                    </p>
                                    {campaign.shortDescription && (
                                        <p style={{ margin: '0.35rem 0 0', color: '#475569', fontSize: '0.83rem' }}>
                                            {campaign.shortDescription}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <button className="db-btn db-btn-primary db-btn-sm" onClick={() => openDecision(campaign, 'approved')}>Approve</button>
                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => openDecision(campaign, 'changes_required')}>Request changes</button>
                                    <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} onClick={() => openDecision(campaign, 'rejected')}>Reject</button>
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
                            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>{target.name}</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            <label className="db-form-group">
                                <span className="db-label">Decision</span>
                                <select className="db-input" value={decision} onChange={(e) => setDecision(e.target.value as Decision)}>
                                    <option value="approved">Approve</option>
                                    <option value="changes_required">Request changes</option>
                                    <option value="rejected">Reject</option>
                                </select>
                            </label>
                            <label className="db-form-group">
                                <span className="db-label">Notes {decision !== 'approved' ? '*' : ''}</span>
                                <textarea className="db-input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>Cancel</button>
                            <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void apply()}>
                                {saving ? 'Saving…' : 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
