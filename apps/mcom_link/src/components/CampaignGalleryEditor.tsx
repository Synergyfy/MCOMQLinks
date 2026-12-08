import { useEffect, useRef, useState } from 'react'
import { coreApi } from '../api/core'
import { isValidHttpUrl } from '../utils/url'
import ImageCropDialog from './ImageCropDialog'

interface CampaignGalleryEditorProps {
    imageUrls: string[]
    maxImages: number
    onChange: (urls: string[]) => void
    label?: string
}

const MAX_FILE_BYTES = 12 * 1024 * 1024
const ACCEPTED = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
])

export default function CampaignGalleryEditor({
    imageUrls,
    maxImages,
    onChange,
    label = 'Campaign images',
}: CampaignGalleryEditorProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const [uploading, setUploading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [urlDraft, setUrlDraft] = useState('')

    // Files are cropped one at a time before any upload happens. Refs hold the
    // queue because each crop dialog confirm happens across renders.
    const [cropFile, setCropFile] = useState<File | null>(null)
    const cropQueueRef = useRef<File[]>([])
    const croppedFilesRef = useRef<File[]>([])
    const imageUrlsRef = useRef(imageUrls)

    useEffect(() => {
        imageUrlsRef.current = imageUrls
    }, [imageUrls])

    const remaining = Math.max(0, maxImages - imageUrls.length)

    const update = (next: string[]) => {
        setError(null)
        if (next.length > maxImages) {
            setError(`Your plan allows up to ${maxImages} images per campaign.`)
            return
        }
        onChange(next)
    }

    const handleFiles = async (files: FileList | null) => {
        if (!files?.length) return
        setError(null)
        const selected = Array.from(files)
        if (selected.length > remaining) {
            setError(
                `You can add ${remaining} more image${remaining === 1 ? '' : 's'} on this plan.`,
            )
            return
        }
        for (const file of selected) {
            if (!ACCEPTED.has(file.type)) {
                setError('Use JPEG, PNG, WebP, GIF or AVIF images only.')
                return
            }
            if (file.size > MAX_FILE_BYTES) {
                setError(`${file.name} is larger than 12MB.`)
                return
            }
        }

        // Crop each image first, then upload the finished set together.
        cropQueueRef.current = [...selected]
        croppedFilesRef.current = []
        setCropFile(cropQueueRef.current.shift() ?? null)
    }

    const startNextCrop = () => {
        const next = cropQueueRef.current.shift()
        if (next) {
            setCropFile(next)
            return
        }
        setCropFile(null)
        void uploadCroppedFiles()
    }

    const uploadCroppedFiles = async () => {
        const files = croppedFilesRef.current
        croppedFilesRef.current = []
        if (!files.length) return

        setUploading(true)
        setError(null)
        try {
            const uploaded: string[] = []
            for (const file of files) {
                const result = await coreApi.uploads.image(file)
                if (result?.url) uploaded.push(result.url)
            }
            if (uploaded.length) {
                const next = [...imageUrlsRef.current, ...uploaded]
                imageUrlsRef.current = next
                update(next)
            }
        } catch (e) {
            setError((e as Error).message || 'Image upload failed. Please try again.')
        } finally {
            setUploading(false)
        }
    }

    const handleCropConfirm = (file: File) => {
        croppedFilesRef.current.push(file)
        startNextCrop()
    }

    const handleCropCancel = () => {
        cropQueueRef.current = []
        croppedFilesRef.current = []
        setCropFile(null)
    }

    const addUrl = () => {
        const url = urlDraft.trim()
        if (!isValidHttpUrl(url)) {
            setError('Enter a valid image URL starting with http:// or https://')
            return
        }
        if (imageUrls.includes(url)) {
            setError('That image is already in the gallery.')
            return
        }
        if (imageUrls.length >= maxImages) {
            setError(`Your plan allows up to ${maxImages} images per campaign.`)
            return
        }
        update([...imageUrls, url])
        setUrlDraft('')
    }

    const removeAt = (index: number) =>
        update(imageUrls.filter((_, i) => i !== index))

    const makePrimary = (index: number) => {
        if (index === 0) return
        const next = [...imageUrls]
        const [picked] = next.splice(index, 1)
        update([picked, ...next])
    }

    const move = (index: number, direction: -1 | 1) => {
        const target = index + direction
        if (target < 0 || target >= imageUrls.length) return
        const next = [...imageUrls]
        const [picked] = next.splice(index, 1)
        next.splice(target, 0, picked)
        update(next)
    }

    return (
        <div className="db-form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span className="db-label" style={{ marginBottom: 0 }}>{label}</span>
                <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>
                    {imageUrls.length}/{maxImages} used · first image is the gallery cover
                </span>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                style={{ display: 'none' }}
                onChange={(event) => {
                    void handleFiles(event.target.files)
                    event.target.value = ''
                }}
            />

            {imageUrls.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.65rem', marginTop: '0.35rem' }}>
                    {imageUrls.map((url, index) => (
                        <div
                            key={`${url}-${index}`}
                            style={{
                                border: index === 0 ? '2px solid #2563eb' : '1px solid #e2e8f0',
                                borderRadius: '0.75rem',
                                overflow: 'hidden',
                                background: '#f8fafc',
                                position: 'relative',
                            }}
                        >
                            <img
                                src={url}
                                alt={`Campaign image ${index + 1}`}
                                style={{ display: 'block', width: '100%', aspectRatio: '16/9', objectFit: 'cover' }}
                            />
                            {index === 0 && (
                                <span style={{ position: 'absolute', top: '0.4rem', left: '0.4rem', background: '#2563eb', color: '#fff', fontSize: '0.62rem', fontWeight: 900, padding: '0.15rem 0.45rem', borderRadius: '999px' }}>
                                    COVER
                                </span>
                            )}
                            <div style={{ display: 'flex', gap: '0.2rem', padding: '0.35rem', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    className="db-btn db-btn-ghost db-btn-sm"
                                    style={{ padding: '0.2rem 0.4rem', fontSize: '0.68rem' }}
                                    onClick={() => move(index, -1)}
                                    disabled={index === 0}
                                    aria-label="Move image earlier"
                                >
                                    ←
                                </button>
                                <button
                                    type="button"
                                    className="db-btn db-btn-ghost db-btn-sm"
                                    style={{ padding: '0.2rem 0.4rem', fontSize: '0.68rem' }}
                                    onClick={() => move(index, 1)}
                                    disabled={index === imageUrls.length - 1}
                                    aria-label="Move image later"
                                >
                                    →
                                </button>
                                <button
                                    type="button"
                                    className="db-btn db-btn-ghost db-btn-sm"
                                    style={{ padding: '0.2rem 0.4rem', fontSize: '0.65rem' }}
                                    onClick={() => makePrimary(index)}
                                    disabled={index === 0}
                                >
                                    Cover
                                </button>
                                <button
                                    type="button"
                                    className="db-btn db-btn-ghost db-btn-sm"
                                    style={{ marginLeft: 'auto', padding: '0.2rem 0.45rem', fontSize: '0.72rem', color: '#b91c1c' }}
                                    onClick={() => removeAt(index)}
                                    aria-label="Remove image"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div style={{ padding: '1rem', border: '1.5px dashed #cbd5e1', borderRadius: '0.75rem', background: '#f8fafc', color: '#64748b', fontSize: '0.85rem', marginTop: '0.35rem' }}>
                    No images yet. Add up to {maxImages} image{maxImages === 1 ? '' : 's'} for a richer customer gallery.
                </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                <button
                    type="button"
                    className="db-btn db-btn-primary"
                    style={{ padding: '0.55rem 0.9rem', fontSize: '0.8rem' }}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || remaining <= 0}
                >
                    {uploading ? 'Uploading…' : remaining > 0 ? '+ Add & crop images' : 'Image limit reached'}
                </button>
                <input
                    className="db-input"
                    type="url"
                    value={urlDraft}
                    onChange={(event) => { setUrlDraft(event.target.value); setError(null) }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault()
                            addUrl()
                        }
                    }}
                    placeholder="Or paste an image URL"
                    style={{ flex: '1 1 220px', minWidth: 0 }}
                    disabled={remaining <= 0}
                />
                <button
                    type="button"
                    className="db-btn db-btn-ghost"
                    onClick={addUrl}
                    disabled={remaining <= 0 || !urlDraft.trim()}
                >
                    Add URL
                </button>
            </div>

            {remaining === 0 && (
                <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
                    This plan's image allowance is fully used. Remove an image or upgrade to add more.
                </p>
            )}
            {error && (
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#b91c1c', fontWeight: 600 }}>{error}</p>
            )}

            <ImageCropDialog
                file={cropFile}
                title="Crop campaign image"
                onCancel={handleCropCancel}
                onConfirm={handleCropConfirm}
            />
        </div>
    )
}
