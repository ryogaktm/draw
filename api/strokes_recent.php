<?php
// api/strokes_recent.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

header('Content-Type: application/json; charset=UTF-8');

$limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
if ($limit <= 0) $limit = 100;
if ($limit > 1000) $limit = 1000;

$logPath = DATA_DIR . '/strokes_log.csv';
if (!file_exists($logPath)) {
    echo json_encode(['ok' => true, 'items' => []], JSON_UNESCAPED_UNICODE);
    exit;
}

$fp = @fopen($logPath, 'r');
if (!$fp) {
    echo json_encode(['ok' => true, 'items' => []], JSON_UNESCAPED_UNICODE);
    exit;
}

$items = [];
$header = null;
while (($row = fgetcsv($fp)) !== false) {
    if ($header === null) {
        $header = $row;
        continue;
    }
    if (!$row) continue;
    $idx = array_flip($header);

    $get = function (string $name) use ($row, $idx) {
        return (isset($idx[$name]) && isset($row[$idx[$name]])) ? $row[$idx[$name]] : null;
    };

    $ts_ms = (int)($get('ts_ms') ?? 0);
    $items[] = [
        'ts_ms'        => $ts_ms,
        'ts'           => $get('ts_iso'),
        'set_id'       => $get('set_id'),
        'stroke_idx'   => (int)($get('stroke_idx') ?? 0),
        'shape'        => (string)($get('shape') ?? 'circle'),
        'score'        => (float)($get('score') ?? 0),
        'percent_text' => (string)($get('percent_text') ?? ''),
        'reasons_text' => (string)($get('reasons_text') ?? ''),
    ];
}
fclose($fp);

// ts_ms 降順で最新から
usort($items, fn($a, $b) => ($b['ts_ms'] <=> $a['ts_ms']));
$items = array_slice($items, 0, $limit);

echo json_encode(['ok' => true, 'items' => $items], JSON_UNESCAPED_UNICODE);
