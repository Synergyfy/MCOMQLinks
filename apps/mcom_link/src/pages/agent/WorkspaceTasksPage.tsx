import { useEffect, useMemo, useState } from 'react'
import AgentLayout from '../../components/AgentLayout'
import StatusBadge from '../../components/StatusBadge'
import { workflowApi } from '../../api/core'
import type { TaskItem } from '../../types'

function currentRole(): string {
    try {
        const raw = localStorage.getItem('user')
        return raw ? (JSON.parse(raw).role || '') : ''
    } catch {
        return ''
    }
}

export default function WorkspaceTasksPage() {
    const [tasks, setTasks] = useState<TaskItem[]>([])
    const [filter, setFilter] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [target, setTarget] = useState<TaskItem | null>(null)
    const [mode, setMode] = useState<'submit' | 'review'>('submit')
    const [notes, setNotes] = useState('')
    const [saving, setSaving] = useState(false)

    const role = currentRole()
    const canReview = role === 'ACCOUNT_MANAGER' || role === 'ADMIN'

    const load = async () => {
        try {
            setLoading(true)
            setTasks(await workflowApi.tasks.list())
            setError(null)
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        void load()
    }, [])

    const filtered = useMemo(
        () => (filter ? tasks.filter((t) => t.status === filter) : tasks),
        [tasks, filter],
    )

    const accept = async (task: TaskItem) => {
        try {
            await workflowApi.tasks.accept(task.id)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    const openSubmit = (task: TaskItem) => {
        setTarget(task)
        setMode('submit')
        setNotes('')
    }

    const apply = async () => {
        if (!target) return
        setSaving(true)
        try {
            if (mode === 'submit') {
                await workflowApi.tasks.submit(target.id, { notes })
            } else {
                await workflowApi.tasks.review(target.id, 'changes_requested', notes)
            }
            setTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const approve = async () => {
        if (!target) return
        setSaving(true)
        try {
            await workflowApi.tasks.review(target.id, 'approve', notes || undefined)
            setTarget(null)
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const canSubmit = (task: TaskItem) =>
        ['accepted', 'in_progress', 'changes_requested'].includes(task.status)

    return (
        <AgentLayout title="Tasks">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title">Task inbox</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
                    Accept work, submit evidence and track review outcomes. Accounts Managers can review submitted work.
                </p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                    {['', 'open', 'accepted', 'in_progress', 'submitted', 'changes_requested', 'completed'].map((status) => (
                        <button key={status} className={`db-btn ${filter === status ? 'db-btn-primary' : 'db-btn-ghost'}`} style={{ fontSize: '0.78rem', textTransform: 'capitalize' }} onClick={() => setFilter(status)}>
                            {status ? status.replace('_', ' ') : 'All'}
                        </button>
                    ))}
                </div>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading tasks…</div>
            ) : filtered.length === 0 ? (
                <div className="db-card" style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}>No tasks in this view.</div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {filtered.map((task) => (
                        <div key={task.id} className="db-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 340px' }}>
                                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <StatusBadge status={task.status} />
                                        <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>{task.priority}</span>
                                        {task.business && <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>{task.business.name}</span>}
                                    </div>
                                    <h3 style={{ margin: '0.5rem 0 0.3rem', fontSize: '1rem', fontWeight: 800 }}>{task.title}</h3>
                                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem', lineHeight: 1.5 }}>{task.description}</p>
                                    {task.dueAt && <div style={{ marginTop: '0.5rem', fontSize: '0.73rem', color: '#94a3b8', fontWeight: 700 }}>Due {new Date(task.dueAt).toLocaleDateString()}</div>}
                                    {task.reviewNotes && (
                                        <p style={{ margin: '0.6rem 0 0', padding: '0.6rem 0.8rem', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '0.5rem', color: '#9a3412', fontSize: '0.8rem' }}>
                                            <strong>Reviewer:</strong> {task.reviewNotes}
                                        </p>
                                    )}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                    {task.status === 'open' && (
                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => void accept(task)}>Accept task</button>
                                    )}
                                    {canSubmit(task) && (
                                        <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => openSubmit(task)}>Submit work</button>
                                    )}
                                    {canReview && task.status === 'submitted' && (
                                        <>
                                            <button className="db-btn db-btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => { setTarget(task); setMode('review'); setNotes('') }}>Review</button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {target && (
                <div className="db-modal-overlay" onClick={() => setTarget(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>
                                {mode === 'submit' ? 'Submit work' : 'Review submission'} · {target.title}
                            </h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            {mode === 'review' && target.submissions?.[0] && (
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '0.9rem' }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Submitted notes</div>
                                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem' }}>{target.submissions[0].notes || 'No notes supplied.'}</p>
                                </div>
                            )}
                            <label className="db-form-group">
                                <span className="db-label">{mode === 'submit' ? 'Work notes' : 'Review notes'}</span>
                                <textarea className="db-input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={mode === 'submit' ? 'What did you complete?' : 'Feedback for the agent.'} />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setTarget(null)}>Cancel</button>
                            {mode === 'submit' ? (
                                <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void apply()}>{saving ? 'Submitting…' : 'Submit for review'}</button>
                            ) : (
                                <>
                                    <button className="db-btn db-btn-ghost" style={{ color: '#b45309' }} disabled={saving} onClick={() => void apply()}>Request changes</button>
                                    <button className="db-btn db-btn-primary" disabled={saving} onClick={() => void approve()}>Approve & complete</button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AgentLayout>
    )
}
