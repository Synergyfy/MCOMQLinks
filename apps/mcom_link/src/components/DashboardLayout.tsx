import { useState, useEffect, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMembership } from '../context/MembershipContext'
import { clearSession } from '../api/session'
import SkipLink from './SkipLink'
import '../styles/dashboard.css'

interface DashboardLayoutProps {
    children: ReactNode
    title: string
}

const NavIcon = ({ type, size = 20 }: { type: string; size?: number }) => {
    switch (type) {
        case 'home':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
        case 'offers':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="9" y1="2" x2="9" y2="6" /><line x1="15" y1="2" x2="15" y2="6" /></svg>
        case 'catalog':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>
        case 'participation':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>
        case 'campaigns':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></svg>
        case 'qr':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="5" height="5" x="3" y="3" rx="1" /><rect width="5" height="5" x="16" y="3" rx="1" /><rect width="5" height="5" x="3" y="16" rx="1" /><path d="M21 16h-3a2 2 0 0 0-2 2v3" /><path d="M21 21v.01" /><path d="M12 7v3a2 2 0 0 1-2 2H7" /><path d="M3 12h.01" /><path d="M12 3h.01" /><path d="M12 16v.01" /><path d="M16 12h1" /><path d="M21 12v.01" /><path d="M12 21v-1" /></svg>
        case 'analytics':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="20" x2="12" y2="10" /><line x1="18" y1="20" x2="18" y2="4" /><line x1="6" y1="20" x2="6" y2="16" /></svg>
        case 'support':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M8 12h.01" /><path d="M12 12h.01" /><path d="M16 12h.01" /></svg>
        case 'settings':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.1a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></svg>
        case 'billing':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" /></svg>
        case 'logout':
            return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
        default:
            return null
    }
}

export default function DashboardLayout({ children, title }: DashboardLayoutProps) {
    const location = useLocation()
    const navigate = useNavigate()
    const [isSidebarOpen, setIsSidebarOpen] = useState(false)

    const {
        profile,
        effectivePlanName,
        effectiveStatus,
        isExpired,
        isPlanless,
        loading: membershipLoading,
    } = useMembership()

    let storedUser: { name?: string } | null = null;
    try {
        const storedUserStr = localStorage.getItem('user');
        storedUser = storedUserStr ? JSON.parse(storedUserStr) : null;
    } catch {
        storedUser = null;
    }

    // ACTIVE PROTECTION: Redirect to billing if trying to access a locked page directly via URL
    useEffect(() => {
        if (!membershipLoading && isPlanless) {
            const unlockedPaths = ['/dashboard/billing'];
            const isCurrentlyOnLockedPath = !unlockedPaths.includes(location.pathname);
            
            if (isCurrentlyOnLockedPath && location.pathname.startsWith('/dashboard')) {
                navigate('/dashboard/billing?first_time=true');
            }
        }
    }, [isPlanless, membershipLoading, location.pathname, navigate])

    const handleLogout = () => {
        clearSession()
        navigate('/login')
    }

    const navItems = [
        { label: 'Overview', path: '/dashboard', icon: 'home' },
        { label: 'Products & Services', path: '/dashboard/products', icon: 'catalog' },
        { label: 'Promotions', path: '/dashboard/offers', icon: 'offers' },
        { label: 'Participations', path: '/dashboard/participation', icon: 'participation' },
        { label: 'Campaigns', path: '/dashboard/campaigns', icon: 'campaigns' },
        { label: 'QR & Links', path: '/dashboard/qr-codes', icon: 'qr' },
        { label: 'Performance', path: '/dashboard/analytics', icon: 'analytics' },
        { label: 'Support', path: '/dashboard/support', icon: 'settings' },
        { label: 'Notifications', path: '/dashboard/notifications', icon: 'offers' },
        { label: 'Audit history', path: '/dashboard/audit', icon: 'analytics' },
        { label: 'Plans & Billing', path: '/dashboard/billing', icon: 'billing' },
        { label: 'Settings', path: '/dashboard/settings', icon: 'settings' },
    ]

    // Short labels for bottom tab bar
    const tabLabels: Record<string, string> = {
        'Overview': 'Home',
        'Products & Services': 'Catalog',
        'Promotions': 'Promos',
        'Participations': 'Rotators',
        'Campaigns': 'Campaigns',
        'Performance': 'Stats',
        'Plans & Billing': 'Billing',
        'Settings': 'Settings',
    }

    const brandName = profile.name || 'My Business'
    const contactName = profile.ownerName || storedUser?.name || 'Business User'
    const logoSource = profile.logoUrl || 'https://images.unsplash.com/photo-1541101767792-f9b2b1c4f127?w=100&h=100&fit=crop'

    return (
        <div className="db-container">
            <SkipLink />
            {/* Sidebar Overlay */}
            <div
                className={`db-sidebar-overlay ${isSidebarOpen ? 'active' : ''}`}
                onClick={() => setIsSidebarOpen(false)}
            />

            {/* Sidebar Drawer */}
            <aside className={`db-sidebar ${isSidebarOpen ? 'open' : ''}`}>
                <div className="db-sidebar-header">
                    <Link to="/" className="db-logo" style={{ textDecoration: 'none', color: 'inherit' }}>
                        MCOMQ<span>.LINKS</span>
                    </Link>
                    {/* Close button inside sidebar for mobile */}
                    <button
                        className="db-menu-toggle"
                        onClick={() => setIsSidebarOpen(false)}
                        style={{ marginLeft: 'auto', marginRight: 0 }}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                    </button>
                </div>

                <nav className="db-nav">
                    {navItems.map((item) => {
                        const isMandatoryUnlocked = item.label === 'Plans & Billing';
                        const isLocked = isPlanless && !isMandatoryUnlocked;

                        return (
                            <Link
                                key={item.path}
                                to={isLocked ? '#' : item.path}
                                className={`db-nav-link ${location.pathname === item.path ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                                onClick={(e) => {
                                    if (isLocked) {
                                        e.preventDefault();
                                        return;
                                    }
                                    setIsSidebarOpen(false);
                                }}
                                style={isLocked ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                            >
                                <span className="db-nav-icon">
                                    <NavIcon type={item.icon} />
                                </span>
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    {item.label}
                                    {isLocked && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>}
                                </span>
                            </Link>
                        );
                    })}
                </nav>

                <div className="db-sidebar-footer">
                    <button
                        onClick={handleLogout}
                        className="db-nav-link"
                        style={{ background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', marginTop: 'auto', marginBottom: '1rem', color: '#ef4444' }}
                    >
                        <span className="db-nav-icon" style={{ color: '#ef4444' }}>
                            <NavIcon type="logout" />
                        </span>
                        <span>Log Out</span>
                    </button>

                    <Link 
                        to={isPlanless ? '#' : "/dashboard/settings"} 
                        className={`db-user-card ${isPlanless ? 'locked' : ''}`} 
                        style={{ textDecoration: 'none', color: 'inherit', opacity: isPlanless ? 0.7 : 1, cursor: isPlanless ? 'not-allowed' : 'pointer' }} 
                        onClick={(e) => isPlanless ? e.preventDefault() : setIsSidebarOpen(false)}
                    >
                        <img src={logoSource} alt={brandName} className="db-user-avatar" />
                        <div className="db-user-info">
                            <div className="db-user-name">{contactName}</div>
                            <div className="db-user-role" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <span>{brandName}</span>
                                {effectivePlanName && (
                                    <span style={{
                                        fontSize: '0.65rem',
                                        fontWeight: 800,
                                        background: isExpired ? '#ef4444' : '#2563eb',
                                        color: '#ffffff',
                                        padding: '0.1rem 0.4rem',
                                        borderRadius: '0.25rem',
                                        letterSpacing: '0.02em',
                                    }}>
                                        {effectivePlanName}
                                    </span>
                                )}
                            </div>
                        </div>
                    </Link>
                </div>
            </aside>

            {/* Main Content Area */}
            <main id="main-content" className="db-main">
                <header className="db-header">
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <button
                            className="db-menu-toggle"
                            onClick={() => setIsSidebarOpen(true)}
                        >
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
                        </button>
                        <h1 className="db-page-title">{title}</h1>
                    </div>

                    <div className="db-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {effectivePlanName && (
                            <Link
                                to="/dashboard/billing"
                                style={{
                                    textDecoration: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem',
                                    padding: '0.3rem 0.75rem',
                                    borderRadius: '999px',
                                    fontSize: '0.75rem',
                                    fontWeight: 800,
                                    background: isExpired ? '#fef2f2' : 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
                                    color: isExpired ? '#dc2626' : '#1d4ed8',
                                    border: isExpired ? '1px solid #fecaca' : '1px solid #bfdbfe',
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                }}
                                title="View Subscription Details"
                            >
                                <span>{isExpired ? '⚠️' : '⚡'}</span>
                                <span>{effectivePlanName}</span>
                            </Link>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>Status:</span>
                            <span className={`db-badge ${
                                effectiveStatus === 'active' ? 'db-badge-approved' : 
                                effectiveStatus === 'expired' || effectiveStatus === 'suspended' ? 'db-badge-expired' : 'db-badge-pending'
                            }`}>
                                {effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
                            </span>
                        </div>

                        <button className="db-btn db-btn-ghost" style={{ padding: '0.5rem' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
                        </button>
                    </div>
                </header>

                {/* Subscription Expired Warning Banner */}
                {isExpired && (
                    <div style={{
                        background: 'linear-gradient(90deg, #fef2f2 0%, #fff1f2 100%)',
                        borderBottom: '1px solid #fecaca',
                        padding: '0.85rem 1.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        flexWrap: 'wrap',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#991b1b', fontSize: '0.875rem', fontWeight: 600 }}>
                            <span style={{ fontSize: '1.2rem' }}>⚠️</span>
                            <span>
                                <strong>Subscription Expired:</strong> Your plan has lapsed and offers are paused from rotation. Renew your package to restore visibility.
                            </span>
                        </div>
                        <Link
                            to="/dashboard/billing"
                            style={{
                                background: '#dc2626',
                                color: '#ffffff',
                                padding: '0.45rem 1rem',
                                borderRadius: '0.5rem',
                                fontWeight: 800,
                                fontSize: '0.8rem',
                                textDecoration: 'none',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            Renew Package →
                        </Link>
                    </div>
                )}

                <section className="db-content">
                    {children}
                </section>
            </main>

            {/* Mobile Bottom Tab Bar */}
            <nav className="db-bottom-nav">
                <div className="db-bottom-nav-inner">
                    {navItems.map((item) => {
                        const isMandatoryUnlocked = item.label === 'Plans & Billing';
                        const isLocked = isPlanless && !isMandatoryUnlocked;

                        return (
                            <Link
                                key={item.path}
                                to={isLocked ? '#' : item.path}
                                className={`db-bottom-tab ${location.pathname === item.path ? 'active' : ''} ${isLocked ? 'locked' : ''}`}
                                onClick={(e) => {
                                    if (isLocked) {
                                        e.preventDefault();
                                        return;
                                    }
                                }}
                                style={isLocked ? { opacity: 0.5, cursor: 'not-allowed' } : {}}
                            >
                                <span className="db-bottom-tab-icon">
                                    <NavIcon type={item.icon} size={18} />
                                    {isLocked && <div style={{ position: 'absolute', top: -4, right: -4, background: '#64748b', color: 'white', borderRadius: '50%', width: 14, height: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8 }}><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></div>}
                                </span>
                                {tabLabels[item.label] || item.label}
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    )
}
