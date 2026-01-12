<?php
// api/add_stroke.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$in = json_input();

// --- 必須チェック ---
$set_id = (string)($in['set_id'] ?? '');
if ($set_id === '') json_err('set_id required');

// 受信値
$stroke_idx = (int)($in['stroke_idx'] ?? 0);
$ts_ms      = (int)($in['ts'] ?? 0);
if ($ts_ms <= 0) $ts_ms = (int)round(microtime(true) * 1000);
$ts_iso     = gmdate('c', (int)floor($ts_ms / 1000));

$score   = (float)($in['score'] ?? 0);
$cx      = (float)($in['cx'] ?? 0);
$cy      = (float)($in['cy'] ?? 0);
$radius  = (float)($in['radius'] ?? 0);
$ratio   = (float)($in['ratio'] ?? 1.0);
$gapR    = (float)($in['gapR'] ?? 0.0);
$maxDevR = (float)($in['maxDevR'] ?? 0.0);

// 追加情報（なければ安全な既定値）
$shape        = (string)($in['shape'] ?? 'circle');
$percent_text = isset($in['percent_text']) ? (string)$in['percent_text'] : sprintf('%.1f%%', $score);
$reasons_text = (string)($in['reasons_text'] ?? '');

// ========== 1) セット別CSV ==========
$perSetPath = DATA_DIR . "/strokes_{$set_id}.csv";
$perSetHeader = [
  'set_id',
  'stroke_idx',
  'ts_ms',
  'ts_iso',
  'score',
  'cx',
  'cy',
  'radius',
  'ratio',
  'gapR',
  'maxDevR',
  'shape',
  'percent_text',
  'reasons_text'
];
$perSetRow = [
  $set_id,
  $stroke_idx,
  $ts_ms,
  $ts_iso,
  $score,
  $cx,
  $cy,
  $radius,
  $ratio,
  $gapR,
  $maxDevR,
  $shape,
  $percent_text,
  $reasons_text
];
csv_append_row($perSetPath, $perSetHeader, $perSetRow);

// ========== 2) 直近100用の全体ログ ==========
$logPath = DATA_DIR . '/strokes_log.csv';
$logHeader = [
  'ts_ms',
  'ts_iso',
  'set_id',
  'stroke_idx',
  'shape',
  'score',
  'percent_text',
  'reasons_text',
  'cx',
  'cy',
  'radius',
  'ratio',
  'gapR',
  'maxDevR'
];
$logRow = [
  $ts_ms,
  $ts_iso,
  $set_id,
  $stroke_idx,
  $shape,
  $score,
  $percent_text,
  $reasons_text,
  $cx,
  $cy,
  $radius,
  $ratio,
  $gapR,
  $maxDevR
];
csv_append_row($logPath, $logHeader, $logRow);

json_ok(['ok' => true]);
