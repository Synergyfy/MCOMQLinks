import { useEffect, useMemo, useState } from 'react'

interface CampaignGalleryProps {
    images?: string[] | null
    imageUrl?: string | null
    alt: string
    eager?: boolean
}

/**
 * Customer-facing campaign gallery. Shows the primary image large with a
 * swipeable/thumbnail strip underneath. It degrades to the legacy single
 * `imageUrl` when an older campaign has no gallery.
 */
export default function CampaignGallery({
    images,
    imageUrl,
    alt,
    eager = false,
}: CampaignGalleryProps) {
    const gallery = useMemo(() => {
        const list = (images && images.length ? images : imageUrl ? [imageUrl] : [])
            .map((url) => (url || '').trim())
            .filter(Boolean)
        return Array.from(new Set(list))
    }, [images, imageUrl])

    const [activeIndex, setActiveIndex] = useState(0)

    useEffect(() => {
        if (activeIndex >= gallery.length) setActiveIndex(0)
    }, [activeIndex, gallery.length])

    if (!gallery.length) return null

    const active = gallery[Math.min(activeIndex, gallery.length - 1)]

    const goTo = (index: number) => {
        if (!gallery.length) return
        setActiveIndex((index + gallery.length) % gallery.length)
    }

    return (
        <div className="campaign-gallery">
            <div className="campaign-gallery-main">
                <img
                    src={active}
                    alt={alt}
                    className="campaign-gallery-image"
                    loading={eager ? 'eager' : 'lazy'}
                />
                {gallery.length > 1 && (
                    <>
                        <button
                            type="button"
                            className="campaign-gallery-arrow prev"
                            onClick={() => goTo(activeIndex - 1)}
                            aria-label="Previous image"
                        >
                            ‹
                        </button>
                        <button
                            type="button"
                            className="campaign-gallery-arrow next"
                            onClick={() => goTo(activeIndex + 1)}
                            aria-label="Next image"
                        >
                            ›
                        </button>
                        <div className="campaign-gallery-counter">
                            {activeIndex + 1} / {gallery.length}
                        </div>
                    </>
                )}
            </div>

            {gallery.length > 1 && (
                <div className="campaign-gallery-thumbs" role="tablist" aria-label="Campaign images">
                    {gallery.map((url, index) => (
                        <button
                            key={`${url}-${index}`}
                            type="button"
                            role="tab"
                            aria-selected={index === activeIndex}
                            className={`campaign-gallery-thumb ${index === activeIndex ? 'active' : ''}`}
                            onClick={() => goTo(index)}
                        >
                            <img src={url} alt="" loading="lazy" />
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
