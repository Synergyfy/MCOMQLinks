import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardLayout from '../../components/DashboardLayout'
import { api } from '../../api/apiClient'

export default function BusinessNotificationsPage() {
    const [rows, setRows] = useState<any[] | null>(null)
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        api.get<any[]>('/notifications').then(setRows).catch((err) => setError(err?.message))
    }

    useEffect(load, [])

    return (
        <DashboardLayout title="Notifications">
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
                <button
                    className="db-btn db-btn-ghost"
                    onClick={async () => {
                        await api.patch('/notifications/read-all', {}).catch(() => undefined)
                        load()
                    }}
                >
                    Mark all read
                </button>
            </div>
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!rows && !error && <p style={{ color: '#64748b' }}>Loading notifications…</p>}
            {rows && rows.length === 0 && <p style={{ color: '#64748b' }}>No notifications yet.</p>}
            {rows && rows.map((row) => (
                <div key={row.id} className="db-card" style={{ padding: '0.9rem', marginBottom: '0.5rem', opacity: row.readAt ? 0.65 : 1 }}>
                    <strong style={{ fontSize: '0.88rem' }}>{row.title}</strong>
                    <p style={{ margin: '0.2rem 0', fontSize: '0.78rem', color: '#64748b' }}>{row.body}</p>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        {row.link && <Link to={row.link} style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700 }}>Open</Link>}
                        {!row.readAt && (
                            <button
                                onClick={async () => {
                                    await api.patch(`/notifications/${row.id}/read`, {}).catch(() => undefined)
                                    load()
                                }}
                                style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '0.72rem', cursor: 'pointer' }}
                            >
                                Mark read
                            </button>
                        )}
                    </div>
                </div>
            ))}
        </DashboardLayout>
    )
}
