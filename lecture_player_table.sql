/**
	학습창 테스트용 테이블 생성
**/

# 학습 정보
CREATE TABLE _learning_data (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    student_id INT NOT NULL,
    lecture_id INT NOT NULL,
    item_id INT NOT NULL,
    last_playback_time FLOAT DEFAULT 0,
    total_accumulated_time INT DEFAULT 0,
    progress_rate DECIMAL(5,1) NULL DEFAULT '0.0',
    video_duration FLOAT DEFAULT 0,
    `status` VARCHAR(20) DEFAULT 'in_progress',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

ALTER TABLE _learning_data
ADD CONSTRAINT UQ_learning_data
UNIQUE INDEX `idx_unique_learning` (`user_id`, `student_id`, `lecture_id`, `item_id`);


# 학습창 중복 방지
CREATE TABLE _learning_sessions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    student_id INT NOT NULL,
    lecture_id INT NOT NULL,
    item_id INT NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    last_accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE _learning_sessions
ADD CONSTRAINT UQ_learning_sessions
UNIQUE INDEX `idx_unique_learning_session` (`user_id`, `student_id`, `lecture_id`, `item_id`);

