import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import { operationsApi } from '../../api/customer'

function formatEntityType(value: string) {
    return value
        .replace(/_/g, ' ')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .replace(/^\w/, (letter) => letter.toUpperCase())
}

export default function AdminOperationsPage() {
    const [alerts, setAlerts] = useState<any>(null)
    const [reminders, setReminders] = useState<any>(null)
    const [result, setResult] = useState<string | null>(null)
    const [error, setError] = useState<string | null>(null)

    const load = () => {
        Promise.all([operationsApi.alerts(), operationsApi.reminders()])
            .then(([a, r]) => {
                setAlerts(a)
                setReminders(r)
            })
            .catch((err) => setError(err?.message))
    }

    useEffect(load, [])

    const run = async () => {
        const outcome = await operationsApi.runReminders()
        setResult(`Created ${outcome.created}, skipped ${outcome.skipped} (total ${outcome.total}).`)
        load()
    }

    const section = (title: string, rows: any[], render: (row: any) => string, link: string) => (
        <div className="db-card" style={{ padding: '0.9rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 style={{ fontSize: '0.95rem', margin: 0 }}>{title}</h2>
                <Link to={link} style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 700 }}>Open</Link>
            </div>
            {rows.length === 0 ? (
                <p style={{ color: '#15803d', fontSize: '0.8rem', marginBottom: 0 }}>All clear.</p>
            ) : (
                <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem', fontSize: '0.8rem', color: '#475569' }}>
                    {rows.map((row, index) => <li key={index}>{render(row)}</li>)}
                </ul>
            )}
        </div>
    )

    return (
        <AdminLayout title="Operations">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!alerts && !error && <p style={{ color: '#64748b' }}>Loading operational alerts…</p>}
            {alerts && (
                <>
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button className="db-btn db-btn-primary" onClick={run}>Run reminders now</button>
                        <button className="db-btn db-btn-ghost" onClick={load}>Refresh</button>
                        {reminders && <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{reminders.total} pending reminders</span>}
                        {result && <span style={{ fontSize: '0.78rem', color: '#15803d', fontWeight: 700 }}>{result}</span>}
                    </div>
                    {section('Empty active rotators', alerts.zeroContentRotators, (r) => `${r.name} (${r.rotatorType})`, '/admin/rotators')}
                    {section('Support waiting over 24h', alerts.waitingSupport, (r) => `${r.subject}`, '/admin/support')}
                    {section('Overdue approvals', alerts.overdueApprovals, (r) => `${formatEntityType(r.entityType)} awaiting review since ${new Date(r.createdAt).toLocaleDateString()}`, '/admin/approvals')}
                    {section('Content expiring in 14 days', alerts.expiringItems, (r) => `${r.title} · ${new Date(r.endDate).toLocaleDateString()}`, '/admin/approvals')}
                    {section('Campaigns expiring in 14 days', alerts.expiringCampaigns, (r) => `${r.name} · ${new Date(r.endDate).toLocaleDateString()}`, '/admin/campaigns')}
                    {section('Subscriptions expiring in 30 days', alerts.expiringSubscriptions, (r) => `${r.name} · ${new Date(r.planExpiresAt).toLocaleDateString()}`, '/admin/businesses')}
                </>
            )}
        </AdminLayout>
    )
}
