import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
    type CSSProperties,
    type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { isValidHttpUrl } from '../utils/url'

const OUTPUT_WIDTH = 1280
const MAX_FILE_BYTES = 12 * 1024 * 1024

export type RatioKey = 'original' | '1:1' | '4:3' | '16:9' | '3:2'

interface RatioOption {
    key: RatioKey
    label: string
    value?: number
}

const RATIO_OPTIONS: RatioOption[] = [
    { key: 'original', label: 'Original' },
    { key: '1:1', label: '1:1', value: 1 },
    { key: '4:3', label: '4:3', value: 4 / 3 },
    { key: '16:9', label: '16:9', value: 16 / 9 },
    { key: '3:2', label: '3:2', value: 3 / 2 },
]

interface EditorState {
    file: File
    url: string
    width: number
    height: number
}

interface ImageSelectorProps {
    file: File | null
    imageUrl?: string | null
    onChange: (file: File | null) => void
    onUrlChange?: (url: string) => void
    onRemove: () => void
    label?: string
    title?: string
    defaultRatio?: RatioKey
    previewAspect?: string
    previewMaxWidth?: string
    previewFit?: 'cover' | 'contain'
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value))

const iconButtonStyle: CSSProperties = {
    width: '2.25rem',
    height: '2.25rem',
    borderRadius: '0.65rem',
    border: '1px solid #e2e8f0',
    background: '#ffffff',
    color: '#475569',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '1.1rem',
    fontWeight: 700,
    cursor: 'pointer',
    flexShrink: 0,
}

const CropIcon = ({ size = 20 }: { size?: number }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M6 2v14a2 2 0 0 0 2 2h14" />
        <path d="M18 22V8a2 2 0 0 0-2-2H2" />
    </svg>
)

export default function ImageSelector({
    file,
    imageUrl,
    onChange,
    onUrlChange,
    onRemove,
    label = 'Image',
    title = 'Crop image',
    defaultRatio = '16:9',
    previewAspect = '16 / 9',
    previewMaxWidth = '100%',
    previewFit = 'cover',
}: ImageSelectorProps) {
    const [previewUrl, setPreviewUrl] = useState<string | null>(null)
    const [editor, setEditor] = useState<EditorState | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [urlDraft, setUrlDraft] = useState(imageUrl || '')
    const [urlError, setUrlError] = useState<string | null>(null)
    const [ratio, setRatio] = useState<RatioKey>(defaultRatio)
    const [zoom, setZoom] = useState(1)
    const [offset, setOffset] = useState({ x: 0, y: 0 })
    const [stage, setStage] = useState({ width: 640, height: 360 })
    const [cropping, setCropping] = useState(false)

    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const stageRef = useRef<HTMLDivElement | null>(null)
    const dragRef = useRef<{
        startX: number
        startY: number
        offsetX: number
        offsetY: number
    } | null>(null)

    const currentUrl = previewUrl || imageUrl || null

    useEffect(() => {
        if (!file) {
            setPreviewUrl(null)
            return
        }
        const url = URL.createObjectURL(file)
        setPreviewUrl(url)
        return () => URL.revokeObjectURL(url)
    }, [file])

    useEffect(() => {
        setUrlDraft(imageUrl || '')
        setUrlError(null)
    }, [imageUrl])

    useEffect(() => {
        if (!editor) return
        const element = stageRef.current
        if (!element) return

        const measure = () => {
            const rect = element.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
                setStage({ width: rect.width, height: rect.height })
            }
        }

        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        return () => observer.disconnect()
    }, [editor])

    const aspect = useMemo(() => {
        if (!editor) return 16 / 9
        if (ratio === 'original') return editor.width / editor.height
        return RATIO_OPTIONS.find((option) => option.key === ratio)?.value ?? 16 / 9
    }, [editor, ratio])

    const cropBox = useMemo(() => {
        const availableWidth = Math.max(120, stage.width - 32)
        const availableHeight = Math.max(120, stage.height - 32)
        let width = availableWidth
        let height = width / aspect
        if (height > availableHeight) {
            height = availableHeight
            width = height * aspect
        }
        return {
            width: Math.max(100, Math.floor(width)),
            height: Math.max(100, Math.floor(height)),
        }
    }, [stage, aspect])

    const geometry = useMemo(() => {
        if (!editor) return null
        // For "Original" the image is fitted to the crop frame so the whole
        // image is visible. Forced ratios let the image cover the stage while
        // the crop window sits on top.
        const frame = ratio === 'original' ? cropBox : stage
        const coverScale = Math.max(
            frame.width / editor.width,
            frame.height / editor.height,
        )
        const displayWidth = editor.width * coverScale * zoom
        const displayHeight = editor.height * coverScale * zoom
        return {
            coverScale,
            displayWidth,
            displayHeight,
            maxX: Math.max(0, (displayWidth - cropBox.width) / 2),
            maxY: Math.max(0, (displayHeight - cropBox.height) / 2),
        }
    }, [editor, ratio, cropBox, stage, zoom])

    useEffect(() => {
        if (!geometry) return
        setOffset((previous) => {
            const x = clamp(previous.x, -geometry.maxX, geometry.maxX)
            const y = clamp(previous.y, -geometry.maxY, geometry.maxY)
            return x === previous.x && y === previous.y ? previous : { x, y }
        })
    }, [geometry])

    const resetView = () => {
        setZoom(1)
        setOffset({ x: 0, y: 0 })
    }

    const resetEditor = (next: EditorState | null) => {
        if (editor) URL.revokeObjectURL(editor.url)
        setEditor(next)
        setRatio(defaultRatio)
        setZoom(1)
        setOffset({ x: 0, y: 0 })
        setError(null)
        dragRef.current = null
    }

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const selected = event.target.files?.[0]
        event.target.value = ''
        if (!selected) return

        setError(null)
        if (!selected.type.startsWith('image/')) {
            setError('Please choose an image file.')
            return
        }
        if (selected.size > MAX_FILE_BYTES) {
            setError('That image is larger than 12MB. Please choose a smaller file.')
            return
        }

        const url = URL.createObjectURL(selected)
        const image = new Image()
        image.onload = () => {
            if (!image.naturalWidth || !image.naturalHeight) {
                URL.revokeObjectURL(url)
                setError('That image could not be read. Please try another file.')
                return
            }
            resetEditor({
                file: selected,
                url,
                width: image.naturalWidth,
                height: image.naturalHeight,
            })
        }
        image.onerror = () => {
            URL.revokeObjectURL(url)
            setError('That image could not be read. Please try another file.')
        }
        image.src = url
    }

    const handleRatioChange = (next: RatioKey) => {
        setRatio(next)
        resetView()
    }

    const applyUrl = () => {
        const value = urlDraft.trim()
        if (!isValidHttpUrl(value)) {
            setUrlError('Enter a valid image URL starting with http:// or https://')
            return
        }
        setUrlError(null)
        setUrlDraft(value)
        onChange(null)
        onUrlChange?.(value)
    }

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (!geometry) return
        event.currentTarget.setPointerCapture(event.pointerId)
        dragRef.current = {
            startX: event.clientX,
            startY: event.clientY,
            offsetX: offset.x,
            offsetY: offset.y,
        }
    }

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current
        if (!drag || !geometry) return
        setOffset({
            x: clamp(
                drag.offsetX + (event.clientX - drag.startX),
                -geometry.maxX,
                geometry.maxX,
            ),
            y: clamp(
                drag.offsetY + (event.clientY - drag.startY),
                -geometry.maxY,
                geometry.maxY,
            ),
        })
    }

    const endDrag = () => {
        dragRef.current = null
    }

    const handleCrop = async () => {
        if (!editor || !geometry) return
        setCropping(true)
        setError(null)
        try {
            const image = new Image()
            image.src = editor.url
            try {
                await image.decode()
            } catch {
                // Older browsers may not implement decode(); the image is
                // still loaded by the time it has been displayed in the editor.
            }

            const scale = geometry.coverScale * zoom
            const imageLeft = (stage.width - geometry.displayWidth) / 2 + offset.x
            const imageTop = (stage.height - geometry.displayHeight) / 2 + offset.y
            const cropLeft = (stage.width - cropBox.width) / 2
            const cropTop = (stage.height - cropBox.height) / 2

            const sourceX = clamp((cropLeft - imageLeft) / scale, 0, editor.width)
            const sourceY = clamp((cropTop - imageTop) / scale, 0, editor.height)
            const sourceWidth = clamp(
                cropBox.width / scale,
                1,
                editor.width - sourceX,
            )
            const sourceHeight = clamp(
                cropBox.height / scale,
                1,
                editor.height - sourceY,
            )

            const canvas = document.createElement('canvas')
            canvas.width = OUTPUT_WIDTH
            canvas.height = Math.max(1, Math.round(OUTPUT_WIDTH / aspect))
            const context = canvas.getContext('2d')
            if (!context) {
                throw new Error('Canvas is not available')
            }
            context.imageSmoothingQuality = 'high'
            context.drawImage(
                image,
                sourceX,
                sourceY,
                sourceWidth,
                sourceHeight,
                0,
                0,
                canvas.width,
                canvas.height,
            )

            const keepTransparency = editor.file.type === 'image/png'
            const mimeType = keepTransparency ? 'image/png' : 'image/jpeg'
            const extension = keepTransparency ? 'png' : 'jpg'
            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, mimeType, 0.9),
            )
            if (!blob) throw new Error('Could not create image')

            const baseName = editor.file.name.replace(/\.[^.]+$/, '') || 'product'
            const cropped = new File([blob], `${baseName}-cropped.${extension}`, {
                type: mimeType,
            })

            onChange(cropped)
            resetEditor(null)
        } catch (cropError) {
            setError(
                cropError instanceof Error
                    ? cropError.message
                    : 'Could not crop that image. Please try again.',
            )
        } finally {
            setCropping(false)
        }
    }

    const handleKeepOriginal = () => {
        if (!editor) return
        onChange(editor.file)
        resetEditor(null)
    }

    const displayGeometry = geometry

    return (
        <div className="db-form-group">
            <span className="db-label">{label}</span>
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                style={{ display: 'none' }}
            />

            {currentUrl ? (
                <div style={{ position: 'relative', width: '100%', maxWidth: previewMaxWidth, borderRadius: '0.75rem', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <img
                        src={currentUrl}
                        alt="Selected item"
                        style={{ display: 'block', width: '100%', aspectRatio: previewAspect, objectFit: previewFit }}
                    />
                    <div style={{ position: 'absolute', right: '0.5rem', bottom: '0.5rem', display: 'flex', gap: '0.4rem' }}>
                        <button
                            type="button"
                            className="db-btn"
                            style={{ padding: '0.4rem 0.65rem', fontSize: '0.75rem', background: '#ffffff' }}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            Change
                        </button>
                        <button
                            type="button"
                            className="db-btn"
                            style={{ padding: '0.4rem 0.65rem', fontSize: '0.75rem', background: '#ffffff', color: '#b91c1c' }}
                            onClick={() => {
                                if (editor) resetEditor(null)
                                setUrlDraft('')
                                setUrlError(null)
                                onRemove()
                            }}
                        >
                            Remove
                        </button>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                        width: '100%',
                        maxWidth: previewMaxWidth,
                        aspectRatio: previewAspect,
                        borderRadius: '0.75rem',
                        border: '1.5px dashed #cbd5e1',
                        background: '#f8fafc',
                        color: '#475569',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                    }}
                >
                    <span style={{ fontSize: '1.6rem' }} aria-hidden="true">🖼️</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>Choose an image</span>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>You can crop it before saving</span>
                </button>
            )}

            {onUrlChange && (
                <div style={{ display: 'grid', gap: '0.35rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b' }}>
                        Or paste an image URL
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'stretch', flexWrap: 'wrap' }}>
                        <input
                            className="db-input"
                            type="url"
                            value={urlDraft}
                            onChange={(event) => {
                                setUrlDraft(event.target.value)
                                setUrlError(null)
                            }}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault()
                                    applyUrl()
                                }
                            }}
                            placeholder="https://example.com/image.jpg"
                            aria-label="Image URL"
                            style={{ flex: '1 1 220px', minWidth: 0 }}
                        />
                        <button
                            type="button"
                            className="db-btn db-btn-ghost"
                            onClick={applyUrl}
                            style={{ whiteSpace: 'nowrap' }}
                        >
                            Use URL
                        </button>
                    </div>
                    {urlError && (
                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#b91c1c' }}>{urlError}</p>
                    )}
                </div>
            )}

            {error && !editor && (
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#b91c1c' }}>{error}</p>
            )}

            {editor && displayGeometry && createPortal(
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1200,
                        background: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(5px)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.25rem',
                    }}
                    onClick={() => resetEditor(null)}
                >
                    <div
                        className="db-modal"
                        style={{ maxWidth: '820px', width: '100%', maxHeight: '94vh', overflow: 'hidden' }}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.9rem',
                                padding: '1.25rem 1.5rem',
                                borderBottom: '1px solid #e2e8f0',
                            }}
                        >
                            <div
                                style={{
                                    width: '2.5rem',
                                    height: '2.5rem',
                                    borderRadius: '0.75rem',
                                    background: '#fff7ed',
                                    color: '#f97316',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <CropIcon />
                            </div>
                            <div style={{ flex: 1 }}>
                                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 900, color: '#0f172a' }}>
                                    {title}
                                </h2>
                                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                                    Choose a ratio or keep the full image.
                                </p>
                            </div>
                            <button
                                className="db-btn db-btn-ghost"
                                type="button"
                                onClick={() => resetEditor(null)}
                                aria-label="Close cropper"
                            >
                                ✕
                            </button>
                        </div>

                        <div style={{ padding: '1rem', background: '#f8fafc' }}>
                            <div
                                ref={stageRef}
                                style={{
                                    position: 'relative',
                                    width: '100%',
                                    height: 'clamp(260px, 46vh, 460px)',
                                    background: '#1e293b',
                                    backgroundImage:
                                        'radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px)',
                                    backgroundSize: '12px 12px',
                                    borderRadius: '0.85rem',
                                    overflow: 'hidden',
                                }}
                            >
                                <img
                                    src={editor.url}
                                    alt=""
                                    draggable={false}
                                    style={{
                                        position: 'absolute',
                                        left: '50%',
                                        top: '50%',
                                        width: `${displayGeometry.displayWidth}px`,
                                        height: `${displayGeometry.displayHeight}px`,
                                        maxWidth: 'none',
                                        pointerEvents: 'none',
                                        userSelect: 'none',
                                        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                                    }}
                                />

                                <div
                                    onPointerDown={handlePointerDown}
                                    onPointerMove={handlePointerMove}
                                    onPointerUp={endDrag}
                                    onPointerCancel={endDrag}
                                    style={{
                                        position: 'absolute',
                                        left: '50%',
                                        top: '50%',
                                        width: `${cropBox.width}px`,
                                        height: `${cropBox.height}px`,
                                        transform: 'translate(-50%, -50%)',
                                        border: '2px solid rgba(255, 255, 255, 0.95)',
                                        borderRadius: '0.35rem',
                                        boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.62)',
                                        cursor: 'grab',
                                        touchAction: 'none',
                                        userSelect: 'none',
                                    }}
                                >
                                    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                                        <div style={{ position: 'absolute', left: '33.333%', top: 0, bottom: 0, width: 1, background: 'rgba(255, 255, 255, 0.45)' }} />
                                        <div style={{ position: 'absolute', left: '66.666%', top: 0, bottom: 0, width: 1, background: 'rgba(255, 255, 255, 0.45)' }} />
                                        <div style={{ position: 'absolute', top: '33.333%', left: 0, right: 0, height: 1, background: 'rgba(255, 255, 255, 0.45)' }} />
                                        <div style={{ position: 'absolute', top: '66.666%', left: 0, right: 0, height: 1, background: 'rgba(255, 255, 255, 0.45)' }} />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div
                            style={{
                                padding: '0.9rem 1.5rem',
                                display: 'grid',
                                gap: '0.8rem',
                                borderTop: '1px solid #e2e8f0',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', minWidth: '2.5rem' }}>
                                    Ratio
                                </span>
                                {RATIO_OPTIONS.map((option) => {
                                    const active = ratio === option.key
                                    return (
                                        <button
                                            key={option.key}
                                            type="button"
                                            onClick={() => handleRatioChange(option.key)}
                                            style={{
                                                padding: '0.35rem 0.7rem',
                                                borderRadius: '999px',
                                                border: active ? '1px solid #f97316' : '1px solid #e2e8f0',
                                                background: active ? '#f97316' : '#ffffff',
                                                color: active ? '#ffffff' : '#475569',
                                                fontWeight: 700,
                                                fontSize: '0.78rem',
                                                cursor: 'pointer',
                                                fontFamily: 'inherit',
                                            }}
                                        >
                                            {option.label}
                                        </button>
                                    )
                                })}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <button
                                    type="button"
                                    style={iconButtonStyle}
                                    onClick={() => setZoom((value) => Math.max(1, Number((value - 0.1).toFixed(2))))}
                                    aria-label="Zoom out"
                                >
                                    −
                                </button>
                                <input
                                    type="range"
                                    min="1"
                                    max="3"
                                    step="0.01"
                                    value={zoom}
                                    onChange={(event) => setZoom(Number(event.target.value))}
                                    style={{ flex: 1 }}
                                    aria-label="Zoom"
                                />
                                <button
                                    type="button"
                                    style={iconButtonStyle}
                                    onClick={() => setZoom((value) => Math.min(3, Number((value + 0.1).toFixed(2))))}
                                    aria-label="Zoom in"
                                >
                                    +
                                </button>
                                <button
                                    type="button"
                                    style={iconButtonStyle}
                                    onClick={resetView}
                                    aria-label="Reset zoom"
                                >
                                    ↺
                                </button>
                            </div>

                            {error && (
                                <p style={{ margin: 0, fontSize: '0.75rem', color: '#b91c1c' }}>{error}</p>
                            )}
                        </div>

                        <div
                            style={{
                                padding: '1rem 1.5rem',
                                borderTop: '1px solid #e2e8f0',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: '0.65rem',
                                flexWrap: 'wrap',
                            }}
                        >
                            <button
                                className="db-btn db-btn-ghost"
                                type="button"
                                onClick={() => resetEditor(null)}
                            >
                                Cancel
                            </button>
                            <button
                                className="db-btn db-btn-ghost"
                                type="button"
                                onClick={handleKeepOriginal}
                            >
                                Keep original
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleCrop()}
                                disabled={cropping}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    padding: '0.65rem 1.25rem',
                                    borderRadius: '0.75rem',
                                    border: 'none',
                                    background: '#f97316',
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    fontSize: '0.9rem',
                                    fontFamily: 'inherit',
                                    cursor: cropping ? 'wait' : 'pointer',
                                    opacity: cropping ? 0.75 : 1,
                                }}
                            >
                                <CropIcon size={16} />
                                {cropping ? 'Cropping…' : 'Crop & use'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </div>
    )
}
