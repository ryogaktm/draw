<?php
// api/clear_level.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$level = (int)($_GET['level'] ?? 100);
if (!in_array($level, [100,1000,10000,100000], true)) $level = 100;

$path = DATA_DIR . "/sets_{$level}.csv";
@unlink($path);
$header = ($level === 100) ? ['set_id','ts_iso','avg'] : ['level','group_index','ts_iso','avg'];
ensure_csv_with_header($path, $header);
json_ok(['cleared'=>$level]);
