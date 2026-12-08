import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api/apiClient'
import { saveSession } from '../../api/session'
import '../../styles/auth.css'

export default function CustomerLoginPage() {
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [email, setEmail] = useState('customer@mcomlinks.com')
    const [password, setPassword] = useState('password123')
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const next = searchParams.get('next') || '/account'
    const devEnabled = import.meta.env.VITE_CUSTOMER_DEV_LOGIN === 'true'

    const startSso = async () => {
        setLoading(true)
        setError(null)
        try {
            const result = await api.get<any>('/auth/mcom/login?intent=customer')
            if (!result?.authorizeUrl) throw new Error('Could not start sign-in')
            localStorage.setItem('mcom_login_next', next)
            window.location.href = result.authorizeUrl
        } catch (err: any) {
            setError(err?.message || 'Unable to reach Central Hub')
            setLoading(false)
        }
    }

    const devLogin = async (event: React.FormEvent) => {
        event.preventDefault()
        setLoading(true)
        setError(null)
        try {
            const result = await api.post<any>('/auth/customer/dev-login', {
                email,
                password,
            })
            saveSession({
                access_token: result.access_token,
                refresh_token: result.refresh_token,
                user: result.user,
            })
            navigate(next, { replace: true })
        } catch (err: any) {
            setError(err?.message || 'Customer sign-in failed')
            setLoading(false)
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-container">
                <div className="auth-sidebar">
                    <div>
                        <div className="logo" style={{ color: 'white', marginBottom: '2rem' }}>
                            MCOMQ<span style={{ opacity: 0.8 }}>.LINKS</span>
                        </div>
                        <h2>Your local campaigns,<br />all in one place.</h2>
                        <p>Follow independent businesses and groups, then discover their latest campaigns.</p>
                    </div>
                    <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>
                        &copy; 2026 MCOMQLINKS International.
                    </div>
                </div>

                <div className="auth-main">
                    <div className="auth-header">
                        <h1>Customer sign in</h1>
                        <p style={{ color: 'var(--auth-text-muted)', fontSize: '0.95rem' }}>
                            Sign in with your Central Hub consumer account. Browsing campaigns never requires an account.
                        </p>
                    </div>

                    {error && (
                        <div style={{ padding: '0.75rem', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>
                            {error}
                        </div>
                    )}

                    <button
                        className="auth-submit"
                        onClick={startSso}
                        disabled={loading}
                        style={{ marginTop: '1rem' }}
                    >
                        {loading ? 'Connecting…' : 'Continue with Central Hub'}
                    </button>

                    <Link
                        to="/account"
                        onClick={(event) => {
                            if (!localStorage.getItem('access_token')) {
                                event.preventDefault()
                                setError('Sign in first, or keep browsing for free.')
                            }
                        }}
                        style={{ display: 'block', textAlign: 'center', marginTop: '0.75rem', fontSize: '0.8rem', color: '#64748b' }}
                    >
                        Already signed in on this device?
                    </Link>

                    {devEnabled && (
                        <form onSubmit={devLogin} style={{ marginTop: '2rem', borderTop: '1px solid #e2e8f0', paddingTop: '1.25rem' }}>
                            <h3 style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>Local demo customer</h3>
                            <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 0 }}>
                                Dev-only. Seeded customer: customer@mcomlinks.com / password123
                            </p>
                            <input
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                type="email"
                                placeholder="Email"
                                aria-label="Customer email address"
                                style={{ width: '100%', padding: '0.7rem', marginBottom: '0.5rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                            />
                            <input
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                type="password"
                                placeholder="Password"
                                aria-label="Customer password"
                                style={{ width: '100%', padding: '0.7rem', marginBottom: '0.5rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                            />
                            <button type="submit" className="auth-submit" disabled={loading}>
                                Sign in as demo customer
                            </button>
                        </form>
                    )}

                    <p style={{ marginTop: '2rem', textAlign: 'center', fontSize: '0.85rem', color: 'var(--auth-text-muted)' }}>
                        Business? <Link to="/login" style={{ color: 'var(--auth-primary)', fontWeight: 700 }}>Business sign in</Link>
                    </p>
                    <p style={{ marginTop: '0.5rem', textAlign: 'center', fontSize: '0.8rem', color: 'var(--auth-text-muted)' }}>
                        <Link to="/privacy" style={{ color: 'var(--auth-primary)' }}>Privacy</Link>
                    </p>
                </div>
            </div>
        </div>
    )
}
