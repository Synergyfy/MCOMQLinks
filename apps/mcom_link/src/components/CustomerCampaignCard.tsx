import { Link } from 'react-router-dom'

export default function CustomerCampaignCard({ campaign }: { campaign: any }) {
    return (
        <Link
            to={`/campaign/${campaign.slug}`}
            style={{ textDecoration: 'none', color: 'inherit' }}
        >
            <div className="db-card" style={{ height: '100%', padding: 0, overflow: 'hidden' }}>
                {campaign.imageUrl ? (
                    <img
                        src={campaign.imageUrl}
                        alt={campaign.title || campaign.headline}
                        style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover' }}
                    />
                ) : (
                    <div style={{ width: '100%', aspectRatio: '16/9', background: '#f1f5f9' }} />
                )}
                <div style={{ padding: '0.85rem' }}>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800 }}>
                        {campaign.businessName}
                    </div>
                    <h3 style={{ margin: '0.3rem 0', fontSize: '0.95rem', fontWeight: 800 }}>
                        {campaign.title || campaign.headline}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b', lineHeight: 1.5 }}>
                        {campaign.description}
                    </p>
                    {campaign.externalCouponCode && (
                        <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', fontWeight: 800, color: '#475569' }}>
                            Code: {campaign.externalCouponCode}
                        </div>
                    )}
                </div>
            </div>
        </Link>
    )
}
