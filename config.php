<?php
session_start();

// 에러 표시 (운영시 주석 처리 필요)
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

// 테스트 아이디 (랜덤 생성)
$user_id = filter_input(INPUT_GET, 'user_id', FILTER_VALIDATE_INT);
if (empty($user_id) === false) {
  $_SESSION['user_id'] = $user_id;
} else if (empty($_SESSION['user_id'])) {
  $_SESSION['user_id'] = rand(10000, 99999);
}

// 개발 서버 DB (외부 노출 주의)
$host = '0.0.0.0';
$dbname = 'dbnaem';
$username = 'db_username';
$password = 'db_userpw';

// PDO Connection
try {
  $dsn = "mysql:host={$host};dbname={$dbname};charset=utf8mb4";
  $pdo = new PDO($dsn, $username, $password);
  $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

} catch (PDOException $e) {
  error_log('DB Connection Error: ' . $e->getMessage());

  http_response_code(500); // Set HTTP status code to 500 (Internal Server Error)
  echo "Database connection failed";
}