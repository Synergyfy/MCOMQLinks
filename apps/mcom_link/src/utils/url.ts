/** True when the value is an absolute http(s) URL. */
export function isValidHttpUrl(value: string): boolean {
    const trimmed = value.trim()
    if (!trimmed) return false
    try {
        const url = new URL(trimmed)
        return (
            (url.protocol === 'http:' || url.protocol === 'https:') &&
            Boolean(url.hostname)
        )
    } catch {
        return false
    }
}
