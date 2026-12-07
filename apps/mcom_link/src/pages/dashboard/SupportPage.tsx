import { useEffect, useState } from 'react'
import DashboardLayout from '../../components/DashboardLayout'
import { supportApi } from '../../api/customer'

export default function SupportPage() {
    const [threads, setThreads] = useState<any[] | null>(null)
    const [active, setActive] = useState<any>(null)
    const [subject, setSubject] = useState('')
    const [message, setMessage] = useState('')
    const [reply, setReply] = useState('')
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        supportApi.listThreads().then(setThreads).catch((err) => setError(err?.message))
    }

    useEffect(load, [])

    const openThread = async (id: string) => {
        setActive(await supportApi.getThread(id))
    }

    const create = async (event: React.FormEvent) => {
        event.preventDefault()
        setError(null)
        try {
            const thread = await supportApi.createThread(subject, message)
            setSubject('')
            setMessage('')
            load()
            setActive(thread)
        } catch (err: any) {
            setError(err?.message || 'Could not create support thread')
        }
    }

    const send = async (event: React.FormEvent) => {
        event.preventDefault()
        if (!active || !reply.trim()) return
        await supportApi.reply(active.id, reply)
        setReply('')
        openThread(active.id)
        load()
    }

    return (
        <DashboardLayout title="Support">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 1fr) minmax(300px, 2fr)', gap: '1rem' }}>
                <div>
                    <form onSubmit={create} className="db-card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
                        <h2 style={{ fontSize: '0.95rem', marginTop: 0 }}>New conversation</h2>
                        <input
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Subject"
                            aria-label="Support thread subject"
                            required
                            style={{ width: '100%', padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', marginBottom: '0.5rem' }}
                        />
                        <textarea
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="How can 247GBS Support help?"
                            aria-label="Support message"
                            required
                            rows={3}
                            style={{ width: '100%', padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1', marginBottom: '0.5rem' }}
                        />
                        <button className="db-btn db-btn-primary" type="submit">Start conversation</button>
                    </form>

                    <div className="db-card" style={{ padding: '0.75rem' }}>
                        <h2 style={{ fontSize: '0.95rem', marginTop: 0 }}>Conversations</h2>
                        {!threads && <p style={{ fontSize: '0.8rem', color: '#64748b' }}>Loading…</p>}
                        {threads?.length === 0 && <p style={{ fontSize: '0.8rem', color: '#64748b' }}>No conversations yet.</p>}
                        {threads?.map((thread) => (
                            <button
                                key={thread.id}
                                onClick={() => openThread(thread.id)}
                                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '0.55rem', borderRadius: '0.5rem', border: '1px solid #f1f5f9', background: active?.id === thread.id ? '#eff6ff' : '#fff', marginBottom: '0.35rem', cursor: 'pointer' }}
                            >
                                <strong style={{ fontSize: '0.8rem' }}>{thread.subject}</strong>
                                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{thread.status.replaceAll('_', ' ')}</div>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="db-card" style={{ padding: '1rem' }}>
                    {!active ? (
                        <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Select a conversation.</p>
                    ) : (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <div>
                                    <h2 style={{ margin: 0, fontSize: '1rem' }}>{active.subject}</h2>
                                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{active.status.replaceAll('_', ' ')}</div>
                                </div>
                                <button className="db-btn db-btn-ghost" onClick={async () => { await supportApi.resolve(active.id); openThread(active.id); load() }}>
                                    Mark resolved
                                </button>
                            </div>
                            <div style={{ margin: '1rem 0', display: 'grid', gap: '0.6rem' }}>
                                {active.messages?.map((m: any) => (
                                    <div
                                        key={m.id}
                                        style={{
                                            justifySelf: m.authorRole === 'business' ? 'end' : 'start',
                                            maxWidth: '85%',
                                            background: m.authorRole === 'business' ? '#2563eb' : '#f1f5f9',
                                            color: m.authorRole === 'business' ? '#fff' : '#0f172a',
                                            padding: '0.6rem 0.75rem',
                                            borderRadius: '0.75rem',
                                            fontSize: '0.82rem',
                                        }}
                                    >
                                        {m.text}
                                        <div style={{ fontSize: '0.65rem', opacity: 0.7, marginTop: '0.2rem' }}>
                                            {m.authorRole === 'business' ? 'You' : '247GBS Support'} · {m.time}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <form onSubmit={send} style={{ display: 'flex', gap: '0.5rem' }}>
                                <input
                                    value={reply}
                                    onChange={(e) => setReply(e.target.value)}
                                    placeholder="Reply…"
                                    aria-label="Reply to support thread"
                                    style={{ flex: 1, padding: '0.6rem', borderRadius: '0.5rem', border: '1px solid #cbd5e1' }}
                                />
                                <button className="db-btn db-btn-primary" type="submit">Send</button>
                            </form>
                        </>
                    )}
                </div>
            </div>
        </DashboardLayout>
    )
}
