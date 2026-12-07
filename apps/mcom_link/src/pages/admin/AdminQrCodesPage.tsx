import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { api } from '../../api/apiClient'
import {
    apiAssetUrl,
} from '../../api/tracking'
import {
    changeAdminQrDestination,
    createAdminQrCode,
    getAdminQrStats,
    listAdminQrCodes,
    qrLifecycleAction,
    testQrCode,
    type QrCodeRecord,
} from '../../api/qr'

interface Option {
    id: string
    name: string
}

interface OptionSets {
    highStreets: Option[]
    groups: Option[]
    campaigns: Option[]
    brands: Option[]
    offers: Option[]
}

const DESTINATION_LABELS: Record<string, string> = {
    HIGH_STREET: 'High Street',
    GROUP: 'Group',
    BUSINESS_CAMPAIGN: 'Business campaign',
    BRAND_CAMPAIGN: 'Brand campaign',
    OFFER: 'Offer',
}

function asOptions(value: any): Option[] {
    const rows = Array.isArray(value) ? value : value?.items ?? []
    return rows
        .filter((row: any) => row?.id)
        .map((row: any) => ({ id: row.id, name: row.name || row.label || row.id }))
}

export default function AdminQrCodesPage() {
    const [rows, setRows] = useState<QrCodeRecord[]>([])
    const [selected, setSelected] = useState<QrCodeRecord | null>(null)
    const [stats, setStats] = useState<any>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [status, setStatus] = useState('')
    const [createOpen, setCreateOpen] = useState(false)
    const [destinationOpen, setDestinationOpen] = useState(false)
    const [options, setOptions] = useState<OptionSets>({
        highStreets: [],
        groups: [],
        campaigns: [],
        brands: [],
        offers: [],
    })
    const [form, setForm] = useState({
        label: '',
        destinationType: 'HIGH_STREET',
        targetId: '',
        assignedBusinessId: '',
    })
    const [changeForm, setChangeForm] = useState({
        destinationType: 'HIGH_STREET',
        targetId: '',
        reason: '',
    })

    const load = async () => {
        try {
            setLoading(true)
            const response = await listAdminQrCodes({
                search: search || undefined,
                status: status || undefined,
                limit: 100,
            })
            setRows(response.items)
            if (selected) {
                setSelected(response.items.find((row) => row.id === selected.id) ?? null)
            }
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    const loadOptions = async () => {
        try {
            const [streets, groups, campaigns, brands, offers] = await Promise.all([
                api.get<any>('/admin/high-streets'),
                api.get<any>('/admin/groups'),
                api.get<any>('/admin/campaigns?campaignType=BUSINESS'),
                api.get<any>('/admin/brands'),
                api.get<any>('/admin/promotions'),
            ])
            const offerRows = (Array.isArray(offers) ? offers : offers?.items ?? [])
                .filter((row: any) => ['approved', 'active'].includes(row.status))
                .map((row: any) => ({ id: row.id, name: row.title }))
            setOptions({
                highStreets: asOptions(streets),
                groups: asOptions(groups),
                campaigns: asOptions(campaigns),
                brands: asOptions(brands),
                offers: offerRows,
            })
        } catch (e) {
            setError((e as Error).message)
        }
    }

    useEffect(() => {
        void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, status])

    useEffect(() => {
        void loadOptions()
    }, [])

    useEffect(() => {
        if (!selected) {
            setStats(null)
            return
        }
        void getAdminQrStats(selected.id)
            .then(setStats)
            .catch(() => setStats(null))
        setChangeForm({
            destinationType: selected.destinationType,
            targetId:
                selected.highStreetId ||
                selected.groupId ||
                selected.campaignId ||
                selected.brandId ||
                selected.promotionalItemId ||
                '',
            reason: '',
        })
    }, [selected?.id])

    const targetOptions = useMemo(() => {
        switch (form.destinationType) {
            case 'HIGH_STREET':
                return options.highStreets
            case 'GROUP':
                return options.groups
            case 'BUSINESS_CAMPAIGN':
                return options.campaigns
            case 'BRAND_CAMPAIGN':
                return options.brands
            case 'OFFER':
                return options.offers
            default:
                return []
        }
    }, [form.destinationType, options])

    const changeTargetOptions = useMemo(() => {
        switch (changeForm.destinationType) {
            case 'HIGH_STREET':
                return options.highStreets
            case 'GROUP':
                return options.groups
            case 'BUSINESS_CAMPAIGN':
                return options.campaigns
            case 'BRAND_CAMPAIGN':
                return options.brands
            case 'OFFER':
                return options.offers
            default:
                return []
        }
    }, [changeForm.destinationType, options])

    const create = async () => {
        if (!form.label.trim() || !form.targetId) {
            setError('A label and destination target are required')
            return
        }
        try {
            const created = await createAdminQrCode({
                label: form.label.trim(),
                destinationType: form.destinationType,
                targetId: form.targetId,
                assignedBusinessId: form.assignedBusinessId || undefined,
            })
            setCreateOpen(false)
            setForm({
                label: '',
                destinationType: 'HIGH_STREET',
                targetId: '',
                assignedBusinessId: '',
            })
            setMessage(`Created ${created.publicCode}`)
            await load()
            setSelected(created)
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const changeDestination = async () => {
        if (!selected || !changeForm.targetId) return
        try {
            const updated = await changeAdminQrDestination(selected.id, {
                destinationType: changeForm.destinationType,
                targetId: changeForm.targetId,
                reason: changeForm.reason || undefined,
            })
            setDestinationOpen(false)
            setSelected(updated)
            setMessage('Destination updated. The printed QR code is unchanged.')
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const lifecycle = async (action: 'activate' | 'pause' | 'resume' | 'retire') => {
        if (!selected) return
        try {
            const updated = await qrLifecycleAction(selected.id, action)
            setSelected(updated)
            setMessage(`QR ${action}d`)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const test = async () => {
        if (!selected) return
        try {
            const result = await testQrCode(selected.id)
            setMessage(
                result.active
                    ? `Resolves to ${result.target.path}`
                    : result.target.message || 'Destination is not active',
            )
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="QR Codes & Links">
            <div className="db-page-header" style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                <div>
                    <h1 className="db-page-title" style={{ margin: 0 }}>QR Codes & Links</h1>
                    <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                        Stable printable codes with centrally controlled, audited destinations.
                    </p>
                </div>
                <button className="db-btn db-btn-primary" onClick={() => setCreateOpen(true)}>
                    Create QR code
                </button>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}
            {message && (
                <div style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {message}
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: '1rem', alignItems: 'start' }}>
                <div className="db-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', padding: '1rem', borderBottom: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
                        <input
                            className="db-input"
                            placeholder="Search label or code"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            style={{ flex: 1, minWidth: 180 }}
                        />
                        <select className="db-input" value={status} onChange={(event) => setStatus(event.target.value)}>
                            <option value="">All statuses</option>
                            <option value="draft">Draft</option>
                            <option value="active">Active</option>
                            <option value="paused">Paused</option>
                            <option value="retired">Retired</option>
                        </select>
                    </div>
                    {loading ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>Loading QR codes...</div>
                    ) : rows.length === 0 ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>No QR codes yet.</div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                                <thead>
                                    <tr style={{ textAlign: 'left', color: '#64748b', background: '#f8fafc' }}>
                                        <th style={{ padding: '0.7rem 1rem' }}>Label</th>
                                        <th style={{ padding: '0.7rem 1rem' }}>Code</th>
                                        <th style={{ padding: '0.7rem 1rem' }}>Destination</th>
                                        <th style={{ padding: '0.7rem 1rem' }}>Status</th>
                                        <th style={{ padding: '0.7rem 1rem' }}>Scans</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => (
                                        <tr
                                            key={row.id}
                                            onClick={() => setSelected(row)}
                                            style={{ borderTop: '1px solid #e2e8f0', cursor: 'pointer', background: selected?.id === row.id ? '#eff6ff' : '#fff' }}
                                        >
                                            <td style={{ padding: '0.7rem 1rem', fontWeight: 700 }}>{row.label}</td>
                                            <td style={{ padding: '0.7rem 1rem', fontFamily: 'monospace' }}>{row.publicCode}</td>
                                            <td style={{ padding: '0.7rem 1rem' }}>{DESTINATION_LABELS[row.destinationType] || row.destinationType}</td>
                                            <td style={{ padding: '0.7rem 1rem' }}><StatusBadge status={row.status} /></td>
                                            <td style={{ padding: '0.7rem 1rem' }}>{row.scanCount}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="db-card">
                    {!selected ? (
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>Select a QR code to manage its destination and artwork.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'start' }}>
                                <div>
                                    <h2 className="db-card-title" style={{ marginBottom: '0.2rem' }}>{selected.label}</h2>
                                    <div style={{ color: '#64748b', fontSize: '0.78rem', fontFamily: 'monospace' }}>{selected.publicCode}</div>
                                </div>
                                <StatusBadge status={selected.status} />
                            </div>

                            <div style={{ textAlign: 'center', background: '#f8fafc', borderRadius: '0.75rem', padding: '0.75rem' }}>
                                <img
                                    src={apiAssetUrl(selected.artworkPath)}
                                    alt={`QR code for ${selected.label}`}
                                    style={{ width: 180, height: 180, maxWidth: '100%' }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <a className="db-btn db-btn-ghost" style={{ textDecoration: 'none' }} href={selected.publicUrl} target="_blank" rel="noreferrer">Open link</a>
                                <button className="db-btn db-btn-ghost" onClick={() => void navigator.clipboard.writeText(selected.publicUrl)}>Copy link</button>
                                <a className="db-btn db-btn-ghost" style={{ textDecoration: 'none' }} href={apiAssetUrl(selected.artworkPngPath)} download>Download PNG</a>
                                <a className="db-btn db-btn-ghost" style={{ textDecoration: 'none' }} href={apiAssetUrl(selected.artworkPath)} download>Download SVG</a>
                            </div>

                            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                                <div><strong>Destination:</strong> {DESTINATION_LABELS[selected.destinationType] || selected.destinationType}</div>
                                <div style={{ marginTop: '0.2rem' }}><strong>Path:</strong> {selected.currentDynamicLink?.destinationPath || '—'}</div>
                                <div style={{ marginTop: '0.2rem' }}><strong>Last scan:</strong> {selected.lastScanAt ? new Date(selected.lastScanAt).toLocaleString() : 'Never'}</div>
                            </div>

                            {stats && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', fontSize: '0.75rem' }}>
                                    {[
                                        ['Scans', stats.scans],
                                        ['Impressions', stats.impressions],
                                        ['Clicks', stats.clicks],
                                        ['Leads', stats.leads],
                                        ['Sales', stats.conversions],
                                        ['Unique', stats.uniqueSessions],
                                    ].map(([label, value]) => (
                                        <div key={String(label)} style={{ background: '#f8fafc', borderRadius: '0.5rem', padding: '0.5rem' }}>
                                            <div style={{ color: '#64748b' }}>{label}</div>
                                            <div style={{ fontWeight: 800, fontSize: '1rem' }}>{String(value ?? 0)}</div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <button className="db-btn db-btn-ghost" onClick={test}>Test</button>
                                <button className="db-btn db-btn-ghost" onClick={() => setDestinationOpen(true)}>Change destination</button>
                                {selected.status !== 'active' && selected.status !== 'retired' && (
                                    <button className="db-btn db-btn-ghost" onClick={() => void lifecycle('activate')}>Activate</button>
                                )}
                                {selected.status === 'active' && (
                                    <button className="db-btn db-btn-ghost" onClick={() => void lifecycle('pause')}>Pause</button>
                                )}
                                {selected.status === 'paused' && (
                                    <button className="db-btn db-btn-ghost" onClick={() => void lifecycle('resume')}>Resume</button>
                                )}
                                {selected.status !== 'retired' && (
                                    <button className="db-btn db-btn-ghost" onClick={() => void lifecycle('retire')}>Retire</button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {createOpen && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 1000 }}>
                    <div className="db-card" style={{ width: '100%', maxWidth: 480 }}>
                        <h2 className="db-card-title">Create QR code</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Label
                                <input className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} />
                            </label>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Destination type
                                <select className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={form.destinationType} onChange={(event) => setForm({ ...form, destinationType: event.target.value, targetId: '' })}>
                                    {Object.entries(DESTINATION_LABELS).map(([key, label]) => (
                                        <option key={key} value={key}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Target
                                <select className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={form.targetId} onChange={(event) => setForm({ ...form, targetId: event.target.value })}>
                                    <option value="">Select a target</option>
                                    {targetOptions.map((option) => (
                                        <option key={option.id} value={option.id}>{option.name}</option>
                                    ))}
                                </select>
                            </label>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
                            <button className="db-btn db-btn-primary" onClick={() => void create()}>Create</button>
                        </div>
                    </div>
                </div>
            )}

            {destinationOpen && selected && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 1000 }}>
                    <div className="db-card" style={{ width: '100%', maxWidth: 480 }}>
                        <h2 className="db-card-title">Change destination</h2>
                        <p style={{ margin: '0 0 0.75rem', color: '#64748b', fontSize: '0.8rem' }}>
                            The public code stays the same. A new destination version is recorded in the audit trail.
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Destination type
                                <select className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={changeForm.destinationType} onChange={(event) => setChangeForm({ ...changeForm, destinationType: event.target.value, targetId: '' })}>
                                    {Object.entries(DESTINATION_LABELS).map(([key, label]) => (
                                        <option key={key} value={key}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Target
                                <select className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={changeForm.targetId} onChange={(event) => setChangeForm({ ...changeForm, targetId: event.target.value })}>
                                    <option value="">Select a target</option>
                                    {changeTargetOptions.map((option) => (
                                        <option key={option.id} value={option.id}>{option.name}</option>
                                    ))}
                                </select>
                            </label>
                            <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                Reason
                                <input className="db-input" style={{ width: '100%', marginTop: '0.25rem' }} value={changeForm.reason} onChange={(event) => setChangeForm({ ...changeForm, reason: event.target.value })} />
                            </label>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setDestinationOpen(false)}>Cancel</button>
                            <button className="db-btn db-btn-primary" onClick={() => void changeDestination()}>Save destination</button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
