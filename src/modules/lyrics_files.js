/* ==========================================================================
   NamuVocaroLyric Lyrics Files, Toasts, Setup/Exit Modals & Update Checker
   (src/modules/lyrics_files.js)
   ========================================================================== */

const saveLyricsToServer = async (filename, content, silent = false) => {
    try {
        const response = await fetch('/api/save-lyrics', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: filename, content: content })
        });
        
        if (response.ok) {
            const result = await response.json();
            if (filename !== "_autosave.txt") {
                setCurrentLyricsFilename(filename);
                const editorEl = document.getElementById('lyrics-editor');
                if (editorEl && content === editorEl.value) {
                    hasUnsavedChanges = false;
                }
            }
            if (!silent) {
                showToast("성공적으로 저장되었습니다!", 'success');
            }
            
            // 정식 파일 저장이 무사히 완료되었다면 불필요한 임시 저장 파일(_autosave.txt)을 조용히 지운다.
            if (filename !== "_autosave.txt") {
                await deleteAutosaveFile();
            }
            return true;
        } else {
            if (!silent) {
                showToast(IS_DEV_MODE_ACTIVE 
                    ? "가사 저장에 실패했습니다. 서버 상태를 확인해주세요." 
                    : "가사 저장에 실패했습니다. 파일 시스템 상태를 확인해주세요.", 'danger-bug');
            }
            return false;
        }
    } catch (err) {
        console.error("Failed to save lyrics on server:", err);
        if (!silent) {
            showToast(IS_DEV_MODE_ACTIVE 
                ? "서버와 통신하는 도중 오류가 발생했습니다." 
                : "로컬 파일 시스템에 쓰는 도중 오류가 발생했습니다.", 'danger-bug');
        }
        return false;
    }
};

let autoSaveTimeout = null;
const triggerAutoSave = () => {
    // 사용자가 실제로 에디터 편집을 개시하기 전이거나 세션이 종료된 상태면 동작하지 않음
    if (!isUserEditingStarted) return;

    // 초기 설정 모달이나 복구 모달이 열려 있는 동안에는 자동 저장을 실행하지 않음
    const startModal = document.getElementById('start-setup-modal');
    const recoveryModal = document.getElementById('autosave-recovery-modal');
    if ((startModal && !startModal.classList.contains('hidden')) || 
        (recoveryModal && !recoveryModal.classList.contains('hidden'))) {
        return;
    }

    if (autoSaveTimeout) clearTimeout(autoSaveTimeout);
    autoSaveTimeout = setTimeout(async () => {
        const editor = document.getElementById('lyrics-editor');
        if (!editor) return;
        const content = editor.value;

        // 1. 이미 저장되어 있는 파일명(CURRENT_LYRICS_FILENAME)이 정해져 있을 때는
        if (CURRENT_LYRICS_FILENAME) {
            // 별도 임시파일 없이 정식 파일에만 수시로 즉시 자동 덮어쓰기 저장
            await saveLyricsToServer(CURRENT_LYRICS_FILENAME, content, true);
        } else {
            // 2. 초기설정에서 건너뛰었거나 파일명이 아직 미지정된 경우에만 임시 저장 파일(_autosave.txt) 생성
            if (content.trim()) {
                await saveLyricsToServer("_autosave.txt", content, true);
            } else {
                await deleteAutosaveFile();
            }
        }
    }, 1500);
};

// ==========================================================================
// 수동 가사 파일 저장 및 불러오기 (방법 B) 시스템 구현
// ==========================================================================
function initLyricsFileControls() {
    const btnNew = document.getElementById('btn-new-lyrics');
    const btnSave = document.getElementById('btn-save-lyrics');
    const btnSaveAs = document.getElementById('btn-save-as-lyrics');
    const btnLoad = document.getElementById('btn-load-lyrics');
    const modalLoad = document.getElementById('lyrics-load-modal');
    const btnCloseLoad = document.getElementById('btn-close-load-lyrics');
    const searchInput = document.getElementById('lyrics-search-input');

    const handleSaveLyrics = async (isSaveAs = false) => {
        const editor = document.getElementById('lyrics-editor');
        if (!editor) return;
        const content = editor.value;

        // 1. 이미 저장되어 있고 다른 이름으로 저장이 아닌 경우 -> 덮어쓰기
        if (CURRENT_LYRICS_FILENAME && !isSaveAs) {
            await saveLyricsToServer(CURRENT_LYRICS_FILENAME, content);
            return;
        }

        // 2. 저장 이력이 없거나 다른 이름으로 저장인 경우 -> 팝업으로 파일명 입력받기
        const defName = CURRENT_LYRICS_FILENAME || "";
        const filename = await showCustomPrompt("저장할 가사 파일명을 입력하세요 (확장자 제외):", defName);
        if (filename === null) return; // 취소
        
        const cleanName = filename.trim();
        if (!cleanName) {
            showToast("올바른 파일명을 입력해주세요.", 'danger-user');
            return;
        }

        await saveLyricsToServer(cleanName, content);
    };

    if (btnNew) {
        btnNew.addEventListener('click', async () => {
            if (window.Platform) {
                Platform.openNewWindow();
            } else if (getTauriInvoke()) {
                getTauriInvoke()('open_new_window')
                    .catch(err => {
                        console.error("Failed to open new window:", err);
                        showToast("새 창을 열지 못했습니다.", 'danger-bug');
                    });
            } else {
                window.open(window.location.origin + window.location.pathname, '_blank');
            }
        });
    }

    if (btnSave) {
        btnSave.addEventListener('click', async () => {
            await handleSaveLyrics(false);
        });
    }

    if (btnSaveAs) {
        btnSaveAs.addEventListener('click', async (e) => {
            e.stopPropagation();
            await handleSaveLyrics(true);
        });
    }
    
    if (btnLoad) {
        btnLoad.addEventListener('click', async () => {
            if (modalLoad) {
                modalLoad.classList.remove('hidden');
                if (searchInput) searchInput.value = '';
                await refreshLyricsFileList();
                if (searchInput) searchInput.focus();
            }
        });
    }
    
    if (btnCloseLoad) {
        btnCloseLoad.addEventListener('click', () => {
            if (modalLoad) modalLoad.classList.add('hidden');
            if (!CURRENT_LYRICS_FILENAME) {
                const startModal = document.getElementById('start-setup-modal');
                if (startModal) startModal.classList.remove('hidden');
            }
        });
    }
    
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            renderLyricsFileList(e.target.value);
        });
    }

    // Ctrl+S / Cmd+S 가사 수동 저장 단축키 등록
    window.addEventListener('keydown', async (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            await handleSaveLyrics(false);
        }
    });
}

async function refreshLyricsFileList() {
    try {
        const response = await fetch('/api/list-lyrics');
        if (response.ok) {
            let data = await response.json();
            if (!Array.isArray(data)) {
                data = data ? [data] : [];
            }
            LYRICS_FILES_CACHE = data;
            renderLyricsFileList('');
        }
    } catch (err) {
        console.error("Failed to fetch lyrics list:", err);
        const container = document.getElementById('lyrics-file-list');
        if (container) {
            container.innerHTML = `<tr><td colspan="2" style="text-align: center; padding: 2rem; color: var(--danger-color);">목록을 불러오는 도중 오류가 발생했습니다.</td></tr>`;
        }
    }
}

function renderLyricsFileList(query = '') {
    const container = document.getElementById('lyrics-file-list');
    if (!container) return;
    container.innerHTML = '';
    
    const cleanQuery = query.toLowerCase().trim();
    const filtered = LYRICS_FILES_CACHE.filter(f => {
        if (!cleanQuery) return true;
        return f.name.toLowerCase().includes(cleanQuery);
    });
    
    if (filtered.length === 0) {
        container.innerHTML = `<tr><td colspan="2" style="text-align: center; padding: 2rem;">저장된 가사 파일이 없습니다.</td></tr>`;
        return;
    }
    
    filtered.forEach(f => {
        const row = document.createElement('tr');
        row.className = 'lyrics-file-row';
        row.style.borderBottom = '1px solid var(--bg-pane-border)';
        row.style.cursor = 'pointer';
        row.style.transition = 'background-color 0.15s ease';
        
        row.addEventListener('mouseenter', () => { row.style.backgroundColor = 'rgba(var(--accent-color-rgb), 0.05)'; });
        row.addEventListener('mouseleave', () => { row.style.backgroundColor = 'transparent'; });
        
        row.innerHTML = `
            <td style="padding: 0.75rem; font-weight: 500; color: var(--text-primary);">📂 ${escapeHtml(f.name)}</td>
            <td class="mtime-td" style="padding: 0.75rem; text-align: right; color: var(--text-secondary); padding-right: 1.25rem;">
                <span class="mtime-text">${escapeHtml(f.mtime)}</span>
                <button class="delete-file-btn" title="파일 삭제">🗑️</button>
            </td>
        `;
        
        row.addEventListener('click', async () => {
            await loadLyricsFile(f.name);
            const modalLoad = document.getElementById('lyrics-load-modal');
            if (modalLoad) modalLoad.classList.add('hidden');
            const startModal = document.getElementById('start-setup-modal');
            if (startModal) startModal.classList.add('hidden');
        });
        
        const btnDelete = row.querySelector('.delete-file-btn');
        if (btnDelete) {
            btnDelete.addEventListener('click', async (e) => {
                e.stopPropagation(); // 파일 로드 차단
                
                // 현재 에디터에 열려있는 활성 파일 삭제 차단 가드
                const cleanCurrentName = (CURRENT_LYRICS_FILENAME || "").replace(/\.txt$/i, '').trim().toLowerCase();
                const cleanDeleteName = f.name.replace(/\.txt$/i, '').trim().toLowerCase();
                
                if (cleanCurrentName && cleanCurrentName === cleanDeleteName) {
                    showToast("현재 에디터에 열려 있는 가사 파일은 삭제할 수 없습니다!", "danger-user");
                    return;
                }
                
                const safeFileName = escapeHtml(f.name);
                const confirmed = await showCustomConfirm(`정말 가사 파일 <strong class="confirm-filename" title="${safeFileName}">${safeFileName}</strong>을(를) 삭제하시겠습니까?<br><span style="color: var(--danger-color); font-weight: 800; font-size: 0.85em;">(삭제된 파일은 복구할 수 없습니다!)</span>`);
                if (confirmed) {
                    try {
                        const response = await fetch('/api/delete-lyrics', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ filename: f.name })
                        });
                        
                        if (response.ok) {
                            showToast("가사 파일이 성공적으로 삭제되었습니다.", "success");
                            await refreshLyricsFileList();
                        } else {
                            showToast("가사 파일 삭제에 실패했습니다.", "danger-bug");
                        }
                    } catch (err) {
                        console.error("Failed to delete lyrics file:", err);
                        showToast("파일 삭제 중 오류가 발생했습니다.", "danger-bug");
                    }
                }
            });
        }
        
        container.appendChild(row);
    });
}

async function loadLyricsFile(filename) {
    try {
        const response = await fetch(`/api/load-lyrics?file=${encodeURIComponent(filename)}`);
        if (response.ok) {
            const result = await response.json();
            if (result.status === 'success') {
                const editor = document.getElementById('lyrics-editor');
                if (editor) {
                    let contentText = '';
                    if (result.content && typeof result.content === 'object' && result.content.value !== undefined) {
                        contentText = result.content.value;
                    } else {
                        contentText = result.content || '';
                    }
                    undoStack = [];
                    redoStack = [];
                    isTyping = false;
                    editor.value = contentText;
                    capturePrevState();
                    updateRowNumbers();
                    
                    const baseName = filename.replace(/\.txt$/i, '');
                    setCurrentLyricsFilename(baseName);
                    isUserEditingStarted = true; // 가사 로드 완료되었으므로 편집 세션 활성화
                    hasUnsavedChanges = false; // 디스크 내용과 완전 동치 상태로 싱크됨
                    
                    triggerRender(true); // isUserEdit=true로 캐릭터 목록 리셋 & 동기화
                    
                    // 정상적으로 가사 파일을 새로 로드했으므로 임시 저장본(_autosave.txt)을 정리한다.
                    await deleteAutosaveFile();
                    
                    showToast(`'${filename}' 가사를 성공적으로 불러왔습니다!`, 'success');
                }
            } else {
                showToast("파일의 내용을 읽을 수 없습니다.", 'danger-bug');
            }
        } else {
            showToast("가사를 불러오는 데 실패했습니다.", 'danger-bug');
        }
    } catch (err) {
        console.error("Failed to load lyrics file:", err);
        // [웹 서버 환경 알림]
        // showToast("서버와 통신하는 도중 오류가 발생했습니다.", 'danger-bug');
        // [로컬 앱 환경 알림]
        showToast(IS_DEV_MODE_ACTIVE 
            ? "서버와 통신하는 도중 오류가 발생했습니다." 
            : "로컬 파일 시스템에서 읽는 도중 오류가 발생했습니다.", 'danger-bug');
    }
}

// ==========================================================================
// 커스텀 플로팅 토스트 알림(Toast Notification) 시스템
// ==========================================================================
function showToast(message, type = 'info', duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    
    // 유형별 CSS 클래스 및 이모지 매핑
    let cssClass = 'toast-info';
    let icon = '';

    if (type === 'success') {
        cssClass = 'toast-success';
        icon = '✅';
    } else if (type === 'danger-bug') {
        cssClass = 'toast-danger';
        icon = '⚠️';
    } else if (type === 'danger-user') {
        cssClass = 'toast-danger';
        icon = '❌';
    } else if (type === 'danger-delete') {
        cssClass = 'toast-danger';
        icon = ''; // 이모지 없음
    } else {
        cssClass = 'toast-info';
        icon = ''; // 이모지 없음
    }

    const iconHtml = icon ? `<span class="toast-icon">${icon}</span>` : '';

    toast.className = `toast ${cssClass}`;
    toast.innerHTML = `
        <div class="toast-content-wrapper">
            ${iconHtml}
            <div class="toast-message">${escapeHtml(message)}</div>
        </div>
        <button class="toast-close">&times;</button>
    `;

    // 닫기 버튼 핸들러
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
        removeToast(toast);
    });

    container.prepend(toast);

    // 브라우저 렌더 레이아웃 대기 후 애니메이션 활성화
    requestAnimationFrame(() => {
        toast.classList.add('show');
    });

    // 지정시간 후 자동 소멸
    const timer = setTimeout(() => {
        removeToast(toast);
    }, duration);

    toast.dataset.timerId = timer;
}

function removeToast(toast) {
    if (toast.classList.contains('fade-out')) return;
    
    if (toast.dataset.timerId) {
        clearTimeout(parseInt(toast.dataset.timerId));
    }

    toast.classList.remove('show');
    toast.classList.add('fade-out');

    toast.addEventListener('transitionend', () => {
        toast.remove();
    });
}

// ==========================================================================
// 새로운 곡 작업 시작 사전 설정 (Startup Setup Modal) 엔진
// ==========================================================================
function initStartSetupModal() {
    const startModal = document.getElementById('start-setup-modal');
    const btnAdd = document.getElementById('btn-start-add-char');
    const btnSkip = document.getElementById('btn-start-skip');
    const btnLoad = document.getElementById('btn-start-load');
    const btnConfirm = document.getElementById('btn-start-confirm');
    const titleInput = document.getElementById('start-song-title');
    
    if (!startModal) return;
    
    // Initial active character list rendering
    renderActiveCharsBar();
    
    if (btnAdd) {
        btnAdd.addEventListener('click', () => {
            // Open the existing search/add character modal
            const mainAddBtn = document.getElementById('btn-add-active-char');
            if (mainAddBtn) mainAddBtn.click();
        });
    }
    
    if (btnSkip) {
        btnSkip.addEventListener('click', () => {
            setCurrentLyricsFilename(''); // 건너뛰고 새 빈 곡 시작하므로 이전 스토리지 이름 지우기
            startModal.classList.add('hidden');
        });
    }
    
    if (btnLoad) {
        btnLoad.addEventListener('click', () => {
            // Trigger load modal and hide start modal
            const mainLoadBtn = document.getElementById('btn-load-lyrics');
            if (mainLoadBtn) {
                mainLoadBtn.click();
                startModal.classList.add('hidden');
            }
        });
    }
    
    if (btnConfirm) {
        btnConfirm.addEventListener('click', async () => {
            if (titleInput) {
                const songTitle = titleInput.value.trim();
                if (songTitle) {
                    setCurrentLyricsFilename(songTitle);
                    isUserEditingStarted = true; // 새 곡 설정이 완료되었으므로 편집 세션 활성화
                    
                    // 초기 설정에서 이름을 정했으므로, 에디터 내용이 비어있더라도 디스크에 파일로 즉각 저장해준다.
                    const editor = document.getElementById('lyrics-editor');
                    const content = editor ? editor.value : '';
                    await saveLyricsToServer(songTitle, content);
                }
            }
            startModal.classList.add('hidden');
        });
    }
}

function updateSongTitleDisplay() {
    const titleSpan = document.getElementById('current-song-title');
    if (!titleSpan) return;
    if (CURRENT_LYRICS_FILENAME) {
        titleSpan.textContent = ` - ${CURRENT_LYRICS_FILENAME}`;
        titleSpan.title = CURRENT_LYRICS_FILENAME;
    } else {
        titleSpan.textContent = '';
        titleSpan.title = '';
    }
}

// Custom Promise-based input dialog modal
function showCustomPrompt(title, defaultValue = "") {
    return new Promise((resolve) => {
        const modal = document.getElementById('custom-prompt-modal');
        const titleEl = document.getElementById('custom-prompt-title');
        const inputEl = document.getElementById('custom-prompt-input');
        const btnConfirm = document.getElementById('btn-custom-prompt-confirm');
        const btnCancel = document.getElementById('btn-custom-prompt-cancel');
        
        if (!modal || !titleEl || !inputEl || !btnConfirm || !btnCancel) {
            resolve(prompt(title, defaultValue));
            return;
        }
        
        titleEl.textContent = title;
        inputEl.value = defaultValue;
        modal.classList.remove('hidden');
        inputEl.focus();
        inputEl.select();
        
        const controller = new AbortController();
        const signal = controller.signal;
        
        const cleanUp = () => {
            modal.classList.add('hidden');
            controller.abort();
        };
        
        btnConfirm.addEventListener('click', () => {
            const val = inputEl.value;
            cleanUp();
            resolve(val);
        }, { signal });
        
        btnCancel.addEventListener('click', () => {
            cleanUp();
            resolve(null);
        }, { signal });
        
        inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const val = inputEl.value;
                cleanUp();
                resolve(val);
            } else if (e.key === 'Escape') {
                cleanUp();
                resolve(null);
            }
        }, { signal });
    });
}

// 깨끗하게 프로그램을 백엔드 프로세스로 종료하는 헬퍼 함수
async function exitApplicationCleanly() {
    try {
        await fetch('/api/exit-app');
    } catch (err) {
        console.error("Failed to call exit-app API:", err);
    }
}

// 윈도우 닫기(X) 요청 감지 및 변경사항 유실방지 팝업 연동 모듈
function initCloseConfirmModal() {
    const modal = document.getElementById('close-confirm-modal');
    const btnSave = document.getElementById('btn-close-save');
    const btnDiscard = document.getElementById('btn-close-discard');
    const btnCancel = document.getElementById('btn-close-cancel');

    if (!modal || !btnSave || !btnDiscard || !btnCancel) return;

    // Web 브라우저 환경 이탈(탭 닫기/새로고침) 방지 가드 등록
    if (window.Platform && Platform.isWeb()) {
        Platform.registerUnloadGuard(() => hasUnsavedChanges);
    }

    // Tauri 백엔드로부터 가로채진 close-requested 이벤트 수신 리스너 등록
    if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
        window.__TAURI__.event.listen('close-requested', () => {
            const editorEl = document.getElementById('lyrics-editor');
            const editorVal = editorEl ? editorEl.value : '';

            // 1. 임시 새 작업(곡제목 미지정) 중인 경우
            if (!CURRENT_LYRICS_FILENAME) {
                // 에디터가 완전히 비어있다면 저장할 필요 없이 즉시 조용히 종료
                if (!editorVal.trim()) {
                    exitApplicationCleanly();
                    return;
                }
                // 에디터에 내용물이 있으면 모달 전시
                modal.classList.remove('hidden');
            } else {
                // 2. 이미 파일명이 지정되어 편집 중인 경우
                // 저장되지 않은 변경 사항이 남아있을 때만 모달 전시, 없으면 즉시 종료
                if (hasUnsavedChanges) {
                    modal.classList.remove('hidden');
                } else {
                    exitApplicationCleanly();
                }
            }
        });
    }

    btnCancel.addEventListener('click', () => {
        modal.classList.add('hidden');
    });

    btnDiscard.addEventListener('click', async () => {
        modal.classList.add('hidden');
        if (!CURRENT_LYRICS_FILENAME) {
            // 이름 없는 작업 버리기 시 임시 복구 파일 소거
            await deleteAutosaveFile();
        }
        exitApplicationCleanly();
    });

    btnSave.addEventListener('click', async () => {
        const editorEl = document.getElementById('lyrics-editor');
        if (!editorEl) return;
        const content = editorEl.value;

        // 1. 이미 저장 이력이 있는 파일인 경우 덮어쓰기 후 즉시 종료
        if (CURRENT_LYRICS_FILENAME) {
            modal.classList.add('hidden');
            const success = await saveLyricsToServer(CURRENT_LYRICS_FILENAME, content);
            if (success) {
                exitApplicationCleanly();
            }
            return;
        }

        // 2. 저장되지 않은 이름 없는 파일인 경우 곡 제목 지정 프롬프트 유도
        modal.classList.add('hidden');
        const filename = await showCustomPrompt("저장할 가사 파일명을 입력하세요 (확장자 제외):", "");
        if (filename === null) {
            // 사용자가 파일명 지정을 취소한 경우 종료 취소
            return;
        }
        
        const cleanName = filename.trim();
        if (!cleanName) {
            showToast("올바른 파일명을 입력해주세요.", 'danger-user');
            return;
        }

        const success = await saveLyricsToServer(cleanName, content);
        if (success) {
            exitApplicationCleanly();
        }
    });
}


// --- AUTO UPDATE CHECK SYSTEM ---
async function checkForUpdates() {
    if (!window.__TAURI__ || !window.__TAURI__.http) {
        console.log("Update check: Not running in Tauri environment, skipping.");
        return;
    }

    try {
        const currentVersion = VERSION_OVERRIDE || APP_DISPLAY_VERSION;
        console.log("Update check: App current version is", currentVersion);
        
        let latestVersion = null;
        let latestDownloadLink = null;

        // 1. GitHub Releases API 우선 조회
        const apiUrl = "https://api.github.com/repos/kangdol/NamuVocaroLyric/releases/latest";
        try {
            const apiRes = await window.__TAURI__.http.fetch(apiUrl, {
                method: 'GET',
                headers: {
                    'User-Agent': 'NamuVocaroLyric-App',
                    'Accept': 'application/vnd.github.v3+json'
                }
            });

            if (apiRes && apiRes.ok) {
                const release = typeof apiRes.json === 'function' ? await apiRes.json() : apiRes.data;
                if (release && release.tag_name) {
                    latestVersion = String(release.tag_name).replace(/^[vV]/, '').trim();
                    const installer = Array.isArray(release.assets) && release.assets.find(a => a.name && a.name.endsWith('.exe'));
                    latestDownloadLink = (installer && installer.browser_download_url) ? installer.browser_download_url : (release.html_url || "https://github.com/kangdol/NamuVocaroLyric/releases/latest");
                }
            }
        } catch (apiErr) {
            console.warn("Update check: GitHub API fetch failed, falling back to releases HTML:", apiErr);
        }

        // 2. 만약 API 조회 실패 시 GitHub Releases 웹페이지 HTML 파싱 폴백
        if (!latestVersion) {
            const webUrl = "https://github.com/kangdol/NamuVocaroLyric/releases";
            const webRes = await window.__TAURI__.http.fetch(webUrl, {
                method: 'GET',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
                }
            });

            if (webRes && webRes.ok) {
                const html = typeof webRes.text === 'function' ? await webRes.text() : webRes.data;
                const tagRegex = /releases\/tag\/(?:v)?(\d+\.\d+\.\d+(?:\.\d+)?)/i;
                const match = typeof html === 'string' ? html.match(tagRegex) : null;
                if (match) {
                    latestVersion = match[1];
                    latestDownloadLink = `https://github.com/kangdol/NamuVocaroLyric/releases/tag/v${latestVersion}`;
                }
            }
        }

        if (!latestVersion) {
            console.log("Update check: Could not detect latest version from GitHub Releases.");
            return;
        }

        console.log(`Update check: Detected latest version ${latestVersion}, download link: ${latestDownloadLink}`);

        // 버전 비교
        if (compareVersions(latestVersion, currentVersion) > 0) {
            const skippedVersion = localStorage.getItem('skip_update_version');
            if (skippedVersion === latestVersion) {
                console.log("Update check: New version found, but skipped by user.");
                return;
            }
            showUpdateModal(latestDownloadLink, latestVersion);
        } else {
            console.log("Update check: App is up to date.");
        }
    } catch (err) {
        console.error("Update check failed:", err);
        const invoke = getTauriInvoke();
        if (invoke) {
            invoke('log_error', {
                code: "UPDATE_CHECK_FAIL",
                errorType: "Error",
                message: err.message || String(err),
                stack: err.stack || ""
            }).catch(() => {});
        }
    }
}

function showUpdateModal(downloadUrl, latestVersion) {
    const modal = document.getElementById('update-confirm-modal');
    const btnDownload = document.getElementById('btn-update-download');
    const btnSkip = document.getElementById('btn-update-skip');
    const btnCancel = document.getElementById('btn-update-cancel');
    const subtitle = document.getElementById('update-version-subtitle');
    const postTitle = document.getElementById('update-post-title');
    
    if (!modal || !btnDownload || !btnSkip || !btnCancel) return;
    
    if (subtitle) {
        subtitle.innerText = `새로운 v${latestVersion} 버전이 준비되었습니다.`;
    }
    if (postTitle) {
        postTitle.innerText = `· NamuVocaroLyric v${latestVersion} 업데이트`;
    }
    
    modal.classList.remove('hidden');
    
    btnDownload.onclick = () => {
        modal.classList.add('hidden');
        if (downloadUrl) {
            if (window.Platform && typeof Platform.openExternalUrl === 'function') {
                Platform.openExternalUrl(downloadUrl);
            } else if (window.__TAURI__ && window.__TAURI__.opener && window.__TAURI__.opener.openUrl) {
                window.__TAURI__.opener.openUrl(downloadUrl);
            } else {
                window.open(downloadUrl, '_blank');
            }
        }
    };
    
    btnSkip.onclick = () => {
        modal.classList.add('hidden');
        localStorage.setItem('skip_update_version', latestVersion);
        showToast(`v${latestVersion} 업데이트를 건너뜁니다.`, "info");
    };
    
    btnCancel.onclick = () => {
        modal.classList.add('hidden');
    };
}
