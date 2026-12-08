interface StatusBadgeProps {
    status: string
    label?: string
}

const COLORS: Record<string, { background: string; color: string }> = {
    draft: { background: '#f1f5f9', color: '#475569' },
    submitted: { background: '#fef3c7', color: '#92400e' },
    under_review: { background: '#fef3c7', color: '#92400e' },
    changes_required: { background: '#ffedd5', color: '#9a3412' },
    approved: { background: '#dcfce7', color: '#166534' },
    active: { background: '#dcfce7', color: '#166534' },
    scheduled: { background: '#dbeafe', color: '#1d4ed8' },
    paused: { background: '#fef3c7', color: '#92400e' },
    completed: { background: '#e2e8f0', color: '#334155' },
    rejected: { background: '#fee2e2', color: '#991b1b' },
    expired: { background: '#fee2e2', color: '#991b1b' },
    open: { background: '#dbeafe', color: '#1d4ed8' },
    accepted: { background: '#e0e7ff', color: '#3730a3' },
    in_progress: { background: '#e0e7ff', color: '#3730a3' },
    pending: { background: '#fef3c7', color: '#92400e' },
    cancelled: { background: '#f1f5f9', color: '#64748b' },
    suspended: { background: '#fee2e2', color: '#991b1b' },
}

export default function StatusBadge({ status, label }: StatusBadgeProps) {
    const palette = COLORS[status] || {
        background: '#f1f5f9',
        color: '#475569',
    }
    return (
        <span
            style={{
                display: 'inline-block',
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                fontSize: '0.7rem',
                fontWeight: 800,
                textTransform: 'capitalize',
                letterSpacing: '0.02em',
                ...palette,
            }}
        >
            {(label ?? status).replace(/_/g, ' ')}
        </span>
    )
}
