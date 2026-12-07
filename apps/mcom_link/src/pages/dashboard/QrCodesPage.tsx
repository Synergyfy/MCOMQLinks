import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'
import { apiAssetUrl } from '../../api/tracking'
import {
    getBusinessQrStats,
    listBusinessQrCodes,
    type QrCodeRecord,
} from '../../api/qr'

const DESTINATION_LABELS: Record<string, string> = {
    HIGH_STREET: 'High Street rotator',
    GROUP: 'Group campaign',
    BUSINESS_CAMPAIGN: 'Business campaign',
    BRAND_CAMPAIGN: 'Brand campaign',
    OFFER: 'Individual offer',
}

export default function QrCodesPage() {
    const [codes, setCodes] = useState<QrCodeRecord[]>([])
    const [stats, setStats] = useState<Record<string, any>>({})
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const load = async () => {
            try {
                const rows = await listBusinessQrCodes()
                setCodes(rows)
                const entries = await Promise.all(
                    rows.map(async (row) => {
                        try {
                            return [row.id, await getBusinessQrStats(row.id)] as const
                        } catch {
                            return [row.id, null] as const
                        }
                    }),
                )
                setStats(Object.fromEntries(entries))
                setError(null)
            } catch (e) {
                setError((e as Error).message)
            } finally {
                setLoading(false)
            }
        }
        void load()
    }, [])

    return (
        <DashboardLayout title="QR & Links">
            <div style={{ marginBottom: '1.25rem' }}>
                <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900 }}>Your QR codes and links</h1>
                <p style={{ margin: '0.35rem 0 0', color: '#64748b', fontSize: '0.85rem' }}>
                    247GBS creates and owns these codes. You can download the artwork and copy links, but destination changes stay with the platform.
                </p>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>Loading QR codes...</div>
            ) : codes.length === 0 ? (
                <div className="db-card">
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                        No QR codes are assigned to your business yet. 247GBS will add them when your High Street, group or campaign link is created.
                    </p>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                    {codes.map((code) => {
                        const rowStats = stats[code.id]
                        return (
                            <div key={code.id} className="db-card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'start', marginBottom: '0.75rem' }}>
                                    <div>
                                        <h2 className="db-card-title" style={{ marginBottom: '0.2rem' }}>{code.label}</h2>
                                        <div style={{ color: '#2563eb', fontSize: '0.72rem', fontWeight: 800 }}>
                                            {DESTINATION_LABELS[code.destinationType] || code.destinationType}
                                        </div>
                                        <div style={{ color: '#64748b', fontSize: '0.72rem', fontFamily: 'monospace' }}>{code.publicCode}</div>
                                    </div>
                                    <StatusBadge status={code.status} />
                                </div>
                                <div style={{ textAlign: 'center', background: '#f8fafc', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '0.75rem' }}>
                                    <img
                                        src={apiAssetUrl(code.artworkPath)}
                                        alt={`QR code for ${code.label}`}
                                        style={{ width: 150, height: 150, maxWidth: '100%' }}
                                    />
                                </div>
                                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                                    <a className="db-btn db-btn-ghost" style={{ textDecoration: 'none', fontSize: '0.75rem' }} href={code.publicUrl} target="_blank" rel="noreferrer">Preview</a>
                                    <button className="db-btn db-btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => void navigator.clipboard.writeText(code.publicUrl)}>Copy link</button>
                                    <a className="db-btn db-btn-ghost" style={{ textDecoration: 'none', fontSize: '0.75rem' }} href={apiAssetUrl(code.artworkPngPath)} download>Download</a>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.35rem', fontSize: '0.7rem' }}>
                                    {[
                                        ['Scans', rowStats?.scans],
                                        ['Views', rowStats?.views],
                                        ['Clicks', rowStats?.clicks],
                                        ['Leads', rowStats?.leads],
                                        ['Sales', rowStats?.conversions],
                                        ['Unique', rowStats?.uniqueSessions],
                                    ].map(([label, value]) => (
                                        <div key={String(label)} style={{ background: '#f8fafc', borderRadius: '0.5rem', padding: '0.4rem' }}>
                                            <div style={{ color: '#64748b' }}>{label}</div>
                                            <div style={{ fontWeight: 800 }}>{String(value ?? 0)}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </DashboardLayout>
    )
}
