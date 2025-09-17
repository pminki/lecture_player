<?php
require 'config.php'; // DB 연결
require 'common.php'; // RequestData, sendJsonResponse가 정의된 파일
header('Content-Type: application/json');

class LearningAPI {
  private PDO $pdo;
  private RequestData $request;

  public function __construct(PDO $pdo, RequestData $request) {
    $this->pdo = $pdo;
    $this->request = $request;
  }

  public function handleRequest(string $action): void {
    if ($this->request->validate($action)) {
      sendJsonResponse(400, 'error', 'Invalid data.');
    }

    switch ($action) {
      case 'check_session':
        $this->checkSession();
        break;
      case 'open_session':
        $this->openSession();
        break;
      case 'get_learning_progress':
        $this->getLearningProgress();
        break;
      case 'sync':
        $this->syncData();
        break;
      case 'heartbeat':
        $this->heartbeat();
        break;
      case 'close_session':
        $this->closeSession();
        break;
      case 'check_status':
        $this->checkStatus();
        break;
      case 'get_active_session':
        $this->getActiveSession();
        break;
      default:
        sendJsonResponse(404, 'error', 'Invalid action.');
        break;
    }
  }

  private function checkSession(): void {
    try {      
      $this->pdo->beginTransaction();
    
      // 1. 해당 사용자의 모든 활성 세션 중 비정상적으로 종료된 것들을 정리.
      // 비정상 상태의 기준은 마지막 접근 시간으로부터 60초 이상 경과된 경우.
      $stmt = $this->pdo->prepare("
        UPDATE _learning_sessions
        SET status = 'inactive', last_accessed_at = NOW()
        WHERE user_id = :userId
          AND status = 'active'
          AND last_accessed_at < DATE_SUB(NOW(), INTERVAL 60 SECOND)
      ");
      $stmt->execute([':userId' => $this->request->userId]);
    
      $this->pdo->commit();
    
      // 정리 후 항상 성공 응답을 반환합니다.
      sendJsonResponse(200, 'success', '비정상 종료 세션 정리 완료.');
    
    } catch (PDOException $e) {
      if ($this->pdo->inTransaction()) {
        $this->pdo->rollBack();
      }

      error_log('DB Error (heartbeat.php): ' . $e->getMessage());
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private function openSession(): void {
    try {
      $this->pdo->beginTransaction();
    
      // 1. 해당 사용자의 모든 기존 활성 세션을 'inactive'로 변경
      //  이것이 '단 하나의 활성 학습창'을 보장하는 핵심 로직입니다.
      $stmt = $this->pdo->prepare("
        UPDATE _learning_sessions
        SET status = 'inactive', last_accessed_at = NOW()
        WHERE user_id = :userId 
          AND status = 'active'
      ");
      $stmt->execute([':userId' => $this->request->userId]);
    
      // 3. 현재 요청된 강의에 대한 세션을 활성화 (UPSERT)
      $stmt = $this->pdo->prepare("
        INSERT INTO _learning_sessions (user_id, student_id, lecture_id, item_id, status, last_accessed_at)
        VALUES (:userId, :studentId, :lectureId, :itemId, 'active', NOW())
        ON DUPLICATE KEY UPDATE 
          status = 'active', 
          last_accessed_at = NOW()
      ");
      $stmt->execute([
        ':userId' => $this->request->userId,
        ':studentId' => $this->request->studentId,
        ':lectureId' => $this->request->lectureId,
        ':itemId' => $this->request->itemId
      ]);
          
      $this->pdo->commit();
      
      sendJsonResponse(200, 'success', '세션이 성공적으로 활성화되었습니다.');
    
    } catch (PDOException $e) {
      if ($this->pdo->inTransaction()) {
        $this->pdo->rollBack();
      }
    
      error_log('DB Error (open_session): ' . $e->getMessage());
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private function getLearningProgress(): void {
    try {
      // 함수를 사용하여 학습 기록과 활성 세션 수를 한 번에 조회
      $learningRecord = $this->fetchLearningRecord();
    
      if ($learningRecord) {
        // 기록이 존재하면 학습 시간 데이터 반환
        $responseData = [
          'last_playback_time' => (float)$learningRecord['last_playback_time'],
          'total_accumulated_time' => (float)$learningRecord['total_accumulated_time'],
        ];
    
        sendJsonResponse(200, 'success', '기존 학습 기록을 불러왔습니다.', $responseData);
    
      } else {
        // 기록이 없으면 초기값 반환
        $responseData = [
          'last_playback_time' => 0,
          'total_accumulated_time' => 0,
          'total_active' => $activeSessions
        ];
    
        sendJsonResponse(200, 'success', '새로운 학습 기록을 시작합니다.', $responseData);
      }
    
    } catch (PDOException $e) {
      // PDO 예외 발생 시 에러 로깅
      error_log('DB Error (get_learning_progress.php): ' . $e->getMessage());
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private function syncData(): void {
    try {
      $this->pdo->beginTransaction();
  
      // 1. 기존 학습 데이터 조회
      $stmt = $this->pdo->prepare("
        SELECT id, total_accumulated_time, video_duration, last_playback_time, status
        FROM _learning_data
        WHERE user_id = :userId 
          AND student_id = :studentId 
          AND lecture_id = :lectureId 
          AND item_id = :itemId
        FOR UPDATE
      ");
      $stmt->execute([
        ':userId' => $this->request->userId,
        ':studentId' => $this->request->studentId,
        ':lectureId' => $this->request->lectureId,
        ':itemId' => $this->request->itemId
      ]);
      $currentData = $stmt->fetch(PDO::FETCH_ASSOC);
  
      // 2. 학습 시간 계산 로직 (단순화)
      $dbAccumulatedTime = (float)($currentData['total_accumulated_time'] ?? 0);
      $videoDuration = (float)($currentData['video_duration'] > 0 ? $currentData['video_duration'] : $this->request->duration);
      
      // 이미 완료된 경우, 추가 학습 시간을 기록하지 않고 종료
      if (isset($currentData['status']) && $currentData['status'] === 'completed') {
        $this->pdo->commit();
        sendJsonResponse(200, 'success', '이미 학습 완료된 데이터입니다.');
      }
  
      // 새로운 총 누적 시간 = DB의 누적 시간 + 클라이언트가 보낸 증가 시간
      $newTotalAccumulatedTime = $dbAccumulatedTime + $this->request->addedTime;
  
      // 최종 상태 및 시간 보정
      $finalStatus = ($this->request->status) ?: 'playing'; // 기본 상태
      if ($videoDuration > 0 && $newTotalAccumulatedTime >= $videoDuration) {
        $finalStatus = 'completed';
        $newTotalAccumulatedTime = $videoDuration; // 동영상 길이를 초과하지 않도록 보정
      }
      
      $finalPlaybackTime = max((float)($currentData['last_playback_time'] ?? 0), $this->request->playbackTime);
  
      // 3. 학습 진행률 계산 
      $progress = 0;
      if ($videoDuration > 0 && $currentData['last_playback_time'] > 0) {
          // 소수점 첫째 자리까지 계산 (예: 85.5)
          $progress = round(($currentData['last_playback_time'] / $videoDuration) * 100, 1);
      }
      // 100%를 초과하지 않도록 보정
      $progress = min($progress, 100);
  
      // 4. 데이터베이스 업데이트 (UPSERT) 
      //  UPSERT 조건 - user_id, student_id, lecture_id, item_id로 unique index 설정
      //  기존 데이터가 있으면 UPDATE, 없으면 INSERT
      $upsertStmt = $this->pdo->prepare("
        INSERT INTO _learning_data (user_id, student_id, lecture_id, item_id, last_playback_time, total_accumulated_time, progress_rate, video_duration, status)
        VALUES (:userId, :studentId, :lectureId, :itemId, :playbackTime, :totalTime, :progressRate, :duration, :status)
        ON DUPLICATE KEY UPDATE
          last_playback_time = :playbackTime,
          total_accumulated_time = total_accumulated_time + :addedTime,
          progress_rate = :progressRate,
          video_duration = VALUES(video_duration),
          status = :status
      ");
  
      $upsertStmt->execute([
        ':userId' => $this->request->userId,
        ':studentId' => $this->request->studentId,
        ':lectureId' => $this->request->lectureId,
        ':itemId' => $this->request->itemId,
        ':playbackTime' => $finalPlaybackTime,
        ':totalTime' => $newTotalAccumulatedTime,
        ':progressRate' => $progress,
        ':duration' => $videoDuration,
        ':status' => $finalStatus,
        // ON DUPLICATE KEY UPDATE 절에서 사용될 증가 시간
        ':addedTime' => $this->request->addedTime 
      ]);
  
      $this->pdo->commit();
  
      sendJsonResponse(200, 'success', '데이터가 성공적으로 처리되었습니다.');
  
    } catch (PDOException $e) {
        if ($this->pdo->inTransaction()) {
          $this->pdo->rollBack();
        }
    
        error_log('DB Error: ' . $e->getMessage());
        sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    
    } catch (Exception $e) {
        error_log('General Error: '. $e->getMessage());
        sendJsonResponse(500, 'error', '알 수 없는 오류가 발생했습니다.');
    }
  }

  private function heartbeat(): void {
    try {
      $this->pdo->beginTransaction();
      
      // 해당 사용자의 활성화된 세션 시간을 현재 시간으로 갱신
      $stmt = $this->pdo->prepare("
        UPDATE _learning_sessions
        SET last_accessed_at = NOW()
        WHERE user_id = :userId 
          AND status = 'active'
      ");
      $stmt->execute([
        ':userId' => $this->request->userId
      ]);
    
      $this->pdo->commit();
    
      // 성공적으로 업데이트 되었을 경우
      sendJsonResponse(200, 'success', '세션 시간이 성공적으로 업데이트되었습니다.');
    
    } catch (PDOException $e) {
      if ($this->pdo->inTransaction()) {
        $this->pdo->rollBack();
      }
    
      error_log('Session heartbeat DB Error: ' . $e->getMessage());  
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private function closeSession(): void {
    try {
      $this->pdo->beginTransaction();

      // 해당 사용자의 활성화된 세션 상태를 'inactive'로 변경
      $stmt = $this->pdo->prepare("
        UPDATE _learning_sessions
        SET status = 'inactive', last_accessed_at = NOW()
        WHERE user_id = :userId 
          AND status = 'active'
      ");
      $stmt->execute([
        ':userId' => $this->request->userId
      ]);

      $this->pdo->commit();
    
    } catch (PDOException $e) {
      if ($this->pdo->inTransaction()) {
        $this->pdo->rollBack();
      }      
      // 오류 발생 시 서버 로그에 기록
      error_log('Session close DB Error: ' . $e->getMessage());
    }
  }

  /**
   * 특정 강의의 세션 상태 (active/inactive) 확인.
   */
  private function checkStatus(): void {
    try {
      $stmt = $this->pdo->prepare("
        SELECT status
        FROM _learning_sessions
        WHERE user_id = :userId
          AND student_id = :studentId
          AND lecture_id = :lectureId
          AND item_id = :itemId
        LIMIT 1  
      ");
      $stmt->execute([
        ':userId' => $this->request->userId,
        ':studentId' => $this->request->studentId,
        ':lectureId' => $this->request->lectureId,
        ':itemId' => $this->request->itemId,
      ]);

      $result = $stmt->fetch(PDO::FETCH_ASSOC);

      if ($result) {
        // 세션 레코드가 존재하면 status 값 반환
        sendJsonResponse(200, 'success', '세션 상태를 성공적으로 조회했습니다.', ['status' => $result['status']]);
      } else {
        // 세션 레코드가 존재하지 않으면 inactive로 간주
        sendJsonResponse(200, 'success', '세션이 존재하지 않습니다.', ['status' => 'inactive']);
      }

    } catch (PDOException $e) {
      error_log('DB Error (check_status): ' . $e->getMessage());
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  private function getActiveSession(): void {
    try {
      $stmt = $this->pdo->prepare("
        SELECT student_id, lecture_id, item_id, status
        FROM _learning_sessions
        WHERE user_id = :userId
          AND status = 'active'
        ORDER BY last_accessed_at DESC
        LIMIT 1
      ");
      $stmt->execute([
        ':userId' => $this->request->userId,
      ]);
      $activeSession = $stmt->fetch(PDO::FETCH_ASSOC);

      if ($activeSession) {
        sendJsonResponse(200, 'success', '활성 세션 정보를 불러왔습니다.', [
          'student_id' => $activeSession['student_id'],
          'lecture_id' => $activeSession['lecture_id'],
          'item_id' => $activeSession['item_id'],
          'status' => $activeSession['status'],
        ]);
      } else {
        sendJsonResponse(200, 'success', '활성 세션이 없습니다.', null);
      }
      
    } catch (PDOException $e) {
      error_log('DB Error (get_active_session): ' . $e->getMessage());
      sendJsonResponse(500, 'error', '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  /**
   * DB에서 특정 사용자의 학습 기록을 조회.
   *
   * @return array|false 학습 기록이 있으면 배열, 없으면 false
   */
  private function fetchLearningRecord(): array {
    $stmt = $this->pdo->prepare("
      SELECT 
          last_playback_time, total_accumulated_time, status
      FROM _learning_data
      WHERE user_id = :userId
        AND student_id = :studentId
        AND lecture_id = :lectureId
        AND item_id = :itemId
    ");
    $stmt->execute([
      ':userId' => $this->request->userId,
      ':studentId' => $this->request->studentId,
      ':lectureId' => $this->request->lectureId,
      ':itemId' => $this->request->itemId
    ]);

    return $stmt->fetch(PDO::FETCH_ASSOC);
  }

  /**
  * 특정 사용자의 활성 학습 세션 수를 계산.
  *
  * @return int 활성 세션의 총 개수
  */
  private function countActiveSessions(): int {
    $stmt = $this->pdo->prepare("
      SELECT 
          COUNT(*) AS total_active
      FROM _learning_sessions
      WHERE user_id = :userId 
        AND status = 'active'
    ");
    $stmt->execute([
      ':userId' => $this->request->userId
    ]);

    return (int)$stmt->fetchColumn();
  }
}

// 요청 처리 
$action = $_GET['action'] ?? '';
$input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
$request = new RequestData($input);

$api = new LearningAPI($pdo, $request);
$api->handleRequest($action);
