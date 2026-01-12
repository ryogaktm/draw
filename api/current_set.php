<?php
// api/current_set.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$files = glob(DATA_DIR . '/strokes_*.csv') ?: [];
usort($files, function($a,$b){ return filemtime($b) <=> filemtime($a); });
$out = ['ok'=>true, 'set_id'=>null, 'scores'=>[]];
if ($files) {
  $f = $files[0];
  $rows = file($f, FILE_IGNORE_NEW_LINES) ?: [];
  if (count($rows) > 1) {
    $scores = [];
    foreach (array_slice($rows, 1) as $ln) {
      $c = str_getcsv($ln);
      $scores[] = (float)($c[3] ?? 0);
    }
    $base = basename($f);
    $set_id = preg_replace('/^strokes_(.+)\.csv$/', '$1', $base);
    $out['set_id'] = $set_id;
    $out['scores'] = $scores;
  }
}
header('Content-Type: application/json; charset=UTF-8');
echo json_encode($out, JSON_UNESCAPED_UNICODE);
