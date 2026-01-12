// asset/add.js
const API_BASE = 'api';

// ===== DOM =====
const tipLine = document.getElementById("tipLine");
const canvas = document.getElementById("drawCanvas");
const ctx = canvas.getContext("2d");
const statsEl = document.getElementById("stats");
const newPageBtn = document.getElementById("newPageBtn");
const histBtn = document.getElementById("histBtn");
const csvBtn = document.getElementById("csvBtn");
const histModal = document.getElementById("histModal");
const histCloseBtn = document.getElementById("histCloseBtn");
const histClearBtn = document.getElementById("histClearBtn");
const histList = document.getElementById("histList");
const histTabs = document.getElementById("histTabs");
const rollupPills = document.getElementById("rollupPills");
const toastEl = document.getElementById("toast");

let currentSetId = `S${new Date().toISOString().replace(/[:.]/g,'-')}`;
let strokeIdx = 0;


// ---- iPad のときだけペン限定 ----
const IS_IPAD = (
  /iPad/i.test(navigator.userAgent) ||           // 旧iPad
  (navigator.platform === 'MacIntel' &&          // iPadOS 13+ は Mac と名乗る
   navigator.maxTouchPoints && navigator.maxTouchPoints > 1)
);
// iPad のみ true。他デバイスは false（指OK）
const PEN_ONLY = IS_IPAD;

// Apple Pencil / ペン判定（pointerType 優先、なければ筆圧フォールバック）
function isPenInput(e) {
  if (e.pointerType) return e.pointerType === 'pen';
  const p = (typeof e.pressure === 'number') ? e.pressure : 0;
  return p > 0.05; // 指は 0 か極小が多い（保険）
}


// ===== モード定義 =====

// ===== モード定義 =====
const MODES = {
  CIRCLE: 'circle',
  ELLIPSE: 'ellipse',
  SQUARE: 'square',
  LINE: 'line',
  RECT: 'rect',            // 長方形（今後追加用）
  TRIANGLE: 'triangle',    // 三角形（今後追加用）
  QUAD_SKEW: 'quad_skew',  // 傾いた四角形（今後追加用）
};


// 現在モード（初期は円）
let mode = MODES.CIRCLE;

// モード切替（ボタンの見た目も更新）
function setMode(next) {
  if (mode === next) return;
  mode = next;

  // ボタンの active を反映（存在するボタンだけ処理）
  const map = {
    [MODES.CIRCLE]:  document.getElementById('modeCircle'),
    [MODES.ELLIPSE]: document.getElementById('modeEllipse'),
    [MODES.SQUARE]:  document.getElementById('modeSquare'),
    [MODES.LINE]:    document.getElementById('modeLine'),
    [MODES.RECT]:    document.getElementById('modeRectangle'), // 無ければ無視される
    [MODES.TRIANGLE]:document.getElementById('modeTriangle'),
    [MODES.QUAD_SKEW]:document.getElementById('modeQuadSkew'),
  };
  Object.values(map).forEach(btn => btn?.classList.remove('active'));
  map[next]?.classList.add('active');

  clearDrawing();
  tipLine.style.display = "none";
}
// ヘッダーのモードボタン
document.getElementById('modeCircle') ?.addEventListener('click', ()=> setMode(MODES.CIRCLE));
document.getElementById('modeEllipse')?.addEventListener('click', ()=> setMode(MODES.ELLIPSE));
document.getElementById('modeSquare') ?.addEventListener('click', ()=> setMode(MODES.SQUARE));
document.getElementById('modeLine')   ?.addEventListener('click', ()=> setMode(MODES.LINE));

// 初期モードの見た目を同期
setMode(MODES.CIRCLE);



// ===== 線幅（最小固定 & 筆圧ON） =====
const MIN_WIDTH = 0.5; // 最細
const MAX_WIDTH = 6.0; // 筆圧1.0時の太さ
function lineWidthFromPressure(e) {
  const p = (typeof e.pressure === "number" && e.pressure > 0) ? e.pressure : 0;
  return MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * p;
}

// ===== 記録（100枚単位） =====
const SET_SIZE = 100;
let totalCount = 0;   // 現在セットの枚数
let scores = [];      // 現在セットの個別スコア（100枚まで）




// ===== 描画状態 =====
let drawing = false;
let points = [];
let lastPos = null;

// ===== キャンバス初期化 =====
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = rect.width * ratio;
  canvas.height = rect.height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#ffffff";
  clearDrawing();
}






// 弧長で等間隔に再サンプル
function resamplePolyline(points, k = 256) {
  if (!points || points.length === 0) return [];
  if (points.length === 1) return points.slice();

  // 累積長
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1], b = points[i];
    cum.push(cum[i-1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const L = cum[cum.length - 1] || 1;
  const step = L / (k - 1);

  const out = [];
  let seg = 1;
  for (let j = 0; j < k; j++) {
    const tlen = j * step;
    while (seg < cum.length && cum[seg] < tlen) seg++;
    const i = Math.min(seg, points.length - 1);
    const a = points[i-1] || points[0];
    const b = points[i]     || points[points.length - 1];
    const segLen = Math.max(1e-6, cum[i] - cum[i-1]);
    const t = Math.max(0, Math.min(1, (tlen - cum[i-1]) / segLen));
    out.push({ x: a.x + t*(b.x - a.x), y: a.y + t*(b.y - a.y) });
  }
  return out;
}

// ★追加：ストローク“重心”（等間隔サンプルの平均）
function strokeCentroid(points) {
  const pts = resamplePolyline(points, 256);
  let sx = 0, sy = 0;
  for (const p of pts) { sx += p.x; sy += p.y; }
  const n = Math.max(1, pts.length);
  return { cx: sx / n, cy: sy / n };
}



function clearDrawing() {
  const rect = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

// ===== 統計 =====
function getAverage(arr){ if (!arr || arr.length === 0) return null; return arr.reduce((a,b)=>a+b,0) / arr.length; }
function updateStatsDisplay() {
  const avg = getAverage(scores);
  const avgText = (avg == null) ? "- %" : `${avg.toFixed(1)} %`;
  statsEl.textContent = `総数: ${totalCount} / ${SET_SIZE}　平均: ${avgText}`;
}
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = "block";
  setTimeout(()=>{ toastEl.style.display = "none"; }, 2200);
}

// ===== 円解析 =====
// 中心＝ストローク重心
function analyzeCircle(points) {
    const { cx, cy } = strokeCentroid(points);
 // ★等間隔サンプルで評価（点密度の偏りを吸収）
 const pts = resamplePolyline(points, 256);
 const n = pts.length;
 const distances = [];
 for (const p of pts) {
    const dx = p.x - cx, dy = p.y - cy;
    distances.push(Math.hypot(dx, dy));
  }
  const radius = (distances.reduce((a,b)=>a+b,0) / Math.max(1,n)) || 0;
  if (radius === 0) return { cx, cy, radius, score: 0, distances };

  const meanDiff   = distances.reduce((a,d)=>a+Math.abs(d - radius), 0) / n;
  const errorRatio = meanDiff / radius;

  let normalized = 1 - errorRatio / 0.3; // 既存しきい値
  normalized = Math.min(1, Math.max(0, normalized));
  const score = normalized * 100;

  return { cx, cy, radius, score, distances };
}


// ===== ラベル＆アドバイス =====
function labelForRatio(r){
  if (r < 1.10) return "ほぼ丸";
  if (r < 1.25) return "やや楕円";
  if (r < 1.40) return "楕円";
  return "かなり楕円";
}
function labelForGap(gr){
  if (gr < 0.10) return "ほぼ閉じ";
  if (gr < 0.20) return "やや未閉";
  return "未閉";
}
function computeMetrics(points, res){
  const { cx, cy, radius, distances } = res;
  const n = points.length;
  let sxx=0, syy=0, sxy=0;
  for (const p of points){ const x=p.x-cx, y=p.y-cy; sxx+=x*x; syy+=y*y; sxy+=x*y; }
  sxx/=n; syy/=n; sxy/=n;
  const tr = sxx + syy;
  const det = sxx*syy - sxy*sxy;
  const tmp = Math.max(0, tr*tr/4 - det);
  const root = Math.sqrt(tmp);
  const lambda1 = tr/2 + root, lambda2 = tr/2 - root;
  const ratio = (lambda2>0) ? Math.sqrt(lambda1/lambda2) : 1;
  const p0 = points[0], pL = points[n-1];
  const gapR = radius>0 ? Math.hypot(p0.x-pL.x, p0.y-pL.y)/radius : 0;
  const meanR = radius;
  const maxDev = distances.reduce((m,d)=>Math.max(m, Math.abs(d-meanR)), 0);
  const maxDevR = radius>0 ? maxDev/radius : 0;
  return { ratio, gapR, maxDevR };
}
function oneTip({ratio, gapR, maxDevR}) {
  if (gapR >= 0.20) return "最後は描き始めに少し重ねてしっかり閉じよう";
  if (ratio >= 1.25) return "速度を一定に、上下左右で力加減を均一にしよう";
  if (maxDevR >= 0.25) return "膨らむ/へこむ所を小さめに補正しよう";
  if (gapR >= 0.10) return "終点をもう少しだけ重ねて閉じ精度を上げよう";
  if (ratio >= 1.10) return "円周全体のカーブを一定に保つ意識で描こう";
  return "その調子！リズムを保って少し大きめに描くと安定するよ";
}

// ===== 理由（数値＋軽い説明つき） =====
function buildReasons(points, res) {
  const out = [];
  const { cx, cy, radius, distances } = res;
  const n = points.length;

  // 画面軸で縦横の分散
  let sxx=0, syy=0, sxy=0;
  for (const p of points){ const x=p.x-cx, y=p.y-cy; sxx+=x*x; syy+=y*y; sxy+=x*y; }
  sxx/=n; syy/=n; sxy/=n;

  // 縦横 1 ベース表示
  const sx = Math.sqrt(Math.max(0, sxx));
  const sy = Math.sqrt(Math.max(0, syy));
  const base = Math.max(sx, sy) || 1;
  const vh = sy / base; // 縦
  const hw = sx / base; // 横
  out.push(`縦${vh.toFixed(3)}×横${hw.toFixed(3)}`);

  // 主軸比＋角度＋ラベル
  const tr = sxx + syy;
  const det = sxx*syy - sxy*sxy;
  const tmp = Math.max(0, tr*tr/4 - det);
  const root = Math.sqrt(tmp);
  const lambda1 = tr/2 + root, lambda2 = tr/2 - root;
  if (lambda2 > 0) {
    const ratio = Math.sqrt(lambda1 / lambda2);
    const vx = sxy, vy = lambda1 - sxx;
    const deg = Math.abs(Math.atan2(vy, vx)) * 180 / Math.PI;
    out.push(`主軸比${ratio.toFixed(2)}x：${labelForRatio(ratio)}（傾き${deg.toFixed(0)}°）`);
  }

  // 始終点距離
  const p0 = points[0], pL = points[n-1];
  const gap = Math.hypot(p0.x - pL.x, p0.y - pL.y);
  if (radius > 0) {
    const gr = gap / radius;
    out.push(`始終点距離${gr.toFixed(2)}R：${labelForGap(gr)}`);
  }

  // 局所偏差（大きい時だけ）
  const meanR = radius;
  const maxDev = distances.reduce((m,d)=>Math.max(m, Math.abs(d-meanR)), 0);
  if (radius > 0) {
    const mr = maxDev / radius;
    if (mr > 0.25) out.push(`局所偏差${mr.toFixed(2)}R`);
  }

  if (n < 20) out.push("点数少");
  return out.join("・");
}




// 中心十字ガイド
function drawCrosshair(cx, cy, size) {
  const s = Math.max(12, size || 40);
  ctx.save();
  ctx.strokeStyle = "rgba(0,200,255,0.85)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s, cy);
  ctx.moveTo(cx, cy - s); ctx.lineTo(cx, cy + s);
  ctx.stroke();
  ctx.restore();
}


// ===== 描画ユーティリティ =====
function drawIdealCircle(result) {
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = "rgba(0, 200, 255, 0.8)";
  ctx.lineWidth = 2;
  ctx.arc(result.cx, result.cy, result.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
function drawScoreLabel(result, reasonsText) {
  const percent = result.score.toFixed(1) + "%";
  ctx.save();

  // テキスト描画の安全初期化（他の描画設定の影響を受けないように）
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';   // 黒背景でも縁がわずかに立つ
  ctx.shadowBlur = 2;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "18px -apple-system, BlinkMacSystemFont,'Segoe UI',sans-serif";
  ctx.fillStyle = "rgba(0,255,255,0.95)";
  ctx.fillText(percent, result.cx, result.cy);
  ctx.font = "12px -apple-system, BlinkMacSystemFont,'Segoe UI',sans-serif";
  ctx.fillStyle = "rgba(235,235,235,0.92)";
  const text = (reasonsText && reasonsText.trim()) ? reasonsText : "（評価情報なし）";
  ctx.fillText(text, result.cx, result.cy + 18);
  ctx.restore();
}

// ===== 入力（筆圧反映） =====
function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  let cx, cy;
  if (e.touches && e.touches.length > 0) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
  else { cx = e.clientX; cy = e.clientY; }
  return { x: cx - rect.left, y: cy - rect.top };
}
function pointerDown(e) {
   if (PEN_ONLY && !isPenInput(e)) { e.preventDefault(); return; }
   e.preventDefault();
  drawing = true;
  points = [];
  lastPos = getPos(e);
  points.push(lastPos);
}
function pointerMove(e) {
  if (!drawing) return;
  if (PEN_ONLY && !isPenInput(e)) { e.preventDefault(); return; }
  e.preventDefault();
  const pos = getPos(e);
  points.push(pos);
  ctx.lineWidth = lineWidthFromPressure(e);
  ctx.beginPath();
  ctx.moveTo(lastPos.x, lastPos.y);
  ctx.lineTo(pos.x, pos.y);
  ctx.stroke();
  lastPos = pos;
}


// ===== 共通ユーティリティ：凸包（Graham scan, 反時計回り） =====
function convexHull(pts){
  if (pts.length <= 3) return pts.slice();
  const P = pts.slice().sort((a,b)=> a.x===b.x ? a.y-b.y : a.x-b.x);
  const cross = (o,a,b)=> (a.x-o.x)*(b.y-o.y) - (a.y-o.y)*(b.x-o.x);
  const lower = [];
  for (const p of P){
    while (lower.length>=2 && cross(lower[lower.length-2], lower[lower.length-1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i=P.length-1; i>=0; i--){
    const p = P[i];
    while (upper.length>=2 && cross(upper[upper.length-2], upper[upper.length-1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

// ===== Ramer–Douglas–Peucker（線の頂点間引き） =====
function simplifyRDP(pts, eps){
  if (pts.length < 3) return pts.slice();
  const segDist = (p,a,b)=>{
    const A = {x:a.x, y:a.y}, B={x:b.x,y:b.y}, P={x:p.x,y:p.y};
    const vx=B.x-A.x, vy=B.y-A.y;
    const t = Math.max(0, Math.min(1, ((P.x-A.x)*vx + (P.y-A.y)*vy)/(vx*vx+vy*vy||1)));
    const nx=A.x+t*vx, ny=A.y+t*vy;
    return Math.hypot(P.x-nx, P.y-ny);
  };
  let dmax=0, idx=0;
  for (let i=1;i<pts.length-1;i++){
    const d = segDist(pts[i], pts[0], pts[pts.length-1]);
    if (d>dmax){ dmax=d; idx=i; }
  }
  if (dmax>eps){
    const L = simplifyRDP(pts.slice(0, idx+1), eps);
    const R = simplifyRDP(pts.slice(idx), eps);
    return L.slice(0,-1).concat(R);
  } else {
    return [pts[0], pts[pts.length-1]];
  }
}

// 点から線分への距離
function pointSegDist(p,a,b){
  const vx=b.x-a.x, vy=b.y-a.y;
  const t = Math.max(0, Math.min(1, ((p.x-a.x)*vx + (p.y-a.y)*vy)/(vx*vx+vy*vy||1)));
  const nx=a.x+t*vx, ny=a.y+t*vy;
  return Math.hypot(p.x-nx, p.y-ny);
}

// 多角形の各頂点の内角（度）
function polygonAngles(poly){
  const n = poly.length; const angs=[];
  for (let i=0;i<n;i++){
    const p0=poly[(i-1+n)%n], p1=poly[i], p2=poly[(i+1)%n];
    const v1={x:p0.x-p1.x, y:p0.y-p1.y}, v2={x:p2.x-p1.x, y:p2.y-p1.y};
    const d = (v1.x*v2.x + v1.y*v2.y)/(Math.hypot(v1.x,v1.y)*Math.hypot(v2.x,v2.y) || 1);
    const ang = Math.acos(Math.max(-1,Math.min(1,d))) * 180/Math.PI;
    angs.push(ang);
  }
  return angs;
}




function endStroke(e) {
  if (!drawing) return;
  if (PEN_ONLY && !isPenInput(e)) { e.preventDefault?.(); return; }
  drawing = false;
  if (points.length < 5) return;

  let result = null;
  let reasonsText = "";
  let shapeForLog = 'circle';

  // 共通の“評価文字表示サイズ”用ヘルパ（最大長）
  const maxLen = () => {
    const rect = canvas.getBoundingClientRect();
    const dx = canvas.width, dy = canvas.height;
    return Math.max(
      (result?.radius || 0),
      (result?.a || 0),
      (result?.b || 0),
      (result?.hw || 0),
      (result?.hh || 0),
      (result?.length || 0),
      Math.min(dx, dy) * 0.15
    );
  };

  switch (mode) {
    case MODES.CIRCLE: {
      result = analyzeCircle(points);
      drawIdealCircle(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, result.radius * 0.6));
      reasonsText = buildReasons(points, result);
      shapeForLog = 'circle';
      break;
    }

    case MODES.ELLIPSE: {
      // 必須：analyzeEllipse / drawIdealEllipse を実装済みであること
      result = analyzeEllipse(points);                  // {cx,cy,a,b,ang,score}
      drawIdealEllipse(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, Math.max(result.a, result.b) * 0.6));
      const ratio = Math.max(result.a, result.b) / Math.max(1e-6, Math.min(result.a, result.b));
      reasonsText = `主軸比 ${ratio.toFixed(2)}x / 角度 ${(result.ang*180/Math.PI|0)}°`;
      shapeForLog = 'ellipse';
      break;
    }

    case MODES.SQUARE: {
      // 必須：analyzeRectBase / drawIdealRect を実装済みであること
      result = analyzeRectBase(points, true);           // {cx,cy,ang,hw,hh,score}
      drawIdealRect(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, Math.max(result.hw, result.hh) * 0.6));
      const sq = Math.min(result.hw, result.hh) / Math.max(result.hw, result.hh);
      reasonsText = `辺長均一度 ${sq.toFixed(2)}（1に近いほど良）`;
      shapeForLog = 'square';
      break;
    }

    case MODES.RECT: {
      result = analyzeRectBase(points, false);
      drawIdealRect(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, Math.max(result.hw, result.hh) * 0.6));
      const ar = Math.max(result.hw, result.hh) / Math.max(1e-6, Math.min(result.hw, result.hh));
      reasonsText = `縦横比 ${ar.toFixed(2)}x`;
      shapeForLog = 'rect';
      break;
    }

    case MODES.TRIANGLE: {
      // 必須：analyzeTriangle / drawIdealTriangle を実装済みであること
      result = analyzeTriangle(points);                 // {cx,cy,tri,score}
      drawIdealTriangle(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, maxLen()*0.4));
      reasonsText = `辺へのフィット優先（三角に近いほど高得点）`;
      shapeForLog = 'triangle';
      break;
    }

    case MODES.QUAD_SKEW: {
      // 必須：analyzeQuadSkew / drawIdealPolygon を実装済みであること
      result = analyzeQuadSkew(points);                 // {cx,cy,poly,meanAway,score}
      drawIdealPolygon(result.poly);
      drawCrosshair(result.cx, result.cy, Math.max(16, maxLen()*0.4));
      reasonsText = `非直角度 平均 ${(result.meanAway||0).toFixed(0)}°（大きいほど良）`;
      shapeForLog = 'quad_skew';
      break;
    }

    case MODES.LINE: {
      // 必須：analyzeLine / drawIdealLine を実装済みであること
      result = analyzeLine(points);                     // {cx,cy,length,ang,score}
      drawIdealLine(result);
      drawCrosshair(result.cx, result.cy, Math.max(16, result.length * 0.1));
      reasonsText = `直交偏差 小さいほど良 / 角度 ${(result.ang*180/Math.PI|0)}°`;
      shapeForLog = 'line';
      break;
    }
  }

  // ここを忘れると“中央コメント”が出ません
  if (result) drawScoreLabel(result, reasonsText || "");

  // 記録＆平均
  totalCount++;
  scores.push(result.score);
  updateStatsDisplay();

  // ★メトリクスは“円ベース”で安全に計算（円以外でも必ず半径がある）
  const circleForMetrics = analyzeCircle(points);

  // ★サーバへ送る radius はモード別の最大長でフォールバック
  const radiusForLog =
      result.radius
   || Math.max(result.a||0, result.b||0)              // ellipse
   || Math.max(result.hw||0, result.hh||0)            // rect/square
   || (result.length ? result.length/2 : 0)           // line を便宜的に
   || circleForMetrics.radius
   || 0;

  fetch(`${API_BASE}/add_stroke.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      set_id: currentSetId,
      stroke_idx: ++strokeIdx,
      ts: Date.now(),
      score: result.score,
      cx: result.cx, cy: result.cy, radius: radiusForLog,
      ratio: circleForMetrics ? computeMetrics(points, circleForMetrics).ratio : 1,
      gapR:  circleForMetrics ? computeMetrics(points, circleForMetrics).gapR  : 0,
      maxDevR:circleForMetrics ? computeMetrics(points, circleForMetrics).maxDevR: 0,
      reasons_text: reasonsText,
      percent_text: `${result.score.toFixed(1)}%`,
      shape: shapeForLog,
    })
  }).catch(()=>{});

  tipLine.textContent = `改善のコツ：${oneTip(computeMetrics(points, circleForMetrics))}`;
  tipLine.style.display = "inline-block";

  if (totalCount >= SET_SIZE) finalizeSet();
}





canvas.addEventListener("pointerdown", pointerDown, { passive:false });

// iPad のときだけ、指ジェスチャーを全面ブロック（ペン以外無効を強める）
if (PEN_ONLY) {
  ["touchstart","touchmove","touchend","touchcancel"].forEach(type=>{
    canvas.addEventListener(type, e=>{ e.preventDefault(); }, {passive:false});
  });
}
canvas.addEventListener("pointermove", pointerMove);
window.addEventListener("pointerup", endStroke);
canvas.addEventListener("pointerleave", endStroke);
document.addEventListener("gesturestart", e => e.preventDefault());
newPageBtn.addEventListener("click", clearDrawing);

// ===== 履歴 =====
async function fetchHistory(level) {
  const res = await fetch(`${API_BASE}/history.php?level=${level}`);
  const js = await res.json();
  return js.items ?? [];
}

// 直近ストロークを取るAPI
async function fetchRecentStrokes(limit = 100) {
  const res = await fetch(`${API_BASE}/strokes_recent.php?limit=${limit}`);
  const js = await res.json();
  return js.items ?? [];
}


async function renderHistList() {
  histList.innerHTML = "";

  // recent タブがある場合だけ直近100件を表示
  if (currentTabLv === 'recent') {
    let recent = [];
    try {
      recent = await fetchRecentStrokes(100);
    } catch (_) {}

    // ts_ms or ts で新しい順に
    recent.sort((a, b) => {
      const ta = Number(a.ts_ms ?? a.ts ?? 0);
      const tb = Number(b.ts_ms ?? b.ts ?? 0);
      return tb - ta;
    });

    if (recent.length === 0) {
      const li = document.createElement("li");
      li.textContent = "直近100件はまだありません";
      histList.appendChild(li);
      return;
    }

    recent.forEach((item, idx) => {
      const li = document.createElement("li");
      const left  = document.createElement("div");
      const right = document.createElement("div");
      const pct = (item.percent_text ?? `${(+item.score || 0).toFixed(1)}%`);
      left.textContent  = `#${idx + 1}　${pct}`;
      right.textContent = String(item.reasons_text ?? "").slice(0, 120);
      li.appendChild(left); 
      li.appendChild(right);
      histList.appendChild(li);
    });
    return;
  }

  // 従来の 100 / 1000 / 10000 / 100000
  let listRaw = [];
  try {
    listRaw = await fetchHistory(currentTabLv);
  } catch (_) {}

  const avgList = (listRaw || []).slice();
  if (avgList.length === 0) {
    const li = document.createElement("li"); 
    li.textContent = "このレベルの履歴はありません";
    histList.appendChild(li);
    return;
  }

  // 新しい順（ts が数値/文字列どちらでもOKに）
  avgList.sort((a, b) => {
    const ta = Number(a.ts ?? 0);
    const tb = Number(b.ts ?? 0);
    return tb - ta;
  });

  avgList.forEach((item, idx) => {
    const li = document.createElement("li");
    const left = document.createElement("div"); 
    left.textContent = `#${idx + 1}`;
    const right = document.createElement("div"); 
    right.textContent = `${(+item.avg).toFixed(1)} %　(${item.ts})`;
    li.appendChild(left); 
    li.appendChild(right); 
    histList.appendChild(li);
  });
}


let currentTabLv = 100;
function setActiveTab(lv) {
  currentTabLv = lv;
  [...histTabs.querySelectorAll(".tab")].forEach(t => {
    t.classList.toggle("active", t.dataset.lv === String(lv));
  });
  renderHistList();
}
histTabs.addEventListener("click", (e) => {
  const tab = e.target.closest(".tab");
  if (!tab) return;
   const raw = tab.dataset.lv;
  // recent は文字列、それ以外は数値に
  setActiveTab(raw === 'recent' ? 'recent' : Number(raw));
});
histBtn.addEventListener("click", () => {
  setActiveTab(currentTabLv);
  histModal.style.display = "flex";
});
histCloseBtn && histCloseBtn.addEventListener("click", () => histModal.style.display = "none");
histModal.addEventListener("click", (e) => {
  if (e.target === histModal) histModal.style.display = "none";
});
histClearBtn && histClearBtn.addEventListener("click", async () => {
  const label = (currentTabLv === 'recent') ? '直近100' : Number(currentTabLv).toLocaleString();
  if (!confirm(`レベル${label}の履歴をすべて削除しますか？`)) return;
  await fetch(`${API_BASE}/clear_level.php?level=${currentTabLv}`).catch(()=>{});
  renderHistList();
  renderRollupPillsFromServer();
});

// ヘッダーピル（最新平均のチラ見せ）
async function renderRollupPillsFromServer() {
  rollupPills.innerHTML = "";
  for (const lv of [1000,10000,100000]) {
    const list = await fetchHistory(lv);
    if (list.length>0) {
      // 最新（末尾）を表示
      const pill = document.createElement("div");
      pill.className = "pill";
      pill.textContent = `${lv.toLocaleString()}平均: ${(+list[list.length-1].avg).toFixed(1)}%`;
      rollupPills.appendChild(pill);
    }
  }
}


// ===== 解析ユーティリティ（PCAで向きと主軸） =====
function pcaAxes(points, cx, cy){
  const n = points.length;
  let sxx=0, syy=0, sxy=0;
  for (const p of points){ const x=p.x-cx, y=p.y-cy; sxx+=x*x; syy+=y*y; sxy+=x*y; }
  sxx/=n; syy/=n; sxy/=n;

  const tr = sxx + syy;
  const det = sxx*syy - sxy*sxy;
  const tmp = Math.max(0, tr*tr/4 - det);
  const root = Math.sqrt(tmp);
  const l1 = tr/2 + root, l2 = tr/2 - root;               // 固有値
  // 主軸（大きい固有値 l1 の固有ベクトル）
  const vx = sxy, vy = (l1 - sxx);                         // [vx,vy] ~ 固有ベクトル
  const ang = Math.atan2(vy, vx) || 0;                     // 角度（ラジアン）
  return { l1, l2, ang };
}

// ===== 楕円 =====
function analyzeEllipse(points){
  const { cx, cy } = strokeCentroid(points);
  const { l1, l2, ang } = pcaAxes(points, cx, cy);
  const a = Math.sqrt(Math.max(l1, 1e-6)); // 半径a（主軸）
  const b = Math.sqrt(Math.max(l2, 1e-6)); // 半径b（従軸）

  // 点群を主軸座標に回転→ 正規化半径 r = sqrt((x/a)^2 + (y/b)^2) が 1 に近いほど良い
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const rnorm = [];
  for (const p of resamplePolyline(points, 256)){
    const ux = (p.x - cx)*cos + (p.y - cy)*sin;      // 主軸方向
    const uy = -(p.x - cx)*sin + (p.y - cy)*cos;     // 従軸方向
    const rn = Math.sqrt((ux*ux)/(a*a) + (uy*uy)/(b*b));
    rnorm.push(rn);
  }
  const meanAbs = rnorm.reduce((s,v)=>s+Math.abs(v-1),0)/rnorm.length;
  // 誤差0→満点、0.35付近で0点くらいのスケーリング
  let normalized = 1 - meanAbs/0.35; 
  normalized = Math.min(1, Math.max(0, normalized));
  const score = normalized * 100;
  return { cx, cy, a, b, ang, score };
}

function drawIdealEllipse(res){
  const { cx, cy, a, b, ang } = res;
  ctx.save();
  ctx.beginPath();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.ellipse(0, 0, a, b, 0, 0, Math.PI*2);
  ctx.strokeStyle = "rgba(0, 200, 255, 0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// ===== 直線 =====
function analyzeLine(points){
  // PCAの小さい固有値側が線からの直交偏差の分散
  const { cx, cy } = strokeCentroid(points);
  const { l1, l2, ang } = pcaAxes(points, cx, cy);
  const cos = Math.cos(ang), sin = Math.sin(ang);

  // 主軸方向の最小/最大で長さを見積もり、直交方向の平均絶対偏差で誤差を評価
  let umin=+Infinity, umax=-Infinity, absSum=0, n=0;
  for (const p of points){
    const ux = (p.x - cx)*cos + (p.y - cy)*sin;      // 主軸
    const uy = -(p.x - cx)*sin + (p.y - cy)*cos;     // 直交
    umin = Math.min(umin, ux); umax = Math.max(umax, ux);
    absSum += Math.abs(uy);
    n++;
  }
  const length = Math.max(umax-umin, 1e-6);
  const mad = absSum / Math.max(1, n);              // 直交方向の平均|偏差|
  // 直線らしさ：mad が length に対して小さいほど良い
  let normalized = 1 - (mad / (length*0.15));       // 15%を閾値
  normalized = Math.min(1, Math.max(0, normalized));
  const score = normalized * 100;
  return { cx, cy, ang, length, score, umin, umax };
}

function drawIdealLine(res){
  const { cx, cy, ang, umin, umax } = res;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const p1 = { x: cx + umin*cos, y: cy + umin*sin };
  const p2 = { x: cx + umax*cos, y: cy + umax*sin };
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.strokeStyle = "rgba(0, 200, 255, 0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// ===== 長方形 / 正方形（回転あり） =====
function analyzeRectBase(points, enforceSquare=false){
  const { cx, cy } = strokeCentroid(points);
  const { ang } = pcaAxes(points, cx, cy);
  const cos = Math.cos(ang), sin = Math.sin(ang);

  let xmin=+Infinity, xmax=-Infinity, ymin=+Infinity, ymax=-Infinity;
  for (const p of points){
    const ux = (p.x - cx)*cos + (p.y - cy)*sin;
    const uy = -(p.x - cx)*sin + (p.y - cy)*cos;
    xmin=Math.min(xmin, ux); xmax=Math.max(xmax, ux);
    ymin=Math.min(ymin, uy); ymax=Math.max(ymax, uy);
  }
  let hw = Math.max((xmax-xmin)/2, 1e-6);
  let hh = Math.max((ymax-ymin)/2, 1e-6);
  if (enforceSquare){ const s=(hw+hh)/2; hw=hh=s; }

  const samples = resamplePolyline(points, 256);
  let err = 0;
  for (const p of samples){
    const ux = (p.x - cx)*cos + (p.y - cy)*sin;
    const uy = -(p.x - cx)*sin + (p.y - cy)*cos;
    const rx = Math.abs(ux)/hw, ry = Math.abs(uy)/hh;
    const onRect = Math.max(rx, ry);      // 境界で 1
    err += Math.abs(onRect - 1);
  }
  const meanErr = err / samples.length;

  const aspect = Math.min(hw, hh) / Math.max(hw, hh);
  let penalty = 0;
  if (enforceSquare) penalty += (1 - aspect);  // 正方形は縦横差が罰

  let normalized = 1 - (meanErr + penalty*0.7)/0.7;
  normalized = Math.min(1, Math.max(0, normalized));
  const score = normalized*100;
  return { cx, cy, ang, hw, hh, score };
}

// ===== 三角形 =====
function analyzeTriangle(points){
  const pts = resamplePolyline(points, 256);
  const hull = convexHull(pts);
  if (hull.length < 3){
    // 形になってない → 円評価を軽く流用して低めのスコアに
    const r = analyzeCircle(points);
    r.score *= 0.6;
    return { ...r, tri: null };
  }
  // 凸包から最大面積の三角形を探索（点数少なので総当りでOK）
  let bestTri=null, bestArea=-1;
  for (let i=0;i<hull.length;i++){
    for (let j=i+1;j<hull.length;j++){
      for (let k=j+1;k<hull.length;k++){
        const a=hull[i], b=hull[j], c=hull[k];
        const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/2;
        if (area>bestArea){ bestArea=area; bestTri=[a,b,c]; }
      }
    }
  }
  // 誤差：各点から最近辺への距離の平均 / 三角形の平均辺長
  const perim = (p,q)=> Math.hypot(p.x-q.x, p.y-q.y);
  const L = perim(bestTri[0],bestTri[1])+perim(bestTri[1],bestTri[2])+perim(bestTri[2],bestTri[0]);
  const meanEdge = L/3 || 1;
  const edges = [[bestTri[0],bestTri[1]],[bestTri[1],bestTri[2]],[bestTri[2],bestTri[0]]];
  let sum=0;
  for (const p of pts){
    let dmin=Infinity;
    for (const [a,b] of edges) dmin=Math.min(dmin, pointSegDist(p,a,b));
    sum += dmin;
  }
  const mad = sum/pts.length;      // 平均距離
  let normalized = 1 - (mad/(meanEdge*0.18)); // 18%くらいで0点
  normalized = Math.min(1, Math.max(0, normalized));
  const score = normalized*100;

  // 表示用中心（重心）
  const cx=(bestTri[0].x+bestTri[1].x+bestTri[2].x)/3;
  const cy=(bestTri[0].y+bestTri[1].y+bestTri[2].y)/3;

  return { cx, cy, tri: bestTri, score };
}

function drawIdealTriangle(res){
  if (!res.tri) return;
  const T = res.tri;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(T[0].x, T[0].y);
  ctx.lineTo(T[1].x, T[1].y);
  ctx.lineTo(T[2].x, T[2].y);
  ctx.closePath();
  ctx.strokeStyle = "rgba(0,200,255,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}


// ===== 傾き四角形（直角じゃない四角形） =====
function approximateQuad(points){
  // RDPで4頂点に近づける
  const pts = resamplePolyline(points, 256);
  for (const eps of [6,8,10,12,16,20]){
    const poly = simplifyRDP(pts, eps);
    // 閉じ補助
    const P = poly.slice();
    if (P.length>=2){
      const f=P[0], l=P[P.length-1];
      if (Math.hypot(f.x-l.x, f.y-l.y) > 12) P.push(f);
    }
    const uniq = [];
    for (const q of P){
      if (!uniq.length || Math.hypot(q.x-uniq[uniq.length-1].x, q.y-uniq[uniq.length-1].y)>3)
        uniq.push(q);
    }
    if (uniq.length===5){ // 閉路含む（最後=最初）
      uniq.pop();
      if (uniq.length===4) return uniq;
    }
  }
  // 凸包から雑に4点（均等スキップ）
  const hull = convexHull(pts);
  if (hull.length>=4){
    const step = Math.floor(hull.length/4);
    return [hull[0], hull[step], hull[2*step], hull[3*step]];
  }
  // フォールバック
  return hull.slice(0,4);
}

function analyzeQuadSkew(points){
  const poly = approximateQuad(points);
  if (poly.length < 4){
    const r = analyzeRectBase(points, false);
    r.score *= 0.6; // 形になってない
    return { ...r, poly:null };
  }
  // 辺適合度
  const perim = (p,q)=> Math.hypot(p.x-q.x, p.y-q.y);
  const edges = [[0,1],[1,2],[2,3],[3,0]].map(([i,j])=>[poly[i], poly[j]]);
  const L = edges.reduce((s,[a,b])=> s+perim(a,b),0);
  const meanEdge = L/4 || 1;
  const samples = resamplePolyline(points, 256);
  let sum=0;
  for (const p of samples){
    let dmin=Infinity;
    for (const [a,b] of edges) dmin=Math.min(dmin, pointSegDist(p,a,b));
    sum += dmin;
  }
  const mad = sum/samples.length; // 小さいほど良

  // 非直角度：各角度が 90° からどれだけ離れているかの平均（0〜90にクリップ）
  const angs = polygonAngles(poly);
  const away = angs.map(a=> Math.min(90, Math.abs(a-90)));
  const meanAway = away.reduce((s,v)=>s+v,0)/away.length; // 大きいほど「非直角」

  // スコア：フィット × 非直角ボーナス
  let fit = 1 - (mad/(meanEdge*0.18));         // 18%で0点
  fit = Math.min(1, Math.max(0, fit));
  let bonus = Math.min(1, meanAway/35);        // 35°平均離れで満額ボーナス
  let score = Math.max(0, Math.min(100, (fit*0.75 + bonus*0.25)*100));

  // 表示用中心
  const cx = poly.reduce((s,p)=>s+p.x,0)/poly.length;
  const cy = poly.reduce((s,p)=>s+p.y,0)/poly.length;

  return { cx, cy, poly, score, meanAway };
}

function drawIdealPolygon(poly){
  if (!poly || poly.length<3) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i=1;i<poly.length;i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
  ctx.strokeStyle = "rgba(0,200,255,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}


function drawIdealRect(res){
  const { cx, cy, ang, hw, hh } = res;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const pts = [
    {x: cx + (-hw)*cos + (-hh)*(-sin), y: cy + (-hw)*sin + (-hh)*cos},
    {x: cx + ( hw)*cos + (-hh)*(-sin), y: cy + ( hw)*sin + (-hh)*cos},
    {x: cx + ( hw)*cos + ( hh)*(-sin), y: cy + ( hw)*sin + ( hh)*cos},
    {x: cx + (-hw)*cos + ( hh)*(-sin), y: cy + (-hw)*sin + ( hh)*cos},
  ];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i=1;i<4;i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.strokeStyle = "rgba(0,200,255,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}





// ===== セット終了（100枚） =====
async function finalizeSet() {
  const avg = getAverage(scores) ?? 0;
  try {
    await fetch(`${API_BASE}/finalize_set.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ set_id: currentSetId, avg, ts_end: Date.now() })
    });
  } catch(e) {}
  toast(`1セット完了！ 平均 ${avg.toFixed(1)}% を保存`);
  // クライアント側の状態リセット
  totalCount = 0;
  scores = [];
  strokeIdx = 0;
  currentSetId = `S${new Date().toISOString().replace(/[:.]/g,'-')}`;
  updateStatsDisplay();
  // ピル更新
  renderRollupPillsFromServer();
}

// ===== CSVダウンロード（サーバのCSV/ZIP） =====
csvBtn && csvBtn.addEventListener("click", () => {
  window.location.href = `${API_BASE}/export_zip.php`;
});

// 初期表示
updateStatsDisplay();
renderRollupPillsFromServer();
