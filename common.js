/* ===== 派生ページ共通: ロード画面 + ワイプトランジション =====
   index.html : PageLoader.preload() で素材を先読み → 遷移時に PageLoader.cover(方向) でロード画面をワイプイン
   派生ページ : <head> で PageLoader.start({assets:[...]}) → 読み込み完了でワイプアウトして表示 */
(() => {
/* ===== 設定 ===== */
const BG_SRC   = "media/bg.jpg";                                         // ページ背景 (index.html の DESK_SRC と同じ)
const FRAMES   = ["media/loading1.png","media/loading2.png","media/loading3.png"];   // ロード画面の背景透過コマ画像(数枚)
const FRAME_MS = 200;      // 1コマの表示時間(ms)
const LOAD_BG  = "#447e7a"; // ロード画面の背景色 (index.html の #loader と同じ rgb(68,126,122))
const MIN_MS   = 600;      // ロード画面を最低限見せる時間(ms)
const WIPE_MS  = 700;      // ワイプにかける時間(ms)

const CSS = `
#pgload{position:fixed;inset:0;z-index:9999;background:${LOAD_BG};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5vh;color:#f3ece0;font:14px/1 "Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic",sans-serif;letter-spacing:.3em}
#pgload .fr{position:relative;width:var(--pg-frame-size,min(40vw,34vh));aspect-ratio:1/1;display:grid;place-items:center}
#pgload .fr img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0}
#pgload .fr img.on{opacity:1}
#pgload .bar{width:min(50vw,320px);height:4px;background:rgba(243,236,224,.25);overflow:hidden}
#pgload .bar i{display:block;width:100%;height:100%;background:#f3ece0;transform:scaleX(0);transform-origin:0 50%}`;

/* 画面の端 → その端から入ってくるワイプの「隠れた状態」 */
const HIDE = {up:'inset(0 0 100% 0)', down:'inset(100% 0 0 0)', left:'inset(0 100% 0 0)', right:'inset(0 0 0 100%)'};
const OPP  = {up:'down', down:'up', left:'right', right:'left'};
const EASE = 'cubic-bezier(.65,0,.3,1)';
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
let el = null, timer = 0;

const load = src => new Promise(r=>{ const i=new Image(); i.alt=''; i.onload=()=>r(i); i.onerror=()=>r(null); i.src=src; });

/* カメラの移動先 cam=[x%,y%] から方向を決める(画面中央は50,50) */
function dirOf(cam){
  const dx = cam[0]-50, dy = cam[1]-50;
  return Math.abs(dx) > Math.abs(dy) ? (dx>0 ? 'right' : 'left') : (dy>0 ? 'down' : 'up');
}

/* ロード画面の DOM を作る(コマ画像のループ + プログレスバー) */
function build(){
  if (el) return el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  el = document.createElement('div');
  el.id = 'pgload';
  el.setAttribute('role','progressbar');
  el.setAttribute('aria-label','読み込み中');
  el.innerHTML = '<div class="fr"></div><div class="bar"><i></i></div>';
  document.documentElement.appendChild(el);
  const box = el.querySelector('.fr');
  Promise.all(FRAMES.map(load)).then(list=>{
    const fr = list.filter(Boolean);
    if (!fr.length){ box.textContent = 'LOADING'; return; }   // 画像が無ければ文字で代用
    fr.forEach(im=>box.appendChild(im));
    let n = 0; fr[0].classList.add('on');
    if (fr.length > 1) timer = setInterval(()=>{ fr[n].classList.remove('on'); n=(n+1)%fr.length; fr[n].classList.add('on'); }, FRAME_MS);
  });
  return el;
}

/* index.html 側: ロード画面を指定方向からワイプインさせる */
function cover(dir, ms=WIPE_MS){
  build();
  try{ sessionStorage.setItem('pgDir', dir); }catch(e){}
  if (reduce) return Promise.resolve();
  return el.animate([{clipPath:HIDE[dir]},{clipPath:'inset(0)'}], {duration:ms, easing:EASE, fill:'both'}).finished;
}

function remove(){ clearInterval(timer); if (el){ el.remove(); el = null; } }

/* 派生ページ側: <head> で呼ぶ。読み込みが終わったらワイプアウトしてページを表示 */
function start(opts={}){
  build();
  document.documentElement.style.setProperty('--bg-img', `url("${BG_SRC}")`);
  let dir = 'up';
  try{ dir = sessionStorage.getItem('pgDir') || 'up'; sessionStorage.removeItem('pgDir'); }catch(e){}

  /* 進捗 = (読み込めた素材 + window.load) / 全体 */
  const list = [BG_SRC, ...(opts.assets||[])];
  const total = list.length + 1;
  let done = 0;
  list.forEach(s=>load(s).then(()=>done++));
  /* window.load のあと、Webフォント(Zen Maru Gothic)の読み込み完了まで待つ */
  (document.readyState==='complete' ? Promise.resolve() : new Promise(r=>addEventListener('load',r)))
    .then(()=>document.fonts ? document.fonts.ready : null).catch(()=>{}).then(()=>done++);
  setTimeout(()=>{ done = total; }, 20000);   // 極端に遅くても20秒で先へ進む

  const bar = el.querySelector('.bar i');
  const t0 = performance.now();
  let v = 0;
  (function loop(){
    v += (done/total - v) * .12;
    if (done >= total && v > .995) v = 1;
    bar.style.transform = `scaleX(${v})`;
    if (v >= 1 && performance.now()-t0 > MIN_MS) return finish(dir);
    requestAnimationFrame(loop);
  })();
}

/* 来た方向へそのまま抜けるワイプ(境界線の動きが index 側のワイプインと連続する) */
function finish(dir){
  const end = ()=>{ remove(); };
  document.body.classList.add('ready');
  document.dispatchEvent(new Event('pageready'));
  if (reduce) return end();
  el.animate([{clipPath:'inset(0)'},{clipPath:HIDE[OPP[dir]]}], {duration:WIPE_MS, easing:EASE, fill:'both'}).finished.then(end);
}

window.PageLoader = { start, cover, remove, dirOf, preload: ()=>{ FRAMES.forEach(load); } };
})();
