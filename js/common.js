// player.js와 openLecture.js에서 사용하는 BroadcastChannerl 메시지 설정
const MESSAGE = {
  CHECK: 'lecture_popup_open_check',
  OPENED: 'lecture_popup_opened',
  CLOSED: 'lecture_popup_closed',
  RESET: 'lecture_popup_reset_duplicate_flag'
};

function isPopupWindow() {
  try {
    const isOpenerValid = !!window.opener && window.opener !== window;

    if (isOpenerValid) {
      return !window.opener.closed;
    }
    return false;

  } catch (e) {
    console.warn("isPopupWindow()에서 window.opener 접근 오류 (보안 문제 등): ", e);
    return false;
  }
}

function showModal(message, isWinClose) {
  const modal = document.getElementById('custom-modal');
  const modalMessage = document.getElementById('modal-message');
  const closeBtn = document.getElementById('modal-close-btn');

  modalMessage.textContent = message;
  modal.style.display = 'flex';

  // "확인" 버튼 클릭 시 모달 닫기
  closeBtn.onclick = () => {
    modal.style.display = 'none';

    if (isWinClose) {
      window.close();
    }
  };
}

function showToast(message) {
  const toast = document.getElementById('toast-message');
  toast.textContent = message;
  toast.className = 'toast-message show';
  
  // 3초 후 자동으로 사라지도록 설정
  setTimeout(() => {
    toast.className = toast.className.replace('show', '');
  }, 3000);
}

function showConfirm(message) {
  const modal = document.getElementById('confirm-modal');
  const modalMessage = document.getElementById('confirm-modal-message');
  const okBtn = document.getElementById('confirm-ok-btn');
  const cancelBtn = document.getElementById('confirm-cancel-btn');

  // 하나라도 존재하지 않으면 오류를 발생시키고 함수를 종료합니다.
  if (!modal || !modalMessage || !okBtn || !cancelBtn) {
    console.error('오류: showConfirm에 필요한 HTML 요소가 페이지에 없습니다.');
    return Promise.resolve(false); // 오류 발생 시 false 반환
  }

  // 메시지 설정 및 모달 보이기
  modalMessage.textContent = message;
  modal.style.display = 'flex';

  // Promise를 반환하여 사용자의 선택을 비동기적으로 기다림
  return new Promise(resolve => {
    okBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(true); // '확인' 클릭 시 true 반환
    };
    cancelBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(false); // '취소' 클릭 시 false 반환
    };
  });
}

function showConfirmOneButton(message) {
  const modal = document.getElementById('confirm-modal-one');
  const modalMessage = document.getElementById('confirm-modal-one-message');
  const okBtn = document.getElementById('confirm-modal-one-ok-btn');

  // 하나라도 존재하지 않으면 오류를 발생시키고 함수를 종료합니다.
  if (!modal || !modalMessage || !okBtn) {
    console.error('오류: showConfirmOneButton에 필요한 HTML 요소가 페이지에 없습니다.');
    return Promise.resolve(false); // 오류 발생 시 false 반환
  }

  // 메시지 설정 및 모달 보이기
  modalMessage.textContent = message;
  modal.style.display = 'flex';

  // Promise를 반환하여 사용자의 선택을 비동기적으로 기다림
  return new Promise(resolve => {
    okBtn.onclick = () => {
      modal.style.display = 'none';
      resolve(true); // '확인' 클릭 시 true 반환
    };
  });
}