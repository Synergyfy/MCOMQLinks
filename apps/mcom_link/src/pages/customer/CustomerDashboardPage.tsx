import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import CustomerOfferCard from '../../components/CustomerOfferCard'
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
        <CustomerLayout title="My MCOMLinks">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading your account…</p>}
            {data && (
                <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem', marginBottom: '1.5rem' }}>
                        {[
                            ['Saved offers', data.counts.savedOffers, '/account/saved'],
                            ['Coupons', data.counts.redemptions, '/account/coupons'],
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
                            <h2 style={{ fontSize: '1.05rem', margin: '0 0 0.75rem' }}>Recently saved</h2>
                            <Link to="/account/saved" style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700 }}>View all</Link>
                        </div>
                        {data.recentSavedOffers?.length ? (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.75rem' }}>
                                {data.recentSavedOffers.map((offer: any) => (
                                    <CustomerOfferCard key={offer.id} offer={offer} />
                                ))}
                            </div>
                        ) : (
                            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>
                                Nothing saved yet. <Link to="/account/discover">Discover offers</Link>.
                            </p>
                        )}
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
