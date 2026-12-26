/* ==========================================================================
   NamuVocaroLyric Original Song Player ("원곡듣기" — Audio-Only & PIP)
   (src/modules/media_player.js)
   ========================================================================== */

const MEDIA_STATE = {
    active: false,
    media: null,
    videoTitle: '',
    titleReqSeq: 0,
    mode: 'audio', // 'audio' | 'pip'
    playing: false,
    muted: false,
    lastUnmutedVolume: 100,
    bridgeBaseUrl: null,
    pipRect: null // { left, top, width, height }
};

function initMediaPlayer() {
    const btnOpen = document.getElementById('btn-open-media-modal');
    const modal = document.getElementById('media-setup-modal');
    const btnCloseModal = document.getElementById('btn-close-media-modal');
    const btnCancel = document.getElementById('btn-media-cancel');
    const btnApply = document.getElementById('btn-media-apply');
    const btnStop = document.getElementById('btn-media-stop');
    const urlInput = document.getElementById('media-url-input');
    const detectBadge = document.getElementById('media-detect-badge');

    const audioControls = document.getElementById('audio-mini-controls');
    const btnRewind = document.getElementById('btn-audio-rewind');
    const btnToggle = document.getElementById('btn-audio-toggle');
    const btnForward = document.getElementById('btn-audio-forward');
    const volumeWrapper = document.getElementById('audio-volume-wrapper');
    const btnVolume = document.getElementById('btn-audio-volume');
    const iconVolOn = document.getElementById('icon-volume-on');
    const iconVolMuted = document.getElementById('icon-volume-muted');
    const volumeTrack = document.getElementById('volume-slider-track');
    const volumeFill = document.getElementById('volume-slider-fill');
    const volumeThumb = document.getElementById('volume-slider-thumb');
    const volumeLevelText = document.getElementById('volume-level-text');
    const btnAudioStop = document.getElementById('btn-audio-stop');
    const iconPlay = document.getElementById('icon-audio-play');
    const iconPause = document.getElementById('icon-audio-pause');

    const pipWindow = document.getElementById('pip-video-window');
    const pipHeader = document.getElementById('pip-drag-header');
    const btnPipPlayToggle = document.getElementById('btn-pip-play-toggle');
    const iconPipPlay = document.getElementById('icon-pip-play');
    const iconPipPause = document.getElementById('icon-pip-pause');
    const pipBadge = document.getElementById('pip-provider-badge');
    const pipIframe = document.getElementById('pip-player-iframe');
    const btnPipToggleMode = document.getElementById('btn-pip-toggle-mode');
    const iconPipExpand = document.getElementById('icon-pip-expand');
    const iconPipCollapse = document.getElementById('icon-pip-collapse');

    if (!btnOpen || !modal || !pipWindow || !pipIframe) return;

    MEDIA_STATE.lastUnmutedVolume = MEDIA_VOLUME > 0 ? MEDIA_VOLUME : 100;

    function updatePlayPauseIcons() {
        const isPlaying = Boolean(MEDIA_STATE.playing);
        if (iconPlay && iconPause) {
            iconPlay.classList.toggle('hidden', isPlaying);
            iconPause.classList.toggle('hidden', !isPlaying);
        }
        if (iconPipPlay && iconPipPause) {
            iconPipPlay.classList.toggle('hidden', isPlaying);
            iconPipPause.classList.toggle('hidden', !isPlaying);
        }
        if (btnPipPlayToggle) {
            const label = isPlaying ? '일시정지' : '재생';
            btnPipPlayToggle.title = label;
            btnPipPlayToggle.setAttribute('aria-label', label);
        }
    }

    function sendMediaCommand(action, extra = {}) {
        if (!pipIframe.contentWindow) return;
        try {
            pipIframe.contentWindow.postMessage({ type: 'nvl-media-cmd', action, ...extra }, '*');
        } catch (_) {}
    }

    function applyVolumeToUIAndPlayer(vol, persist = false) {
        const clamped = Math.max(0, Math.min(100, Math.round(Number(vol))));
        MEDIA_VOLUME = clamped;
        MEDIA_STATE.muted = clamped === 0;
        if (clamped > 0) MEDIA_STATE.lastUnmutedVolume = clamped;

        if (volumeFill) volumeFill.style.height = `${clamped}%`;
        if (volumeThumb) volumeThumb.style.bottom = `calc(${clamped}% - 6px)`;
        if (volumeLevelText) volumeLevelText.textContent = String(clamped);
        if (iconVolOn && iconVolMuted) {
            iconVolOn.classList.toggle('hidden', clamped === 0);
            iconVolMuted.classList.toggle('hidden', clamped > 0);
        }

        sendMediaCommand('setVolume', { volume: clamped });
        if (persist) saveConfigOnServer();
    }

    // Initialize volume slider UI from loaded config
    applyVolumeToUIAndPlayer(MEDIA_VOLUME, false);

    function applyStoredPipRect(isCollapsed = false) {
        if (!MEDIA_STATE.pipRect) {
            pipWindow.style.left = '';
            pipWindow.style.top = '';
            pipWindow.style.right = '';
            pipWindow.style.bottom = '';
            pipWindow.style.width = '';
            pipWindow.style.height = '';
            return;
        }
        const r = MEDIA_STATE.pipRect;
        const width = Math.min(Math.max(240, r.width || 336), Math.max(240, window.innerWidth - 20));
        const expandedH = Math.min(Math.max(160, r.height || 222), Math.max(160, window.innerHeight - 20));
        const maxLeft = Math.max(0, window.innerWidth - width);
        const maxTop = isCollapsed
            ? Math.max(0, window.innerHeight - 36)
            : Math.max(0, window.innerHeight - expandedH - 10);
        const left = Math.min(Math.max(0, r.left), maxLeft);
        const top = Math.min(Math.max(0, r.top), maxTop);
        pipWindow.style.right = 'auto';
        pipWindow.style.bottom = 'auto';
        pipWindow.style.left = `${left}px`;
        pipWindow.style.top = `${top}px`;
        pipWindow.style.width = `${width}px`;
        pipWindow.style.height = isCollapsed ? '' : `${expandedH}px`;
    }

    function applyMediaMode(mode) {
        MEDIA_STATE.mode = mode;
        if (!MEDIA_STATE.active) {
            audioControls.classList.add('hidden');
            pipWindow.classList.add('hidden');
            pipWindow.classList.remove('pip-collapsed');
            btnOpen.classList.remove('has-media');
            btnOpen.textContent = '원곡듣기';
            btnOpen.title = '유튜브 또는 니코동 원곡 링크 불러오기';
            return;
        }

        btnOpen.classList.add('has-media');
        btnOpen.textContent = '곡 변경';
        btnOpen.title = '원곡 링크 변경 또는 재생 종료';
        // Keep header mini controls AND PIP title bar visible in BOTH Audio-Only and PIP modes
        audioControls.classList.remove('hidden');
        pipWindow.classList.remove('hidden');

        const isCollapsed = mode === 'audio';
        pipWindow.classList.toggle('pip-collapsed', isCollapsed);
        applyStoredPipRect(isCollapsed);

        if (iconPipExpand && iconPipCollapse) {
            iconPipExpand.classList.toggle('hidden', !isCollapsed);
            iconPipCollapse.classList.toggle('hidden', isCollapsed);
        }
        if (btnPipToggleMode) {
            const label = isCollapsed ? '동영상으로 보기 (PIP 확대)' : '음원 모드로 축소 (PIP 접기)';
            btnPipToggleMode.title = label;
            btnPipToggleMode.setAttribute('aria-label', label);
        }
    }

    function updatePipTitleUI(useFallbackLabel = false) {
        if (!pipBadge) return;
        if (!MEDIA_STATE.active || !MEDIA_STATE.media) {
            pipBadge.textContent = '원곡 PIP';
            pipBadge.title = '';
            return;
        }
        if (MEDIA_STATE.videoTitle) {
            pipBadge.textContent = MEDIA_STATE.videoTitle;
            pipBadge.title = MEDIA_STATE.videoTitle;
            return;
        }
        if (useFallbackLabel) {
            const fallback = MEDIA_STATE.media.label || (MEDIA_STATE.media.provider === 'youtube' ? 'YouTube' : '니코동');
            pipBadge.textContent = fallback;
            pipBadge.title = fallback;
            return;
        }
        pipBadge.textContent = '제목 불러오는 중...';
        pipBadge.title = MEDIA_STATE.media.label || '';
    }

    function setResolvedMediaTitle(provider, id, rawTitle) {
        const clean = typeof rawTitle === 'string' ? rawTitle.replace(/\s+/g, ' ').trim() : '';
        if (!clean) return;
        if (!MEDIA_STATE.active || !MEDIA_STATE.media) return;
        if (MEDIA_STATE.media.provider !== provider) return;
        if (String(MEDIA_STATE.media.id).toLowerCase() !== String(id).toLowerCase()) return;
        MEDIA_STATE.videoTitle = clean;
        updatePipTitleUI(false);
    }

    async function fetchMediaTitleFast(parsed, seq) {
        try {
            if (parsed.provider === 'youtube') {
                const targetUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${parsed.id}`)}&format=json`;
                const useTauriHttp = Boolean(window.__TAURI__ && window.__TAURI__.http && typeof window.__TAURI__.http.fetch === 'function');
                const res = useTauriHttp
                    ? await window.__TAURI__.http.fetch(targetUrl, { method: 'GET' })
                    : await fetch(targetUrl, { method: 'GET' });
                if (res && res.ok) {
                    const data = typeof res.json === 'function' ? await res.json() : res.data;
                    if (MEDIA_STATE.titleReqSeq === seq && data && typeof data.title === 'string') {
                        setResolvedMediaTitle('youtube', parsed.id, data.title);
                    }
                }
            } else if (parsed.provider === 'nicovideo') {
                // Desktop Tauri only: ext.nicovideo.jp lacks CORS headers so Web relies on player_bridge loadComplete videoInfo.title
                if (window.__TAURI__ && window.__TAURI__.http && typeof window.__TAURI__.http.fetch === 'function') {
                    const targetUrl = `https://ext.nicovideo.jp/api/getthumbinfo/${encodeURIComponent(parsed.id)}`;
                    const res = await window.__TAURI__.http.fetch(targetUrl, { method: 'GET' });
                    if (res && res.ok) {
                        const xmlText = typeof res.text === 'function' ? await res.text() : String(res.data || '');
                        const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
                        const titleEl = doc.querySelector('thumb > title');
                        if (MEDIA_STATE.titleReqSeq === seq && titleEl && titleEl.textContent) {
                            setResolvedMediaTitle('nicovideo', parsed.id, titleEl.textContent);
                        }
                    }
                }
            }
        } catch (_) {
            // Silently ignore; player_bridge.html event or 5s timeout fallback will handle UI
        }
    }

    function stopMediaPlayback() {
        MEDIA_STATE.active = false;
        MEDIA_STATE.media = null;
        MEDIA_STATE.videoTitle = '';
        MEDIA_STATE.titleReqSeq += 1;
        MEDIA_STATE.playing = false;
        pipIframe.src = 'about:blank';
        updatePipTitleUI(false);
        updatePlayPauseIcons();
        applyMediaMode('audio');
        if (btnStop) btnStop.classList.add('hidden');
    }

    function updateDetectBadge() {
        if (!detectBadge || !urlInput) return;
        const val = urlInput.value.trim();
        detectBadge.classList.remove('is-youtube', 'is-nicovideo', 'is-error');
        if (!val) {
            detectBadge.textContent = '유튜브 또는 니코동 링크를 붙여넣어 주세요.';
            return;
        }
        const parsed = parseMediaUrl(val);
        if (parsed) {
            detectBadge.classList.add(parsed.provider === 'youtube' ? 'is-youtube' : 'is-nicovideo');
            detectBadge.textContent = `감지됨: ${parsed.label}`;
        } else {
            detectBadge.classList.add('is-error');
            detectBadge.textContent = '지원되지 않는 링크 형식입니다. (YouTube / 니코동 URL 또는 sm ID)';
        }
    }

    async function getBridgeBaseUrl() {
        if (MEDIA_STATE.bridgeBaseUrl) return MEDIA_STATE.bridgeBaseUrl;
        try {
            const res = await fetch('/api/media-bridge-url');
            if (res.ok) {
                const data = await res.json();
                if (data && data.url) {
                    MEDIA_STATE.bridgeBaseUrl = data.url;
                    return data.url;
                }
            }
        } catch (err) {
            console.warn('Failed to resolve media bridge URL:', err);
        }
        return 'player_bridge.html';
    }

    async function loadAndStartMedia(parsed, mode) {
        const base = await getBridgeBaseUrl();
        const qs = new URLSearchParams({
            provider: parsed.provider,
            id: parsed.id,
            autoplay: '1',
            volume: String(MEDIA_VOLUME)
        });
        if (parsed.start > 0) qs.set('start', String(parsed.start));
        const bridgeUrl = `${base}?${qs.toString()}`;

        const sameMedia = MEDIA_STATE.active && MEDIA_STATE.media &&
            MEDIA_STATE.media.provider === parsed.provider &&
            MEDIA_STATE.media.id === parsed.id &&
            MEDIA_STATE.media.start === parsed.start;

        MEDIA_STATE.active = true;
        MEDIA_STATE.media = parsed;
        if (btnStop) btnStop.classList.remove('hidden');

        applyMediaMode(mode);

        if (!sameMedia) {
            MEDIA_STATE.videoTitle = '';
            const seq = ++MEDIA_STATE.titleReqSeq;
            updatePipTitleUI(false);
            fetchMediaTitleFast(parsed, seq);
            setTimeout(() => {
                if (MEDIA_STATE.titleReqSeq === seq && MEDIA_STATE.active && !MEDIA_STATE.videoTitle) {
                    updatePipTitleUI(true);
                }
            }, 5000);
            MEDIA_STATE.playing = false;
            updatePlayPauseIcons();
            pipIframe.src = bridgeUrl;
        } else {
            updatePipTitleUI(false);
        }
    }

    function openMediaModal() {
        const modeRadios = modal.querySelectorAll('input[name="media-mode"]');
        modeRadios.forEach(r => { r.checked = (r.value === (MEDIA_STATE.active ? MEDIA_STATE.mode : 'audio')); });
        if (btnStop) {
            btnStop.classList.toggle('hidden', !MEDIA_STATE.active);
        }
        updateDetectBadge();
        modal.classList.remove('hidden');
        setTimeout(() => { if (urlInput) urlInput.focus(); }, 50);
    }

    function closeMediaModal() {
        modal.classList.add('hidden');
    }

    function handleMediaHotkey(key) {
        if (!MEDIA_STATE.active) return;
        if (key === 'F9') {
            sendMediaCommand('seekBy', { delta: -MEDIA_REWIND_SEC });
        } else if (key === 'F10') {
            sendMediaCommand('toggle');
        } else if (key === 'F11') {
            sendMediaCommand('seekBy', { delta: MEDIA_FORWARD_SEC });
        }
    }

    btnOpen.addEventListener('click', openMediaModal);
    if (btnCloseModal) btnCloseModal.addEventListener('click', closeMediaModal);
    if (btnCancel) btnCancel.addEventListener('click', closeMediaModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeMediaModal(); });
    if (urlInput) {
        urlInput.addEventListener('input', updateDetectBadge);
        urlInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (btnApply) btnApply.click();
            }
        });
    }

    if (btnApply) {
        btnApply.addEventListener('click', async () => {
            const parsed = parseMediaUrl(urlInput ? urlInput.value : '');
            if (!parsed) {
                showToast('유효한 유튜브 또는 니코동 링크를 입력해 주세요.', 'danger-user');
                return;
            }
            const checkedRadio = modal.querySelector('input[name="media-mode"]:checked');
            const mode = checkedRadio ? checkedRadio.value : 'audio';
            closeMediaModal();
            await loadAndStartMedia(parsed, mode);
        });
    }

    if (btnStop) {
        btnStop.addEventListener('click', () => {
            stopMediaPlayback();
            closeMediaModal();
            showToast('원곡 재생을 종료했습니다.', 'info');
        });
    }

    // Mini transport controls (active in both Audio-Only and PIP modes)
    if (btnRewind) btnRewind.addEventListener('click', () => sendMediaCommand('seekBy', { delta: -MEDIA_REWIND_SEC }));
    if (btnToggle) btnToggle.addEventListener('click', () => sendMediaCommand('toggle'));
    if (btnForward) btnForward.addEventListener('click', () => sendMediaCommand('seekBy', { delta: MEDIA_FORWARD_SEC }));
    if (btnAudioStop) {
        btnAudioStop.addEventListener('click', () => {
            stopMediaPlayback();
            showToast('원곡 재생을 종료했습니다.', 'info');
        });
    }

    // Volume button (mute toggle) & vertical slider interactions
    if (btnVolume) {
        btnVolume.addEventListener('click', () => {
            if (MEDIA_VOLUME > 0) {
                applyVolumeToUIAndPlayer(0, true);
            } else {
                applyVolumeToUIAndPlayer(MEDIA_STATE.lastUnmutedVolume || 100, true);
            }
        });
    }

    if (volumeTrack && volumeWrapper) {
        const updateFromPointer = (clientY, persist) => {
            const rect = volumeTrack.getBoundingClientRect();
            if (rect.height <= 0) return;
            const ratio = 1 - ((clientY - rect.top) / rect.height);
            const vol = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
            applyVolumeToUIAndPlayer(vol, persist);
        };

        volumeTrack.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            volumeWrapper.classList.add('is-dragging');
            updateFromPointer(e.clientY, false);

            const onMove = (ev) => updateFromPointer(ev.clientY, false);
            const onUp = (ev) => {
                volumeWrapper.classList.remove('is-dragging');
                updateFromPointer(ev.clientY, true);
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });

        let wheelSaveTimer = null;
        volumeWrapper.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 5 : -5;
            applyVolumeToUIAndPlayer(MEDIA_VOLUME + delta, false);
            clearTimeout(wheelSaveTimer);
            wheelSaveTimer = setTimeout(() => saveConfigOnServer(), 250);
        }, { passive: false });
    }

    // PIP play/pause button & expand/collapse toggle (keeps playback alive without reload)
    if (btnPipPlayToggle) btnPipPlayToggle.addEventListener('click', () => sendMediaCommand('toggle'));
    const togglePipExpanded = () => applyMediaMode(MEDIA_STATE.mode === 'pip' ? 'audio' : 'pip');
    if (btnPipToggleMode) btnPipToggleMode.addEventListener('click', togglePipExpanded);
    if (pipHeader) {
        pipHeader.addEventListener('dblclick', (e) => {
            if (e.target.closest('.pip-toggle-btn, .pip-play-btn')) return;
            togglePipExpanded();
        });
    }

    // Global F9 / F10 / F11 hotkeys for media control (when media is loaded)
    window.addEventListener('keydown', (e) => {
        if (!MEDIA_STATE.active) return;
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.key === 'F9' || e.key === 'F10' || e.key === 'F11') {
            e.preventDefault();
            e.stopPropagation();
            handleMediaHotkey(e.key);
        }
    }, true);

    // Bridge messages (verify sender frame)
    window.addEventListener('message', (e) => {
        if (!pipIframe || e.source !== pipIframe.contentWindow) return;
        const msg = e.data;
        if (!msg || msg.type !== 'nvl-media-event') return;
        if (msg.event === 'state') {
            MEDIA_STATE.playing = Boolean(msg.playing);
            updatePlayPauseIcons();
        } else if (msg.event === 'title') {
            setResolvedMediaTitle(msg.provider, msg.id, msg.title);
        } else if (msg.event === 'hotkey') {
            handleMediaHotkey(msg.key);
        } else if (msg.event === 'error') {
            MEDIA_STATE.playing = false;
            updatePlayPauseIcons();
            if (!MEDIA_STATE.videoTitle) {
                updatePipTitleUI(true);
            }
            if (msg.provider === 'youtube' && (msg.code === 101 || msg.code === 150 || msg.code === 153)) {
                showToast('업로더가 외부 재생을 제한했거나 임베드할 수 없는 유튜브 영상입니다.', 'danger-user');
            } else {
                showToast('영상을 불러오는 중 오류가 발생했습니다. 링크를 확인해 주세요.', 'danger-user');
            }
        }
    });

    // Free dragging for PIP header (works in both collapsed bar and expanded PIP modes)
    if (pipHeader) {
        pipHeader.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.pip-action-btn, .pip-toggle-btn, .pip-play-btn')) return;
            e.preventDefault();
            const isCollapsed = pipWindow.classList.contains('pip-collapsed');
            const rect = pipWindow.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const initLeft = rect.left;
            const initTop = rect.top;
            pipWindow.style.right = 'auto';
            pipWindow.style.bottom = 'auto';
            pipWindow.style.left = `${initLeft}px`;
            pipWindow.style.top = `${initTop}px`;
            pipWindow.style.width = `${rect.width}px`;
            if (!isCollapsed) pipWindow.style.height = `${rect.height}px`;
            pipWindow.classList.add('pip-interacting');

            const onMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                const nextLeft = Math.min(Math.max(0, initLeft + dx), Math.max(0, window.innerWidth - rect.width));
                const nextTop = Math.min(Math.max(0, initTop + dy), Math.max(0, window.innerHeight - 36));
                pipWindow.style.left = `${nextLeft}px`;
                pipWindow.style.top = `${nextTop}px`;
            };

            const onUp = () => {
                pipWindow.classList.remove('pip-interacting');
                const finalRect = pipWindow.getBoundingClientRect();
                MEDIA_STATE.pipRect = {
                    left: Math.round(finalRect.left),
                    top: Math.round(finalRect.top),
                    width: Math.round(finalRect.width),
                    height: isCollapsed
                        ? ((MEDIA_STATE.pipRect && MEDIA_STATE.pipRect.height) || 222)
                        : Math.round(finalRect.height)
                };
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });
    }

    // 8-direction resizing for PIP window (expanded mode only)
    const MIN_W = 240;
    const MIN_H = 160;
    pipWindow.querySelectorAll('.pip-resize-handle').forEach((handle) => {
        handle.addEventListener('pointerdown', (e) => {
            if (pipWindow.classList.contains('pip-collapsed')) return;
            e.preventDefault();
            e.stopPropagation();
            const dir = handle.getAttribute('data-dir') || 'se';
            const rect = pipWindow.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            pipWindow.style.right = 'auto';
            pipWindow.style.bottom = 'auto';
            pipWindow.style.left = `${rect.left}px`;
            pipWindow.style.top = `${rect.top}px`;
            pipWindow.style.width = `${rect.width}px`;
            pipWindow.style.height = `${rect.height}px`;
            pipWindow.classList.add('pip-interacting');

            const onMove = (ev) => {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                let left = rect.left;
                let top = rect.top;
                let width = rect.width;
                let height = rect.height;

                if (dir.includes('e')) {
                    width = Math.max(MIN_W, Math.min(rect.width + dx, window.innerWidth - rect.left));
                }
                if (dir.includes('s')) {
                    height = Math.max(MIN_H, Math.min(rect.height + dy, window.innerHeight - rect.top));
                }
                if (dir.includes('w')) {
                    const maxDx = rect.width - MIN_W;
                    const clampedDx = Math.min(Math.max(dx, -rect.left), maxDx);
                    left = rect.left + clampedDx;
                    width = rect.width - clampedDx;
                }
                if (dir.includes('n')) {
                    const maxDy = rect.height - MIN_H;
                    const clampedDy = Math.min(Math.max(dy, -rect.top), maxDy);
                    top = rect.top + clampedDy;
                    height = rect.height - clampedDy;
                }

                pipWindow.style.left = `${left}px`;
                pipWindow.style.top = `${top}px`;
                pipWindow.style.width = `${width}px`;
                pipWindow.style.height = `${height}px`;
            };

            const onUp = () => {
                pipWindow.classList.remove('pip-interacting');
                const finalRect = pipWindow.getBoundingClientRect();
                MEDIA_STATE.pipRect = {
                    left: Math.round(finalRect.left),
                    top: Math.round(finalRect.top),
                    width: Math.round(finalRect.width),
                    height: Math.round(finalRect.height)
                };
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
            };

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
        });
    });

    // Expose parseMediaUrl for verification/debugging
    window.parseMediaUrl = parseMediaUrl;
    window.MEDIA_STATE = MEDIA_STATE;
}



