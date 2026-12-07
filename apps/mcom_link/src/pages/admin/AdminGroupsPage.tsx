import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import { api } from '../../api/apiClient'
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

const GROUP_STEPS = [
    'Add businesses as members',
    'Create a group campaign',
    'Include approved offers',
    'Share the /g link or QR',
]

export default function AdminGroupsPage() {
    const [groups, setGroups] = useState<Group[]>([])
    const [businesses, setBusinesses] = useState<Array<{ id: string; name: string }>>([])
    const [highStreets, setHighStreets] = useState<Array<{ id: string; name: string }>>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [detail, setDetail] = useState<GroupDetail | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [createOpen, setCreateOpen] = useState(false)
    const [campaignOpen, setCampaignOpen] = useState(false)
    const [masterCandidate, setMasterCandidate] = useState<Campaign | null>(null)
    const [businessToAdd, setBusinessToAdd] = useState('')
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
            const [groupRows, businessRows, highStreetRows] = await Promise.all([
                adminApi.groups.list(),
                adminApi.businesses.list(),
                api.get<Array<{ id: string; name: string }>>('/admin/high-streets'),
            ])
            setGroups(groupRows)
            setBusinesses(businessRows)
            setHighStreets(highStreetRows)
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
        if (selectedId) {
            setBusinessToAdd('')
            void loadDetail(selectedId)
        }
    }, [selectedId])

    const memberIds = useMemo(
        () => new Set((detail?.memberships ?? []).map((row) => row.business.id)),
        [detail],
    )

    const availableBusinesses = useMemo(
        () => businesses.filter((business) => !memberIds.has(business.id)),
        [businesses, memberIds],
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
        if (!selectedId || !businessId) return
        try {
            await adminApi.groups.addMembers(selectedId, [businessId])
            setBusinessToAdd('')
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

    const reorderCampaigns = async (campaignIds: string[]) => {
        if (!selectedId) return
        try {
            await adminApi.groups.reorderCampaigns(selectedId, campaignIds)
            await Promise.all([load(), loadDetail(selectedId)])
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const moveCampaign = (index: number, direction: -1 | 1) => {
        const ids = (detail?.campaigns ?? []).map((campaign) => campaign.id)
        const target = index + direction
        if (target < 0 || target >= ids.length) return
        ;[ids[index], ids[target]] = [ids[target], ids[index]]
        void reorderCampaigns(ids)
    }

    const confirmMakeMaster = async () => {
        if (!selectedId || !masterCandidate) return
        setSaving(true)
        try {
            await adminApi.groups.makeCampaignMaster(
                selectedId,
                masterCandidate.id,
            )
            setMasterCandidate(null)
            await Promise.all([load(), loadDetail(selectedId)])
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <AdminLayout title="Groups">
            {error && <ErrorBanner message={error} />}

            <div className="db-card" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <div style={{ maxWidth: 780 }}>
                        <h2 className="db-card-title" style={{ margin: 0 }}>Groups &amp; group campaigns</h2>
                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem', lineHeight: 1.6 }}>
                            A group is an Admin-curated collection of businesses. Each group gets one shared promotion
                            page at <strong>/g/:slug</strong> — and optionally a QR link — that rotates approved offers
                            from its active members.
                        </p>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
                            {GROUP_STEPS.map((step, index) => (
                                <span
                                    key={step}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        padding: '0.3rem 0.6rem',
                                        borderRadius: '999px',
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        color: '#475569',
                                        fontSize: '0.72rem',
                                        fontWeight: 700,
                                    }}
                                >
                                    <span style={{ color: '#2563eb' }}>{index + 1}</span>
                                    {step}
                                </span>
                            ))}
                        </div>
                    </div>
                    <button className="db-btn db-btn-primary db-btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setCreateOpen(true)}>
                        + Create group
                    </button>
                </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 0.8fr) minmax(0, 2fr)', gap: '1.25rem' }}>
                <div className="db-card" style={{ alignSelf: 'flex-start' }}>
                    <h3 className="db-card-title">All groups</h3>
                    <p className="db-help" style={{ margin: '0.3rem 0 0', lineHeight: 1.55 }}>
                        Select a group to manage its members and campaigns. Only active groups are publicly visible.
                    </p>
                    {loading ? <p>Loading…</p> : groups.length === 0 ? (
                        <p style={{ color: '#64748b', fontSize: '0.85rem', marginTop: '0.75rem' }}>No groups yet. Create the first group to get started.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.85rem' }}>
                            {groups.map((group) => (
                                <button
                                    key={group.id}
                                    className={`db-btn db-btn-sm ${selectedId === group.id ? 'db-btn-primary' : 'db-btn-ghost'}`}
                                    style={{ justifyContent: 'space-between', textAlign: 'left', width: '100%' }}
                                    onClick={() => setSelectedId(group.id)}
                                >
                                    <span>{group.name}</span>
                                    <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>{group.memberCount ?? 0} members</span>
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
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            <h2 className="db-card-title" style={{ margin: 0 }}>{detail.name}</h2>
                                            <StatusBadge status={detail.status} />
                                        </div>
                                        <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem', lineHeight: 1.55 }}>
                                            {detail.description || 'No description yet.'}
                                        </p>
                                        <div style={{ marginTop: '0.55rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>
                                            <span>/g/{detail.slug}</span>
                                            {detail.highStreet && <span>{detail.highStreet.name}</span>}
                                            <span>{detail.memberships?.length ?? 0} members</span>
                                            <span>{detail.campaigns?.length ?? 0} campaigns</span>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start' }}>
                                        <a className="db-btn db-btn-ghost db-btn-sm" href={`/g/${detail.slug}`} target="_blank" rel="noreferrer">View public</a>
                                        {detail.status === 'active' ? (
                                            <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void updateGroupStatus('paused')}>Pause group</button>
                                        ) : (
                                            <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void updateGroupStatus('active')}>Activate group</button>
                                        )}
                                        <button className="db-btn db-btn-primary db-btn-sm" onClick={() => setCampaignOpen(true)}>+ New campaign</button>
                                    </div>
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Members</h3>
                                <p className="db-help" style={{ margin: '0.3rem 0 0', lineHeight: 1.55 }}>
                                    Active members can nominate their approved offers to this group&apos;s campaign.
                                    Pausing or removing a member immediately pauses or removes their content from the group rotation.
                                </p>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.9rem' }}>
                                    {(detail.memberships ?? []).length === 0 && (
                                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No members yet. Add a business below to start building the group.</p>
                                    )}
                                    {(detail.memberships ?? []).map((membership) => (
                                        <div key={membership.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.5rem' }}>
                                            <div>
                                                <strong>{membership.business.name}</strong>
                                                <span style={{ marginLeft: '0.5rem', fontSize: '0.72rem', color: '#64748b' }}>{membership.role}</span>
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                                                <StatusBadge status={membership.status} />
                                                {membership.status === 'active' ? (
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void updateMembership(membership.id, 'paused')}>Pause</button>
                                                ) : (
                                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void updateMembership(membership.id, 'active')}>Activate</button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid #f1f5f9' }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '0.45rem' }}>Add a business</div>
                                    {availableBusinesses.length === 0 ? (
                                        <p className="db-help" style={{ margin: 0 }}>All businesses are already members of this group.</p>
                                    ) : (
                                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                            <select
                                                className="db-input db-input-sm"
                                                style={{ maxWidth: 280 }}
                                                value={businessToAdd}
                                                onChange={(e) => setBusinessToAdd(e.target.value)}
                                            >
                                                <option value="">Select a business…</option>
                                                {availableBusinesses.map((business) => (
                                                    <option key={business.id} value={business.id}>{business.name}</option>
                                                ))}
                                            </select>
                                            <button
                                                className="db-btn db-btn-primary db-btn-sm"
                                                disabled={!businessToAdd}
                                                onClick={() => void addMember(businessToAdd)}
                                            >
                                                Add member
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 className="db-card-title">Campaigns</h3>
                                <p className="db-help" style={{ margin: '0.3rem 0 0', lineHeight: 1.55 }}>
                                    A group campaign is what a visitor sees at <strong>/g/{detail.slug}</strong>. Campaigns are
                                    tried from top to bottom. The first one is the <strong>master campaign</strong>; if it is
                                    paused, outside its dates, or has no eligible promotions, the next campaign in the list
                                    is served instead. Use <strong>Configure</strong> on any campaign to include nominated or
                                    eligible content, set dates and activate it.
                                </p>
                                {(detail.campaigns ?? []).length === 0 ? (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.9rem', padding: '0.9rem 1rem', border: '1px dashed #cbd5e1', borderRadius: '0.75rem' }}>
                                        <div>
                                            <strong style={{ fontSize: '0.9rem' }}>No campaign yet</strong>
                                            <div className="db-help" style={{ marginTop: '0.2rem' }}>Create a campaign to choose which member offers rotate on the group page.</div>
                                        </div>
                                        <button className="db-btn db-btn-primary db-btn-sm" onClick={() => setCampaignOpen(true)}>+ New campaign</button>
                                    </div>
                                ) : (
                                    <div className="db-table-wrapper" style={{ marginTop: '0.9rem' }}>
                                        <table className="db-table">
                                            <thead><tr><th>Order</th><th>Campaign</th><th>Status</th><th>Rotator</th><th>Dates</th><th>Actions</th></tr></thead>
                                            <tbody>
                                                {(detail.campaigns ?? []).map((campaign, index, all) => {
                                                    const rotator = campaign.rotators?.[0]
                                                    const isMaster = index === 0
                                                    return (
                                                        <tr key={campaign.id}>
                                                            <td style={{ whiteSpace: 'nowrap' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                                                    <span style={{ fontWeight: 800, color: isMaster ? '#2563eb' : '#94a3b8' }}>{index + 1}</span>
                                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                                                                        <button
                                                                            className="db-btn db-btn-ghost db-btn-sm"
                                                                            style={{ padding: '0 0.35rem', fontSize: '0.65rem', lineHeight: 1 }}
                                                                            title="Move up"
                                                                            disabled={index === 0}
                                                                            onClick={() => moveCampaign(index, -1)}
                                                                        >
                                                                            ↑
                                                                        </button>
                                                                        <button
                                                                            className="db-btn db-btn-ghost db-btn-sm"
                                                                            style={{ padding: '0 0.35rem', fontSize: '0.65rem', lineHeight: 1 }}
                                                                            title="Move down"
                                                                            disabled={index === all.length - 1}
                                                                            onClick={() => moveCampaign(index, 1)}
                                                                        >
                                                                            ↓
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                                    <span style={{ fontWeight: 700 }}>{campaign.name}</span>
                                                                    {isMaster && (
                                                                        <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#1d4ed8', background: '#dbeafe', padding: '0.15rem 0.45rem', borderRadius: '999px' }}>
                                                                            MASTER
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                {campaign.objective && <div className="db-help" style={{ marginTop: '0.15rem' }}>{campaign.objective}</div>}
                                                            </td>
                                                            <td><StatusBadge status={campaign.status} /></td>
                                                            <td>
                                                                {rotator ? (
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                                        <StatusBadge status={rotator.status} />
                                                                        <span className="db-help">{rotator._count?.items ?? 0} items</span>
                                                                    </div>
                                                                ) : '—'}
                                                            </td>
                                                            <td style={{ color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>{formatCampaignDates(campaign.startDate, campaign.endDate)}</td>
                                                            <td style={{ whiteSpace: 'nowrap' }}>
                                                                {!isMaster && (
                                                                    <button
                                                                        className="db-btn db-btn-ghost db-btn-sm"
                                                                        style={{ fontSize: '0.72rem', marginRight: '0.3rem' }}
                                                                        onClick={() => setMasterCandidate(campaign)}
                                                                    >
                                                                        Make master
                                                                    </button>
                                                                )}
                                                                <a className="db-btn db-btn-ghost db-btn-sm" style={{ textDecoration: 'none' }} href={`/admin/campaigns?campaign=${campaign.id}`}>Configure</a>
                                                            </td>
                                                        </tr>
                                                    )
                                                })}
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
                    <Field label="High Street (optional)">
                        <select className="db-input" value={form.highStreetId} onChange={(e) => setForm({ ...form, highStreetId: e.target.value })}>
                            <option value="">No High Street</option>
                            {highStreets.map((street) => (
                                <option key={street.id} value={street.id}>{street.name}</option>
                            ))}
                        </select>
                    </Field>
                    <ModalActions saving={saving} onCancel={() => setCreateOpen(false)} onSave={() => void createGroup()} label="Create group" />
                </Modal>
            )}

            {masterCandidate && (
                <Modal title="Make this the master campaign?" onClose={() => setMasterCandidate(null)}>
                    <p style={{ margin: 0, color: '#475569', fontSize: '0.88rem', lineHeight: 1.6 }}>
                        <strong>{masterCandidate.name}</strong> will move to the top of this group&apos;s campaign
                        hierarchy and become the <strong>master campaign</strong> for <strong>/g/{detail?.slug}</strong>.
                    </p>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.65rem', padding: '0.8rem 0.9rem', fontSize: '0.82rem', color: '#475569', lineHeight: 1.6 }}>
                        <div style={{ fontWeight: 800, marginBottom: '0.35rem', color: '#0f172a' }}>What this means</div>
                        <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
                            <li>The master campaign is served first on the group page whenever it is active, in date and has eligible promotions.</li>
                            <li>If it is paused, expires, becomes inactive, or has no eligible promotion, the next campaign in the list is served automatically.</li>
                            <li>The other campaigns become sub-campaigns of this group only — their order does not affect any other group or the global Campaigns page.</li>
                            <li>You can change the master again at any time, or reorder campaigns with the up/down arrows.</li>
                        </ul>
                    </div>
                    <div className="db-help">
                        Current master: <strong>{detail?.campaigns?.[0]?.name ?? 'none'}</strong>
                        <br />
                        New master: <strong>{masterCandidate.name}</strong>
                    </div>
                    <ModalActions
                        saving={saving}
                        onCancel={() => setMasterCandidate(null)}
                        onSave={() => void confirmMakeMaster()}
                        label="Make master campaign"
                    />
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

function formatCampaignDates(start?: string | null, end?: string | null) {
    if (!start && !end) return 'No dates set'
    const format = (value: string) => new Date(value).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    })
    if (start && end) return `${format(start)} → ${format(end)}`
    if (start) return `From ${format(start)}`
    return `Until ${format(end as string)}`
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
