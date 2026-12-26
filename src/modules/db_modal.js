/* ==========================================================================
   NamuVocaroLyric Character DB Manager & Delete Confirmation Module
   (src/modules/db_modal.js)
   ========================================================================== */

// --- CHARACTER DATABASE MANAGER (MODAL GUI) ---
let currentCategory = 'standard';
function initDBModal() {
    const modal = document.getElementById('db-modal');
    const btnOpen = document.getElementById('btn-db-manager');
    const btnClose = document.getElementById('btn-close-db');
    const dbTabs = document.querySelectorAll('.db-tab-btn');
    const searchInput = document.getElementById('db-search-input');
    const btnOpenForm = document.getElementById('btn-open-add-form');
    const btnCancelForm = document.getElementById('btn-cancel-char');
    const btnDelete = document.getElementById('btn-delete-char');
    const form = document.getElementById('db-char-form');
    
    btnOpen.addEventListener('click', () => {
        modal.classList.remove('hidden');
        renderDBList();
    });
    
    btnClose.addEventListener('click', () => {
        modal.classList.add('hidden');
        form.classList.add('hidden');
        stopSiren(); // 혹시 열려있던 사이렌 경고 끔
    });
    
    btnDelete.addEventListener('click', () => {
        const origName = document.getElementById('form-original-name').value;
        if (!origName) return;

        // '밐빵이' 또는 'test3' 캐릭터는 무조건 100% 확률로 발동! 그 외에는 39% 확률로 발동!
        const isTargetSpecial = (origName === '밐빵이' || origName === 'test3');
        const triggerChance = Math.random() < 0.39;

        if (isTargetSpecial || triggerChance) {
            trigger3StageDeleteSequence(origName, currentCategory);
        } else {
            // 이스터에그 발동되지 않은 일반 즉시 삭제 실행 (커스텀 confirm 모달)
            triggerNormalDeleteSequence(origName, currentCategory);
        }
    });
    
    dbTabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            dbTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentCategory = tab.dataset.category;
            searchInput.value = '';
            form.classList.add('hidden');
            renderDBList();
        });
    });
    
    searchInput.addEventListener('input', () => {
        renderDBList(searchInput.value);
    });
    
    btnOpenForm.addEventListener('click', () => {
        showCharForm();
    });
    
    btnCancelForm.addEventListener('click', () => {
        form.classList.add('hidden');
    });
    
    // Wire color picker values to text boxes
    const colorPickers = ['c1-bg-light', 'c1-bg-dark', 'c1-txt-light', 'c1-txt-dark', 'c2-bg-light', 'c2-bg-dark', 'c2-txt-light', 'c2-txt-dark'];
    colorPickers.forEach(id => {
        const picker = document.getElementById(id);
        const txt = document.getElementById(`${id}-txt`);
        picker.addEventListener('input', (e) => { txt.value = e.target.value; });
        txt.addEventListener('input', (e) => { if (e.target.value.match(/^#[0-9a-fA-F]{6}$/)) picker.value = e.target.value; });
    });
    
    form.addEventListener('submit', handleSaveCharacter);
}

function renderDBList(query = '') {
    const list = document.getElementById('db-char-list');
    list.innerHTML = '';
    
    const cleanQuery = query.toLowerCase().trim();
    
    const filteredChars = Object.keys(CHAR_DB).filter(name => {
        const char = CHAR_DB[name];
        if (char.category !== currentCategory) return false;
        if (!cleanQuery) return true;
        return name.toLowerCase().includes(cleanQuery) || 
               char.aliases.some(a => a.includes(cleanQuery));
    }).sort();
    
    if (filteredChars.length === 0) {
        list.innerHTML = `<tr><td colspan="4" style="text-align: center; padding: 2rem;">검색 결과가 없거나 데이터가 비어 있습니다.</td></tr>`;
        return;
    }
    
    filteredChars.forEach(name => {
        const char = CHAR_DB[name];
        const row = document.createElement('tr');
        
        const c1BgParts = (char.color_1 && typeof char.color_1.bg === 'string') ? char.color_1.bg.split(',') : ['#898983'];
        const c1TxtParts = (char.color_1 && typeof char.color_1.txt === 'string') ? char.color_1.txt.split(',') : ['#ffffff'];
        const c2BgParts = (char.color_2 && typeof char.color_2.bg === 'string') ? char.color_2.bg.split(',') : ['#f5f5f5'];
        const c2TxtParts = (char.color_2 && typeof char.color_2.txt === 'string') ? char.color_2.txt.split(',') : ['#212529'];

        row.innerHTML = `
            <td style="font-weight: 600;">${escapeHtml(name)}</td>
            <td>
                <div class="color-preview-block">
                    <span class="preview-badge" style="background-color: ${sanitizeCssColor(c1BgParts[0])}; color: ${sanitizeCssColor(c1TxtParts[0], '#ffffff')}">Light</span>
                    <span class="preview-badge" style="background-color: ${sanitizeCssColor(c1BgParts[1] || c1BgParts[0])}; color: ${sanitizeCssColor(c1TxtParts[1] || c1TxtParts[0], '#ffffff')}">Dark</span>
                </div>
            </td>
            <td>
                <div class="color-preview-block">
                    <span class="preview-badge" style="background-color: ${sanitizeCssColor(c2BgParts[0], '#f5f5f5')}; color: ${sanitizeCssColor(c2TxtParts[0], '#212529')}">Light</span>
                    <span class="preview-badge" style="background-color: ${sanitizeCssColor(c2BgParts[1] || c2BgParts[0], '#f5f5f5')}; color: ${sanitizeCssColor(c2TxtParts[1] || c2TxtParts[0], '#212529')}">Dark</span>
                </div>
            </td>
            <td>
                <button class="btn btn-secondary btn-sm btn-edit" style="padding: 0.25rem 0.6rem;">수정</button>
            </td>
        `;
        
        row.querySelector('.btn-edit').addEventListener('click', () => {
            showCharForm(name);
        });
        
        list.appendChild(row);
    });
}

function showCharForm(editName = null) {
    const form = document.getElementById('db-char-form');
    const formTitle = document.getElementById('form-title');
    const isEditInput = document.getElementById('form-is-edit');
    const origNameInput = document.getElementById('form-original-name');
    const btnDelete = document.getElementById('btn-delete-char');
    
    form.classList.remove('hidden');
    form.scrollIntoView({ behavior: 'smooth' });
    
    if (editName) {
        btnDelete.classList.remove('hidden');
        // Load existing character colors to form
        const char = CHAR_DB[editName];
        formTitle.textContent = `캐릭터 수정: ${editName}`;
        isEditInput.value = 'true';
        origNameInput.value = editName;
        
        document.getElementById('char-name').value = editName;
        // 캐릭터 본래 이름(소문자 포함)이 구분자(별칭) 리스트에 굳이 중복 노출되지 않도록 정갈히 필터링!
        const displayAliases = char.aliases.filter(a => a.toLowerCase() !== editName.toLowerCase());
        document.getElementById('char-aliases').value = displayAliases.join(', ');
        
        const c1Bg = char.color_1.bg.split(',');
        const c1Txt = char.color_1.txt.split(',');
        const c2Bg = char.color_2.bg.split(',');
        const c2Txt = char.color_2.txt.split(',');
        
        setFormColor('c1-bg-light', c1Bg[0]);
        setFormColor('c1-bg-dark', c1Bg[1] || c1Bg[0]);
        setFormColor('c1-txt-light', c1Txt[0]);
        setFormColor('c1-txt-dark', c1Txt[1] || c1Txt[0]);
        
        setFormColor('c2-bg-light', c2Bg[0]);
        setFormColor('c2-bg-dark', c2Bg[1] || c2Bg[0]);
        setFormColor('c2-txt-light', c2Txt[0]);
        setFormColor('c2-txt-dark', c2Txt[1] || c2Txt[0]);
    } else {
        btnDelete.classList.add('hidden');
        // Clear form for new character
        formTitle.textContent = "새 캐릭터 등록";
        isEditInput.value = 'false';
        origNameInput.value = '';
        
        document.getElementById('char-name').value = '';
        document.getElementById('char-aliases').value = '';
        
        setFormColor('c1-bg-light', '#39c5bb');
        setFormColor('c1-bg-dark', '#16171a');
        setFormColor('c1-txt-light', '#ffffff');
        setFormColor('c1-txt-dark', '#39c5bb');
        
        setFormColor('c2-bg-light', '#ecfffb');
        setFormColor('c2-bg-dark', '#1a2b2d');
        setFormColor('c2-txt-light', '#212529');
        setFormColor('c2-txt-dark', '#ffffff');
    }
}

function setFormColor(id, value) {
    document.getElementById(id).value = value;
    document.getElementById(`${id}-txt`).value = value;
}

// POST character changes to our PowerShell server to write to JSON files
async function handleSaveCharacter(e) {
    e.preventDefault();
    
    const name = document.getElementById('char-name').value.trim();
    const rawAliases = document.getElementById('char-aliases').value;
    const isEdit = document.getElementById('form-is-edit').value === 'true';
    const origName = document.getElementById('form-original-name').value;
    const currentCategory = document.getElementById('form-category-input').value;
    
    if (!name) {
        showToast("캐릭터 이름을 입력해주세요!", "danger-user");
        return;
    }
    
    // 입력받은 별칭 목록에서 캐릭터 본명(소문자 무관)과 겹치는 값은 깔끔하게 배제 필터링!
    const aliases = rawAliases.split(',')
        .map(a => a.trim())
        .filter(a => a !== "" && a.toLowerCase() !== name.toLowerCase());
    
    const color_1 = {
        bg: `${document.getElementById('c1-bg-light').value},${document.getElementById('c1-bg-dark').value}`,
        txt: `${document.getElementById('c1-txt-light').value},${document.getElementById('c1-txt-dark').value}`
    };
    
    const color_2 = {
        bg: `${document.getElementById('c2-bg-light').value},${document.getElementById('c2-bg-dark').value}`,
        txt: `${document.getElementById('c2-txt-light').value},${document.getElementById('c2-txt-dark').value}`
    };
    
    const charData = {
        name,
        origName,
        isEdit,
        category: currentCategory,
        aliases,
        color_1,
        color_2
    };
    
    try {
        const response = await fetch('/api/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(charData)
        });
        
        if (response.ok) {
            // Update local memory DB
            if (isEdit && origName !== name) {
                delete CHAR_DB[origName];
            }
            
            CHAR_DB[name] = {
                color_1,
                color_2,
                category: currentCategory,
                aliases: Array.from(new Set(aliases)) // 본명은 빼고 정갈한 순수 별칭만 보관!
            };
            rebuildCharLookupIndex();
            
            // If the updated character was in active list, update its display or bar
            if (ACTIVE_CHARACTERS.includes(origName)) {
                ACTIVE_CHARACTERS = ACTIVE_CHARACTERS.map(n => n === origName ? name : n);
                renderActiveCharsBar();
            }
            
            document.getElementById('db-char-form').classList.add('hidden');
            renderDBList();
            triggerRender();
            showToast("캐릭터 색상 데이터베이스가 성공적으로 저장되었습니다!", "success");
        } else {
            // [웹 서버 환경 알림]
            // showToast("저장 실패: 서버가 쓰기 작업을 수행하지 못했습니다.", "danger-bug");
            // [로컬 앱 환경 알림]
            showToast(IS_DEV_MODE_ACTIVE 
                ? "저장 실패: 서버가 쓰기 작업을 수행하지 못했습니다." 
                : "저장 실패: 로컬 파일에 쓰기 작업을 수행하지 못했습니다.", "danger-bug");
        }
    } catch (err) {
        console.error("Save API failed. Local bypass only.", err);
        // Fallback for static browser (only update memory)
        CHAR_DB[name] = { color_1, color_2, category: currentCategory, aliases };
        rebuildCharLookupIndex();
        document.getElementById('db-char-form').classList.add('hidden');
        renderDBList();
        triggerRender();
        // [웹 서버 환경 알림]
        // showToast("로컬 메모리에만 일시 저장되었습니다 (서버 통신 실패).", "danger-bug");
        // [로컬 앱 환경 알림]
        showToast(IS_DEV_MODE_ACTIVE 
            ? "로컬 메모리에만 일시 저장되었습니다 (서버 통신 실패)." 
            : "임시 메모리에만 일시 저장되었습니다 (로컬 저장소 쓰기 실패).", "danger-bug");
    }
}

// ==========================================================================
// Web Audio API 적색경보 사이렌 신디사이저 & 3단계 연쇄 삭제 시스템 (스매시 브라더스)
// ==========================================================================
let sirenInterval = null;
let sirenAudioCtx = null;
let sirenOsc = null;
let sirenGain = null;

function startSiren() {
    try {
        stopSiren(); // 혹시 돌고있던 사이렌 초기화
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        
        sirenAudioCtx = new AudioContextClass();
        sirenOsc = sirenAudioCtx.createOscillator();
        sirenGain = sirenAudioCtx.createGain();
        
        sirenOsc.type = 'sawtooth'; // 거칠고 긴박한 톱니파
        sirenOsc.frequency.setValueAtTime(800, sirenAudioCtx.currentTime);
        sirenGain.gain.setValueAtTime(0.25, sirenAudioCtx.currentTime); // 강력한 1단계 볼륨 스타트!
        
        sirenOsc.connect(sirenGain);
        sirenGain.connect(sirenAudioCtx.destination);
        sirenOsc.start();
        
        // 위용위용 주기적 램프 스윕 (exponentialRamp)
        let high = true;
        sirenInterval = setInterval(() => {
            if (!sirenAudioCtx || sirenAudioCtx.state === 'closed') return;
            const targetFreq = high ? 1200 : 800;
            sirenOsc.frequency.exponentialRampToValueAtTime(targetFreq, sirenAudioCtx.currentTime + 0.4);
            high = !high;
        }, 450);
    } catch (e) {
        console.warn("Web Audio API not allowed/supported:", e);
    }
}

// 2단계, 3단계 스케일 업을 위한 정밀 지수 볼륨 스위칭 헬퍼 (로그 보정)
function setSirenVolume(val) {
    if (sirenGain && sirenAudioCtx) {
        try {
            sirenGain.gain.exponentialRampToValueAtTime(val, sirenAudioCtx.currentTime + 0.35);
        } catch (e) {
            // exponentialRamp는 0으로 갈 수 없거나 에러가 날 시 linear fallback
            sirenGain.gain.linearRampToValueAtTime(val, sirenAudioCtx.currentTime + 0.35);
        }
    }
}

function stopSiren() {
    if (sirenInterval) {
        clearInterval(sirenInterval);
        sirenInterval = null;
    }
    if (sirenOsc) {
        try { sirenOsc.stop(); } catch(e){}
        sirenOsc.disconnect();
        sirenOsc = null;
    }
    if (sirenAudioCtx) {
        try { sirenAudioCtx.close(); } catch(e){}
        sirenAudioCtx = null;
    }
}

// 범용 커스텀 Confirm 모달 (기존 danger-modal 마크업 재활용)
function showCustomConfirm(messageHtml) {
    return new Promise((resolve) => {
        const modal = document.getElementById('danger-modal');
        const message = document.getElementById('danger-stage-message');
        const btnYes = document.getElementById('btn-danger-yes');
        const btnNo = document.getElementById('btn-danger-no');
        
        if (!modal || !message || !btnYes || !btnNo) {
            resolve(confirm(messageHtml.replace(/<[^>]+>/g, '')));
            return;
        }
        
        message.style.fontSize = "14pt";
        message.innerHTML = messageHtml;
        modal.classList.remove('hidden');
        
        const controller = new AbortController();
        const signal = controller.signal;
        
        const cleanUp = () => {
            modal.classList.add('hidden');
            controller.abort();
        };
        
        btnYes.addEventListener('click', () => {
            cleanUp();
            resolve(true);
        }, { signal });
        
        btnNo.addEventListener('click', () => {
            cleanUp();
            resolve(false);
        }, { signal });
    });
}

// 일반 삭제용 커스텀 경고 팝업 가동기 (사이렌, 반복 연출 차단)
async function triggerNormalDeleteSequence(name, category) {
    const safeName = escapeHtml(name);
    const confirmed = await showCustomConfirm(`정말 캐릭터 <strong class="confirm-filename" title="${safeName}">${safeName}</strong>을(를) 삭제하시겠습니까?<br><span style="color: var(--danger-color); font-weight: 800; font-size: 0.85em;">(복구할 수 없습니다!)</span>`);
    if (confirmed) {
        await executeCharacterDeletion(name, category);
    }
}

// 3단계 대난투식 경고 팝업 가동기
function trigger3StageDeleteSequence(name, category) {
    const modal = document.getElementById('danger-modal');
    const message = document.getElementById('danger-stage-message');
    const btnYes = document.getElementById('btn-danger-yes');
    const btnNo = document.getElementById('btn-danger-no');
    
    let currentStage = 1;
    
    // 사이렌 즉각 경보 가동!
    startSiren();
    modal.classList.remove('hidden');
    
    // 무대 연출 및 고유 볼륨 갱신 (명암/음량 조화)
    function updateStageUI() {
        if (currentStage === 1) {
            message.style.fontSize = "14pt";
            message.innerHTML = `정말 삭제하시겠습니까?<br><span style="color: var(--danger-color); font-weight: 800;">(복구할 수 없습니다!)</span>`;
            setSirenVolume(0.25); // 1단계 볼륨 
        } else if (currentStage === 2) {
            message.style.fontSize = "19pt";
            message.innerHTML = `후회 안 할 거죠?<br><span style="color: var(--danger-color); font-weight: 800;">(복구할 수 없거든요?)</span>`;
            setSirenVolume(0.55); // 2단계 볼륨 
        } else if (currentStage === 3) {
            message.style.fontSize = "24pt";
            message.innerHTML = `진짜 삭제할 거예요?<br><span style="color: var(--danger-color); font-weight: 900;">(복구할 수 없다니까요!!!)</span>`;
            setSirenVolume(0.95); // 3단계 폭발 볼륨
        }
    }
    
    updateStageUI();
    
    // 이벤트 리스너 리셋을 위한 새로운 클론 노드 교체법 (이벤트 스태킹 결함 방지)
    const newBtnYes = btnYes.cloneNode(true);
    const newBtnNo = btnNo.cloneNode(true);
    btnYes.parentNode.replaceChild(newBtnYes, btnYes);
    btnNo.parentNode.replaceChild(newBtnNo, btnNo);
    
    newBtnNo.addEventListener('click', () => {
        // 아니오 클릭 시 경보 종료 및 취소
        stopSiren();
        modal.classList.add('hidden');
    });
    
    newBtnYes.addEventListener('click', async () => {
        if (currentStage < 3) {
            currentStage++;
            updateStageUI();
        } else {
            // 3단계 연속 돌파 성공! 영구 삭제 집행!
            stopSiren();
            modal.classList.add('hidden');
            await executeCharacterDeletion(name, category);
        }
    });
}

// 실질적 캐릭터 삭제 API 통신 및 동기화 처리
async function executeCharacterDeletion(name, category) {
    try {
        const response = await fetch('/api/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, category })
        });
        
        if (response.ok) {
            // 로컬 메모리 동기화 격리
            delete CHAR_DB[name];
            rebuildCharLookupIndex();
            
            // 가사 창 참여 캐릭터 목록에서 제거
            ACTIVE_CHARACTERS = ACTIVE_CHARACTERS.filter(n => n !== name);
            renderActiveCharsBar();
            
            // 폼 닫기 및 목록 갱신
            document.getElementById('db-char-form').classList.add('hidden');
            renderDBList();
            triggerRender();
            
            if (name === '밐빵이' || name === 'test3') {
                showToast(`당신은 ${name}를 죽였습니다. 잔인한 사람.`, 'danger-delete');
            } else {
                showToast(`'${name}' 데이터가 영구히 소멸하여 완전히 복구 불가능합니다.`, 'danger-delete');
            }
        } else {
            // [웹 서버 환경 알림]
            // showToast("삭제 실패: 서버 데이터 격리 도중 예외가 반환되었습니다.", 'danger-bug');
            // [로컬 앱 환경 알림]
            showToast(IS_DEV_MODE_ACTIVE 
                ? "삭제 실패: 서버 데이터 격리 도중 예외가 반환되었습니다." 
                : "삭제 실패: 로컬 데이터 삭제 도중 오류가 발생했습니다.", 'danger-bug');
        }
    } catch (e) {
        console.error("Delete API request failed. Fallback to local memory only.", e);
        delete CHAR_DB[name];
        rebuildCharLookupIndex();
        ACTIVE_CHARACTERS = ACTIVE_CHARACTERS.filter(n => n !== name);
        renderActiveCharsBar();
        document.getElementById('db-char-form').classList.add('hidden');
        renderDBList();
        triggerRender();
        if (name === '밐빵이' || name === 'test3') {
            showToast(`당신은 ${name}를 죽였습니다. 잔인한 사람.`, 'danger-delete');
        } else {
            showToast(`'${name}' 데이터가 영구히 소멸하여 완전히 복구 불가능합니다.`, 'danger-delete');
        }
    }
}
