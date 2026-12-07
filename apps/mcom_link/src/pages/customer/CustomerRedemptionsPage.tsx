import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerRedemptionsPage() {
    const [rows, setRows] = useState<any[] | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi.redemptions().then(setRows).catch((err) => setError(err?.message))
    }, [])

    return (
        <CustomerLayout title="Redemptions">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!rows && !error && <p style={{ color: '#64748b' }}>Loading redemptions…</p>}
            {rows && rows.length === 0 && <p style={{ color: '#64748b' }}>You have not redeemed a coupon yet.</p>}
            {rows && rows.length > 0 && (
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                    {rows.map((row) => (
                        <div key={row.id} className="db-card" style={{ padding: '0.9rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                            <div>
                                <strong style={{ fontSize: '0.9rem' }}>{row.offer?.headline || row.offer?.title || 'Coupon'}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{row.offer?.businessName}</div>
                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{new Date(row.redeemedAt).toLocaleString()}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontFamily: 'monospace', fontWeight: 900 }}>{row.code}</div>
                                <span style={{ fontSize: '0.7rem', fontWeight: 800, color: row.status === 'voided' ? '#b91c1c' : '#15803d' }}>
                                    {row.status}
                                </span>
                            </div>
                            {row.offer?.id && (
                                <Link to={`/offer/${row.offer.id}`} style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700, alignSelf: 'center' }}>
                                    Open offer
                                </Link>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </CustomerLayout>
    )
}
