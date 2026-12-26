/* ==========================================================================
   NamuVocaroLyric Pure Utility Module (src/modules/utils.js)
   Loaded globally in browser and exported via CommonJS for Node unit tests.
   ========================================================================== */

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeCssColor(value, fallback = '#898983') {
    const v = String(value ?? '').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(v) || /^(?:rgb|rgba|hsl|hsla)\([0-9.,%\s]+\)$/.test(v) || /^[a-zA-Z]{3,20}$/.test(v)) {
        return v;
    }
    return fallback;
}

function sanitizeNamumarkContainer(container) {
    if (!container) return;
    container.querySelectorAll('script, iframe, object, embed, form').forEach((node) => node.remove());
    container.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
            const nameLower = attr.name.toLowerCase();
            if (nameLower.startsWith('on')) {
                el.removeAttribute(attr.name);
                continue;
            }
            if (nameLower === 'href' || nameLower === 'src' || nameLower === 'xlink:href') {
                const normalized = attr.value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
                if (normalized.startsWith('javascript:') || normalized.startsWith('vbscript:') || normalized.startsWith('data:text/html')) {
                    if (nameLower === 'href') {
                        el.setAttribute(attr.name, '#');
                    } else {
                        el.removeAttribute(attr.name);
                    }
                }
            }
        }
    });
}

function removeLastJongseong(text) {
    if (!text) return text;
    const lastChar = text.charAt(text.length - 1);
    const code = lastChar.charCodeAt(0);
    
    // 1. 한글 음절인 경우 (가 ~ 힣)
    if (code >= 0xAC00 && code <= 0xD7A3) {
        const syllableCode = code - 0xAC00;
        const jong = syllableCode % 28;
        if (jong > 0) {
            return text.substring(0, text.length - 1) + String.fromCharCode(code - jong);
        }
    }
    // 2. 한글 단독 자모인 경우 (호환 자모: 0x3130 ~ 0x318F, 기본 자모: 0x1100 ~ 0x11FF)
    else if ((code >= 0x3130 && code <= 0x318F) || (code >= 0x1100 && code <= 0x11FF)) {
        return text.substring(0, text.length - 1);
    }
    
    return text;
}

function compareVersions(v1, v2) {
    const parse = (v) => {
        const parts = String(v).replace(/[^0-9.]/g, '').split('.').map(Number);
        while (parts.length < 4) {
            parts.push(0); // 4자리 버전 형태로 패딩
        }
        return parts;
    };
    const p1 = parse(v1);
    const p2 = parse(v2);
    for (let i = 0; i < 4; i++) {
        if (p1[i] > p2[i]) return 1;
        if (p1[i] < p2[i]) return -1;
    }
    return 0;
}

function parseMediaStartSeconds(rawTime) {
    if (!rawTime) return 0;
    const s = String(rawTime).trim();
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    const match = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
    if (!match) return 0;
    const h = parseInt(match[1] || '0', 10);
    const m = parseInt(match[2] || '0', 10);
    const sec = parseInt(match[3] || '0', 10);
    return h * 3600 + m * 60 + sec;
}

function parseMediaUrl(raw) {
    const input = (raw || '').trim();
    if (!input) return null;

    // Bare Niconico ID (e.g. sm9, nm123, so456)
    const bareNico = input.match(/^((?:sm|nm|so)\d+)$/i);
    if (bareNico) {
        return { provider: 'nicovideo', id: bareNico[1].toLowerCase(), start: 0, label: `니코동 (${bareNico[1].toLowerCase()})` };
    }

    let urlObj;
    try {
        urlObj = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    } catch (_) {
        return null;
    }

    const host = urlObj.hostname.toLowerCase().replace(/^www\./, '');
    const pathParts = urlObj.pathname.split('/').filter(Boolean);

    // YouTube
    if (host === 'youtu.be') {
        const id = pathParts[0] || '';
        if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
            const start = parseMediaStartSeconds(urlObj.searchParams.get('t') || urlObj.searchParams.get('start'));
            return { provider: 'youtube', id, start, label: `YouTube (${id})` };
        }
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        let id = '';
        if (urlObj.pathname === '/watch') {
            id = urlObj.searchParams.get('v') || '';
        } else if (['shorts', 'embed', 'live', 'v'].includes(pathParts[0]) && pathParts[1]) {
            id = pathParts[1];
        }
        if (/^[A-Za-z0-9_-]{11}$/.test(id)) {
            const start = parseMediaStartSeconds(urlObj.searchParams.get('t') || urlObj.searchParams.get('start'));
            return { provider: 'youtube', id, start, label: `YouTube (${id})` };
        }
    }

    // Niconico Douga
    if (host === 'nico.ms' && pathParts[0]) {
        const nicoId = pathParts[0];
        if (/^(?:sm|nm|so)?\d+$/i.test(nicoId)) {
            return { provider: 'nicovideo', id: nicoId.toLowerCase(), start: 0, label: `니코동 (${nicoId.toLowerCase()})` };
        }
    }
    if (host === 'nicovideo.jp' || host === 'sp.nicovideo.jp' || host === 'embed.nicovideo.jp') {
        const watchIdx = pathParts.indexOf('watch');
        const nicoId = watchIdx !== -1 ? (pathParts[watchIdx + 1] || '') : '';
        if (/^(?:sm|nm|so)?\d+$/i.test(nicoId)) {
            return { provider: 'nicovideo', id: nicoId.toLowerCase(), start: 0, label: `니코동 (${nicoId.toLowerCase()})` };
        }
    }

    return null;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        escapeHtml,
        sanitizeCssColor,
        sanitizeNamumarkContainer,
        removeLastJongseong,
        compareVersions,
        parseMediaStartSeconds,
        parseMediaUrl
    };
}
