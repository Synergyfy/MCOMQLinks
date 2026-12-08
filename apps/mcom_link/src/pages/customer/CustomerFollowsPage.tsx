import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerFollowsPage({ kind }: { kind: 'businesses' | 'groups' }) {
    const [data, setData] = useState<any>(null)
    const [available, setAvailable] = useState<any[]>([])
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        customerApi.follows().then(setData).catch((err) => setError(err?.message))
        if (kind === 'groups') {
            customerApi.discoverGroups().then(setAvailable).catch(() => setAvailable([]))
        }
    }

    useEffect(load, [kind])

    const rows = data?.[kind] || []
    const followedIds = new Set(rows.map((row: any) => row.id))

    return (
        <CustomerLayout title={kind === 'businesses' ? 'Followed businesses' : 'My groups'}>
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading…</p>}
            {data && rows.length === 0 && (
                <p style={{ color: '#64748b' }}>
                    You are not following any {kind === 'businesses' ? 'businesses' : 'groups'} yet.
                </p>
            )}
            {kind === 'groups' && available.filter((row) => !followedIds.has(row.id)).length > 0 && (
                <div style={{ marginTop: '1rem' }}>
                    <h2 style={{ fontSize: '0.95rem', fontWeight: 800, marginBottom: '0.6rem' }}>Discover groups</h2>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
                        {available.filter((row) => !followedIds.has(row.id)).map((row: any) => (
                            <div key={row.id} className="db-card" style={{ padding: '1rem' }}>
                                <strong style={{ fontSize: '0.95rem' }}>{row.name}</strong>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.35rem 0' }}>{row.description}</p>
                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                    {row.slug && <Link to={`/g/${row.slug}`} style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 700 }}>Open group</Link>}
                                    <button
                                        onClick={async () => {
                                            await customerApi.followGroup(row.id)
                                            load()
                                        }}
                                        style={{ background: 'none', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.75rem' }}
                                    >
                                        + Follow
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {data && rows.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem', marginTop: '1rem' }}>
                    {rows.map((row: any) => (
                        <div key={row.id} className="db-card" style={{ padding: '1rem' }}>
                            <strong style={{ fontSize: '0.95rem' }}>{row.name}</strong>
                            <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.35rem 0' }}>{row.description}</p>
                            {kind === 'groups' && row.slug && (
                                <Link to={`/g/${row.slug}`} style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: 700 }}>
                                    Open group
                                </Link>
                            )}
                            <button
                                onClick={async () => {
                                    if (kind === 'businesses') await customerApi.unfollowBusiness(row.id)
                                    else await customerApi.unfollowGroup(row.id)
                                    load()
                                }}
                                style={{ display: 'block', marginTop: '0.6rem', background: 'none', border: '1px solid #e2e8f0', borderRadius: '0.5rem', padding: '0.4rem 0.6rem', cursor: 'pointer', fontSize: '0.75rem' }}
                            >
                                Unfollow
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </CustomerLayout>
    )
}
