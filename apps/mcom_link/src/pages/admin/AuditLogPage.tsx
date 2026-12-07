import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import { adminApi } from '../../api/core'

interface AuditRow {
    id: string
    actorId?: string | null
    actorRole?: string | null
    actorName?: string | null
    action: string
    entityType: string
    entityId?: string | null
    entityLabel?: string | null
    businessId?: string | null
    businessName?: string | null
    createdAt: string
}

function formatEntityType(value: string) {
    return value
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .replace(/^\w/, (letter) => letter.toUpperCase())
}

export default function AuditLogPage() {
    const [rows, setRows] = useState<AuditRow[]>([])
    const [businesses, setBusinesses] = useState<Array<{ id: string; name: string }>>([])
    const [entityType, setEntityType] = useState('')
    const [businessId, setBusinessId] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        adminApi.businesses
            .list()
            .then((data) => setBusinesses(data.map((row) => ({ id: row.id, name: row.name }))))
            .catch(() => undefined)
    }, [])

    const load = async () => {
        try {
            setLoading(true)
            const data = await adminApi.auditLogs.list(businessId || undefined, entityType || undefined)
            setRows(data as unknown as AuditRow[])
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        const timer = window.setTimeout(() => void load(), 200)
        return () => window.clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [entityType, businessId])

    return (
        <AdminLayout title="Audit History">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title">Sensitive mutation history</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
                    Approvals, content changes, pauses and campaign decisions are recorded append-only.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
                    <label className="db-form-group">
                        <span className="db-label">Entity type</span>
                        <select className="db-input" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
                            <option value="">All</option>
                            <option value="PromotionalItem">Promotions</option>
                            <option value="CampaignRequest">Campaign requests</option>
                            <option value="BusinessProduct">Products</option>
                            <option value="BusinessService">Services</option>
                            <option value="BusinessProfile">Businesses</option>
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Business</span>
                        <select className="db-input" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
                            <option value="">All businesses</option>
                            {businesses.map((business) => (
                                <option key={business.id} value={business.id}>{business.name}</option>
                            ))}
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
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading audit history…</div>
            ) : (
                <div className="db-table-wrapper">
                    <table className="db-table">
                        <thead>
                            <tr><th>When</th><th>Action</th><th>Entity</th><th>Actor</th><th>Business</th></tr>
                        </thead>
                        <tbody>
                            {rows.map((row) => (
                                <tr key={row.id}>
                                    <td style={{ fontSize: '0.78rem', whiteSpace: 'nowrap' }}>{new Date(row.createdAt).toLocaleString()}</td>
                                    <td style={{ fontWeight: 700, fontSize: '0.82rem' }}>{row.action}</td>
                                    <td style={{ fontSize: '0.78rem' }}>
                                        <strong>{row.entityLabel ?? formatEntityType(row.entityType)}</strong>
                                        {row.entityLabel && <div className="db-help" style={{ marginTop: '0.1rem' }}>{formatEntityType(row.entityType)}</div>}
                                    </td>
                                    <td style={{ fontSize: '0.78rem' }}>
                                        {row.actorName || row.actorRole || 'System'}
                                        {row.actorName && row.actorRole && <div className="db-help" style={{ marginTop: '0.1rem' }}>{row.actorRole}</div>}
                                    </td>
                                    <td style={{ fontSize: '0.78rem', color: '#64748b' }}>{row.businessName ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {rows.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>No audit records match this filter.</div>}
                </div>
            )}
        </AdminLayout>
    )
}
