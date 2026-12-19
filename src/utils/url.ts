/**
 * Browsers drop tabs and line breaks anywhere in a URL and trim control characters and
 * spaces from its ends, so `java\tscript:` opens as `javascript:`. The safety check runs on
 * the URL as the browser will read it, not on the raw attribute.
 */
function browserUrl(value: string): string {
    const characters = [...value].filter((character) => !'\t\n\r'.includes(character));
    let start = 0;
    let end = characters.length;
    while (start < end && (characters[start]?.charCodeAt(0) ?? 0) <= 0x20) start += 1;
    while (end > start && (characters[end - 1]?.charCodeAt(0) ?? 0) <= 0x20) end -= 1;
    return characters.slice(start, end).join('');
}

function hasControlCharacter(value: string): boolean {
    return [...value].some((character) => {
        const code = character.charCodeAt(0);
        return code < 0x20 || code === 0x7f;
    });
}

export function isSafeUrl(
    value: string,
    options: { allowRelative: boolean; allowDataImage?: boolean },
): boolean {
    const url = browserUrl(value);
    if (!url) return false;
    if (hasControlCharacter(url)) return false;
    if (/^(javascript|vbscript):/i.test(url)) return false;
    if (/^data:/i.test(url))
        return Boolean(
            options.allowDataImage && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(url),
        );
    if (/^(https?:|mailto:|tel:|blob:|#)/i.test(url)) return true;
    if (!options.allowRelative || /^[a-z][a-z\d+.-]*:/i.test(url)) return false;
    return resolvesToHttp(url);
}

/** A relative URL is safe only when the browser resolves it to an http(s) address. */
function resolvesToHttp(url: string): boolean {
    try {
        return ['http:', 'https:'].includes(new URL(url, 'https://editor.invalid/').protocol);
    } catch {
        return false;
    }
}
export function normalizeUrl(
    value: string,
    options: { relativeUrls: boolean; removeScriptHost: boolean; convertUrls: boolean },
): string {
    const trimmed = value.trim();
    if (
        !options.convertUrls ||
        options.relativeUrls ||
        /^(data:|blob:|#|mailto:|tel:)/i.test(trimmed)
    )
        return trimmed;
    try {
        const url = new URL(trimmed, window.location.href);
        return options.removeScriptHost && url.origin === window.location.origin
            ? `${url.pathname}${url.search}${url.hash}`
            : url.href;
    } catch {
        return trimmed;
    }
}
