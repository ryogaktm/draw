<?php
// api/config.php
declare(strict_types=1);
define('DATA_DIR', dirname(__DIR__) . '/data');
if (!is_dir(DATA_DIR)) {
  @mkdir(DATA_DIR, 0775, true);
}
