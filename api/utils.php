<?php
// api/utils.php
declare(strict_types=1);
require __DIR__ . '/config.php';

function ensure_csv_with_header(string $path, array $header): void {
  if (!file_exists($path)) {
    $fp = fopen($path, 'ab');
    if (!$fp) throw new RuntimeException("open fail: $path");
    fputcsv($fp, $header);
    fclose($fp);
  }
}

function csv_append_row(string $path, array $header, array $row): void {
  ensure_csv_with_header($path, $header);
  $fp = fopen($path, 'ab');
  if (!$fp) {
    error_log("open fail: $path");
    throw new RuntimeException("open fail: $path");
  }
  if (!flock($fp, LOCK_EX)) { fclose($fp); error_log("lock fail: $path"); throw new RuntimeException("lock fail: $path"); }
  if (fputcsv($fp, $row) === false) { error_log("fputcsv fail: $path"); }
  fflush($fp);
  flock($fp, LOCK_UN);
  fclose($fp);
}

function json_input(): array {
  $raw = file_get_contents('php://input') ?: '';
  $data = json_decode($raw, true);
  if (!is_array($data)) $data = [];
  return $data;
}

function json_ok($payload = []) {
  header('Content-Type: application/json; charset=UTF-8');
  echo json_encode(['ok'=>true] + $payload, JSON_UNESCAPED_UNICODE);
  exit;
}

function json_err(string $msg, int $code = 400) {
  http_response_code($code);
  header('Content-Type: application/json; charset=UTF-8');
  echo json_encode(['ok'=>false, 'error'=>$msg], JSON_UNESCAPED_UNICODE);
  exit;
}
