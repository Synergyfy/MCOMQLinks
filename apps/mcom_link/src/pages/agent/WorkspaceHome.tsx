import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AgentLayout from '../../components/AgentLayout'
import { workflowApi } from '../../api/core'
import type { BusinessMe, TaskItem } from '../../types'

export default function WorkspaceHome() {
    const [performance, setPerformance] = useState<{
        businesses: number
        pendingPromotions: number
        openTasks: number
        pendingCampaignRequests: number
    } | null>(null)
    const [businesses, setBusinesses] = useState<BusinessMe[]>([])
    const [tasks, setTasks] = useState<TaskItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        Promise.all([
            workflowApi.performance(),
            workflowApi.businesses.list(),
            workflowApi.tasks.list(),
        ])
            .then(([perf, businessList, taskList]) => {
                setPerformance(perf)
                setBusinesses(businessList)
                setTasks(taskList)
            })
            .catch((e) => setError((e as Error).message))
            .finally(() => setLoading(false))
    }, [])

    return (
        <AgentLayout title="Workspace Overview">
            {error && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '0.9rem 1rem', borderRadius: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', fontWeight: 600 }}>
                    {error}
                </div>
            )}

            {loading ? (
                <div className="db-card" style={{ textAlign: 'center', color: '#64748b' }}>Loading workspace…</div>
            ) : (
                <>
                    <div className="db-stats-grid" style={{ marginBottom: '1.5rem' }}>
                        <Stat label="Assigned businesses" value={performance?.businesses ?? 0} />
                        <Stat label="Promotions in review" value={performance?.pendingPromotions ?? 0} />
                        <Stat label="Open tasks" value={performance?.openTasks ?? 0} />
                        <Stat label="Campaign requests" value={performance?.pendingCampaignRequests ?? 0} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '1.5rem', alignItems: 'start' }} className="db-grid-stack">
                        <div className="db-card">
                            <div className="db-card-header">
                                <h2 className="db-card-title">Your businesses</h2>
                                <Link to="/agent/businesses" className="db-btn db-btn-ghost">View all</Link>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {businesses.slice(0, 6).map((business) => (
                                    <Link key={business.id} to={`/agent/businesses/${business.id}`} style={{ textDecoration: 'none', color: 'inherit', display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', padding: '0.9rem', border: '1px solid #e2e8f0', borderRadius: '0.75rem' }}>
                                        <div>
                                            <div style={{ fontWeight: 800 }}>{business.name}</div>
                                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{business.highStreet?.name || 'No high street linked'}</div>
                                        </div>
                                        <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#2563eb' }}>Open →</span>
                                    </Link>
                                ))}
                                {businesses.length === 0 && <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No businesses assigned yet.</p>}
                            </div>
                        </div>

                        <div className="db-card">
                            <div className="db-card-header">
                                <h2 className="db-card-title">Task inbox</h2>
                                <Link to="/agent/tasks" className="db-btn db-btn-ghost">Open</Link>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {tasks.slice(0, 5).map((task) => (
                                    <div key={task.id} style={{ padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '0.75rem' }}>
                                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{task.title}</div>
                                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>{task.business?.name || 'General'} · {task.status.replace('_', ' ')}</div>
                                    </div>
                                ))}
                                {tasks.length === 0 && <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>No tasks assigned.</p>}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </AgentLayout>
    )
}

function Stat({ label, value }: { label: string; value: number }) {
    return (
        <div className="db-stat-card">
            <div className="db-stat-label">{label}</div>
            <div className="db-stat-value">{value}</div>
        </div>
    )
}
