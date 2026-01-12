<?php
// api/finalize_set.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

function level_file(int $level): string {
  return DATA_DIR . "/sets_{$level}.csv";
}

function compact_once(string $src_file, int $src_level, int $dst_level): void {
  if (!file_exists($src_file)) return;
  $lines = file($src_file, FILE_IGNORE_NEW_LINES) ?: [];
  if (count($lines) <= 1) return;
  $header = str_getcsv($lines[0]);
  $body   = array_slice($lines, 1);
  if (count($body) < 10) return;

  $sum = 0.0;
  for ($i=0; $i<10; $i++) {
    $c = str_getcsv($body[$i]);
    $sum += (float)($c[2] ?? 0);
  }
  $avg = $sum / 10.0;

  $dst_file = level_file($dst_level);
  $dst_header = ['level','group_index','ts_iso','avg'];
  ensure_csv_with_header($dst_file, $dst_header);
  $existing = file($dst_file, FILE_IGNORE_NEW_LINES) ?: [];
  $groupIndex = max(0, count($existing) - 1);
  csv_append_row($dst_file, $dst_header, [(string)$dst_level, (string)$groupIndex, gmdate('c'), $avg]);

  $remain = array_slice($body, 10);
  $out = fopen($src_file, 'wb');
  fputcsv($out, $header);
  foreach ($remain as $ln) { fwrite($out, $ln . PHP_EOL); }
  fclose($out);
}

$in = json_input();
$set_id = (string)($in['set_id'] ?? '');
if ($set_id === '') json_err('set_id required');
$avg = (float)($in['avg'] ?? 0);
$ts_iso = gmdate('c', (int)floor((int)($in['ts_end'] ?? time()*1000)/1000));

$path100 = level_file(100);
$header100 = ['set_id','ts_iso','avg'];
csv_append_row($path100, $header100, [$set_id, $ts_iso, $avg]);

$strokeFile = DATA_DIR . "/strokes_{$set_id}.csv";
if (is_file($strokeFile)) @unlink($strokeFile);

compact_once(level_file(100), 100, 1000);
compact_once(level_file(1000), 1000, 10000);
compact_once(level_file(10000), 10000, 100000);

json_ok(['ok'=>true]);
