import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerDashboardPage() {
    const [data, setData] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi
            .dashboard()
            .then(setData)
            .catch((err) => setError(err?.message || 'Could not load your account'))
    }, [])

    return (
        <CustomerLayout title="My McomQLink">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading your account…</p>}
            {data && (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        {[
                            ['Followed businesses', data.counts.businessFollows, '/account/businesses'],
                            ['Followed groups', data.counts.groupFollows, '/account/groups'],
                            ['Unread', data.counts.unreadNotifications, '/account/notifications'],
                        ].map(([label, value, href]) => (
                            <Link key={String(label)} to={String(href)} className="db-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>{label}</div>
                                <div style={{ fontSize: '1.6rem', fontWeight: 900 }}>{value as number}</div>
                            </Link>
                        ))}
                    </div>

                    <section style={{ marginBottom: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.75rem' }}>Discover campaigns</h2>
                            <Link to="/account/discover" style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700 }}>View all</Link>
                        </div>
                        <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>
                            Browse active campaigns from the businesses and groups you follow.
                        </p>
                    </section>

                    <section>
                        <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.75rem' }}>Recent notifications</h2>
                        {data.recentNotifications?.length ? (
                            <div style={{ display: 'grid', gap: '0.5rem' }}>
                                {data.recentNotifications.map((n: any) => (
                                    <div key={n.id} className="db-card" style={{ padding: '0.75rem' }}>
                                        <strong style={{ fontSize: '0.85rem' }}>{n.title}</strong>
                                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>{n.body}</p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>No notifications yet.</p>
                        )}
                    </section>
                </>
            )}
        </CustomerLayout>
    )
}
