// global variables
let accumulatedTime = 0;
let lastPlaybackTime = 0;
let syncDeltaTime = 0;
let localStorageKey = null;
let syncInterval = null;
let heartbeatInterval = null;
let heartbeatFailCount = 0;

const MAX_HEARTBEAT_FAILS = 3;
const API_URL = 'api.php?action=';

const video = videojs('learningPlayer');
const lecturePlayForm = document.getElementById('lecturePlayForm');
let userId, studentId, lectureId, itemId;
let prevUserId, prevStudentId, prevLectureId, prevItemId;

const channel = new BroadcastChannel('lecture_popup_channel');
let isDuplicatePopup = false;

const lectureStatus = (typeof studentLectureStatus !== 'undefined') ? studentLectureStatus : 'unloaded';
const lecturePlayback = (typeof studentLecturePlayback !== 'undefined') ? studentLecturePlayback : 0;

// 1. 메시지 수신: 누군가 팝업이 이미 열려 있다고 말한 경우
channel.addEventListener('message', (event) => {
  const { type } = event.data;

  if (type === MESSAGE.CLOSED) {
    return;
  }

  if (type === MESSAGE.CHECK) {
    // 누군가 팝업 열었는지 체크 중이므로 "열림"이라고 응답
    channel.postMessage({ type: MESSAGE.OPENED });
    return;
  }

  if (type === MESSAGE.OPENED) {
    // 이미 다른 탭이 팝업 열었음 - 중복 팝업 알림
    isDuplicatePopup = true;

    showModal('이미 학습창이 실행중입니다. (1)', true);
    return;
  }

  if (type === MESSAGE.RESET) {
    console.log('[Broadcast] isDuplicationPopup 초기화 요청 수신');
    isDuplicatePopup = false;
  }
});

// window.onload()를 사용하여 모든 내/외부 리소스가 완전히 로드된 후 실행
window.onload = () => {
  // 1. 탭 접근 체크
  if (!isPopupWindow()) {
    showModal(`정상적인 접속이 아닙니다. 학습창은 팝업창으로 실행됩니다.\n3초 후 메인화면으로 이동합니다.`);
    
    if (video) video.dispose();

    setTimeout(() => {
      channel.postMessage({ type: MESSAGE.RESET });  
      window.location.replace('/');
    }, 3000);

  } else {
    // 2. 로딩 후 본인이 먼저 열렸는지 확인을 위해 브로드캐스트
    //  먼저 알림을 보내고, 응답을 기다려야 함
    channel.postMessage({ type: MESSAGE.CHECK });

    // 300ms 안에 'lecuter_popup_opened' 메시지를 못 받으면 본인이 최초
    setTimeout(() => {
      if (!isDuplicatePopup) {
        // 본인이 최초, 열림 상태 알림
        channel.postMessage({ type: MESSAGE.OPENED });
      }
    }, 300);

    checkAndStart();
  }
};

// 강의 정보 세팅 후 상태 확인 → 초기화 진행
async function checkAndStart() {
  if (lecturePlayForm) {
    // 폼이 있으면 기존 방식대로 FormData를 사용합니다.
    const lecturePlayFormData = new FormData(lecturePlayForm);

    userId = lecturePlayFormData.get('userId');
    studentId = lecturePlayFormData.get('studentId');
    lectureId = lecturePlayFormData.get('lectureId');
    itemId = lecturePlayFormData.get('itemId');

  } else {
    // 폼이 없으면 URL에서 쿼리 매개변수를 읽어옵니다.
    const urlParams = new URLSearchParams(window.location.search);
    
    userId = urlParams.get('userId'); // openLecture.js에서 userId를 전달한다고 가정
    studentId = urlParams.get('studentId');
    lectureId = urlParams.get('lectureId');
    itemId = urlParams.get('itemId');
  }  

  // 필수 데이터가 모두 있는지 최종 검사
  if (!userId || !studentId || !lectureId || !itemId) {
    console.error('필수 강의 정보가 누락되었습니다.');
    showModal('필수 강의 정보가 누락되어 플레이어를 시작할 수 없습니다.', true);
    return;
  }

  localStorageKey = `learning_data_${userId}_${studentId}_${lectureId}_${itemId}`;

  await initialize();  // 정상 진입 시에만 초기화 계속 진행

  const canProceed = await checkStatus();  // 서버에 이미 활성 세션이 존재
  if (canProceed) {    
    await openSession();
  }
}

async function initialize() {
  clearOldLocalStorageItems(); // 오래된 학습 데이터 localStorage 삭제
  await loadAndSyncLearningData();
  setupEventListeners();
}

async function loadAndSyncLearningData() {
  let localData = null;
  const savedData = localStorage.getItem(localStorageKey);

  if (savedData) {
    localData = JSON.parse(savedData);
  }

  // 1. 서버에서 최신 데이터를 가져옵니다.
  try {
    const serverRes = await fetchData(`${API_URL}get_learning_progress`, {
      user_id: userId,
      student_id: studentId,
      lecture_id: lectureId,
      item_id: itemId
    });

    if (serverRes.status === 'success') {
      const serverPlaybackTime = serverRes.data.last_playback_time || 0;
      const serverAccumulatedTime = serverRes.data.total_accumulated_time || 0;

      // 2. 서버 데이터를 변수에 할당합니다.
      accumulatedTime = serverAccumulatedTime;
      lastPlaybackTime = serverPlaybackTime;
      video.currentTime(lastPlaybackTime);

      console.log('서버 데이터 적용. 총 학습 시간:', accumulatedTime.toFixed(2), '초');

      // 3. 동기화를 위해 서버 데이터를 로컬 스토리지에 백업합니다.
      localStorage.setItem(localStorageKey, JSON.stringify({
        playbackTime: lastPlaybackTime,
        accumulatedTime: accumulatedTime,
        lastSync: Date.now()
      }));

    } else {
      console.warn('서버에서 이전 학습 기록을 불러오지 못함. 로컬 데이터 확인:', serverRes.message);

      // 4. 서버 데이터 로드 실패 시, 로컬 데이터가 있다면 복구합니다.
      if (localData) {
        accumulatedTime = localData.accumulatedTime || 0;
        lastPlaybackTime = localData.playbackTime || 0;
        video.currentTime(lastPlaybackTime);
        console.log('서버 데이터 로드 실패. 로컬 스토리지에서 복구.');
      } else {
        // 서버와 로컬 데이터 모두 없으면 처음부터 시작
        video.currentTime(0);
        console.log('서버와 로컬 데이터 모두 없음. 새로운 학습 시작.');
      }
    }
  } catch (err) {
    console.error('(조회) 통신 오류: ', err);

    // 5. 통신 오류 발생 시, 로컬 데이터가 있다면 복구합니다.
    if (localData) {
      accumulatedTime = localData.accumulatedTime || 0;
      lastPlaybackTime = localData.playbackTime || 0;
      video.currentTime(lastPlaybackTime);
      console.log('서버 통신 오류. 로컬 스토리지에서 복구.');
    } else {
      // 서버와 로컬 데이터 모두 없으면 처음부터 시작
      video.currentTime(0);
      console.log('서버와 로컬 데이터 모두 없음. 새로운 학습 시작.');
    }
  }
}

function setupEventListeners() {
  video.on('play', handlePlay);
  video.on('pause', handlePause);
  video.on('ended', handleEnded);
  video.on('timeupdate', handleTimeUpdate);
  video.on('seeking', handleSeeking);
  video.on('seeked', handleSeeked);

  window.addEventListener('pagehide', handlePageHide);
}

function handlePlay() {
  startSyncInterval();
  startHeartbeat();
}

function handlePause() {
  // seeking 후 짧은 시간 안에 발생한 pause 이벤트는 무시
  if (video.seeking()) {
    console.log("탐색 중이므로 'pause' 이벤트 처리를 건너뛰고 데이터 전송을 하지 않습니다.");
    return;
  }

  stopSyncAndHeartbeat();
  sendLearningData('paused');
}

function handleEnded() {
  stopSyncAndHeartbeat();
  sendLearningData('completed');
  localStorage.removeItem(localStorageKey);
}

function handleTimeUpdate() {
  if (video.seeking() || video.paused() || video.ended()) {
    return;
  }

  const currentTime = video.currentTime();

  // 실제 흘러간 시간 = (현재 재생 시간 - 마지막 재생 시간) / 재생 속도
  const playbackRate = video.playbackRate();
  const deltaTime = (currentTime - lastPlaybackTime) / playbackRate;

  if (deltaTime > 0) {
    syncDeltaTime += deltaTime;
    accumulatedTime += deltaTime;
  }

  lastPlaybackTime = currentTime;
  accumulatedTime = Math.min(accumulatedTime, video.duration());

  localStorage.setItem(localStorageKey, JSON.stringify({
    playbackTime: lastPlaybackTime,
    accumulatedTime: accumulatedTime,
    lastSync: Date.now()
  }));
}

function handleSeeking() {  
  const seekToTime = video.currentTime();
  const currentLastPlaybackTime = Math.max(lecturePlayback, lastPlaybackTime);

  if (seekToTime > currentLastPlaybackTime) {
    video.currentTime(lastPlaybackTime);
    showSeekWarning();
  }
}

function handleSeeked() {}

function handlePageHide(event) {
  // 통합된 함수를 사용하여 데이터 생성
  const learningData = createLearningData('unloaded');

  // 1. 페이지가 백/포워드 캐시에 저장될 때 (persisted)
  if (event.persisted) {
    console.log('페이지가 백/포워드 캐시에 저장되었습니다. 세션 종료를 스킵합니다.');
    // 캐시될 때는 세션을 종료하지 않음.
    return;
  }

  // 2. 중복 팝업일 경우, 세션 종료하지 않음
  if (isDuplicatePopup) {
    console.log('[pagehide] 중복 팝업 종료 → 세션 종료 생략');
    return;
  }

  // 3. 위의 두 조건에 해당하지 않는 경우 (예: 사용자가 탭/창을 직접 닫거나, 새로고침, 다른 URL로 이동)
  // 이 경우에만 세션을 종료하고, 다른 탭들에게도 종료를 알림.
  console.log('페이지 언로드 감지 (사용자 직접 종료 등). 세션 종료 및 데이터 동기화.');
  sendDataWithBeacon(`${API_URL}sync`, learningData);
  // sendDataWithBeacon(`${API_URL}close_session`, learningData);

  // 팝업창이 닫힐 때, 팝업 종료 알림
  channel.postMessage({ type: MESSAGE.CLOSED });
}

// 학습 데이터 객체를 생성하는 단일 함수
function createLearningData(status) {
  return {
    user_id: userId,
    student_id: studentId,
    lecture_id: lectureId,
    item_id: itemId,
    playback_time: video.currentTime(),
    accumulated_time: syncDeltaTime,
    status: status,
    duration: video.duration()
  };
}

async function fetchData(url, data) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    // 1. HTTP 상태 코드 확인 (200-299)
    if (!response.ok) {
      throw new Error(`네트워크 응답 오류: ${response.status} ${response.statusText}`);
    }

    // heartbeat는 JSON 응답이 없으므로 분기 처리
    if (url.includes('heartbeat')) {
      return;
    }

    // 2. 응답을 JSON으로 파싱 시도
    //  파싱 과정에서 오류가 발생할 수 있으므로 try ... catch로 블록 사용
    try {
      const result = await response.json();
      return result;

    } catch (parseError) {
      console.error(`JSON 파싱 오류 : ${parseError}`);
      // throw new Error(`서버 응답 파싱 실패: ${parseError.message}`);
      return {};
    }

  } catch (err) {
    console.error(`Fetch 통신 오류 (${url}):`, err);
    throw err;
  }
}

function sendDataWithBeacon(url, data) {
  if (navigator.sendBeacon) {
    const formData = new FormData();
    for (const key in data) {
      formData.append(key, data[key]);
    }
    return navigator.sendBeacon(url, formData);
  } else {
    // sendBeacon을 지원하지 않는 경우 fetch로 대체
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      keepalive: true
    }).catch(err => console.error(`Fallback fetch 오류 (${url}):`, err));
  }
}

function showSeekWarning() {
  const overlay = document.querySelector('.vjs-custom-overlay');
  const message = document.querySelector('.vjs-custom-message');

  if (overlay && message) {
    message.textContent = '아직 이 부분은 학습하지 않았습니다.';
    overlay.style.display = 'flex';
    overlay.style.opacity = '1';

    setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.style.display = 'none', 300);
    }, 2000);
  }
}

function startSyncInterval() {
  if (syncInterval) clearInterval(syncInterval);

  syncInterval = setInterval(() => {
    if (!video.paused() && !video.ended()) {
      sendLearningData('playing');
    }
  }, 30000);
}

function startHeartbeat() {
  if (heartbeatInterval) clearInterval(heartbeatInterval);

  heartbeatInterval = setInterval(() => {
    sendHeartbeat();
  }, 10000);
}

function stopSyncAndHeartbeat() {
  clearInterval(syncInterval);
  clearInterval(heartbeatInterval);
}

function sendLearningData(status) {
  const data = createLearningData(status);

  fetchData(`${API_URL}sync`, data, false)
    .then(() => {
        // 서버에 전송된 데이터 정리 (데이터 초기화)
        syncDeltaTime = 0;
        localStorage.removeItem(localStorageKey);
    })
    .catch(err => console.error('동기화 통신 오류:', err));
}

function sendHeartbeat() {
  const data = { user_id: userId };
  fetchData(`${API_URL}heartbeat`, data, false)
    .then(() => {
      // Heatbeat succeeded
      heartbeatFailCount = 0;
      console.log('Heartbeat succeeded, fail count reset.');
    })
    .catch(() => {
      // Heartbeat failed
      heartbeatFailCount++;
      if (heartbeatFailCount >= MAX_HEARTBEAT_FAILS) {
        stopSyncAndHeartbeat();
        showModal('세션 연결에 실패했습니다. 학습이 종료됩니다.', true);
      }
    });
}

async function openSession() {
  const data = { 
    user_id: userId, 
    student_id: studentId, 
    lecture_id: lectureId, 
    item_id: itemId
  };

  fetchData(`${API_URL}open_session`, data)
    .then(res => {
      if (!res) {
        console.warn('open_session 응답 없음.');
        return;
      }

      if (res.status === 'error') {
        showModal(res.message, true);
        video.dispose();
      }
    })
    .catch(err => console.error('세션 확인 오류:', err));
}

async function checkStatus() {
  const sessionData = {
    user_id: userId,
    student_id: studentId,
    lecture_id: lectureId,
    item_id: itemId
  };

  try {
    const result = await fetchData(`${API_URL}get_active_session`, sessionData);

    if (result.status === 'success' && result.data?.status === 'active') {
      if (isDuplicatePopup) {
        showModal('이미 학습창이 실행중입니다. (2)', true);
        video.dispose();

        return false;  
      }

      prevStudentId = result.data.student_id;
      prevLectureId = result.data.lecture_id;
      prevItemId = result.data.item_id;

      if (
        prevStudentId && prevLectureId && prevItemId &&
        (studentId != prevStudentId || lectureId != prevLectureId || itemId != prevItemId)
      ) {
        // 부모창에서 다른 강의를 선택한 경우 (showConfirm 실행)
        const confirmation = await showConfirm(
          `이미 실행 중인 학습창이 있습니다.\n현재 학습 데이터를 저장하고 새로운 강의로 전환하시겠습니까?`
        );

        if (confirmation) {
          return true;  // 현재 팝업은 계속 진행.
              
        } else {
          // '취소'를 선택한 경우, 
          channel.postMessage({ type: MESSAGE.RESET });
          
          // 이전 강의로 되돌아가는 URL을 구성합니다.
          const params = new URLSearchParams({
            studentId: prevStudentId,
            lectureId: prevLectureId,
            itemId: prevItemId
          });
          const prevPopupUrl = `player.php?${params.toString()}`;

          // 기존 강의 URL로 강제 리다이렉션합니다.
          window.location.replace(prevPopupUrl);
          
          // 리다이렉션이 발생하므로 함수를 즉시 종료합니다.
          return false;
        }
      }

      return false;

    } else {
      console.log('활성화된 서버 세션이 없습니다.');
      return true; // 활성화된 서버 세션이 없으므로 현재 팝업은 계속 진행.
    }

  } catch (error) {
    console.error('API Error:', error);
    showModal('강의 상태를 확인하는 중 오류가 발생했습니다.', true);
    return false; // 오류 발생 시 initialize()가 중단되도록 false 반환
  }
}

/**
 * localStotage 초기화 (만료된 데이터 정리)
 */
function clearOldLocalStorageItems() {
  const lastClearKey = 'last_local_storage_clear';
  const lastClearDate = localStorage.getItem(lastClearKey);
  const now = Date.now();
  const periodHour = 24;
  const periodInMilliseconds = periodHour * 60 * 60 * 1000;

  if (lastClearDate) {
    const lastClearTime = new Date(parseInt(lastClearDate, 10));
    if (now - lastClearTime < periodInMilliseconds) {
      return;
    }
  }

  console.log(`${periodHour}시간이 지나 만료된 로컬 스토리지 항목을 확인 및 삭제합니다.`);

  // 만료된 키를 저장할 배열
  const keysToRemove = [];

  // 로컬 스토리지의 모든 키를 순회
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key === lastClearKey) {
      continue; // 초기화 시간을 저장하는 key는 패스
    }

    try {
      const item = localStorage.getItem(key);
      const parsedData = JSON.parse(item);

      // lastSync 속성이 있고, 만료 시간을 초과했는지 확인
      if (parsedData && parsedData.lastSync) {
        if (now - parsedData.lastSync >= periodInMilliseconds) {
          keysToRemove.push(key);
        }
      }

    } catch (e) {
      // JSON 파싱 오류 발생 시 해당 키를 삭제
      console.error(`localStorage key '${key}' 파싱 오류: `, e);
      keysToRemove.push(key);
    }
  }

  // 만료된 모든 키를 삭제
  keysToRemove.forEach(key => {
    localStorage.removeItem(key);
  });

  // 마지막 초기화 시간 업데이트
  localStorage.setItem(lastClearKey, now.toString());
}