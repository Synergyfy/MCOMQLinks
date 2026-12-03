import { useEffect, useMemo, useState } from 'react'
import AdminLayout from '../../components/AdminLayout'
import StatusBadge from '../../components/StatusBadge'
import { adminApi } from '../../api/core'

interface AssignmentRow {
    id: string
    businessId: string
    userId: string
    role: string
    isPrimary: boolean
    active: boolean
    business?: { id: string; name: string }
    user?: { id: string; name?: string; email: string; role: string }
}

interface Option {
    id: string
    name?: string
    email?: string
    role?: string
}

export default function AssignmentsPage() {
    const [assignments, setAssignments] = useState<AssignmentRow[]>([])
    const [businesses, setBusinesses] = useState<Option[]>([])
    const [users, setUsers] = useState<Option[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [businessId, setBusinessId] = useState('')
    const [userId, setUserId] = useState('')
    const [role, setRole] = useState('AGENT')
    const [isPrimary, setIsPrimary] = useState(true)
    const [saving, setSaving] = useState(false)

    const load = async () => {
        try {
            setLoading(true)
            const [assignmentList, businessList, userList] = await Promise.all([
                adminApi.assignments.list(),
                adminApi.businesses.list(),
                adminApi.users.list(),
            ])
            setAssignments(assignmentList as AssignmentRow[])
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

    const eligibleUsers = useMemo(
        () => users.filter((u) => u.role === role || (role === 'ACCOUNT_MANAGER' && u.role === 'ADMIN')),
        [users, role],
    )

    const create = async () => {
        if (!businessId || !userId) {
            setError('Choose a business and a user')
            return
        }
        setSaving(true)
        try {
            await adminApi.assignments.create({ businessId, userId, role, isPrimary })
            setUserId('')
            await load()
        } catch (e) {
            setError((e as Error).message)
        } finally {
            setSaving(false)
        }
    }

    const update = async (assignment: AssignmentRow, data: Record<string, unknown>) => {
        try {
            await adminApi.assignments.update(assignment.id, data)
            await load()
        } catch (e) {
            setError((e as Error).message)
        }
    }

    return (
        <AdminLayout title="Assignments">
            <div className="db-card" style={{ marginBottom: '1.5rem' }}>
                <h2 className="db-card-title">Assign a business</h2>
                <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: '0.9rem' }}>
                    Account Managers own the relationship; Agents carry out content and field work.
                    Assignments drive every workspace permission.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem', marginTop: '1.25rem' }}>
                    <label className="db-form-group">
                        <span className="db-label">Business</span>
                        <select className="db-input" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
                            <option value="">Select…</option>
                            {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">Role</span>
                        <select className="db-input" value={role} onChange={(e) => { setRole(e.target.value); setUserId('') }}>
                            <option value="AGENT">Agent</option>
                            <option value="ACCOUNT_MANAGER">Account Manager</option>
                        </select>
                    </label>
                    <label className="db-form-group">
                        <span className="db-label">User</span>
                        <select className="db-input" value={userId} onChange={(e) => setUserId(e.target.value)}>
                            <option value="">Select…</option>
                            {eligibleUsers.map((u) => <option key={u.id} value={u.id}>{u.name || u.email} ({u.role})</option>)}
                        </select>
                    </label>
                    <label className="db-form-group" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                        <span className="db-label">Primary</span>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', height: '2.5rem' }}>
                            <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
                            <span style={{ fontSize: '0.85rem', color: '#475569' }}>Make primary</span>
                        </label>
                    </label>
                </div>
                <button className="db-btn db-btn-primary" style={{ marginTop: '1rem' }} disabled={saving} onClick={() => void create()}>
                    {saving ? 'Assigning…' : 'Assign user'}
                </button>
            </div>

            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading assignments…</div>
            ) : (
                <div className="db-table-wrapper">
                    <table className="db-table">
                        <thead>
                            <tr><th>Business</th><th>User</th><th>Role</th><th>Primary</th><th>Status</th><th /></tr>
                        </thead>
                        <tbody>
                            {assignments.map((assignment) => (
                                <tr key={assignment.id}>
                                    <td style={{ fontWeight: 700 }}>{assignment.business?.name}</td>
                                    <td>
                                        <div style={{ fontWeight: 600 }}>{assignment.user?.name || assignment.user?.email}</div>
                                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{assignment.user?.email}</div>
                                    </td>
                                    <td style={{ fontSize: '0.8rem' }}>{assignment.role.replace('_', ' ')}</td>
                                    <td>
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem' }} onClick={() => void update(assignment, { isPrimary: !assignment.isPrimary })}>
                                            {assignment.isPrimary ? '★ Primary' : 'Make primary'}
                                        </button>
                                    </td>
                                    <td><StatusBadge status={assignment.active ? 'active' : 'cancelled'} label={assignment.active ? 'Active' : 'Inactive'} /></td>
                                    <td style={{ textAlign: 'right' }}>
                                        <button className="db-btn db-btn-ghost" style={{ fontSize: '0.72rem', color: assignment.active ? '#b91c1c' : '#166534' }} onClick={() => void update(assignment, { active: !assignment.active })}>
                                            {assignment.active ? 'Deactivate' : 'Reactivate'}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {assignments.length === 0 && <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>No assignments yet.</div>}
                </div>
            )}
        </AdminLayout>
    )
}
