<?php
  require "config.php";
?>
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>강의 리스트</title>
  <link href="css/common.css" rel="stylesheet" />
</head>
<body>
  <h1>강의 리스트</h1>
  <ul>
    <li>
      <a href="#" class="lecture-link"
          data-user-id="<?php echo $_SESSION['user_id']; ?>"
          data-student-id="111191"
          data-lecture-id="1"
          data-item-id="1">
          강의 1: HTML 기초
      </a>
      <span class="loading-spinner"></span>
    </li>
    <li>
      <a href="#" class="lecture-link"
          data-user-id="<?php echo $_SESSION['user_id']; ?>"
          data-student-id="111192"
          data-lecture-id="2"
          data-item-id="1">
          강의 2: CSS 입문
      </a>
      <span class="loading-spinner"></span>
    </li>
    <li>
      <a href="#" class="lecture-link"
          data-user-id="<?php echo $_SESSION['user_id']; ?>"
          data-student-id="111193"
          data-lecture-id="3"
          data-item-id="1">
          강의 3: JavaScript 시작하기
      </a>
      <span class="loading-spinner"></span>
    </li>
    <li>
      <a href="#" class="lecture-link"
          data-user-id="<?php echo $_SESSION['user_id']; ?>"
          data-student-id="111194"
          data-lecture-id="4"
          data-item-id="1">
          강의 4: DOM 조작
      </a>
      <span class="loading-spinner"></span>
    </li>
    <li>
      <a href="#" class="lecture-link"
          data-user-id="<?php echo $_SESSION['user_id']; ?>"
          data-student-id="111195"
          data-lecture-id="5"
          data-item-id="1">
          강의 5: 이벤트 처리
      </a>
      <span class="loading-spinner"></span>
    </li>
  </ul>

  <!-- confirm modal -->
  <div id="confirm-modal" class="confirm-modal-overlay">
    <div class="confirm-modal-content">
      <p id="confirm-modal-message"></p>
      <div class="confirm-modal-buttons">
        <button id="confirm-ok-btn">확인</button>
        <button id="confirm-cancel-btn">취소</button>
      </div>
    </div>
  </div>

  <!-- confirm modal -->
  <div id="confirm-modal-one" class="confirm-modal-one-overlay">
    <div class="confirm-modal-one-content">
      <p id="confirm-modal-one-message"></p>
      <div class="confirm-modal-one-buttons">
        <button id="confirm-modal-one-ok-btn">확인</button>
      </div>
    </div>
  </div>

  <!-- modal -->
  <div id="custom-modal" class="modal-overlay">
    <div class="modal-content">
      <p id="modal-message"></p>
      <button id="modal-close-btn">확인</button>
    </div>
  </div>

  <!-- toast -->
  <div id="toast-message" class="toast-message"></div>

  <script>
    const userId = '<?php echo $_SESSION['user_id']; ?>'; // 실 서비스에서는 변수처리
  </script>
  <script src="js/common.js"></script>
  <script src="js/openLecture.js?v=<?php echo time();?>"></script>
</body>
</html>