<?php
// api/health.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$probe = DATA_DIR . '/_write_probe.csv';
try {
  csv_append_row($probe, ['ts','msg'], [gmdate('c'), 'ok']);
  $ok = true;
} catch (Throwable $e) {
  $ok = false;
}
header('Content-Type: application/json; charset=UTF-8');
echo json_encode([
  'ok'=>$ok,
  'data_dir'=>DATA_DIR,
  'exists'=>is_dir(DATA_DIR),
  'probe_file'=>basename($probe),
  'php_version'=>PHP_VERSION
], JSON_UNESCAPED_UNICODE);
