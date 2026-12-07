import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getSessionUser } from '../api/customer'
import { clearSession } from '../api/session'
import SkipLink from './SkipLink'

const navItems = [
    { label: 'Overview', path: '/account' },
    { label: 'Discover offers', path: '/account/discover' },
    { label: 'Saved offers', path: '/account/saved' },
    { label: 'My coupons', path: '/account/coupons' },
    { label: 'Redemptions', path: '/account/redemptions' },
    { label: 'My activity', path: '/account/activity' },
    { label: 'Followed businesses', path: '/account/businesses' },
    { label: 'My groups', path: '/account/groups' },
    { label: 'Notifications', path: '/account/notifications' },
    { label: 'Privacy', path: '/account/privacy' },
    { label: 'Settings', path: '/account/settings' },
]

export default function CustomerLayout({
    title,
    children,
}: {
    title: string
    children: ReactNode
}) {
    const location = useLocation()
    const navigate = useNavigate()
    const [open, setOpen] = useState(false)
    const user = getSessionUser()

    const logout = () => {
        clearSession()
        navigate('/')
    }

    return (
        <div className="db-container">
            <SkipLink />
            <div
                className={`db-sidebar-overlay ${open ? 'active' : ''}`}
                onClick={() => setOpen(false)}
            />
            <aside className={`db-sidebar ${open ? 'open' : ''}`}>
                <div className="db-sidebar-header">
                    <Link to="/" className="db-logo" style={{ textDecoration: 'none', color: 'inherit' }}>
                        MCOMQ<span>.LINKS</span>
                    </Link>
                    <button
                        className="db-menu-toggle"
                        onClick={() => setOpen(false)}
                        style={{ marginLeft: 'auto', marginRight: 0 }}
                        aria-label="Close menu"
                    >
                        ×
                    </button>
                </div>
                <nav className="db-nav">
                    {navItems.map((item) => (
                        <Link
                            key={item.path}
                            to={item.path}
                            className={`db-nav-link ${location.pathname === item.path ? 'active' : ''}`}
                            onClick={() => setOpen(false)}
                        >
                            <span className="db-nav-icon">•</span>
                            <span>{item.label}</span>
                        </Link>
                    ))}
                </nav>
                <div className="db-sidebar-footer">
                    <button
                        onClick={logout}
                        className="db-nav-link"
                        style={{ background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', color: '#ef4444' }}
                    >
                        <span className="db-nav-icon">↩</span>
                        <span>Log out</span>
                    </button>
                    <div className="db-user-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                        <div className="db-user-info">
                            <div className="db-user-name">{user?.name || 'Customer'}</div>
                            <div className="db-user-role">{user?.email || ''}</div>
                        </div>
                    </div>
                </div>
            </aside>

            <main id="main-content" className="db-main">
                <header className="db-header">
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <button className="db-menu-toggle" onClick={() => setOpen(true)} aria-label="Open menu">
                            ☰
                        </button>
                        <h1 className="db-page-title">{title}</h1>
                    </div>
                    <div className="db-header-actions" style={{ display: 'flex', gap: '0.5rem' }}>
                        <Link
                            to="/account/discover"
                            className="db-btn db-btn-primary"
                            style={{ textDecoration: 'none', fontSize: '0.78rem' }}
                        >
                            Discover offers
                        </Link>
                    </div>
                </header>
                <div style={{ padding: '1.25rem 1.5rem 3rem', maxWidth: '1100px', margin: '0 auto', width: '100%' }}>
                    {children}
                </div>
            </main>
        </div>
    )
}
