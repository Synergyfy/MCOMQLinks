import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'

interface HighStreetRow {
    id: string
    slug: string
    name: string
    city?: string | null
    status: string
    businessCount?: number
    activeItemCount?: number
    rotator?: {
        id: string
        name: string
        status: string
        strategy: string
        fallbackBehavior: string
    } | null
}

interface RotatorItemRow {
    id: string
    campaignId: string
    status: string
    position: number
    weight: number
    priority: number
    startDate?: string | null
    endDate?: string | null
    campaign?: {
        id: string
        name: string
        title: string
        contentType: string
        status: string
        business?: { id: string; name: string } | null
    }
}

interface RotatorDetail {
    id: string
    name: string
    slug: string
    status: string
    strategy: string
    fallbackBehavior: string
    customLink?: string | null
    startDate?: string | null
    endDate?: string | null
    highStreetId?: string | null
    items: RotatorItemRow[]
}

interface EligibleCampaign {
    id: string
    name: string
    title: string
    contentType: string
    status: string
    businessName: string
    inRotator: boolean
}

export default function RotatorManager() {
    const [highStreets, setHighStreets] = useState<HighStreetRow[]>([])
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [rotator, setRotator] = useState<RotatorDetail | null>(null)
    const [eligible, setEligible] = useState<EligibleCampaign[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [settings, setSettings] = useState({
        strategy: 'sequential',
        fallbackBehavior: 'default',
        customLink: '',
        startDate: '',
        endDate: '',
    })

    const loadHighStreets = async () => {
        try {
            setLoading(true)
            const rows = (await adminApi.highStreets.list()) as unknown as HighStreetRow[]
            setHighStreets(rows)
            if (!selectedId && rows[0]) setSelectedId(rows[0].id)
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void loadHighStreets()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (!selectedId) return
        void loadDetail(selectedId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId])

    const loadDetail = async (id: string) => {
        try {
            const [street, eligibleContent] = await Promise.all([
                adminApi.highStreets.get(id),
                adminApi.highStreets.eligibleCampaigns(id),
            ])
            const rotatorRow = (street as any).rotators?.[0] ?? null
            if (rotatorRow?.id) {
                const full = (await adminApi.rotators.get(rotatorRow.id)) as unknown as RotatorDetail
                setRotator(full)
                setSettings({
                    strategy: full.strategy,
                    fallbackBehavior: full.fallbackBehavior,
                    customLink: full.customLink ?? '',
                    startDate: full.startDate?.slice(0, 10) ?? '',
                    endDate: full.endDate?.slice(0, 10) ?? '',
                })
            } else {
                setRotator(null)
            }
            setEligible(
                (eligibleContent.campaigns ?? []).map((row: any) => ({
                    id: row.id,
                    name: row.name,
                    title: row.title,
                    contentType: row.contentType,
                    status: row.status,
                    businessName: row.businessName,
                    inRotator: row.inRotator,
                })),
            )
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const ensureRotator = async () => {
        if (!selectedId) return
        try {
            await adminApi.highStreets.ensureRotator(selectedId)
            await loadHighStreets()
            await loadDetail(selectedId)
            setNotice('Rotator created.')
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const saveSettings = async () => {
        if (!rotator) return
        setSaving(true)
        try {
            await adminApi.rotators.update(rotator.id, {
                strategy: settings.strategy,
                fallbackBehavior: settings.fallbackBehavior,
                customLink: settings.customLink || undefined,
                startDate: settings.startDate || null,
                endDate: settings.endDate || null,
            })
            await loadDetail(selectedId!)
            setNotice('Rotator settings saved.')
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const lifecycle = async (action: 'activate' | 'pause' | 'resume' | 'close') => {
        if (!rotator) return
        try {
            await adminApi.rotators[action](rotator.id)
            await loadDetail(selectedId!)
            setNotice(`Rotator ${action}d.`)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const addCampaign = async (campaignId: string) => {
        if (!rotator) return
        try {
            await adminApi.rotators.addItem(rotator.id, campaignId)
            await loadDetail(selectedId!)
            setNotice('Campaign added to rotator.')
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const removeItem = async (itemId: string) => {
        if (!rotator) return
        if (!window.confirm('Remove this campaign from the rotator?')) return
        try {
            await adminApi.rotators.removeItem(rotator.id, itemId)
            await loadDetail(selectedId!)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const moveItem = async (item: RotatorItemRow, direction: -1 | 1) => {
        if (!rotator) return
        const ordered = [...rotator.items].sort((a, b) => a.position - b.position)
        const index = ordered.findIndex((row) => row.id === item.id)
        const swap = ordered[index + direction]
        if (!swap) return
        try {
            await adminApi.rotators.reorderItems(rotator.id, [
                { id: item.id, position: swap.position },
                { id: swap.id, position: item.position },
            ])
            await loadDetail(selectedId!)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const currentStreet = useMemo(
        () => highStreets.find((row) => row.id === selectedId) ?? null,
        [highStreets, selectedId],
    )

    return (
        <AdminLayout title="High Street Rotators">
            <div className="db-card" style={{ marginBottom: '1rem' }}>
                <h2 className="db-card-title" style={{ margin: 0 }}>High Street rotators</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                    Approved High Street campaigns are added here automatically. You can still
                    reorder, pause or remove campaigns manually.
                </p>
            </div>

            {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>{error}</div>}
            {notice && <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '0.75rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>{notice}</div>}

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 0.9fr) minmax(0, 2fr)', gap: '1rem', alignItems: 'start' }}>
                <div className="db-card">
                    <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 800 }}>{loading ? 'Loading…' : 'High Streets'}</h3>
                    <div style={{ display: 'grid', gap: '0.45rem' }}>
                        {highStreets.map((street) => (
                            <button
                                key={street.id}
                                onClick={() => setSelectedId(street.id)}
                                style={{
                                    textAlign: 'left',
                                    border: selectedId === street.id ? '2px solid #2563eb' : '1px solid #e2e8f0',
                                    borderRadius: '0.65rem',
                                    padding: '0.65rem',
                                    background: '#fff',
                                    cursor: 'pointer',
                                }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                                    <strong style={{ fontSize: '0.86rem' }}>{street.name}</strong>
                                    <StatusBadge status={street.status} />
                                </div>
                                <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '0.2rem' }}>
                                    {street.activeItemCount ?? 0} campaigns · {street.businessCount ?? 0} businesses
                                </div>
                            </button>
                        ))}
                    </div>
                </div>

                <div style={{ display: 'grid', gap: '1rem' }}>
                    {!currentStreet ? (
                        <div className="db-card" style={{ color: '#64748b' }}>Select a High Street.</div>
                    ) : !rotator ? (
                        <div className="db-card">
                            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>{currentStreet.name}</h3>
                            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
                                This High Street does not have a rotator yet.
                            </p>
                            <button className="db-btn db-btn-primary" onClick={() => void ensureRotator()}>Create rotator</button>
                        </div>
                    ) : (
                        <>
                            <div className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900 }}>{rotator.name}</h3>
                                        <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{rotator.slug}</div>
                                    </div>
                                    <StatusBadge status={rotator.status} />
                                </div>
                                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.8rem' }}>
                                    <button className="db-btn db-btn-primary db-btn-sm" onClick={() => void lifecycle('activate')}>Activate</button>
                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void lifecycle('pause')}>Pause</button>
                                    <button className="db-btn db-btn-ghost db-btn-sm" onClick={() => void lifecycle('resume')}>Resume</button>
                                    <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} onClick={() => void lifecycle('close')}>Close</button>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.7rem', marginTop: '0.9rem' }}>
                                    <label className="db-form-group">
                                        <span className="db-label">Strategy</span>
                                        <select className="db-input" value={settings.strategy} onChange={(e) => setSettings({ ...settings, strategy: e.target.value })}>
                                            <option value="sequential">Sequential</option>
                                            <option value="random">Random</option>
                                            <option value="scarcity">Scarcity</option>
                                            <option value="split">Split</option>
                                        </select>
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">Fallback</span>
                                        <select className="db-input" value={settings.fallbackBehavior} onChange={(e) => setSettings({ ...settings, fallbackBehavior: e.target.value })}>
                                            <option value="default">Default message</option>
                                            <option value="link">Custom link</option>
                                            <option value="expired">Expired message</option>
                                        </select>
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">Custom link</span>
                                        <input className="db-input" value={settings.customLink} onChange={(e) => setSettings({ ...settings, customLink: e.target.value })} placeholder="https://…" />
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">Start date</span>
                                        <input className="db-input" type="date" value={settings.startDate} onChange={(e) => setSettings({ ...settings, startDate: e.target.value })} />
                                    </label>
                                    <label className="db-form-group">
                                        <span className="db-label">End date</span>
                                        <input className="db-input" type="date" value={settings.endDate} onChange={(e) => setSettings({ ...settings, endDate: e.target.value })} />
                                    </label>
                                </div>
                                <button className="db-btn db-btn-primary db-btn-sm" style={{ marginTop: '0.7rem' }} disabled={saving} onClick={() => void saveSettings()}>{saving ? 'Saving…' : 'Save settings'}</button>
                            </div>

                            <div className="db-card">
                                <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 800 }}>Campaigns in rotation ({rotator.items.length})</h3>
                                <div style={{ display: 'grid', gap: '0.45rem' }}>
                                    {[...rotator.items].sort((a, b) => a.position - b.position).map((item, index) => (
                                        <div key={item.id} style={{ border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '0.6rem', display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                            <div style={{ flex: 1, minWidth: 180 }}>
                                                <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>{item.campaign?.title ?? item.campaign?.name ?? item.campaignId}</div>
                                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                                    {item.campaign?.business?.name ?? 'Business'} · {item.campaign?.contentType} · {item.status}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', gap: '0.25rem' }}>
                                                <button className="db-btn db-btn-ghost db-btn-sm" disabled={index === 0} onClick={() => void moveItem(item, -1)}>↑</button>
                                                <button className="db-btn db-btn-ghost db-btn-sm" disabled={index === rotator.items.length - 1} onClick={() => void moveItem(item, 1)}>↓</button>
                                                <button className="db-btn db-btn-ghost db-btn-sm" style={{ color: '#b91c1c' }} onClick={() => void removeItem(item.id)}>Remove</button>
                                            </div>
                                        </div>
                                    ))}
                                    {rotator.items.length === 0 && <p style={{ color: '#64748b', fontSize: '0.82rem' }}>No campaigns in this rotator yet.</p>}
                                </div>
                            </div>

                            <div className="db-card">
                                <h3 style={{ margin: '0 0 0.6rem', fontSize: '0.95rem', fontWeight: 800 }}>Add approved campaigns</h3>
                                <div style={{ display: 'grid', gap: '0.45rem' }}>
                                    {eligible.filter((row) => !row.inRotator).map((campaign) => (
                                        <div key={campaign.id} style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #e2e8f0', borderRadius: '0.6rem', padding: '0.55rem', flexWrap: 'wrap' }}>
                                            <div>
                                                <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>{campaign.title || campaign.name}</div>
                                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{campaign.businessName} · {campaign.contentType}</div>
                                            </div>
                                            <button className="db-btn db-btn-primary db-btn-sm" onClick={() => void addCampaign(campaign.id)}>Add</button>
                                        </div>
                                    ))}
                                    {eligible.filter((row) => !row.inRotator).length === 0 && (
                                        <p style={{ color: '#64748b', fontSize: '0.82rem' }}>No approved High Street campaigns are waiting to be added.</p>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </AdminLayout>
    )
}
