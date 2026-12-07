import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerCouponsPage() {
    const [data, setData] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi.coupons().then(setData).catch((err) => setError(err?.message))
    }, [])

    const section = (title: string, rows: any[]) => (
        <section style={{ marginBottom: '1.5rem' }}>
            <h2 style={{ fontSize: '1rem', margin: '0 0 0.6rem' }}>{title}</h2>
            {rows.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.82rem' }}>Nothing here.</p>
            ) : (
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                    {rows.map((row) => (
                        <div key={row.couponId} className="db-card" style={{ padding: '0.9rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                            <div>
                                <div style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: 800 }}>{row.offer?.businessName}</div>
                                <strong style={{ fontSize: '0.9rem' }}>{row.offer?.headline || row.offer?.title}</strong>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>{row.terms || row.offer?.offerTerms || 'See offer terms'}</p>
                                <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                                    {row.remainingForCustomer} use(s) remaining for you
                                    {row.remainingGlobal != null ? ` · ${row.remainingGlobal} left in total` : ''}
                                </p>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontFamily: 'monospace', fontSize: '1.1rem', fontWeight: 900 }}>{row.code}</div>
                                <Link to={`/offer/${row.offer?.id}`} style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700 }}>
                                    Open offer
                                </Link>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </section>
    )

    return (
        <CustomerLayout title="My coupons">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading coupons…</p>}
            {data && (
                <>
                    {section('Available', data.available || [])}
                    {section('Used', data.used || [])}
                    {section('Expired', data.expired || [])}
                </>
            )}
        </CustomerLayout>
    )
}
