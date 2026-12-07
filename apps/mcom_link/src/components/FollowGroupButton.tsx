import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { customerApi, isCustomer } from '../api/customer'

const buttonStyle: React.CSSProperties = {
    padding: '0.65rem 1rem',
    borderRadius: '0.75rem',
    border: '1px solid #cbd5e1',
    background: '#fff',
    color: '#0f172a',
    fontWeight: 800,
    fontSize: '0.8rem',
    cursor: 'pointer',
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
}

export default function FollowGroupButton({ groupId }: { groupId: string }) {
    const location = useLocation()
    const customer = isCustomer()
    const [following, setFollowing] = useState(false)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        if (!customer) return
        customerApi
            .follows()
            .then((data) => {
                const rows = Array.isArray(data?.groups) ? data.groups : []
                setFollowing(rows.some((row: any) => row.id === groupId))
            })
            .catch(() => undefined)
    }, [groupId, customer])

    if (!customer) {
        return (
            <Link
                to={`/customer/login?next=${encodeURIComponent(location.pathname)}`}
                style={buttonStyle}
            >
                + Follow group
            </Link>
        )
    }

    const toggle = async () => {
        if (busy) return
        setBusy(true)
        const next = !following
        setFollowing(next)
        try {
            if (next) await customerApi.followGroup(groupId)
            else await customerApi.unfollowGroup(groupId)
        } catch {
            setFollowing(!next)
        } finally {
            setBusy(false)
        }
    }

    return (
        <button onClick={toggle} disabled={busy} style={buttonStyle}>
            {following ? '✓ Following group' : '+ Follow group'}
        </button>
    )
}
