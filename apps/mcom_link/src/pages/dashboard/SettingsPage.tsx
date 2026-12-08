import { useEffect, useState } from 'react'
import { api } from '../../api/apiClient'
import DashboardLayout from '../../components/DashboardLayout'
import '../../styles/dashboard.css'

interface BusinessSettings {
    id: string
    name: string
    description: string
    logoUrl: string | null
    contactEmail: string
    contactPhone: string | null
    address: string | null
    primaryColor: string
    secondaryColor: string
    plan: string
    subscriptionStatus: string
}

interface ProfileLinkResponse {
    url: string
}

const fieldLabelStyle: React.CSSProperties = {
    fontWeight: 600,
    color: '#475569',
    fontSize: '0.9rem',
}

const readOnlyInputStyle: React.CSSProperties = {
    padding: '0.75rem',
    borderRadius: '0.5rem',
    border: '1px solid #e2e8f0',
    fontSize: '1rem',
    background: '#f8fafc',
    color: '#334155',
}

function ReadOnlyField({
    label,
    value,
}: {
    label: string
    value?: string | null
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={fieldLabelStyle}>{label}</label>
            <input
                className="db-input"
                value={value || '—'}
                readOnly
                disabled
                style={readOnlyInputStyle}
            />
        </div>
    )
}

export default function SettingsPage() {
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [settings, setSettings] = useState<BusinessSettings | null>(null)
    const [profileUrl, setProfileUrl] = useState('')

    useEffect(() => {
        let cancelled = false

        const load = async () => {
            try {
                // Refresh the canonical profile (including a protected CHS
                // logo URL) before rendering. Non-fatal if CHS is unavailable.
                try {
                    await api.post('/businesses/me/sync-from-central', {})
                } catch {
                    // Keep the last known local profile.
                }

                const [settingsResult, linkResult] = await Promise.allSettled([
                    api.get<BusinessSettings>('/dashboard/settings'),
                    api.get<ProfileLinkResponse>('/auth/mcom/profile-url'),
                ])
                if (cancelled) return
                if (settingsResult.status === 'rejected') {
                    throw settingsResult.reason
                }
                setSettings(settingsResult.value)
                if (linkResult.status === 'fulfilled') {
                    setProfileUrl(linkResult.value.url)
                }
            } catch (err: any) {
                if (!cancelled) {
                    setError(
                        err?.message ||
                            'Failed to load your profile. Please try again later.',
                    )
                }
            } finally {
                if (!cancelled) setLoading(false)
            }
        }

        void load()
        return () => {
            cancelled = true
        }
    }, [])

    if (loading) {
        return (
            <DashboardLayout title="Business Profile">
                <div style={{ padding: '2rem', textAlign: 'center' }}>
                    Loading your profile...
                </div>
            </DashboardLayout>
        )
    }

    if (error) {
        return (
            <DashboardLayout title="Business Profile">
                <div
                    className="db-card"
                    style={{
                        maxWidth: '800px',
                        margin: '0 auto',
                        padding: '1rem',
                        border: '1px solid #fecaca',
                        background: '#fef2f2',
                        color: '#991b1b',
                    }}
                >
                    {error}
                </div>
            </DashboardLayout>
        )
    }

    if (!settings) {
        return (
            <DashboardLayout title="Business Profile">
                <div style={{ padding: '2rem', textAlign: 'center' }}>
                    No business profile found.
                </div>
            </DashboardLayout>
        )
    }

    return (
        <DashboardLayout title="Business Profile">
            <div
                className="db-card"
                style={{ maxWidth: '800px', margin: '0 auto' }}
            >
                <div
                    style={{
                        padding: '1.25rem',
                        borderRadius: '0.75rem',
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        marginBottom: '1.75rem',
                    }}
                >
                    <h2
                        className="db-card-title"
                        style={{ marginBottom: '0.5rem' }}
                    >
                        Your profile is managed in MCOM Central
                    </h2>
                    <p
                        style={{
                            color: '#475569',
                            marginBottom: '1rem',
                            lineHeight: 1.6,
                        }}
                    >
                        Update your business name, logo, description, contact
                        details and address in MCOM Central. When you save
                        there, the changes are mirrored here automatically.
                    </p>
                    {profileUrl ? (
                        <a
                            href={profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="db-btn db-btn-primary"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '0.7rem 1.25rem',
                                textDecoration: 'none',
                            }}
                        >
                            Edit profile on MCOM Central
                            <span aria-hidden="true">↗</span>
                        </a>
                    ) : (
                        <p style={{ color: '#64748b', fontSize: '0.88rem' }}>
                            The MCOM Central profile editor link is temporarily
                            unavailable. Please try again later.
                        </p>
                    )}
                </div>

                <h3
                    className="db-card-title"
                    style={{ marginBottom: '1rem' }}
                >
                    Current profile
                </h3>

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '1.25rem',
                    }}
                >
                    <ReadOnlyField label="Business Name" value={settings.name} />
                    <ReadOnlyField
                        label="Contact Email"
                        value={settings.contactEmail}
                    />
                    <ReadOnlyField
                        label="Contact Phone"
                        value={settings.contactPhone}
                    />
                    <ReadOnlyField label="Address" value={settings.address} />
                </div>

                <div style={{ marginTop: '1.25rem' }}>
                    <ReadOnlyField
                        label="Description"
                        value={settings.description}
                    />
                </div>

                {settings.logoUrl && (
                    <div style={{ marginTop: '1.5rem' }}>
                        <label style={fieldLabelStyle}>Logo</label>
                        <div style={{ marginTop: '0.5rem' }}>
                            <img
                                src={settings.logoUrl}
                                alt={`${settings.name} logo`}
                                style={{
                                    maxWidth: '180px',
                                    maxHeight: '180px',
                                    borderRadius: '0.75rem',
                                    border: '1px solid #e2e8f0',
                                    objectFit: 'contain',
                                    background: '#fff',
                                }}
                            />
                        </div>
                    </div>
                )}

                <p
                    style={{
                        marginTop: '1.75rem',
                        paddingTop: '1.25rem',
                        borderTop: '1px solid #e2e8f0',
                        color: '#64748b',
                        fontSize: '0.88rem',
                        lineHeight: 1.6,
                    }}
                >
                    This page is read-only. Profile changes must be made in
                    MCOM Central so every connected app receives the same
                    canonical business details.
                </p>
            </div>
        </DashboardLayout>
    )
}
