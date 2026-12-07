import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import { adminSupportApi } from '../../api/customer'

export default function AdminSupportPage() {
    const [threads, setThreads] = useState<any[] | null>(null)
    const [active, setActive] = useState<any>(null)
    const [status, setStatus] = useState('all')
    const [reply, setReply] = useState('')
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        adminSupportApi.listThreads(status).then(setThreads).catch((err) => setError(err?.message))
    }

    useEffect(load, [status])

    const open = async (id: string) => {
        setActive(await adminSupportApi.getThread(id))
    }

    const send = async (event: React.FormEvent) => {
        event.preventDefault()
        if (!active || !reply.trim()) return
        await adminSupportApi.reply(active.id, reply)
        setReply('')
        await open(active.id)
        load()
    }

    return (
        <AdminLayout title="Support inbox">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ padding: '0.5rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}>
                    <option value="all">All statuses</option>
                    <option value="waiting_support">Waiting for support</option>
                    <option value="waiting_business">Waiting for business</option>
                    <option value="open">Open</option>
                    <option value="resolved">Resolved</option>
                </select>
                <button className="db-btn db-btn-ghost" onClick={load}>Refresh</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1fr) minmax(300px, 2fr)', gap: '1rem' }}>
                <div className="db-card" style={{ padding: '0.75rem' }}>
                    {!threads && <p style={{ color: '#64748b', fontSize: '0.8rem' }}>Loading…</p>}
                    {threads?.length === 0 && <p style={{ color: '#64748b', fontSize: '0.8rem' }}>No threads.</p>}
                    {threads?.map((thread) => (
                        <button
                            key={thread.id}
                            onClick={() => open(thread.id)}
                            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #f1f5f9', background: active?.id === thread.id ? '#eff6ff' : '#fff', marginBottom: '0.35rem', cursor: 'pointer' }}
                        >
                            <strong style={{ fontSize: '0.8rem' }}>{thread.subject}</strong>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{thread.business?.name} · {thread.status.replaceAll('_', ' ')}</div>
                        </button>
                    ))}
                </div>
                <div className="db-card" style={{ padding: '1rem' }}>
                    {!active ? (
                        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Select a thread.</p>
                    ) : (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <div>
                                    <h2 style={{ margin: 0, fontSize: '1rem' }}>{active.subject}</h2>
                                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{active.business?.name} · {active.business?.contactEmail}</div>
                                </div>
                                <select
                                    value={active.status}
                                    onChange={async (e) => {
                                        await adminSupportApi.setStatus(active.id, e.target.value)
                                        await open(active.id)
                                        load()
                                    }}
                                    style={{ padding: '0.4rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                                >
                                    <option value="open">Open</option>
                                    <option value="waiting_support">Waiting for support</option>
                                    <option value="waiting_business">Waiting for business</option>
                                    <option value="resolved">Resolved</option>
                                </select>
                            </div>
                            <div style={{ margin: '1rem 0', display: 'grid', gap: '0.6rem' }}>
                                {active.messages?.map((m: any) => (
                                    <div
                                        key={m.id}
                                        style={{
                                            justifySelf: m.authorRole === 'support' ? 'end' : 'start',
                                            maxWidth: '85%',
                                            background: m.authorRole === 'support' ? '#0f172a' : '#f1f5f9',
                                            color: m.authorRole === 'support' ? '#fff' : '#0f172a',
                                            padding: '0.6rem 0.75rem',
                                            borderRadius: '0.75rem',
                                            fontSize: '0.82rem',
                                        }}
                                    >
                                        {m.text}
                                        <div style={{ fontSize: '0.65rem', opacity: 0.7, marginTop: '0.2rem' }}>
                                            {m.authorRole === 'support' ? '247GBS Support' : active.business?.name} · {m.time}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <form onSubmit={send} style={{ display: 'flex', gap: '0.5rem' }}>
                                <input
                                    value={reply}
                                    onChange={(e) => setReply(e.target.value)}
                                    placeholder="Reply as 247GBS Support…"
                                    style={{ flex: 1, padding: '0.6rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                                />
                                <button className="db-btn db-btn-primary" type="submit">Send</button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </AdminLayout>
    )
}
