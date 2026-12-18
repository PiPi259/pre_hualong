/* story.js — 開場（LOADING→鐵門→實驗室→對話→進入裂縫）與結局（回實驗室→對話→關門→重新開始）。
   台詞、速度、停頓、位置都在 data.js；流程照「前傳・開場與結局流程草稿 v2」。 */
const Story = (() => {
  const G = GAME, $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const lab = $('lab'), view = $('lab-view'), rift = $('lab-rift'), hit = $('rift-hit'), doors = $('doors');
  const dlg = $('dialog'), txt = $('dialog-text'), nx = $('nx'), flash = $('flash'), hint = $('door-hint');
  const doorEls = [...doors.querySelectorAll('.door')];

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
  function sfx(name) {
    if (!G.sfx[name]) return;
    try { new Audio('sounds/' + G.sfx[name]).play().catch(() => {}); } catch (e) {}
  }
  const waitClick = () => new Promise(r => { const h = () => { lab.removeEventListener('click', h); r(); }; lab.addEventListener('click', h); });

  /* 對話：點一下補完整句，再點一下下一句。p=說話前停頓（框先收起） s=每字毫秒 */
  async function say(lines) {
    await sleep(80);                                    // 避開觸發它的那一下點擊
    for (const l of lines) {
      if (l.p) { dlg.classList.remove('show'); await sleep(Math.max(l.p, 500)); }
      txt.textContent = ''; nx.style.visibility = 'hidden';
      if (!dlg.classList.contains('show')) { dlg.classList.add('show'); await sleep(300); }
      let skip = false; const h = () => skip = true; lab.addEventListener('click', h);
      for (const ch of l.t) { if (skip) break; txt.textContent += ch; await sleep(l.s || G.typeMs); }
      txt.textContent = l.t; lab.removeEventListener('click', h);
      nx.style.visibility = 'visible'; await sleep(250); await waitClick();
    }
    dlg.classList.remove('show'); await sleep(450); txt.textContent = '';
  }
  async function cut() {                                // 進入裂縫：一個框、兩行字
    const E = G.intro.enter;
    await sleep(E.delay); txt.textContent = ''; nx.style.visibility = 'hidden'; dlg.classList.add('show'); await sleep(300);
    for (const ch of E.line1) { txt.textContent += ch; await sleep(G.typeMs); }
    await sleep(E.pause1);
    txt.textContent += '\n';
    for (const ch of E.line2) { txt.textContent += ch; await sleep(G.typeMs); }
    await sleep(E.pause2);
    dlg.classList.remove('show'); await sleep(450); txt.textContent = '';
  }

  function setup() {
    const L = G.lab, R = L.rift, H = L.hit, root = document.documentElement.style;
    if (G.font) root.setProperty('--story-font', G.font);
    root.setProperty('--faint', L.riftFaint);
    root.setProperty('--dlg-font', G.dialog.font + 'px'); root.setProperty('--dlg-h', G.dialog.height + 'px');
    view.style.backgroundImage = `url('${IMG}${L.bg}')`;
    rift.firstElementChild.style.backgroundImage = `url('${IMG}${R.img}')`;
    rift.style.transform = `translateY(${R.shiftY}%) scale(${R.scale})`;
    rift.style.transformOrigin = R.origin; rift.firstElementChild.style.transformOrigin = R.origin;
    Object.assign(hit.style, { top: H.top + 'px', left: H.left + 'px', width: H.width + 'px', height: H.height + 'px' });
    doorEls.forEach((d, i) => d.style.setProperty('--img', `url('${IMG}${i ? G.doors.right : G.doors.left}')`));
  }
  function load(urls) {
    let n = 0;
    return Promise.all(urls.map(u => new Promise(r => {
      const i = new Image();
      i.onload = i.onerror = () => { const p = Math.round(++n / urls.length * 100); $('fill').style.width = p + '%'; $('pct').textContent = 'LOADING ' + p + '%'; r(); };
      i.src = u;
    })));
  }

  /* ---------- 開場 ---------- */
  async function begin(files) {
    setup(); document.body.classList.add('story');   // 開場期間道具欄不能操作
    const all = [...files, ...[G.lab.bg, G.lab.rift.img, G.doors.left, G.doors.right].map(f => IMG + f)];
    await Promise.all([load(all), sleep(800)]);
    await sleep(300); $('loading').classList.add('hide'); await sleep(900); $('loading').style.display = 'none';
    hint.classList.add('on');
    await new Promise(r => { doors.onclick = () => { doors.onclick = null; r(); }; });   // 點擊畫面開門
    hint.classList.remove('on');
    door(true, G.doors.openMs); await sleep(G.doors.openMs + 200);
    await sleep(600); await waitClick();                // 點擊後對話框才出現（不顯示提示）
    await say(G.intro.lines);
    rift.classList.add('on'); hit.classList.add('on');  // 對話結束，裂縫才能點
    await new Promise(r => hit.addEventListener('click', e => { e.stopPropagation(); r(); }, { once: true }));
    rift.classList.remove('on'); hit.classList.remove('on');
    const w = white(1, G.intro.enter.whiteMs, 'ease-in');   // 白光升起，連對話框一起蓋過
    await cut(); await w; await sleep(300);
    lab.style.display = 'none'; doors.style.visibility = 'hidden'; document.body.classList.remove('story');      // 進入調查：鐵門只屬於開場／結局
    await white(0, 1600, 'ease');
  }

  /* ---------- 結局：由 game.js 在白光全白時呼叫 ---------- */
  async function ending(T) {
    const E = G.ending;
    doors.style.visibility = 'visible'; lab.style.display = 'block'; document.body.classList.add('story');
    view.style.transition = 'none'; view.classList.add('blur');
    rift.style.transition = 'none'; rift.classList.remove('gone'); void view.offsetWidth;
    await sleep(T.hold);
    view.style.transition = `filter ${E.clearMs}ms ease`; view.classList.remove('blur');   // 場景由模糊變清晰
    rift.style.transition = `opacity ${E.riftFadeMs}ms ease`; rift.classList.add('gone');  // 裂縫同時慢慢消失
    white(0, T.out, 'ease');
    await sleep(E.startDelay);
    await say(E.lines);                                 // 自動開始，不用點
    door(false, G.doors.closeMs); sfx('doorClose');     // 兩側關上，只有這一聲
    await sleep(E.pause);
    $('end-text').textContent = E.endText;
    const b = $('restart'); b.textContent = E.restart; b.style.opacity = 1; b.style.pointerEvents = 'auto';
    b.onclick = () => location.reload();
  }

  return { begin, ending };
})();
