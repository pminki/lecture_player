<?php
  require "config.php";

  // 유효성 검사 필요.
  $userId = $_SESSION['user_id'];
  $studentId = filter_input(INPUT_GET, 'studentId', FILTER_VALIDATE_INT);
  $lectureId = filter_input(INPUT_GET, 'lectureId', FILTER_VALIDATE_INT);
  $itemId = filter_input(INPUT_GET, 'itemId', FILTER_VALIDATE_INT);

  if (!$lectureId || !$itemId) {
    die("비정상적인 접근입니다.");
  }

  // 동영상
  $videoUrls  = [
    '1' => 'https://video_url',
    '2' => 'https://video_url',
    '3' => 'https://video_url',
    '4' => 'https://video_url',
    '5' => 'https://video_url',
  ];

  if (!isset($videoUrls[$lectureId])) {
    die("Invalid lecture ID.");
  }

  $videoUrl = $videoUrls[$lectureId];

  // 현재 학습 정보 조회
  $stmt = $pdo->prepare("
      SELECT 
          last_playback_time, total_accumulated_time, status
      FROM _learning_data
      WHERE user_id = :userId
        AND student_id = :studentId
        AND lecture_id = :lectureId
        AND item_id = :itemId
    ");
  $stmt->execute([
    ':userId' => $userId,
    ':studentId' => $studentId,
    ':lectureId' => $lectureId,
    ':itemId' => $itemId
  ]);
  $lectureStudyInfo = $stmt->fetch(PDO::FETCH_ASSOC); 
?>
<!DOCTYPE html>
<html lang="ko">
  <head>
    <title>학습 플레이어</title>
    <meta charset="utf-8">
    <link href="https://vjs.zencdn.net/8.6.1/video-js.css" rel="stylesheet" />
    <link href="css/common.css" rel="stylesheet" />
  </head>
  <body>    
    <div class="video-container">
      <video
        id="learningPlayer"
        class="video-js vjs-default-skin"
        controls
        preload="auto"
        data-setup='{}'>
        <source src="<?php echo htmlspecialchars($videoUrl); ?>" type="video/mp4" />
      </video>
      <div class="vjs-custom-overlay" style="display: none;">
        <p class="vjs-custom-message"></p>
      </div>
    </div>
    
    <form name="lecturePlayForm" id="lecturePlayForm">
      <input type="hidden" name="userId" id="userId" value="<?php echo $_SESSION['user_id'];?>" />
      <input type="hidden" name="studentId" id="studentId" value="11119<?php echo $lectureId;?>" />
      <input type="hidden" name="lectureId" id="lectureId" value="<?php echo $lectureId;?>" />
      <input type="hidden" name="itemId" id="itemId" value="1" />
    </form>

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
      const studentLectureStatus = '<?php echo $lectureStudyInfo['status'];?>';
      const studentLecturePlayback = parseFloat('<?php echo $lectureStudyInfo['last_playback_time'];?>') || 0;
    </script>
    <script src="https://vjs.zencdn.net/8.6.1/video.min.js"></script>       
    <script src="js/common.js?v=<?php echo time();?>"></script>
    <script src="js/player.js?v=<?php echo time();?>"></script>
    <script>
      // js/player.js에 videojs 객체 생성되어 있음
      video.playbackRates([0.5, 1, 1.5, 2]);  // 배속 설정      
    </script>
  </body>
</html>