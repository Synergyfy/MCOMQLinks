import { useEffect, useState } from 'react'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerSettingsPage() {
    const [me, setMe] = useState<any>(null)
    const [displayName, setDisplayName] = useState('')
    const [accountOptIn, setAccountOptIn] = useState(true)
    const [saved, setSaved] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi
            .me()
            .then((data) => {
                setMe(data)
                setDisplayName(data.displayName || '')
                setAccountOptIn(Boolean(data.consent?.account))
            })
            .catch((err) => setError(err?.message))
    }, [])

    const save = async (event: React.FormEvent) => {
        event.preventDefault()
        setError(null)
        try {
            const data = await customerApi.updateMe({ displayName, accountOptIn })
            setMe(data)
            setSaved(true)
            setTimeout(() => setSaved(false), 2500)
        } catch (err: any) {
            setError(err?.message || 'Could not save settings')
        }
    }

    return (
        <CustomerLayout title="Account settings">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!me && !error && <p style={{ color: '#64748b' }}>Loading settings…</p>}
            {me && (
                <form onSubmit={save} className="db-card" style={{ padding: '1rem', maxWidth: '520px' }}>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.3rem' }}>Email</label>
                    <input value={me.email || ''} disabled style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', marginBottom: '0.9rem', background: '#f8fafc' }} />
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.3rem' }}>Display name</label>
                    <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', marginBottom: '0.9rem' }} />
                    <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.82rem', marginBottom: '1rem' }}>
                        <input type="checkbox" checked={accountOptIn} onChange={(e) => setAccountOptIn(e.target.checked)} />
                        Send me essential account messages
                    </label>
                    <button type="submit" className="db-btn db-btn-primary">Save changes</button>
                    {saved && <span style={{ marginLeft: '0.75rem', color: '#15803d', fontSize: '0.8rem', fontWeight: 700 }}>Saved</span>}
                </form>
            )}
        </CustomerLayout>
    )
}
