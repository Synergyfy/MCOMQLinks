import { useEffect, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'
import type { TaskItem } from '../../types'

interface Option {
    id: string
    name?: string
    email?: string
    role?: string
}

export default function TasksPage() {
    const [tasks, setTasks] = useState<TaskItem[]>([])
    const [businesses, setBusinesses] = useState<Option[]>([])
    const [users, setUsers] = useState<Option[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [form, setForm] = useState({
        title: '',
        description: '',
        businessId: '',
        assignedToId: '',
        priority: 'normal',
        dueAt: '',
    })
    const [saving, setSaving] = useState(false)
    const [reviewTarget, setReviewTarget] = useState<TaskItem | null>(null)
    const [reviewNotes, setReviewNotes] = useState('')

    const load = async () => {
        try {
            setLoading(true)
            const [taskList, businessList, userList] = await Promise.all([
                adminApi.tasks.list(),
                adminApi.businesses.list(),
                adminApi.users.list(),
            ])
            setTasks(taskList)
            setBusinesses(businessList as Option[])
            setUsers(userList)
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

    const create = async () => {
        if (!form.title.trim()) {
            setError('A task title is required')
            return
        }
        setSaving(true)
        try {
            await adminApi.tasks.create({
                title: form.title.trim(),
                description: form.description,
                businessId: form.businessId || undefined,
                assignedToId: form.assignedToId || undefined,
                priority: form.priority,
                dueAt: form.dueAt || undefined,
            })
            setForm({ title: '', description: '', businessId: '', assignedToId: '', priority: 'normal', dueAt: '' })
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const review = async (decision: 'approve' | 'changes_requested') => {
        if (!reviewTarget) return
        if (decision === 'changes_requested' && !reviewNotes.trim()) {
            setError('A reason is required when requesting changes')
            return
        }
        try {
            await adminApi.tasks.review(reviewTarget.id, decision, reviewNotes || undefined)
            setReviewTarget(null)
            setReviewNotes('')
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="Tasks & Assignments">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title">Create a task</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
                    <label className="db-form-group" style={{ gridColumn: '1 / -1' }}>
                        <span className="db-label">Title *</span>
                        <input className="db-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Photograph the spring window display" />
                    </label>
                    <label className="db-form-group" style={{ gridColumn: '1 / -1' }}>
                        <span className="db-label">Description</span>
                        <textarea className="db-input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Business</span>
                        <select className="db-input" value={form.businessId} onChange={(e) => setForm({ ...form, businessId: e.target.value })}>
                            <option value="">No business</option>
                            {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Assignee</span>
                        <select className="db-input" value={form.assignedToId} onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}>
                            <option value="">Unassigned</option>
                            {users.map((u) => <option key={u.id} value={u.id}>{u.name || u.email} ({u.role})</option>)}
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Priority</span>
                        <select className="db-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                            <option value="low">Low</option>
                            <option value="normal">Normal</option>
                            <option value="high">High</option>
                            <option value="urgent">Urgent</option>
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Due date</span>
                        <input className="db-input" type="date" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
                    </label>
                </div>
                <button className="db-btn db-btn-primary" style={{ marginTop: '1rem' }} disabled={saving} onClick={() => void create()}>
                    {saving ? 'Creating…' : 'Create task'}
                </button>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading tasks…</div>
            ) : (
                <div className="db-table-wrapper">
                    <table className="db-table">
                        <thead>
                            <tr><th>Task</th><th>Business</th><th>Assignee</th><th>Priority</th><th>Status</th><th /></tr>
                        </thead>
                        <tbody>
                            {tasks.map((task) => (
                                <tr key={task.id}>
                                    <td>
                                        <div style={{ fontWeight: 700 }}>{task.title}</div>
                                        {task.description && <div style={{ fontSize: '0.72rem', color: '#64748b', maxWidth: '360px' }}>{task.description}</div>}
                                    </td>
                                    <td style={{ fontSize: '0.8rem' }}>{task.business?.name || '—'}</td>
                                    <td style={{ fontSize: '0.8rem' }}>{task.assignedTo?.name || task.assignedTo?.email || 'Unassigned'}</td>
                                    <td style={{ fontSize: '0.8rem', textTransform: 'capitalize' }}>{task.priority}</td>
                                    <td><StatusBadge status={task.status} /></td>
                                    <td style={{ textAlign: 'right' }}>
                                        {task.status === 'submitted' && (
                                            <button className="db-btn db-btn-primary" style={{ fontSize: '0.72rem' }} onClick={() => { setReviewTarget(task); setReviewNotes('') }}>Review</button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {tasks.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>No tasks yet.</div>}
                </div>
            )}

            {reviewTarget && (
                <div className="db-modal-overlay" onClick={() => setReviewTarget(null)}>
                    <div className="db-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
                        <div className="db-modal-header">
                            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>Review “{reviewTarget.title}”</h2>
                            <button className="db-btn db-btn-ghost" onClick={() => setReviewTarget(null)}>✕</button>
                        </div>
                        <div className="db-modal-content" style={{ display: 'grid', gap: '1rem' }}>
                            {reviewTarget.submissions?.[0] && (
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '0.75rem', padding: '0.9rem' }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>Latest submission</div>
                                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem' }}>{reviewTarget.submissions[0].notes || 'No notes supplied.'}</p>
                                    {reviewTarget.submissions[0].assetUrl && <a href={reviewTarget.submissions[0].assetUrl} target="_blank" rel="noreferrer" style={{ fontSize: '0.8rem' }}>Open asset</a>}
                                </div>
                            )}
                            <label className="db-form-group">
                                <span className="db-label">Review notes</span>
                                <textarea className="db-input" rows={3} value={reviewNotes} onChange={(e) => setReviewNotes(e.target.value)} placeholder="Required when requesting changes." />
                            </label>
                        </div>
                        <div className="db-modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                            <button className="db-btn db-btn-ghost" onClick={() => setReviewTarget(null)}>Cancel</button>
                            <button className="db-btn db-btn-ghost" style={{ color: '#b45309' }} onClick={() => void review('changes_requested')}>Request changes</button>
                            <button className="db-btn db-btn-primary" onClick={() => void review('approve')}>Approve & complete</button>
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    )
}
