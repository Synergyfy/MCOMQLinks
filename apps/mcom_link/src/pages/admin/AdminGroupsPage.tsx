import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import type { Campaign, Group } from '../../types'

interface GroupDetail extends Group {
    memberships?: Array<{
        id: string
        role: string
        status: string
        business: { id: string; name: string; status: string }
    }>
    campaigns?: Campaign[]
}

export default function AdminGroupsPage() {
    const [groups, setGroups] = useState<Group[]>([])
    const [businesses, setBusinesses] = useState<Array<{ id: string; name: string }>>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [detail, setDetail] = useState<GroupDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [createOpen, setCreateOpen] = useState(false)
    const [campaignOpen, setCampaignOpen] = useState(false)
    const [form, setForm] = useState({
        name: '',
        description: '',
        highStreetId: '',
    })
    const [campaignForm, setCampaignForm] = useState({
        name: '',
        objective: '',
        startDate: '',
        endDate: '',
    })

    const load = async () => {
        try {
            setLoading(true)
            const [groupRows, businessRows] = await Promise.all([
                adminApi.groups.list(),
                adminApi.businesses.list(),
            ])
            setGroups(groupRows)
            setBusinesses(businessRows)
            if (!selectedId && groupRows[0]) setSelectedId(groupRows[0].id)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    const loadDetail = async (id: string) => {
        try {
            setDetail(await adminApi.groups.get(id) as GroupDetail)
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

    const memberIds = useMemo(
        () => new Set((detail?.memberships ?? []).map((row) => row.business.id)),
        [detail],
    )

    const createGroup = async () => {
        if (!form.name.trim()) {
            setError('A group name is required')
            return
        }
        setSaving(true)
        try {
            const created = await adminApi.groups.create({
                name: form.name.trim(),
                description: form.description,
                highStreetId: form.highStreetId || undefined,
            })
            setCreateOpen(false)
            setForm({ name: '', description: '', highStreetId: '' })
            await load()
            setSelectedId(created.id)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const updateGroupStatus = async (status: string) => {
        if (!selectedId) return
        try {
            await adminApi.groups.update(selectedId, { status })
            await load()
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const addMember = async (businessId: string) => {
        if (!selectedId) return
        try {
            await adminApi.groups.addMembers(selectedId, [businessId])
            await loadDetail(selectedId)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const updateMembership = async (
        membershipId: string,
        status: string,
    ) => {
        if (!selectedId) return
        try {
            await adminApi.groups.updateMembership(selectedId, membershipId, {
                status,
            })
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const createCampaign = async () => {
        if (!selectedId || !campaignForm.name.trim()) {
            setError('A campaign name is required')
            return
        }
        setSaving(true)
        try {
            await adminApi.groups.createCampaign(selectedId, {
                name: campaignForm.name.trim(),
                objective: campaignForm.objective,
                startDate: campaignForm.startDate || undefined,
                endDate: campaignForm.endDate || undefined,
            })
            setCampaignOpen(false)
            setCampaignForm({ name: '', objective: '', startDate: '', endDate: '' })
            await load()
            await loadDetail(selectedId)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <AdminLayout title="Groups">
            {error && <ErrorBanner message={error} />}
            <div className="db-card" style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                    <h2 className="db-card-title">Group campaigns</h2>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem', maxWidth: 760 }}>
                        Groups are Admin-controlled collections of businesses. Each group can run one active shared campaign with approved member content.
                    </p>
                </div>
                <button className="db-btn db-btn-primary" onClick={() => setCreateOpen(true)}>+ Create group</button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 0.8fr) minmax(0, 2fr)', gap: '1.25rem' }}>
                <div className="db-card">
                    <h3 className="db-card-title">All groups</h3>
                    {loading ? <p>Loading…</p> : groups.length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No groups yet.</p> : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.75rem' }}>
                            {groups.map((group) => (
                                <button
                                    key={group.id}
                                    className={`db-btn ${selectedId === group.id ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                    style={{ justifyContent: 'space-between', textAlign: 'left' }}
                                    onClick={() => setSelectedId(group.id)}
                                >
                                    <span>{group.name}</span>
                                    <span style={{ fontSize: '0.72rem' }}>{group.memberCount ?? 0} members</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    {!detail ? (
                        <div className="db-card" style={{ color: '#64748b' }}>Select a group to manage it.</div>
                    ) : (
                        <>
                            <div className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <h2 className="db-card-title" style={{ margin: 0 }}>{detail.name}</h2>
                                            <StatusBadge status={detail.status} />
                                        </div>
                                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>{detail.description || 'No description.'}</p>
                                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                                            /g/{detail.slug}{detail.highStreet ? ` · ${detail.highStreet.name}` : ''}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                        <a className="db-btn db-btn-ghost" href={`/g/${detail.slug}`} target="_blank" rel="noreferrer">View public</a>
                                        {detail.status === 'active' ? (
                                            <button className="db-btn db-btn-ghost" onClick={() => void updateGroupStatus('paused')}>Pause group</button>
                                        ) : (
                                            <button className="db-btn db-btn-ghost" onClick={() => void updateGroupStatus('active')}>Activate group</button>
                                        )}
                                        <button className="db-btn db-btn-primary" onClick={() => setCampaignOpen(true)}>+ New campaign</button>
                                    </div>
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Members</h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.75rem' }}>
                                    {(detail.memberships ?? []).map((membership) => (
                                        <div key={membership.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                                            <div>
                                                <strong>{membership.business.name}</strong>
                                                <span style={{ marginLeft: '0.5rem', fontSize: '0.72rem', color: '#64748b' }}>{membership.role}</span>
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                                                <StatusBadge status={membership.status} />
                                                {membership.status === 'active' ? (
                                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void updateMembership(membership.id, 'paused')}>Pause</button>
                                                ) : (
                                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void updateMembership(membership.id, 'active')}>Activate</button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div style={{ marginTop: '1rem' }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Add business</div>
                                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                        {businesses.filter((business) => !memberIds.has(business.id)).map((business) => (
                                            <button key={business.id} className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void addMember(business.id)}>+ {business.name}</button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Campaigns</h3>
                                {(detail.campaigns ?? []).length === 0 ? <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No group campaign yet.</p> : (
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
                <Modal title="Create group" onClose={() => setCreateOpen(false)}>
                    <Field label="Name"><input className="db-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                    <Field label="Description"><textarea className="db-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
                    <Field label="High Street ID (optional)"><input className="db-input" value={form.highStreetId} onChange={(e) => setForm({ ...form, highStreetId: e.target.value })} placeholder="loc-peckham-01" /></Field>
                    <ModalActions saving={saving} onCancel={() => setCreateOpen(false)} onSave={() => void createGroup()} label="Create group" />
                </Modal>
            )}

            {campaignOpen && (
                <Modal title="Create group campaign" onClose={() => setCampaignOpen(false)}>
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

function ErrorBanner({ message }: { message: string }) {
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
