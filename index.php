<?php
// index.php
?>
<!DOCTYPE html>
<html lang="ja">

<head>
  <meta charset="UTF-8" />
  <title>円トレーニング</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="asset/add.css">
</head>

<body>
  <div id="container">
    <div id="topBar">
      <div id="title">円トレーニング</div>
      <div id="modeSwitch" class="seg">
        <button id="modeCircle" class="seg-btn active" data-mode="circle">円</button>
        <button id="modeEllipse" class="btn">楕円</button>
        <button id="modeSquare" class="seg-btn" data-mode="square">正方形</button>
        <button id="modeLine" class="btn">直線</button>
        <button id="modeRectangle" class="seg-btn" data-mode="rect">長方形</button>
        <button id="modeTriangle" class="seg-btn" data-mode="triangle">三角形</button>
        <button id="modeQuadSkew" class="seg-btn" data-mode="quad_skew">傾き四角形</button>

      </div>
      <div class="pills" id="rollupPills"></div>
      <span id="tipLine" class="pill" style="display:none;"></span>

      <button id="histBtn" class="btn">履歴</button>
      <div id="stats">総数: 0 / 100　平均: - %</div>
      <button id="newPageBtn" class="btn">新しいページ</button>
    </div>

    <div id="canvasWrap"><canvas id="drawCanvas"></canvas></div>
  </div>

  <!-- 履歴モーダル -->
  <div id="histModal" role="dialog" aria-modal="true">
    <div id="histPanel">
      <div id="histHeader">
        <h2>履歴（平均％）</h2>
        <div id="histTabs">
          <div class="tab active" data-lv="recent">直近100</div>
          <div class="tab" data-lv="100">100</div>
          <div class="tab" data-lv="1000">1,000</div>
          <div class="tab" data-lv="10000">10,000</div>
          <div class="tab" data-lv="100000">100,000</div>
        </div>
        <div style="margin-left:auto; display:flex; gap:8px;">
          <button id="histClearBtn" class="btn" title="このタブの履歴を全削除">このレベルを削除</button>
          <button id="histCloseBtn" class="btn">閉じる</button>
        </div>
      </div>
      <div id="histBody">
        <ul id="histList"></ul>
      </div>
      <div id="histFooter">
        <span style="opacity:.8; font-size:12px;">※100→1000→10000→100000 と10件で上位へ集約。サーバにCSV保存。</span>
      </div>
    </div>
  </div>

  <div id="toast"></div>

  <script src="asset/add.js" defer></script>
</body>

</html>