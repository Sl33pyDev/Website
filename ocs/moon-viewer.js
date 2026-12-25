// Shared Live + Fallback Markdown Viewer for /ocs/moon (and hidden Moon modal on /)
(function () {
    'use strict';

    const MOON_CONFIG = {
        liveBase: 'https://live.sl33pydev.me/ocs/moon/',
        fallbackBase: '/ocs/moon/',
        filename: 'Info.md',
        liveTimeoutMs: 2500,
        pollIntervalMs: 15000
    };

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function slugify(text) {
        return String(text)
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-');
    }

    function resolveAssetUrl(rawSrc, baseUrl) {
        const src = String(rawSrc || '').trim();
        if (!src) return '';
        if (/^https?:\/\//i.test(src)) return src;
        if (/^[a-z][a-z0-9+.-]*:/i.test(src)) return '';
        const clean = src.replace(/^\.?\//, '');
        return baseUrl + encodeURI(clean);
    }

    function renderInline(raw, baseUrl, fallbackBase) {
        const tokens = [];
        const stash = (html) => {
            const idx = tokens.length;
            tokens.push(html);
            return '\u0000T' + idx + '\u0000';
        };

        let s = String(raw);

        // Inline code
        s = s.replace(/`([^`]+)`/g, (_, code) =>
            stash('<code>' + escapeHtml(code) + '</code>')
        );

        // Images ![alt](url)
        s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, src, title) => {
            const resolved = resolveAssetUrl(src, baseUrl);
            if (!resolved) return '';
            const cleanRel = String(src).trim().replace(/^\.?\//, '');
            const fbUrl = (!/^https?:\/\//i.test(src) && fallbackBase && baseUrl !== fallbackBase)
                ? (fallbackBase + encodeURI(cleanRel))
                : '';
            const safeAlt = escapeHtml(alt);
            const safeTitle = title ? ' title="' + escapeHtml(title) + '"' : '';
            const fbAttr = fbUrl ? ' data-fallback-src="' + escapeHtml(fbUrl) + '"' : '';
            return stash(
                '<figure class="moon-figure">'
                + '<img class="moon-img" src="' + escapeHtml(resolved) + '" alt="' + safeAlt + '"' + safeTitle + fbAttr + ' loading="lazy">'
                + (alt && alt.toLowerCase() !== 'alt text'
                    ? '<figcaption class="moon-figcaption">' + safeAlt + '</figcaption>'
                    : '')
                + '</figure>'
            );
        });

        // Links [label](href)
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
            const trimmed = String(href).trim();
            const safeLabel = escapeHtml(label);
            if (trimmed.startsWith('#')) {
                const targetSlug = escapeHtml(trimmed.slice(1));
                return stash('<a href="#' + targetSlug + '" class="moon-anchor-link" data-moon-jump="' + targetSlug + '">' + safeLabel + '</a>');
            }
            if (/^https?:\/\//i.test(trimmed)) {
                return stash('<a href="' + escapeHtml(trimmed) + '" target="_blank" rel="noopener noreferrer">' + safeLabel + '</a>');
            }
            return safeLabel;
        });

        // Escape remaining raw HTML
        s = escapeHtml(s);

        // Bold, italic, strikethrough
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
        s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

        // Restore stashed HTML tokens
        s = s.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || '');
        return s;
    }

    function renderMarkdown(md, baseUrl, fallbackBase) {
        const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
        const out = [];
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];
            const trimmed = line.trim();

            if (!trimmed) {
                i++;
                continue;
            }

            // Horizontal rule (or legacy bare "#")
            if (/^(?:---+|\*\*\*+|___+|#)$/.test(trimmed)) {
                out.push('<hr class="moon-hr">');
                i++;
                continue;
            }

            // Fenced code block
            if (trimmed.startsWith('```')) {
                const codeLines = [];
                i++;
                while (i < lines.length && !lines[i].trim().startsWith('```')) {
                    codeLines.push(lines[i]);
                    i++;
                }
                if (i < lines.length) i++;
                out.push('<pre class="moon-pre"><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
                continue;
            }

            // Headings
            const hMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
            if (hMatch) {
                const level = hMatch[1].length;
                const rawText = hMatch[2].trim();
                const slug = slugify(rawText);
                const idAttr = slug ? ' id="' + escapeHtml(slug) + '" data-moon-section="' + escapeHtml(slug) + '"' : '';
                out.push('<h' + level + ' class="moon-h moon-h' + level + '"' + idAttr + '>' + renderInline(rawText, baseUrl, fallbackBase) + '</h' + level + '>');
                i++;
                continue;
            }

            // Blockquote
            if (/^>\s?/.test(trimmed)) {
                const qLines = [];
                while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
                    qLines.push(lines[i].trim().replace(/^>\s?/, ''));
                    i++;
                }
                out.push('<blockquote class="moon-quote">' + qLines.map(l => renderInline(l, baseUrl, fallbackBase)).join('<br>') + '</blockquote>');
                continue;
            }

            // Unordered list
            if (/^[-*+]\s+/.test(trimmed)) {
                const items = [];
                while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
                    const itemText = lines[i].trim().replace(/^[-*+]\s+/, '');
                    items.push('<li>' + renderInline(itemText, baseUrl, fallbackBase) + '</li>');
                    i++;
                }
                const isProfileList = items.length >= 4 && out.length <= 1;
                out.push('<ul class="moon-list' + (isProfileList ? ' moon-profile-list' : '') + '">' + items.join('') + '</ul>');
                continue;
            }

            // Ordered list
            if (/^\d+\.\s+/.test(trimmed)) {
                const items = [];
                while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                    const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
                    items.push('<li>' + renderInline(itemText, baseUrl, fallbackBase) + '</li>');
                    i++;
                }
                out.push('<ol class="moon-list">' + items.join('') + '</ol>');
                continue;
            }

            // Standalone image line
            if (/^!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)$/.test(trimmed)) {
                out.push(renderInline(trimmed, baseUrl, fallbackBase));
                i++;
                continue;
            }

            // Paragraph (collect consecutive text lines)
            const pLines = [];
            while (
                i < lines.length
                && lines[i].trim() !== ''
                && !/^(?:---+|\*\*\*+|___+|#|```|#{1,6}\s+|>\s?|[-*+]\s+|\d+\.\s+)/.test(lines[i].trim())
                && !/^!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)$/.test(lines[i].trim())
            ) {
                pLines.push(lines[i].trim());
                i++;
            }
            out.push('<p class="moon-p">' + pLines.map(l => renderInline(l, baseUrl, fallbackBase)).join('<br>') + '</p>');
        }

        return out.join('\n');
    }

    async function fetchWithTimeout(url, timeoutMs) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, {
                cache: 'no-store',
                signal: controller.signal
            });
        } finally {
            clearTimeout(timer);
        }
    }

    async function loadMoonDocument() {
        const bust = '?t=' + Date.now();
        // 1. Try live local tunnel first
        try {
            const liveRes = await fetchWithTimeout(
                MOON_CONFIG.liveBase + MOON_CONFIG.filename + bust,
                MOON_CONFIG.liveTimeoutMs
            );
            if (liveRes.ok) {
                const text = await liveRes.text();
                if (text && text.trim()) {
                    return {
                        text,
                        source: 'live',
                        baseUrl: MOON_CONFIG.liveBase,
                        lastModified: liveRes.headers.get('Last-Modified') || ''
                    };
                }
            }
        } catch (e) {
            // Fall through silently to static repo fallback
        }

        // 2. Fallback to static snapshot bundled at /ocs/moon/
        const fbRes = await fetch(MOON_CONFIG.fallbackBase + MOON_CONFIG.filename + bust, { cache: 'no-cache' });
        if (!fbRes.ok) {
            throw new Error('Could not load Moon dossier (' + fbRes.status + ')');
        }
        const text = await fbRes.text();
        return {
            text,
            source: 'fallback',
            baseUrl: MOON_CONFIG.fallbackBase,
            lastModified: fbRes.headers.get('Last-Modified') || ''
        };
    }

    let lightboxEl = null;
    function openLightbox(src, alt) {
        if (!lightboxEl) {
            lightboxEl = document.createElement('div');
            lightboxEl.className = 'moon-lightbox';
            lightboxEl.innerHTML = '<button type="button" class="moon-lightbox-close" aria-label="Close image">&times;</button>'
                + '<img class="moon-lightbox-img" src="" alt="">'
                + '<div class="moon-lightbox-caption"></div>';
            lightboxEl.addEventListener('click', (ev) => {
                if (ev.target === lightboxEl || ev.target.classList.contains('moon-lightbox-close')) {
                    lightboxEl.classList.remove('open');
                }
            });
            document.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape' && lightboxEl && lightboxEl.classList.contains('open')) {
                    lightboxEl.classList.remove('open');
                }
            });
            document.body.appendChild(lightboxEl);
        }
        const img = lightboxEl.querySelector('.moon-lightbox-img');
        const cap = lightboxEl.querySelector('.moon-lightbox-caption');
        img.src = src;
        img.alt = alt || '';
        cap.textContent = (alt && alt.toLowerCase() !== 'alt text') ? alt : '';
        lightboxEl.classList.add('open');
    }

    function wireContainerInteractions(container) {
        if (container.dataset.moonWired === '1') return;
        container.dataset.moonWired = '1';

        // Image fallback if a live image fails to load
        container.addEventListener('error', (ev) => {
            const img = ev.target;
            if (img && img.tagName === 'IMG' && img.dataset.fallbackSrc) {
                const fb = img.dataset.fallbackSrc;
                delete img.dataset.fallbackSrc;
                img.src = fb;
            }
        }, true);

        // Anchor jump links + image zoom lightbox
        container.addEventListener('click', (ev) => {
            const jump = ev.target.closest('[data-moon-jump]');
            if (jump) {
                ev.preventDefault();
                const slug = jump.getAttribute('data-moon-jump');
                const target = container.querySelector('[data-moon-section="' + CSS.escape(slug) + '"]');
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    target.classList.remove('moon-flash');
                    void target.offsetWidth;
                    target.classList.add('moon-flash');
                }
                return;
            }

            const img = ev.target.closest('img.moon-img');
            if (img) {
                openLightbox(img.currentSrc || img.src, img.alt);
            }
        });
    }

    function createMoonController(opts) {
        const bodyEl = opts.bodyEl;
        const statusEl = opts.statusEl;
        const isActive = opts.isActive || (() => true);
        let lastHash = '';
        let pollTimer = null;

        wireContainerInteractions(bodyEl);

        function updateStatus(source, lastModified) {
            if (!statusEl) return;
            const isLive = source === 'live';
            let timeNote = '';
            if (lastModified) {
                const parsed = new Date(lastModified);
                if (!Number.isNaN(parsed.getTime())) {
                    timeNote = ' · updated ' + parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                }
            }
            statusEl.className = 'moon-status ' + (isLive ? 'is-live' : 'is-fallback');
            statusEl.innerHTML = '<span class="moon-status-dot"></span>'
                + (isLive ? 'Live' : 'Cached snapshot')
                + escapeHtml(timeNote);
        }

        async function refresh(forceLoading) {
            if (forceLoading && !lastHash) {
                bodyEl.innerHTML = '<div class="moon-loading">Loading Moon\'s journal...</div>';
            }
            try {
                const doc = await loadMoonDocument();
                const fingerprint = doc.source + '|' + doc.text;
                updateStatus(doc.source, doc.lastModified);
                if (fingerprint !== lastHash) {
                    const prevScroll = opts.scrollEl ? opts.scrollEl.scrollTop : 0;
                    bodyEl.innerHTML = renderMarkdown(doc.text, doc.baseUrl, MOON_CONFIG.fallbackBase);
                    lastHash = fingerprint;
                    if (opts.scrollEl && prevScroll > 0) {
                        opts.scrollEl.scrollTop = prevScroll;
                    }
                    // Support initial URL hash on standalone /ocs/moon page
                    if (opts.honorHash && window.location.hash) {
                        const slug = window.location.hash.slice(1);
                        const target = bodyEl.querySelector('[data-moon-section="' + CSS.escape(slug) + '"]');
                        if (target) {
                            setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
                        }
                    }
                }
            } catch (err) {
                if (statusEl) {
                    statusEl.className = 'moon-status is-error';
                    statusEl.innerHTML = '<span class="moon-status-dot"></span>Offline';
                }
                if (!lastHash) {
                    bodyEl.innerHTML = '<div class="moon-error">Unable to load Moon\'s file right now.</div>';
                }
            }
        }

        function startPolling() {
            stopPolling();
            pollTimer = setInterval(() => {
                if (!document.hidden && isActive()) {
                    refresh(false);
                }
            }, MOON_CONFIG.pollIntervalMs);
        }

        function stopPolling() {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
        }

        return { refresh, startPolling, stopPolling };
    }

    window.MoonViewer = {
        createController: createMoonController
    };

    // Auto-init if we are on the standalone /ocs/moon page
    document.addEventListener('DOMContentLoaded', () => {
        const pageBody = document.getElementById('moonPageBody');
        if (!pageBody) return;
        const statusEl = document.getElementById('moonPageStatus');
        const refreshBtn = document.getElementById('moonPageRefresh');
        const ctrl = createMoonController({
            bodyEl: pageBody,
            statusEl: statusEl,
            honorHash: true
        });
        ctrl.refresh(true);
        ctrl.startPolling();
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => ctrl.refresh(false));
        }
    });
})();
