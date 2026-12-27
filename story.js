/* story.js — 開場（LOADING→鐵門→實驗室→對話→進入裂縫）與結局（回實驗室→對話→交出東西→關門→重新開始）。
   台詞、表情、速度、停頓、位置都在 data.js；流程照「前傳・開場與結局流程草稿 v2」。 */
const Story = (() => {
  const G = GAME, $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const raf2 = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const lab = $('lab'), view = $('lab-view'), rift = $('lab-rift'), hit = $('rift-hit'), doors = $('doors');
  const ui = $('story-ui'), dlg = $('dialog'), txt = $('dialog-text'), nx = $('nx'), flash = $('flash'), hint = $('door-hint');
  const pEl = $('portrait'), faces = {}, keep = [];
  const doorEls = [...doors.querySelectorAll('.door')];
  const body = document.body;
  let handoverResolve = null;

  /* 白光：只有降到 0 才解除操作鎖定 */
  async function white(op, ms, ease = 'ease-in') {
    flash.style.pointerEvents = 'auto';
    flash.style.transition = `opacity ${ms}ms ${ease}`;
    void flash.offsetWidth;
    flash.style.opacity = op;
    await sleep(ms);
    if (op === 0) flash.style.pointerEvents = 'none';
  }
  function door(open, ms) {
    doorEls.forEach(d => d.style.transition = `transform ${ms}ms ${open ? 'ease-in-out' : 'cubic-bezier(.55,0,.9,.6)'}`);
    doors.classList.toggle('open', open);
  }
  const sfxEl = {};
  function sfxInit() {
    if (typeof Audio === 'undefined') return;
    for (const [k, f] of Object.entries(G.sfx)) { try { const a = new Audio('sounds/' + f); a.preload = 'auto'; sfxEl[k] = a; } catch (e) {} }
    const unlock = () => {                              // iPhone 規定：音效要先在「玩家點擊」時啟動過，之後才能自己播放
      document.removeEventListener('click', unlock); document.removeEventListener('touchend', unlock);
      for (const a of Object.values(sfxEl)) {
        try { a.muted = true; const p = a.play(); if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); else a.muted = false; } catch (e) { a.muted = false; }
      }
    };
    document.addEventListener('click', unlock); document.addEventListener('touchend', unlock);
  }
  function sfx(name) {
    const a = sfxEl[name]; if (!a) return;
    try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  const waitClick = () => new Promise(r => { const h = () => { lab.removeEventListener('click', h); r(); }; lab.addEventListener('click', h); });

  /* 人像 */
  const setFace = n => { for (const k in faces) faces[k].classList.toggle('on', k === n); };
  function pShow() { pEl.classList.remove('out'); pEl.classList.add('show'); ui.classList.add('pshow'); }
  function pHide() { pEl.classList.remove('show'); ui.classList.remove('pshow'); }
  async function pExit() {                               // 往右消退
    pEl.classList.add('out'); ui.classList.remove('pshow'); await sleep(900);
    pEl.style.transition = 'none'; pEl.classList.remove('show', 'out'); void pEl.offsetWidth; pEl.style.transition = '';
  }

  /* 對話：點一下補完整句，再點一下下一句。p=說話前停頓（框先收起） s=每字毫秒 f=表情 after=這句之後要做的事 */
  async function say(lines) {
    await sleep(80);                                    // 避開觸發它的那一下點擊
    for (const l of lines) {
      if (l.p) { dlg.classList.remove('show'); await sleep(Math.max(l.p, 500)); }
      if (l.f) { if (!pEl.classList.contains('show')) pShow(); setFace(l.f); }
      txt.textContent = ''; nx.style.visibility = 'hidden';
      if (!dlg.classList.contains('show')) { dlg.classList.add('show'); await sleep(300); }
      let skip = false; const h = () => skip = true; lab.addEventListener('click', h);
      for (const ch of l.t) { if (skip) break; txt.textContent += ch; await sleep(l.s || G.typeMs); }
      txt.textContent = l.t; lab.removeEventListener('click', h);
      nx.style.visibility = 'visible'; await sleep(250); await waitClick();
      if (l.after === 'handover') await handover();
    }
    dlg.classList.remove('show'); await sleep(450); txt.textContent = '';
  }
  async function cut() {                                // 進入裂縫：沒有人像，字打到一半被白光蓋過
    const E = G.intro.enter;
    await sleep(E.delay); txt.textContent = ''; nx.style.visibility = 'hidden'; dlg.classList.add('show'); await sleep(300);
    for (const ch of E.line) { txt.textContent += ch; await sleep(G.typeMs); }
    await sleep(E.hold);
    dlg.classList.remove('show'); await sleep(450); txt.textContent = '';
  }

  /* 結局：玩家把帶回的東西拖給負責人 */
  async function handover() {
    dlg.classList.remove('show'); await sleep(450);
    body.classList.add('handover'); body.classList.remove('story');          // 道具欄解鎖（只能拖曳）
    $('hand-hint').textContent = G.ending.handHint; $('hand-hint').classList.add('on'); pEl.classList.add('glow');
    await new Promise(r => { handoverResolve = r; });
    pEl.classList.remove('glow'); $('hand-hint').classList.remove('on');
    body.classList.remove('handover'); body.classList.add('story');
    await sleep(600);
  }
  function tryHandover(item, x, y) {                    // 由 game.js 在拖曳放開時呼叫
    if (!handoverResolve || item.id !== G.ending.handoverItem) return false;
    const r = pEl.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
    const done = handoverResolve; handoverResolve = null; done(); return true;
  }

  function setup() {
    const L = G.lab, R = L.rift, H = L.hit, P = G.portrait, root = document.documentElement.style;
    if (G.font) root.setProperty('--story-font', G.font);
    root.setProperty('--faint', L.riftFaint);
    root.setProperty('--dlg-font', G.dialog.font + 'px'); root.setProperty('--dlg-h', G.dialog.height + 'px');
    root.setProperty('--p-h', P.height + 'px'); root.setProperty('--p-right', P.right + 'px'); root.setProperty('--p-bottom', P.bottom + 'px');
    sfxInit();
    $('lab-bg').src = IMG + L.bg;
    rift.firstElementChild.src = IMG + R.img;
    rift.style.transform = `translateY(${R.shiftY}%) scale(${R.scale})`;
    rift.style.transformOrigin = R.origin; rift.firstElementChild.style.transformOrigin = R.origin;
    Object.assign(hit.style, { top: H.top + 'px', left: H.left + 'px', width: H.width + 'px', height: H.height + 'px' });
    doorEls.forEach((d, i) => d.style.setProperty('--img', `url('${IMG}${i ? G.doors.right : G.doors.left}')`));
    for (const [k, f] of Object.entries(P.faces)) {
      const im = document.createElement('img'); im.alt = ''; im.decoding = 'sync'; im.src = IMG + f; im.dataset.face = k;
      pEl.appendChild(im); faces[k] = im;
    }
  }
  /* 載入並「解碼」圖片：一次只載幾張、每張有逾時，某一張卡住不會讓整個遊戲停住 */
  const inflight = new Set(); let lastTick = Date.now();
  function loadOne(u) {
    return new Promise(res => {
      const i = new Image(); let done = false;
      const fin = ok => { if (done) return; done = true; clearTimeout(t); inflight.delete(u); if (ok) keep.push(i); else console.warn('載入失敗或逾時：', u); res(ok); };
      const t = setTimeout(() => fin(false), G.loading.timeoutMs);
      inflight.add(u);
      const go = () => i.decode ? i.decode().then(() => fin(true), () => fin(false)) : fin(true);
      i.onload = go; i.onerror = () => fin(false); i.src = u;
      if (i.complete && i.naturalWidth) go();
    });
  }
  async function loadList(urls, onTick) {
    const queue = [...urls]; let n = 0;
    const worker = async () => { while (queue.length) { await loadOne(queue.shift()); lastTick = Date.now(); if (onTick) onTick(++n, urls.length); } };
    await Promise.all(Array.from({ length: G.loading.concurrency }, worker));
  }

  /* ---------- 開場 ---------- */
  async function begin(files) {
    setup(); body.classList.add('story');
    const L = G.loading, sv = Game.hasSave();
    const crit = [G.lab.bg, G.lab.rift.img, G.doors.left, G.doors.right, ...Object.values(G.portrait.faces)].map(f => IMG + f);
    const first = [...new Set(sv ? [...crit, ...files] : crit)];   // 有存檔：先把整個遊戲載好；沒有：只載開場要用的
    const tick = (n, t) => { const p = Math.round(n / t * 100); $('fill').style.width = p + '%'; $('pct').textContent = 'LOADING ' + p + '%'; };
    const mon = setInterval(() => {                                // 卡住超過幾秒，顯示正在載入哪個檔案
      $('load-file').textContent = (Date.now() - lastTick > L.stuckMs && inflight.size)
        ? '正在載入：' + [...inflight].slice(0, 3).map(u => u.split('/').pop()).join('、') : '';
    }, 1000);
    await Promise.all([Promise.race([loadList(first, tick), sleep(L.maxMs)]), sleep(800)]);   // 最多等 maxMs，之後不論如何都進遊戲
    clearInterval(mon); $('load-file').textContent = ''; tick(1, 1);
    if (!sv) loadList([...new Set(files)]).then(() => Game.attachAssets());   // 調查階段的圖，趁玩家看開場時在背景慢慢載
    await raf2(); await sleep(300); $('loading').classList.add('hide'); await sleep(900); $('loading').style.display = 'none';

    if (sv) {                                           // 有存檔：讓玩家選
      const choice = await new Promise(r => {
        $('door-choice').classList.add('on');
        $('door-choice').onclick = e => { const c = e.target.dataset && e.target.dataset.c; if (c) r(c); };
      });
      $('door-choice').classList.remove('on');
      if (choice === 'continue') {                      // 直接回到上次的調查進度
        doorEls.forEach(d => d.style.transition = 'none'); doors.classList.add('open');   // 結局時門要是開著的
        await white(1, 600); lab.style.display = 'none'; doors.style.visibility = 'hidden';
        body.classList.remove('story'); Game.restore(sv); await raf2(); await sleep(150);
        await white(0, 900, 'ease'); return;
      }
      Game.clearSave();
    } else {
      hint.classList.add('on');
      await new Promise(r => { doors.onclick = () => { doors.onclick = null; r(); }; });   // 點擊畫面開門
      hint.classList.remove('on');
    }
    door(true, G.doors.openMs); await sleep(G.doors.openMs + 200);
    await sleep(600); await waitClick();                // 點擊後對話框才出現（不顯示提示）
    await say(G.intro.lines);
    setFace('normal'); pExit();                         // 講完，人像用 normal 往右消退
    rift.classList.add('on'); hit.classList.add('on');  // 對話結束，裂縫才能點
    await new Promise(r => hit.addEventListener('click', e => { e.stopPropagation(); r(); }, { once: true }));
    rift.classList.remove('on'); hit.classList.remove('on');
    const E = G.intro.enter;
    const w = white(1, E.whiteMs, 'ease-in');           // 白光升起，把打到一半的字連對話框一起蓋過
    await cut(); await w; await sleep(300);
    lab.style.display = 'none'; doors.style.visibility = 'hidden'; body.classList.remove('story');
    Game.start();                                       // 進入調查：這時才給道具欄裡的指引
    await raf2();
    await white(0, 1600, 'ease');
  }

  /* ---------- 結局：由 game.js 在白光全白時呼叫 ---------- */
  async function ending(T) {
    const E = G.ending;
    doors.style.visibility = 'visible'; lab.style.display = 'block'; body.classList.add('story');
    view.style.transition = 'none'; view.classList.add('blur');
    rift.style.transition = 'none'; rift.classList.remove('gone'); void view.offsetWidth;
    await raf2(); await sleep(T.hold);
    view.style.transition = `filter ${E.clearMs}ms ease`; view.classList.remove('blur');   // 場景由模糊變清晰
    rift.style.transition = `opacity ${E.riftFadeMs}ms ease`; rift.classList.add('gone');  // 裂縫同時慢慢消失
    white(0, T.out, 'ease');
    await sleep(E.startDelay);
    await say(E.lines);                                 // 自動開始，不用點
    pHide(); door(false, G.doors.closeMs); sfx('doorClose');   // 人像退場，兩側關上，只有這一聲
    await sleep(E.pause);
    $('end-text').textContent = E.endText;
    const b = $('restart'); b.textContent = E.restart; b.style.opacity = 1; b.style.pointerEvents = 'auto';
    b.onclick = () => { Game.clearSave(); location.reload(); };
  }

  return { begin, ending, tryHandover };
})();
