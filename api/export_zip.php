<?php
// api/export_zip.php
declare(strict_types=1);
require __DIR__ . '/utils.php';

$zipname = 'circle_data_' . date('Ymd_His') . '.zip';
$tmp = tempnam(sys_get_temp_dir(), 'zip');
@unlink($tmp);
$zipPath = $tmp . '.zip';

$zip = new ZipArchive();
if ($zip->open($zipPath, ZipArchive::CREATE)!==TRUE) {
  http_response_code(500);
  echo "zip open error";
  exit;
}

foreach ([100,1000,10000,100000] as $lv) {
  $p = DATA_DIR . "/sets_{$lv}.csv";
  if (file_exists($p)) $zip->addFile($p, "sets_{$lv}.csv");
}
$strokes = glob(DATA_DIR . "/strokes_*.csv") ?: [];
for ($i=0; $i<count($strokes) && $i<50; $i++) {
  $zip->addFile($strokes[$i], basename($strokes[$i]));
}
$zip->close();

header('Content-Type: application/zip');
header('Content-Disposition: attachment; filename="'.$zipname.'"');
header('Content-Length: ' . filesize($zipPath));
readfile($zipPath);
@unlink($zipPath);
