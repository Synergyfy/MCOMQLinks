import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import { adminCustomerApi } from '../../api/customer'

export default function AdminCustomersPage() {
    const [data, setData] = useState<any>(null)
    const [search, setSearch] = useState('')
    const [status, setStatus] = useState('all')
    const [detail, setDetail] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        adminCustomerApi
            .list({ search, status, page: 1, pageSize: 50 })
            .then(setData)
            .catch((err) => setError(err?.message))
    }

    useEffect(load, [status])

    return (
        <AdminLayout title="Customers">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email"
                    aria-label="Search customers by name or email"
                    style={{ padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', minWidth: '220px' }}
                />
                <button className="db-btn db-btn-primary" onClick={load}>Search</button>
                <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter customers by status" style={{ padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}>
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                </select>
            </div>

            {!data && !error && <p style={{ color: '#64748b' }}>Loading customers…</p>}
            {data && (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                    {data.items.map((row: any) => (
                        <div key={row.id} className="db-card" style={{ padding: '0.85rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div>
                                    <strong style={{ fontSize: '0.9rem' }}>{row.displayName || row.name || 'Customer'}</strong>
                                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{row.email}</div>
                                </div>
                                <div style={{ display: 'flex', gap: '1rem', fontSize: '0.75rem', color: '#64748b', flexWrap: 'wrap' }}>
                                    <span>{row.counts.savedOffers} saved</span>
                                    <span>{row.counts.businessFollows} follows</span>
                                    <span>{row.counts.redemptions} redemptions</span>
                                    <span style={{ fontWeight: 800, color: row.status === 'active' ? '#15803d' : '#b91c1c' }}>{row.status}</span>
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
                                <button className="db-btn db-btn-ghost" onClick={async () => setDetail(await adminCustomerApi.get(row.id))}>View</button>
                                <button
                                    className="db-btn db-btn-ghost"
                                    onClick={async () => {
                                        await adminCustomerApi.setStatus(row.id, row.status === 'suspended' ? 'active' : 'suspended', 'Admin toggle')
                                        load()
                                    }}
                                >
                                    {row.status === 'suspended' ? 'Restore' : 'Suspend'}
                                </button>
                                <button
                                    className="db-btn db-btn-ghost"
                                    onClick={async () => {
                                        const exported = await adminCustomerApi.exportData(row.id)
                                        const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' })
                                        const url = URL.createObjectURL(blob)
                                        const link = document.createElement('a')
                                        link.href = url
                                        link.download = `customer-${row.id}.json`
                                        link.click()
                                        URL.revokeObjectURL(url)
                                    }}
                                >
                                    Export
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {detail && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 100 }}>
                    <div className="db-card" style={{ background: '#fff', maxWidth: '720px', width: '100%', maxHeight: '85vh', overflow: 'auto', padding: '1rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                            <h2 style={{ margin: 0, fontSize: '1rem' }}>{detail.displayName || detail.user?.name || 'Customer'}</h2>
                            <button onClick={() => setDetail(null)} style={{ border: 'none', background: 'none', fontSize: '1.2rem', cursor: 'pointer' }}>×</button>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>{detail.user?.email}</p>
                        <h3 style={{ fontSize: '0.9rem' }}>Consent</h3>
                        <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                            {detail.consents?.slice(0, 8).map((c: any) => (
                                <div key={c.id}>{c.purpose}: {c.state} · {new Date(c.createdAt).toLocaleString()}</div>
                            ))}
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', margin: '0.5rem 0 1rem', flexWrap: 'wrap' }}>
                            <button
                                className="db-btn db-btn-ghost"
                                onClick={async () => {
                                    const reason = window.prompt('Reason for deleting this customer account?')
                                    if (reason === null) return
                                    await adminCustomerApi.remove(detail.id, reason)
                                    setDetail(null)
                                    load()
                                }}
                                style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                            >
                                Delete account
                            </button>
                        </div>
                        <h3 style={{ fontSize: '0.9rem' }}>Redemptions</h3>
                        {detail.redemptions?.length ? detail.redemptions.map((r: any) => (
                            <div key={r.id} style={{ fontSize: '0.78rem', color: '#475569', display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                                <span>{r.code} · {r.status}</span>
                                <button
                                    className="db-btn db-btn-ghost"
                                    style={{ fontSize: '0.7rem' }}
                                    onClick={async () => {
                                        await adminCustomerApi.voidRedemption(r.id, 'Admin void')
                                        setDetail(await adminCustomerApi.get(detail.id))
                                    }}
                                >
                                    Void
                                </button>
                            </div>
                        )) : <p style={{ fontSize: '0.8rem', color: '#64748b' }}>None</p>}
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
