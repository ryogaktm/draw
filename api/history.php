<?php
// api/history.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$level = (int)($_GET['level'] ?? 100);
if (!in_array($level, [100,1000,10000,100000], true)) $level = 100;

$path = DATA_DIR . "/sets_{$level}.csv";
$items = [];
if (file_exists($path)) {
  $lines = file($path, FILE_IGNORE_NEW_LINES) ?: [];
  foreach (array_slice($lines,1) as $ln) {
    $c = str_getcsv($ln);
    if ($level === 100) {
      $items[] = ['ts'=>$c[1]??'', 'avg'=>(float)($c[2]??0)];
    } else {
      $items[] = ['ts'=>$c[2]??'', 'avg'=>(float)($c[3]??0)];
    }
  }
}

header('Content-Type: application/json; charset=UTF-8');
echo json_encode(['ok'=>true, 'level'=>$level, 'items'=>$items], JSON_UNESCAPED_UNICODE);
