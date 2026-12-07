import { useEffect, useState } from 'react'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'
import { getConsentChoice, setConsentChoice } from '../../api/tracking'
import { clearSession } from '../../api/session'

export default function CustomerPrivacyPage() {
    const [consent, setConsent] = useState<any>(null)
    const [message, setMessage] = useState<string | null>(null)
    const [confirm, setConfirm] = useState('')
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        customerApi.consent().then(setConsent).catch((err) => setError(err?.message))
    }

    useEffect(load, [])

    const update = async (purpose: string, state: string) => {
        await customerApi.updateConsent(purpose, state)
        if (purpose === 'analytics') {
            setConsentChoice(state === 'granted' ? 'granted' : 'denied')
        }
        load()
    }

    const exportData = async () => {
        const data = await customerApi.exportData()
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `mcomlinks-account-${new Date().toISOString().slice(0, 10)}.json`
        link.click()
        URL.revokeObjectURL(url)
    }

    const remove = async () => {
        setError(null)
        try {
            await customerApi.deleteAccount(confirm)
            clearSession()
            setMessage('Your account has been deleted. Aggregate reporting remains anonymous.')
            window.location.href = '/'
        } catch (err: any) {
            setError(err?.message || 'Could not delete your account')
        }
    }

    return (
        <CustomerLayout title="Privacy and consent">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {message && <p style={{ color: '#15803d' }}>{message}</p>}
            {!consent && !error && <p style={{ color: '#64748b' }}>Loading privacy settings…</p>}
            {consent && (
                <>
                    <div className="db-card" style={{ padding: '1rem', marginBottom: '1rem' }}>
                        <h2 style={{ fontSize: '0.95rem', marginTop: 0 }}>Consent</h2>
                        {[
                            ['analytics', 'Privacy-safe analytics', 'Links offer views to your account so you can see your activity. Off by default.'],
                            ['marketing', 'Marketing messages', 'Promotional emails and notifications. Off by default.'],
                            ['account', 'Account messages', 'Redemption receipts and important account notices.'],
                        ].map(([purpose, title, description]) => {
                            const current = consent.current?.[purpose]
                            const granted = current === 'granted'
                            return (
                                <div key={purpose} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', padding: '0.7rem 0', borderTop: '1px solid #f1f5f9', flexWrap: 'wrap' }}>
                                    <div>
                                        <strong style={{ fontSize: '0.85rem' }}>{title}</strong>
                                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: '#64748b' }}>{description}</p>
                                    </div>
                                    <button
                                        onClick={() => update(purpose, granted ? 'withdrawn' : 'granted')}
                                        style={{ alignSelf: 'center', padding: '0.45rem 0.8rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', background: granted ? '#ecfdf5' : '#fff', color: granted ? '#15803d' : '#0f172a', fontWeight: 800, fontSize: '0.75rem', cursor: 'pointer' }}
                                    >
                                        {granted ? 'Granted' : 'Denied'}
                                    </button>
                                </div>
                            )
                        })}
                    </div>

                    <div className="db-card" style={{ padding: '1rem', marginBottom: '1rem' }}>
                        <h2 style={{ fontSize: '0.95rem', marginTop: 0 }}>Your data</h2>
                        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            Download everything MCOMLinks holds about your customer account. It excludes other customers and internal security hashes.
                        </p>
                        <button className="db-btn db-btn-primary" onClick={exportData}>Download my data (JSON)</button>
                    </div>

                    <div className="db-card" style={{ padding: '1rem', border: '1px solid #fecaca' }}>
                        <h2 style={{ fontSize: '0.95rem', marginTop: 0, color: '#b91c1c' }}>Delete my account</h2>
                        <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                            This removes your saved offers, follows, coupons and identity. Aggregate analytics stay anonymous.
                        </p>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <input
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                placeholder="Type DELETE"
                                aria-label="Type DELETE to confirm account deletion"
                                style={{ padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                            />
                            <button
                                className="db-btn db-btn-ghost"
                                disabled={confirm !== 'DELETE'}
                                onClick={remove}
                                style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                            >
                                Delete permanently
                            </button>
                        </div>
                    </div>
                    <p style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '1rem' }}>
                        Local consent choice: {getConsentChoice()}
                    </p>
                </>
            )}
        </CustomerLayout>
    )
}
