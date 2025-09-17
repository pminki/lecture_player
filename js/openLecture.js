// 요청을 서버에 보내 중복 여부 확인하고, 서버의 응답에 따라 팝업을 여는 방식
//  이 방식은 localStorate나 window 객체의 상태에 의존하지 않음.

// 강의 팝업 전역 참조
let lecturePopupRef = null;

// 팝업 설정 (확장 가능하게)
const popupSettings = {
  name: 'learning_lecture_popup',
  options: 'width=800,height=600,resizable=yes,scrollbars=no'
};

const popupChannel = new BroadcastChannel('lecture_popup_channel');

// 공통 UI 상태 초기화 함수
function resetUI(link, spinner) {
  link.classList.remove('disabled');
  link.style.pointerEvents = 'auto';
  if (spinner) spinner.style.display = 'none';
}

// UI 로딩 상태 설정
function setLoadingUI(link, spinner) {
  link.classList.add('disabled');
  link.style.pointerEvents = 'none';
  if (spinner) spinner.style.display = 'inline-block';
}

// 팝업 열기 함수
function openPopup(url) {
  const popup = window.open(url, popupSettings.name, popupSettings.options);
  return popup;
}

// 모달 알림 표시 (기존 showModal이 있다고 가정)
function showError(message) {
  console.error(message);
  // showModal 함수가 정의되어 있다고 가정합니다.
  if (typeof showModal === 'function') {
      showModal(message);
  } else {
      alert(message);
  }
}

// 서버에 세션 종료 요청
async function requestCloseSession(data) {
  try {
    const res = await fetch('api.php?action=close_session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    if (!res.ok) {
      throw new Error('서버 응답 실패');
    }
    return true;

  } catch (error) {
    throw new Error('세션 종료 요청 실패: ' + error.message);
  }
}

// 팝업 오픈 로직
async function handleLectureOpen(link) {
  const userId = link.dataset.userId;
  const studentId = link.dataset.studentId;
  const lectureId = link.dataset.lectureId;
  const itemId = link.dataset.itemId;
  const spinner = link.querySelector('.spinner') || link.nextElementSibling;
  const params = new URLSearchParams({ studentId, lectureId, itemId });
  const popupUrl = `player.php?${params.toString()}`;

  const payload = {
    user_id: userId,
    student_id: studentId,
    lecture_id: lectureId,
    item_id: itemId
  };

  // 이미 열린 팝업이 있다면 재활용
  // if (lecturePopupRef && !lecturePopupRef.closed) {
  //   lecturePopupRef.location.replace(popupUrl);
  //   lecturePopupRef.focus();
  //   return;
  // }

  setLoadingUI(link, spinner);

  try {
    let isOtherTabPopupOpen = false;

    // 1. BroadcastChannel을 통해 다른 탭에 팝업이 열려 있는지 확인
    const checkPromise = new Promise(resolve => {
      const listener = (event) => {
        if (event.data.type === MESSAGE.OPENED) {
          isOtherTabPopupOpen = true;
        }
        popupChannel.removeEventListener('message', listener);
        resolve();
      };
      popupChannel.addEventListener('message', listener);
      popupChannel.postMessage({ type: MESSAGE.CHECK });
      // 300ms 안에 응답이 없으면 타임아웃
      setTimeout(() => {
        popupChannel.removeEventListener('message', listener);
        resolve();
      }, 300);
    });

    await checkPromise;

    // 2. 현재 탭에서 팝업이 이미 열려 있는지 확인 (재활용)
    if (lecturePopupRef && !lecturePopupRef.closed) {
      lecturePopupRef.location.replace(popupUrl);
      lecturePopupRef.focus();

    } else {
      // 3. 서버에 기존 세션 종료 요청 후 팝업 새로 열기
      if (! isOtherTabPopupOpen) await requestCloseSession(payload);
      lecturePopupRef = openPopup(popupUrl);

      if (!lecturePopupRef) {
        showError('팝업 차단을 해제하고 다시 시도해 주세요.');

      } else {
        // 팝업이 성공적으로 열렸음을 BroadcastChannel로 알림
        // 참고: player.js에서 이 메시지를 받고 isDuplicatePopup을 true로 설정하는 로직이 필요.
        // broadcastChannel.postMessage({ type: MESSAGE.OPENED });
        lecturePopupRef.focus();
      }
    }
  } catch (error) {
    showError('강의를 여는 중 오류가 발생했습니다. 다시 시도해 주세요.\n\n' + error.message);
  } finally {
    resetUI(link, spinner);
  }
}

// 초기 이벤트 바인딩
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.lecture-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();

      if (link.classList.contains('disabled')) return;

      handleLectureOpen(link);
    });
  });
});
