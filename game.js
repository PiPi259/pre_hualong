(() => {
  const G = GAME, $ = id => document.getElementById(id), vp = $('game-viewport');
  const SAVE_KEY = 'qz39_prequel_save', SAVE_VER = 1;           // 專屬名稱，避免和 pipi259.github.io 底下其他專案互相覆蓋
  const st = {
    scene: G.start, scale: 1, inv: Array(G.slots).fill(null),
    basket: null, board: null, overlay: null,   // 籃子裡的水果 / 圖板上的板塊 / 海報上的▲片
    sel: null, drag: -1, inspect: null, subTimer: null,
    flags: {}, safeOpen: false, taken: new Set(),  // 事件旗標 / 皮箱是否已打開 / 已撿走的道具
    lastNav: 0, playing: false,                    // 防連點 / 是否在調查階段（只有這時才存檔）
  };
  let boardRot = 0, overlayRot = 0;
  const give = id => ({ id, ...G.items[id] });
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const px = r => Object.entries(r).map(([k, v]) => `${k}:${v}px`).join(';');
  const S = () => vp.getBoundingClientRect().width / 1688 || 1;   // 實際縮放（視窗含 4px 邊框，共 1688 寬）   // 直接量畫面「實際」縮放，不靠假設（橫置手機、網址列都不會偏）
  const guard = () => { const n = performance.now(); if (n - st.lastNav < 400) return false; st.lastNav = n; return true; };  // 防止一次點擊觸發兩次換場景

  /* ---------- 存檔（瀏覽器 localStorage） ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } },
    warned: false,
    set(v) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(v)); } catch (e) { if (!this.warned) { this.warned = true; say('這個瀏覽器無法儲存進度'); } } },
    del() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} },
  };
  function snapshot() {
    const inv = st.inv.map(it => it && { id: it.id, img: it.img });
    if (st.board) { const i = inv.indexOf(null); if (i >= 0) inv[i] = { id: st.board.id, img: st.board.img }; }  // 圖板上的板塊視同在道具欄
    const lay = $('overlay-layer');
    return { v: SAVE_VER, scene: st.scene, inv, taken: [...st.taken], flags: st.flags, safeOpen: st.safeOpen,
      basket: st.basket && { id: st.basket.id, img: st.basket.img },
      overlay: st.overlay && { rot: overlayRot, left: lay.style.left, top: lay.style.top } };
  }
  const save = () => { if (st.playing) store.set(snapshot()); };

  /* ---------- 字幕 / 縮放 ---------- */
  function say(text) {
    const s = $('game-subtitle'); s.textContent = text; s.style.opacity = 1;
    clearTimeout(st.subTimer); st.subTimer = setTimeout(() => s.style.opacity = 0, 2500);
  }
  function resize() {
    const v = window.visualViewport, w = v ? v.width : innerWidth, h = v ? v.height : innerHeight;
    st.scale = Math.min(w / 1680, h / 1026);
    vp.style.transform = `scale(${st.scale})`;
    window.scrollTo(0, 0);                                       // 網址列收起/展開時，把頁面拉回原位
  }
  let rzT = 0; const resizeSoon = () => { resize(); clearTimeout(rzT); rzT = setTimeout(resize, 250); };   // 手機轉向、網址列動畫結束後再量一次
  // 擋掉瀏覽器自己的手勢：下拉重新整理、橡皮筋、雙指縮放、雙擊放大、長按選單
  ['touchmove', 'gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  // iPhone 的 Safari 不理會「禁止縮放」，連點兩下仍會放大：只在 iOS 擋掉
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    let lastEnd = 0;
    document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastEnd < 350) e.preventDefault(); lastEnd = n; }, { passive: false });
  }
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  document.addEventListener('dragstart', e => e.preventDefault());
  const fsOK = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
  if (!fsOK) { $('fullscreen-btn').style.display = 'none'; const rt = $('rt-fs'); if (rt) rt.style.display = 'none'; }   // iPhone 沒有網頁全螢幕：不顯示按鈕，直拿提示也不提它
  $('fullscreen-btn').onclick = () => {
    const d = document, de = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { try { const r = (de.requestFullscreen || de.webkitRequestFullscreen).call(de); if (r && r.catch) r.catch(() => say('無法啟用全螢幕')); } catch (e) { say('無法啟用全螢幕'); } }
    setTimeout(resize, 300);
  };

  /* ---------- 道具欄 ---------- */
  function addItem(item, force) {
    let i = st.inv.indexOf(null);
    if (i < 0) { if (!force) { say(G.msg.full); return false; } i = 0; }
    st.inv[i] = item; renderInv(); return true;
  }
  function renderInv() {
    st.inv.forEach((it, i) => $('slot-' + i).innerHTML = it ? `<img src="${IMG + it.img}" alt="">` : '');
    save();
  }
  function buildInv() {
    for (let i = 0; i < G.slots; i++) {
      const s = el('div', 'inv-slot'); s.id = 'slot-' + i;
      s.onpointerdown = e => startDrag(e, i);
      s.onclick = () => clickSlot(i);
      $('inventory').appendChild(s);
    }
  }
  function clickSlot(i) {
    if (document.body.classList.contains('handover')) return;      // 交出東西時只能拖曳
    const it = st.inv[i];
    if (!it) { st.sel = null; return; }
    if (st.sel !== i) { st.sel = i; return; }
    st.sel = null; st.inspect = it;
    if (it.board) { say(it.name); $('modal-tile-board').style.display = 'flex'; }
    else {
      $('detail-item-img').src = IMG + it.img;
      $('detail-ctrl-panel').style.display = it.flip ? 'block' : 'none';
      $('modal-item-detail').style.display = 'flex';
    }
  }
  $('modal-item-detail').onclick = () => $('modal-item-detail').style.display = 'none';
  $('detail-box').onclick = e => { e.stopPropagation(); if (st.inspect) say(st.inspect.name); };
  $('detail-ctrl-panel').onclick = e => e.stopPropagation();
  $('flip-btn').onclick = () => {
    const it = st.inspect; if (!it || !it.flip) return;
    it.img = it.img === it.flip[0] ? it.flip[1] : it.flip[0];
    $('detail-item-img').src = IMG + it.img;
    if (st.board === it) $('placed-tile-img').src = IMG + it.img;
    renderInv();
  };

  /* ---------- 場景 ---------- */
  function setWallBg(wallId, name) { $('wall-' + wallId).querySelector('.bg').src = `${IMG}bg_${name}.jpg`; }
  function pick(id, node, h = {}) {
    if (!addItem(give(id))) return;
    st.taken.add(id); node.style.display = 'none';
    if (h.swapBg) node.parentElement.querySelector('.bg').src = `${IMG}bg_${h.swapBg}.jpg`;
    const p = G.items[id].onPick;
    if (p) { if (p.flag) st.flags[p.flag] = true; if (p.say) say(p.say); }
    save();
  }
  function hotspot(h) {
    const d = el('div', 'hotspot'); d.style.cssText = px(h.r);
    if (h.item) {
      d.dataset.item = h.item;
      if (h.hidden) d.style.display = 'none';
      d.innerHTML = h.invisible ? '' : `<img data-src="${IMG + G.items[h.item].img}" alt="" ${h.opacity ? `style="opacity:${h.opacity}"` : ''}>`;
      d.onclick = () => pick(h.item, d, h);
    } else d.onclick = () => {
      if (h.go) { if (guard()) goTo(h.go); }
      else if (h.needs && st.flags[h.needs]) { if (guard()) leaveRift(); }
      else say(h.say);
    };
    return d;
  }
  function buildScenes() {
    for (const [id, sc] of Object.entries(G.scenes)) {
      const w = el('div', 'wall'); w.id = 'wall-' + id;
      const bg = el('img', 'bg'); bg.alt = ''; bg.decoding = 'sync'; bg.draggable = false; bg.dataset.src = `${IMG}bg_${sc.bg}.jpg`;   // 圖片等 attachAssets() 才開始載
      w.appendChild(bg);
      (sc.hotspots || []).forEach(h => w.appendChild(hotspot(h)));
      if (sc.down) { const b = el('div', 'nav-down-btn', '&or;'); b.onclick = () => { if (guard()) goTo(sc.back); }; w.appendChild(b); }
      $('walls').appendChild(w);
    }
    buildSafe(); buildBasket(); buildBaseboard();
  }
  const onLeave = { safe: () => { if (st.safeOpen) return; $('safe-box').style.display = 'none'; $('safe-hotspot').style.display = 'block'; $('safe-input').value = ''; } };
  const onEnter = { basket: () => renderBasket() };
  function goTo(id) {
    if (onLeave[st.scene]) onLeave[st.scene]();
    st.scene = id;
    document.querySelectorAll('.wall').forEach(w => w.classList.toggle('active', w.id === 'wall-' + id));
    const nav = G.ring.includes(id) ? 'flex' : 'none';
    $('nav-left').style.display = $('nav-right').style.display = nav;
    if (onEnter[id]) onEnter[id]();
    save();
  }
  const turn = d => goTo(G.ring[(G.ring.indexOf(st.scene) + d + G.ring.length) % G.ring.length]);
  $('nav-left').onclick = () => { if (guard()) turn(-1); };
  $('nav-right').onclick = () => { if (guard()) turn(1); };

  /* ---------- 保險箱（皮箱） ---------- */
  function buildSafe() {
    const w = $('wall-safe');
    const hs = el('div', 'hotspot'); hs.id = 'safe-hotspot'; hs.style.cssText = px({ top: 520, left: 700, width: 280, height: 120 });
    const box = el('div', '', `<input type="text" id="safe-input" maxlength="4" placeholder="${G.safePlaceholder}"><button>開啟</button>`);
    box.id = 'safe-box';
    hs.onclick = () => { hs.style.display = 'none'; box.style.display = 'flex'; $('safe-input').focus(); };
    box.querySelector('button').onclick = () => $('safe-input').value.trim() === G.password ? openSafe() : say(G.msg.wrong);
    w.append(hs, box);
  }
  function openSafe() {
    st.safeOpen = true;
    setWallBg('safe', G.scenes.safe.bgOpen);
    $('safe-box').style.display = $('safe-hotspot').style.display = 'none';
    if (!st.flags.gotPrism) document.querySelector('#wall-safe [data-item="prism"]').style.display = 'block';
    save();
  }

  /* ---------- 果籃 ---------- */
  function buildBasket() {
    const a = el('div', '', '<img id="basket-fruit" alt="">'); a.id = 'basket-area';
    a.onclick = () => { if (st.basket && addItem(st.basket)) { st.basket = null; renderBasket(); } };
    $('wall-basket').appendChild(a);
    st.basket = give('strawberry');
  }
  function renderBasket() {
    const f = $('basket-fruit');
    f.style.display = st.basket ? 'block' : 'none';
    if (st.basket) f.src = IMG + (st.basket.inBasket || st.basket.img);
  }
  function dropBasket(i) {
    const it = st.inv[i];
    if (!it.fruit) return;
    if (st.basket) return say(G.msg.oneFruit);
    st.basket = it; st.inv[i] = null; renderInv(); renderBasket();
  }

  /* ---------- 拖曳 / 旋轉：用 pointer capture 抓住手指，縮放用實際量到的比例 ---------- */
  function manip(layer, edge, get, set) {
    layer.onpointerdown = e => {
      const sc = S(), rc = layer.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
      const ang = ev => Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI;
      const rotating = Math.hypot(e.clientX - cx, e.clientY - cy) > rc.width / 2 * edge;
      const a0 = ang(e), r0 = get();
      const ox = e.clientX / sc - layer.offsetLeft, oy = e.clientY / sc - layer.offsetTop;
      try { layer.setPointerCapture(e.pointerId); } catch (x) {}
      let raf = 0, last = null;
      const apply = () => {
        raf = 0; if (!last) return;
        if (rotating) set(r0 + ang(last) - a0);
        else { layer.style.left = last.clientX / sc - ox + 'px'; layer.style.top = last.clientY / sc - oy + 'px'; }
      };
      const move = ev => { if (ev.pointerId !== e.pointerId) return; last = ev; if (!raf) raf = requestAnimationFrame(apply); };   // 每個畫面只更新一次，手指再快也不卡
      const up = ev => {
        if (ev && ev.pointerId !== e.pointerId) return;
        cancelAnimationFrame(raf); apply();
        ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => layer.removeEventListener(t, t === 'pointermove' ? move : up));
        window.removeEventListener('blur', up); save();
      };
      layer.addEventListener('pointermove', move); layer.addEventListener('pointerup', up);
      layer.addEventListener('pointercancel', up); layer.addEventListener('lostpointercapture', up); window.addEventListener('blur', up);
      e.stopPropagation(); e.preventDefault();
    };
  }
  const setBoardRot = r => { boardRot = r; $('tile-board-placed-layer').style.transform = `rotate(${r}deg)`; };
  const setOverlayRot = r => { overlayRot = r; $('overlay-layer').style.transform = `rotate(${r}deg)`; };

  /* ---------- ▲海報：放上去就貼住，不會彈回、不能取下 ---------- */
  function buildBaseboard() {
    const l = el('div', 'manipulate-layer', `<img src="${IMG}${G.items.overlay.img}" alt="">`); l.id = 'overlay-layer';
    $('wall-baseboard').appendChild(l);
    manip(l, 0.5, () => overlayRot, setOverlayRot);
  }
  function dropBaseboard(i, x, y) {
    if (st.inv[i].id !== 'overlay') return;
    st.overlay = st.inv[i]; st.inv[i] = null; setOverlayRot(0);
    const r = $('wall-baseboard').getBoundingClientRect(), l = $('overlay-layer'), sc = S();
    l.style.display = 'flex';
    l.style.left = (x - r.left) / sc - 280 + 'px';
    l.style.top = (y - r.top) / sc - 280 + 'px';
    renderInv();
  }

  /* ---------- ◆圖板 ---------- */
  manip($('tile-board-placed-layer'), 0.4, () => boardRot, setBoardRot);
  $('board-img').src = IMG + G.items.tile_board.img;
  $('tile-board-wrapper').onclick = e => e.stopPropagation();
  $('modal-tile-board').onclick = () => {
    $('modal-tile-board').style.display = 'none';
    if (st.board) { addItem(st.board, true); st.board = null; $('tile-board-placed-layer').style.display = 'none'; }
  };
  function dropBoard(i) {
    const it = st.inv[i];
    if (!it.tile) return;
    st.inv[i] = st.board; st.board = it; setBoardRot(0);
    $('placed-tile-img').src = IMG + it.img;
    $('tile-board-placed-layer').style.display = 'flex';
    renderInv();
  }

  /* ---------- 從道具欄拖出去 ---------- */
  const inRect = (node, x, y) => { const r = node.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  let dragPid = -1, dragPos = { x: 0, y: 0 }, dragRaf = 0, dragSrc = null;
  function startDrag(e, i) {
    if (!st.inv[i] || st.drag >= 0) return;
    st.drag = i; dragPid = e.pointerId; dragPos = { x: e.clientX, y: e.clientY };
    dragSrc = e.currentTarget; try { dragSrc.setPointerCapture(e.pointerId); } catch (x) {}
    $('ghost-img').src = IMG + st.inv[i].img;
    paintGhost(); $('custom-drag-ghost').style.display = 'block'; e.preventDefault();
  }
  function paintGhost() { dragRaf = 0; $('custom-drag-ghost').style.transform = `translate(${dragPos.x - 25}px,${dragPos.y - 25}px)`; }
  const endDrag = () => { st.drag = -1; dragPid = -1; $('custom-drag-ghost').style.display = 'none'; };
  document.addEventListener('pointermove', e => {
    if (st.drag < 0 || e.pointerId !== dragPid) return;
    dragPos = { x: e.clientX, y: e.clientY }; if (!dragRaf) dragRaf = requestAnimationFrame(paintGhost);
  });
  document.addEventListener('pointercancel', e => { if (e.pointerId === dragPid) endDrag(); });
  window.addEventListener('blur', endDrag);
  document.addEventListener('pointerup', e => {
    if (st.drag < 0 || e.pointerId !== dragPid) return;
    const i = st.drag, x = e.clientX, y = e.clientY; endDrag();
    const it = st.inv[i];
    if (it && Story.tryHandover(it, x, y)) { st.inv[i] = null; renderInv(); return; }   // 結局：把東西交給負責人
    if (st.scene === 'basket' && inRect($('wall-basket'), x, y)) dropBasket(i);
    else if (st.scene === 'baseboard' && inRect($('wall-baseboard'), x, y)) dropBaseboard(i, x, y);
    else if ($('modal-tile-board').style.display === 'flex' && inRect($('tile-board-wrapper'), x, y)) dropBoard(i);
  });

  /* ---------- 通關：穿過時空裂縫 ---------- */
  function leaveRift() {
    const f = $('flash'), s = $('stage'), T = G.flash;
    st.playing = false;                                   // 結局期間不再存檔（交出東西後重新整理，仍可回到交出前）
    f.style.pointerEvents = 'auto';                       // 轉場期間鎖住所有操作
    f.style.transition = `opacity ${T.in}ms ease-in`;
    s.style.transformOrigin = '840px 470px';
    s.style.transition = `transform ${T.in}ms ease-in`;
    void f.offsetWidth;
    f.style.opacity = 1; s.style.transform = 'scale(1.25)';
    setTimeout(() => { s.style.transition = 'none'; s.style.transform = ''; Story.ending(T); }, T.in);
  }

  /* ---------- 給 story.js 用：開始調查 / 還原存檔 ---------- */
  /* 場景背景、場景裡的道具圖，等開場需要的圖載完才開始載（避免一開始同時載太多，手機吃不消） */
  function attachAssets() {
    document.querySelectorAll('#walls img[data-src]').forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); });
  }
  function restore(sv) {
    attachAssets();
    st.inv = Array(G.slots).fill(null);
    sv.inv.forEach((x, i) => { if (x && i < G.slots) st.inv[i] = { ...give(x.id), img: x.img }; });
    st.taken = new Set(sv.taken || []);
    st.taken.forEach(id => { const n = document.querySelector(`[data-item="${id}"]`); if (n) n.style.display = 'none'; });
    st.flags = sv.flags || {};
    st.basket = sv.basket ? { ...give(sv.basket.id), img: sv.basket.img } : null;
    if (sv.overlay) {
      st.overlay = give('overlay'); const l = $('overlay-layer');
      l.style.display = 'flex'; l.style.left = sv.overlay.left; l.style.top = sv.overlay.top; setOverlayRot(sv.overlay.rot || 0);
    }
    if (sv.safeOpen) {
      openSafe();
      if (st.flags.gotPrism) { const h = G.scenes.safe.hotspots.find(x => x.swapBg); if (h) setWallBg('safe', h.swapBg); }
    }
    st.playing = true;
    renderInv(); renderBasket();
    goTo(G.scenes[sv.scene] ? sv.scene : G.start);
  }
  window.Game = {
    attachAssets,
    start() { attachAssets(); st.playing = true; G.startItems.forEach(id => addItem(give(id))); save(); },   // 進入調查，這時才給指引
    restore,
    hasSave() { const s = store.get(); return s && s.v === SAVE_VER && Array.isArray(s.inv) ? s : null; },
    clearSave() { store.del(); },
  };

  /* ---------- 啟動 ---------- */
  const files = [...new Set([
    ...Object.values(G.scenes).map(s => `bg_${s.bg}.jpg`),
    ...Object.values(G.scenes).filter(s => s.bgOpen).map(s => `bg_${s.bgOpen}.jpg`),
    ...Object.values(G.scenes).flatMap(s => (s.hotspots || []).filter(h => h.swapBg).map(h => `bg_${h.swapBg}.jpg`)),
    ...Object.values(G.items).flatMap(i => [i.img, i.inBasket, ...(i.flip || [])]),
  ])].filter(Boolean).map(f => IMG + f);

  buildScenes(); buildInv();
  addEventListener('resize', resizeSoon); addEventListener('orientationchange', resizeSoon); addEventListener('pageshow', resizeSoon);
  if (window.visualViewport) { visualViewport.addEventListener('resize', resizeSoon); visualViewport.addEventListener('scroll', resize); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resizeSoon(); });
  resize();
  goTo(G.start);
  if (G.font) document.body.style.fontFamily = G.font;
  Story.begin(files);
})();
