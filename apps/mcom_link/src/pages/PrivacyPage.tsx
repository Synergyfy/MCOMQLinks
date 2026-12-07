import { Link } from 'react-router-dom'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'
import StorefrontFooter from '../components/StorefrontFooter'

export default function PrivacyPage() {
    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper" style={{ maxWidth: '820px' }}>
                <header className="sf-header">
                    <div className="sf-header-inner">
                        <Link to="/" className="sf-logo" style={{ textDecoration: 'none' }}>
                            MCOMQ<span>.LINKS</span>
                        </Link>
                        <Link to="/" style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700 }}>
                            Back
                        </Link>
                    </div>
                </header>
                <main id="main-content" className="sf-main">
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 900 }}>Privacy at MCOMLinks</h1>
                    <p style={{ color: '#475569', lineHeight: 1.65 }}>
                        You can browse every public rotator, campaign and offer without creating an account.
                        Optional customer accounts add saved offers, follows, coupons and activity history.
                    </p>
                    <h2 style={{ fontSize: '1.05rem' }}>What we collect</h2>
                    <ul style={{ color: '#475569', lineHeight: 1.8, fontSize: '0.9rem' }}>
                        <li>Privacy-safe interaction events such as impressions, views, clicks and redemptions.</li>
                        <li>An optional customer profile (display name, email and consent choices).</li>
                        <li>Your saved offers, followed businesses/groups, coupons and redemptions.</li>
                    </ul>
                    <h2 style={{ fontSize: '1.05rem' }}>What we do not do</h2>
                    <ul style={{ color: '#475569', lineHeight: 1.8, fontSize: '0.9rem' }}>
                        <li>We do not require registration to view public offers.</li>
                        <li>We do not put email addresses, phone numbers or raw IP addresses in tracking URLs.</li>
                        <li>We do not sell customer data.</li>
                    </ul>
                    <h2 style={{ fontSize: '1.05rem' }}>Your choices</h2>
                    <p style={{ color: '#475569', lineHeight: 1.65 }}>
                        Analytics and marketing consent are separate and default to off. Signed-in customers can
                        change them, export their data or delete their account from{' '}
                        <Link to="/account/privacy" style={{ color: '#2563eb', fontWeight: 700 }}>Privacy settings</Link>.
                    </p>
                    <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                        Consent version 2026-12-03. Anonymous tracking is retained for up to 24 months;
                        audit records are retained for 7 years.
                    </p>
                </main>
                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}
