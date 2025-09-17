<?php
// 입력 데이터 처리 클래스
class RequestData {
  public readonly ?string $userId;
  public readonly ?string $studentId;
  public readonly ?string $lectureId;
  public readonly ?string $itemId;
  public readonly float $playbackTime;
  public readonly float $addedTime; // '증가된 학습 시간'을 명확히 표현
  public readonly float $duration;
  public readonly ?string $status;

  public function __construct(array $data) {
    $this->userId = $data['user_id'] ?? null;
    $this->studentId = $data['student_id'] ?? null;
    $this->lectureId = $data['lecture_id'] ?? null;
    $this->itemId = $data['item_id'] ?? null;
    $this->playbackTime = (float)($data['playback_time'] ?? 0);
    $this->addedTime = (float)($data['accumulated_time'] ?? 0);
    $this->duration = (float)($data['duration'] ?? 0);
    $this->status = ($data['status']) ?? 'playing';
  }

  public function validate(?string $type = null): ?string {
    if ($type === 'check_session' || $type === 'heartbeat' || $type === 'close_session' || $type === 'get_active_session') {
      if (empty($this->userId)) {
        return '필수 데이터(사용자 ID)가 누락되었습니다.';
      }

    } else {
      if (empty($this->userId) || empty($this->lectureId)) {
        return '필수 데이터(사용자 또는 강의 ID)가 누락되었습니다.';
      }
    }

    if ($this->playbackTime < 0 || $this->addedTime < 0) {
        return '시간 값은 음수일 수 없습니다.';
    }

    return null; // 유효성 검사 통과
  }
}

// 응답 처리 함수 
function sendJsonResponse(int $statusCode, string $status, string $message, ?array $data = null): void {
  http_response_code($statusCode);

  $response = ['status' => $status, 'message' => $message];
  if ($data) {
      $response['data'] = $data;
  }
  
  echo json_encode($response);
  exit;
}

// 자바스크립트의 밀리세컨드 값과 비교하기 위해 YYYY-mm-dd HH:ii:ss 형식의 값을 받아
//  밀리세컨드로 변환하는 함수
function toMilliseconds($datetimeString) {
  $dt = new DateTime($datetimeString);
  $micro = $dt->format('Uu'); // 예: "1756443041899000"
  return (int)substr($micro, 0, -3); // 밀리초: 1756443041899
}