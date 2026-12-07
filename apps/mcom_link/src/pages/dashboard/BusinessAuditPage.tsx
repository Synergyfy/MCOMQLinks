import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import { businessAuditApi } from '../../api/customer'

function formatEntityType(value: string) {
    return value
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .replace(/^\w/, (letter) => letter.toUpperCase())
}

export default function BusinessAuditPage() {
    const [rows, setRows] = useState<any[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [filter, setFilter] = useState('all')

    useEffect(() => {
        businessAuditApi
            .list(filter)
            .then(setRows)
            .catch((err) => setError(err?.message))
    }, [filter])

    return (
        <DashboardLayout title="Audit history">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            <div style={{ marginBottom: '0.75rem' }}>
                <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ padding: '0.5rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}>
                    <option value="all">All activity</option>
                    <option value="PromotionalItem">Promotions</option>
                    <option value="Approval">Approvals</option>
                    <option value="Campaign">Campaigns</option>
                    <option value="SupportThread">Support</option>
                    <option value="BusinessProfile">Profile</option>
                </select>
            </div>
            {!rows && !error && <p style={{ color: '#64748b' }}>Loading audit history…</p>}
            {rows && rows.length === 0 && <p style={{ color: '#64748b' }}>No audit entries yet.</p>}
            {rows && (
                <div style={{ display: 'grid', gap: '0.4rem' }}>
                    {rows.map((row) => (
                        <div key={row.id} className="db-card" style={{ padding: '0.7rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                            <div>
                                <strong style={{ fontSize: '0.82rem' }}>{row.action.replaceAll('_', ' ')}</strong>
                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{formatEntityType(row.entityType)}</div>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textAlign: 'right' }}>
                                <div>{row.actorRole || 'system'}</div>
                                <div>{new Date(row.createdAt).toLocaleString()}</div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </DashboardLayout>
    )
}
