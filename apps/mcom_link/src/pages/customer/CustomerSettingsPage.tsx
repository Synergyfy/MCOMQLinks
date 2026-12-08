import { useEffect, useState } from 'react'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'
import { api } from '../../api/apiClient'

interface ProfileLinkResponse {
    url: string
}

export default function CustomerSettingsPage() {
    const [me, setMe] = useState<any>(null)
    const [accountOptIn, setAccountOptIn] = useState(true)
    const [profileUrl, setProfileUrl] = useState('')
    const [saved, setSaved] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        Promise.allSettled([
            customerApi.me(),
            api.get<ProfileLinkResponse>('/auth/mcom/profile-url'),
        ])
            .then(([meResult, linkResult]) => {
                if (meResult.status === 'rejected') {
                    throw meResult.reason
                }
                setMe(meResult.value)
                setAccountOptIn(Boolean(meResult.value.consent?.account))
                if (linkResult.status === 'fulfilled') {
                    setProfileUrl(linkResult.value.url)
                }
            })
            .catch((err) => setError(err?.message))
    }, [])

    const save = async (event: React.FormEvent) => {
        event.preventDefault()
        setError(null)
        try {
            // Only local communication preferences are editable here. The
            // canonical customer profile lives in MCOM Central.
            const data = await customerApi.updateMe({ accountOptIn })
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
                <div className="db-card" style={{ padding: '1rem', maxWidth: '520px' }}>
                    <div
                        style={{
                            padding: '0.9rem',
                            borderRadius: '0.6rem',
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            marginBottom: '1rem',
                        }}
                    >
                        <p style={{ margin: '0 0 0.6rem', color: '#475569', fontSize: '0.88rem' }}>
                            Your name and account details are managed in MCOM Central.
                        </p>
                        {profileUrl ? (
                            <a
                                href={profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="db-btn db-btn-primary"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', textDecoration: 'none' }}
                            >
                                Edit profile on MCOM Central
                                <span aria-hidden="true">↗</span>
                            </a>
                        ) : (
                            <span style={{ color: '#64748b', fontSize: '0.82rem' }}>
                                The MCOM Central profile editor link is temporarily unavailable.
                            </span>
                        )}
                    </div>

                    <form onSubmit={save}>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.3rem' }}>Email</label>
                        <input value={me.email || ''} disabled style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', marginBottom: '0.9rem', background: '#f8fafc' }} />
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, marginBottom: '0.3rem' }}>Display name</label>
                        <input value={me.displayName || ''} disabled style={{ width: '100%', padding: '0.65rem', borderRadius: '0.5rem', border: '1px solid #e2e8f0', marginBottom: '0.9rem', background: '#f8fafc' }} />
                        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.82rem', marginBottom: '1rem' }}>
                            <input type="checkbox" checked={accountOptIn} onChange={(e) => setAccountOptIn(e.target.checked)} />
                            Send me essential account messages
                        </label>
                        <button type="submit" className="db-btn db-btn-primary">Save preferences</button>
                        {saved && <span style={{ marginLeft: '0.75rem', color: '#15803d', fontSize: '0.8rem', fontWeight: 700 }}>Saved</span>}
                    </form>
                </div>
            )}
        </CustomerLayout>
    )
}
