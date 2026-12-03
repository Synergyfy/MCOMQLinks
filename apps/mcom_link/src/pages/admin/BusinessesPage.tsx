import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'

interface BusinessRow {
    id: string
    name: string
    contactEmail: string
    contactPhone?: string | null
    borough?: string | null
    city?: string | null
    postcode?: string | null
    plan: string
    subscriptionStatus: string
    status: string
    highStreet?: { id: string; name: string } | null
    assignments?: Array<{
        id: string
        role: string
        isPrimary: boolean
        user?: { id: string; name?: string; email: string }
    }>
    _count?: Record<string, number>
}

export default function BusinessesPage() {
    const [rows, setRows] = useState<BusinessRow[]>([])
    const [search, setSearch] = useState('')
    const [status, setStatus] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const load = async () => {
        try {
            setLoading(true)
            setRows((await adminApi.businesses.list(search, status)) as BusinessRow[])
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        const timer = window.setTimeout(() => void load(), 250)
        return () => window.clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, status])

    const toggleStatus = async (business: BusinessRow) => {
        const next = business.status === 'suspended' ? 'active' : 'suspended'
        if (!window.confirm(`${next === 'suspended' ? 'Suspend' : 'Reactivate'} ${business.name}?`)) return
        try {
            await adminApi.businesses.update(business.id, {
                status: next,
                subscriptionStatus: next,
            })
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="Businesses">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <label className="db-form-group" style={{ flex: '1 1 280px' }}>
                        <span className="db-label">Search</span>
                        <input className="db-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email or phone" />
                    </label>
                    <label className="db-form-group" style={{ flex: '0 0 180px' }}>
                        <span className="db-label">Status</span>
                        <select className="db-input" value={status} onChange={(e) => setStatus(e.target.value)}>
                            <option value="">All</option>
                            <option value="active">Active</option>
                            <option value="suspended">Suspended</option>
                            <option value="pending">Pending</option>
                            <option value="archived">Archived</option>
                        </select>
                    </label>
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading businesses…</div>
            ) : (
                <div className="db-table-wrapper">
                    <table className="db-table">
                        <thead>
                            <tr>
                                <th>Business</th>
                                <th>High Street</th>
                                <th>Team</th>
                                <th>Content</th>
                                <th>Status</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((business) => (
                                <tr key={business.id}>
                                    <td>
                                        <div style={{ fontWeight: 800 }}>{business.name}</div>
                                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{business.contactEmail}</div>
                                    </td>
                                    <td style={{ fontSize: '0.85rem' }}>
                                        {business.highStreet?.name || <span style={{ color: '#94a3b8' }}>Not linked</span>}
                                    </td>
                                    <td style={{ fontSize: '0.8rem' }}>
                                        {business.assignments?.length
                                            ? business.assignments.map((a) => (
                                                <div key={a.id}>{a.user?.name || a.user?.email} <span style={{ color: '#94a3b8' }}>({a.role.replace('_', ' ')})</span></div>
                                            ))
                                            : <span style={{ color: '#94a3b8' }}>Unassigned</span>}
                                    </td>
                                    <td style={{ fontSize: '0.8rem', color: '#475569' }}>
                                        {business._count?.promotionalItems ?? 0} promotions<br />
                                        {business._count?.products ?? 0} products · {business._count?.services ?? 0} services
                                    </td>
                                    <td><StatusBadge status={business.status} /></td>
                                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.75rem', color: business.status === 'suspended' ? '#166534' : '#b91c1c' }} onClick={() => void toggleStatus(business)}>
                                            {business.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {rows.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>No businesses match this filter.</div>
                    )}
                </div>
            )}
        </AdminLayout>
    )
}
