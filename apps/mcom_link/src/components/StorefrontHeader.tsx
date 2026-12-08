// StorefrontHeader — PRD STEP 3.1
// Brand logo (small) + Location/Campaign name

import { Link } from 'react-router-dom'
import { getSessionUser } from '../api/customer'

interface StorefrontHeaderProps {
    locationName: string
    campaignName: string
    exposureType?: string
}

export default function StorefrontHeader({ locationName, campaignName, exposureType }: StorefrontHeaderProps) {
    const user = getSessionUser()
    const accountHref =
        user?.role === 'CUSTOMER'
            ? '/account'
            : user?.role === 'BUSINESS'
              ? '/dashboard'
              : '/customer/login'

    return (
        <header className="sf-header">
            <div className="sf-header-inner">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    <div className="sf-logo" style={{ fontSize: '1.2rem' }}>
                        MCOMQ<span>.LINKS</span>
                    </div>
                    {exposureType && (
                        <div className={`sf-exposure-badge ${exposureType}`} style={{ position: 'relative', top: 0, left: 0, fontSize: '0.55rem', padding: '0.2rem 0.5rem', width: 'fit-content' }}>
                            {exposureType === 'hyperlocal' ? '📍 Local Offer' :
                             exposureType === 'group' ? '👥 Group Campaign' :
                             exposureType === 'nearby' ? '🚀 Nearby' : '🌐 National'}
                        </div>
                    )}
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="sf-location">
                        <span className="sf-location-icon">📍</span>
                        <div>
                            <div className="sf-location-name">{locationName}</div>
                            <div className="sf-campaign-name">{campaignName}</div>
                        </div>
                    </div>
                    <Link
                        to={accountHref}
                        style={{
                            padding: '0.45rem 0.75rem',
                            borderRadius: '999px',
                            border: '1px solid rgba(15,23,42,0.15)',
                            color: '#0f172a',
                            textDecoration: 'none',
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {user?.role === 'CUSTOMER' ? 'My account' : 'Sign in'}
                    </Link>
                </div>
            </div>
        </header>
    )
}
