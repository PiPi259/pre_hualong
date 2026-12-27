/* ============================================================
   data.js — 遊戲內容都在這裡。調位置、改文字、加道具只要改這個檔。
   座標單位是 px，畫布大小 1680×936。
   ============================================================ */
const IMG = 'images/';

const GAME = {
  start: 'north',                 // 起始場景
  ring: ['north', 'east', 'south', 'west'], // 左右箭頭切換的順序
  slots: 10,                      // 道具欄格數
  password: '1948',
  safePlaceholder: '',            // 保險箱輸入框的提示文字（目前留空）
  startItems: ['rulebook'],       // 進入調查（穿過實驗室的裂縫）後才放進道具欄的指引

  font: '',                       // 字型，例如 "'Noto Serif TC', serif"；留空用預設
  typeMs: 55,                     // 對話逐字打出的速度（毫秒/字），個別句子可用 s 覆寫

  // 實驗室（開場／結局）：背景圖不含裂縫，裂縫是另一張透明圖，兩張畫布都是 1344×756
  lab: {
    bg: 'bg_lab.jpg', riftFaint: 0.55,
    rift: { img: 'an_space-time_rift.png', scale: 0.43, shiftY: -6.28, origin: '50.04% 50.73%' },  // 縮到約 43%、上移，對上原本裂縫的位置
    hit:  { top: 236, left: 700, width: 280, height: 360 },   // 裂縫可點的範圍（場景區座標 1680×936）
  },
  // 鐵門：沒有圖時是程式畫的簡易鐵門；有圖就放 images/。每片 840×936，打開後在場景邊緣被切掉、完全看不到
  doors: { left: 'door_left.png', right: 'door_right.png', openMs: 3200, closeMs: 900 },
  // LOADING：一次載幾張、每張最多等幾毫秒、整體最多等幾毫秒（超過就直接進遊戲）、停多久顯示正在載入的檔名
  loading: { concurrency: 4, timeoutMs: 10000, maxMs: 20000, stuckMs: 5000 },
  dialog: { font: 34, height: 175 },   // 對話框：字大小、框高（px，框高要容得下兩行）
  sfx: { doorClose: 'sfx_door.mp3' },   // 音檔放 sounds/；沒有檔案就沒有聲音

  // 人像（負責人）：放 images/，1024×1536 透明 PNG。height=顯示高度(px)，right/bottom=離場景區右/下緣的距離
  portrait: {
    height: 490, right: 0, bottom: 0,
    faces: { normal: 'P_normal.png', talk: 'P_talk.png', stare: 'P_stare.png', oh: 'P_oh.png', back: 'P_back.png' },
  },

  // 台詞：t=內容 p=說話前停頓(毫秒，停頓時對話框先收起) s=每字毫秒 f=表情（沒寫就沿用上一句）
  intro: {
    lines: [
      { t: '……', p: 300, f: 'back' },
      { t: '啊，是來協助的探員對吧？', f: 'oh' },
      { t: '我是此次任務負責人，快速說一下狀況。', f: 'talk' },
      { t: '我們在先前實驗中，因為同仁的重大疏失，導致時空動盪，出現了時空裂縫。', f: 'stare' },
      { t: '因此，現在需要有人進入其中，並盡速將其修復。', f: 'normal' },
      { t: '馬上進入時空裂縫吧，我會在外面適時監控情形的。', f: 'talk' },
    ],                                      // 講完後，人像用 normal 往右消退
    // 點裂縫進入：沒有人像，白光升起（whiteMs），字打到一半被白光連框一起蓋過
    enter: { whiteMs: 1100, delay: 500, line: '欸對了，啊……', hold: 400 },
  },
  ending: {
    lines: [
      { t: '……', p: 700, f: 'back' },
      { t: '喔，回來了啊？', f: 'oh' },
      { t: '嗯？那個，交給我就好。', f: 'stare', after: 'handover' },   // 說完後，玩家要把東西拖給他
      { t: '……', p: 1000, s: 260, f: 'normal' },                       // 負責人研究中
      { t: '1948，民國37年是嗎，誤差到2年左右……', f: 'talk' },
      { t: '嘖，沒辦法，也只能用這個了……', f: 'normal' },
      { t: '啊，還沒走啊？', p: 2200, f: 'stare' },                      // 停頓拉長
      { t: '任務完成，沒事了，我會和總部匯報。', f: 'oh' },
      { t: '再見。', f: 'back' },
    ],
    handoverItem: 'prism', handHint: '把帶回來的東西交給他（用拖曳）',
    clearMs: 2800,      // 場景由模糊變清晰
    riftFadeMs: 3400,   // 裂縫消失
    startDelay: 1700,   // 白光開始退去後多久，結局對話自動開始
    pause: 2000,        // 關門後停多久才出現重新開始
    endText: '',        // 結尾文字（還沒決定）
    restart: '重新開始',
  },

  flash: { in: 2200, hold: 200, out: 2600 },  // 穿過南牆裂縫回實驗室的白光（毫秒）：轉白 / 全白停留 / 退去

  msg: {
    full: '背包已滿！',
    wrong: '錯誤！請重新確認。',
    oneFruit: '一次只能放一顆，這些水果太大顆了',
  },

  // flip: [正面, 背面]，有此欄位的道具可以翻面
  items: {
    rulebook:    { name: '好像是進來前被塞的守則', img: 'item_s_rulebook.png' },
    apple:       { name: '不是bad apple', img: 'item_c_apple.png', fruit: true },
    strawberry:  { name: '這草莓怎麼這麼大顆', img: 'item_c_strawberry.png', fruit: true },
    lemon:       { name: '那一天的憂鬱，憂鬱起來', img: 'item_c_lemon.png', fruit: true, inBasket: 'an_c_glowing.png' },
    peach:       { name: '一顆水蜜桃', img: 'item_c_peach.png', fruit: true },
    orange:      { name: '軌道邊的哦潤吉？', img: 'item_c_orange.png', fruit: true },
    overlay:     { name: '這是三角？', img: 'item_t_overlay.png' },
    tile_board:  { name: '爬梯子？圈叉？', img: 'item_d_ghostleg.png', board: true },
    tile_correct:{ name: '梯形的板塊？', img: 'item_d_correct_back.png', tile: true, flip: ['item_d_correct.png', 'item_d_correct_back.png'] },
    prism:       { name: '看起來很重要', img: 'item_s_prism.png',
                   onPick: { flag: 'gotPrism', say: '這下時空裂縫應該能過了吧？' } },  // 撿到時：記下旗標並顯示字幕
    tile_wrong:  { name: '好像可以跟什麼拚在一起', img: 'item_d_wrong.png', tile: true, flip: ['item_d_wrong.png', 'item_d_wrong_back.png'] },
  },

  // 場景：bg = bg_<名稱>.jpg；back = 往下箭頭(∨)回到哪裡；down = 是否顯示 ∨
  // 熱點 r = 位置大小；go = 切換場景；say = 顯示字幕；item = 可撿起的道具
  scenes: {
    north: { bg: 'north', hotspots: [
      { r: { top: 500, left: 700, width: 260, height: 80 }, go: 'safe' },
      { r: { top: 650, left: 790, width: 90, height: 90 }, go: 'chart' },
      { item: 'tile_board', r: { bottom: 60, right: 200, width: 130 } },
    ]},
    safe:  { bg: 'north_box', bgOpen: 'north_box_open', back: 'north', down: true, hotspots: [   // bgOpen：打開、六稜鏡還在凹槽裡
      // 皮箱打開後才出現的「看不見的可點區域」，蓋在凹槽上；撿起後背景換成空凹槽那張
      // 位置依 bg_north_box_open.jpg 量得（水晶＋把手處）
      { item: 'prism', hidden: true, invisible: true, swapBg: 'north_box_open_empty',
        r: { top: 365, left: 650, width: 375, height: 85 } },
    ]},
    chart: { bg: 'north_chart', back: 'north', down: true },

    east: { bg: 'east', hotspots: [
      { r: { bottom: 95, right: 155, width: 300, height: 260 }, go: 'drawer' },
      { item: 'orange', r: { bottom: 365, right: 260, width: 80 } },
      { r: { top: 354, left: 390, width: 176, height: 126 }, go: 'baseboard' },
    ]},
    drawer: { bg: 'east_drawer', back: 'east', down: true, hotspots: [
      { r: { top: 325, left: 370, width: 940, height: 140 }, go: 'drawer1' },
      { r: { top: 475, left: 370, width: 940, height: 140 }, go: 'drawer2' },
      { r: { top: 625, left: 370, width: 940, height: 140 }, go: 'drawer3' },
    ]},
    drawer1: { bg: 'east_drawer_1', hotspots: [
      { item: 'overlay', r: { top: 330, left: 780, width: 110 } },
      { r: { top: 440, left: 715, width: 240, height: 55 }, go: 'drawer' },   // 握把
    ]},
    drawer2: { bg: 'east_drawer_2', hotspots: [
      { item: 'tile_wrong', r: { top: 505, left: 788, width: 110 } },
      { r: { top: 612, left: 715, width: 240, height: 56 }, go: 'drawer' },   // 握把
    ]},
    drawer3: { bg: 'east_drawer_3', hotspots: [
      { item: 'lemon', r: { top: 656, left: 785, width: 100 } },
      { r: { top: 770, left: 715, width: 240, height: 56 }, go: 'drawer' },   // 握把
    ]},
    baseboard: { bg: 'east_baseboard', back: 'east', down: true },

    south: { bg: 'south', hotspots: [
      { r: { top: 220, left: 590, width: 500, height: 500 }, say: '過不去……', needs: 'gotPrism' },   // 拿到六稜鏡後才能通過（見 game.js 的 leaveRift）
      { item: 'peach', r: { bottom: 120, left: 730, width: 100 } },
    ]},

    west: { bg: 'west', hotspots: [
      { r: { top: 430, left: 480, width: 300, height: 120 }, go: 'basket' },
      { item: 'apple', r: { bottom: 130, left: 540, width: 80 } },
      { item: 'tile_correct', r: { bottom: 190, right: 110, width: 70, height: 70 }, opacity: 0.95 },
    ]},
    basket: { bg: 'west_basket', back: 'west', down: true },
  },
};
