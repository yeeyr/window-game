/* 「창틀」 창이 곧 방인 게임 */
(function () {
  'use strict';
  var ST = window.CT_STAGES, TH = window.CT_THEMES;
  var $ = function (s) { return document.querySelector(s); };
  var params = new URLSearchParams(location.search);
  var inFrame = (function () { try { return window.top !== window; } catch (e) { return true; } })();
  var coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  var phoneLike = coarse || Math.min(screen.width, screen.height) < 600;
  var isPopup = window.name === 'changteul';

  /* ---------- 저장 ---------- */
  var SAVE_KEY = 'changteul.v1';
  var save = { cleared: {}, best: {}, sound: true, map: true };
  try { var sv = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (sv) for (var k in sv) save[k] = sv[k]; } catch (e) {}
  function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
  function maxOpen() { var m = 0; for (var i = 0; i < ST.length; i++) if (save.cleared[i]) m = i + 1; return Math.min(m, ST.length - 1); }

  /* ---------- 캔버스 ---------- */
  var cv = $('#cv'), g = cv.getContext('2d');
  var dpr = 1, CW = 0, CH = 0;
  function sizeCanvas() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    CW = window.innerWidth; CH = window.innerHeight;
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
    cv.style.width = CW + 'px'; cv.style.height = CH + 'px';
  }
  sizeCanvas();

  /* ---------- 소리 ---------- */
  var AC = null, lastSfx = {};
  function audio() {
    if (!save.sound) return null;
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(f, t0, dur, type, vol, f2) {
    var a = AC; if (!a) return;
    var o = a.createOscillator(), v = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, a.currentTime + t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + dur);
    v.gain.setValueAtTime(0.0001, a.currentTime + t0);
    v.gain.exponentialRampToValueAtTime(vol || 0.15, a.currentTime + t0 + 0.012);
    v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(v); v.connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.02);
  }
  function sfx(name) {
    if (!save.sound || !AC || AC.state !== 'running') return;
    var now = performance.now();
    if (lastSfx[name] && now - lastSfx[name] < 120) return;
    lastSfx[name] = now;
    switch (name) {
      case 'wake': tone(392, 0, 0.18, 'triangle', 0.12); tone(587, 0.12, 0.25, 'triangle', 0.12); break;
      case 'bump': tone(160, 0, 0.09, 'sine', 0.16, 90); break;
      case 'land': tone(120, 0, 0.07, 'sine', 0.1, 70); break;
      case 'key': [880, 1175, 1568].forEach(function (f, i) { tone(f, i * 0.07, 0.22, 'triangle', 0.09); }); break;
      case 'ouch': tone(520, 0, 0.25, 'square', 0.06, 180); break;
      case 'locked': tone(196, 0, 0.12, 'square', 0.05); tone(185, 0.13, 0.14, 'square', 0.05); break;
      case 'door': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.09, 0.5, 'triangle', 0.08); }); break;
      case 'home': [392, 523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.13, 0.6, 'triangle', 0.08); }); break;
    }
  }
  function unlockAudio() { audio(); }
  addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);

  /* ---------- 상태 ---------- */
  var mode = null;          // 'real' | 'virtual'
  var running = false, paused = false;
  var world = null, L = null, stageIdx = 0;
  var V = null, prevV = null;
  var vwin = null;          // 가상 창 내용 영역 (페이지 좌표)
  var BAR = 26;             // 가상 창 제목 줄 높이
  var C = null;             // 콩
  var parts = [];
  var T = 0, lastT = 0, stageTime = 0, cleared = false;
  var moveSeen = false, firstPos = null, noMoveWarned = false;
  var doorMsgT = -9, bigShown = false;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- 창 위치 읽기 ---------- */
  function realWorld() {
    var s = screen;
    var ox = typeof s.availLeft === 'number' ? s.availLeft : 0;
    var oy = typeof s.availTop === 'number' ? s.availTop : 0;
    var W = s.availWidth || s.width || 1280, H = s.availHeight || s.height || 800;
    return mkWorld(ox, oy, W, H);
  }
  function virtWorld() { return mkWorld(0, 0, CW, CH); }
  function mkWorld(ox, oy, W, H) {
    return { ox: ox, oy: oy, W: W, H: H, S: clamp(Math.min(W, H) / 1000, 0.62, 1.25), maxW: Math.round(W * 0.6), maxH: Math.round(H * 0.6) };
  }
  function realView() {
    var ow = window.outerWidth || window.innerWidth, oh = window.outerHeight || window.innerHeight;
    var bx = Math.max(0, (ow - window.innerWidth) / 2);
    var top = Math.max(0, oh - window.innerHeight - bx);
    return { x: window.screenX + bx, y: window.screenY + top, w: window.innerWidth, h: window.innerHeight };
  }
  function curView() { return mode === 'real' ? realView() : { x: vwin.x, y: vwin.y, w: vwin.w, h: vwin.h }; }

  /* ---------- 스테이지 만들기 ---------- */
  function build(st, w) {
    var X = function (f) { return w.ox + f * w.W; }, Y = function (f) { return w.oy + f * w.H; };
    var S = w.S, PT = 14 * S, SP = 22 * S;
    var lv = { st: st, th: TH[st.theme], plats: [], blocks: [], spikes: [], keys: [], door: null, PT: PT, SP: SP };
    st.objs.forEach(function (o) {
      if (o.t === 'plat') lv.plats.push({ x1: X(o.x1), x2: X(o.x2), y: Y(o.y) });
      else if (o.t === 'block') lv.blocks.push({ x: X(o.x), y: Y(o.y), w: o.w * w.W, h: o.h * w.H });
      else if (o.t === 'spike') {
        var base = Y(o.y) + (o.dir === 'down' ? PT : 0);
        var hit = o.dir === 'down'
          ? { x: X(o.x1) + 2 * S, y: base, w: X(o.x2) - X(o.x1) - 4 * S, h: SP * 0.8 }
          : { x: X(o.x1) + 2 * S, y: base - SP * 0.8, w: X(o.x2) - X(o.x1) - 4 * S, h: SP * 0.8 };
        lv.spikes.push({ x1: X(o.x1), x2: X(o.x2), base: base, dir: o.dir, hit: hit });
      }
      else if (o.t === 'key') lv.keys.push({ x: X(o.x), y: Y(o.y) - 20 * S, got: false, ph: Math.random() * 6 });
      else if (o.t === 'door') lv.door = { x: X(o.x), y: Y(o.y), w: 46 * S, h: 66 * S, keys: o.keys || 0, shy: !!o.shy, home: !!o.home };
    });
    lv.spawn = { x: X(st.spawn.x), y: Y(st.spawn.y), dir: st.spawn.dir };
    lv.shyW = Math.max(w.W * 0.3, 300 * S); lv.shyH = Math.max(w.H * 0.32, 230 * S);
    lv.bg = makeBg(lv.th, w);
    lv.clouds = [];
    for (var i = 0; i < 6; i++) lv.clouds.push({ s: Math.random(), y: 0.06 + Math.random() * 0.3, k: 0.6 + Math.random() * 0.8, v: 6 + Math.random() * 10 });
    return lv;
  }

  function seeded(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function makeBg(th, w) {
    var sc = Math.min(1, 2400 / Math.max(w.W, w.H));
    var cw = Math.max(1, Math.round(w.W * sc)), ch = Math.max(1, Math.round(w.H * sc));
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var b = c.getContext('2d');
    var gr = b.createLinearGradient(0, 0, 0, ch);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]);
    b.fillStyle = gr; b.fillRect(0, 0, cw, ch);
    var m = Math.min(cw, ch);
    for (var i = 0; i < th.stars; i++) {
      var sx = seeded(i) * cw, sy = seeded(i + 999) * ch * 0.7, r = 0.5 + seeded(i + 77) * 1.3;
      b.globalAlpha = 0.35 + seeded(i + 5) * 0.65; b.fillStyle = '#fff';
      b.beginPath(); b.arc(sx, sy, r * Math.max(1, sc * 1.4), 0, 7); b.fill();
    }
    b.globalAlpha = 1;
    if (th.sun) {
      var x = th.sun.x * cw, y = th.sun.y * ch, r = th.sun.r * m * 1.6;
      var sg = b.createRadialGradient(x, y, r * 0.3, x, y, r * 3);
      sg.addColorStop(0, 'rgba(255,250,220,.55)'); sg.addColorStop(1, 'rgba(255,250,220,0)');
      b.fillStyle = sg; b.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      b.fillStyle = th.sun.c; b.beginPath(); b.arc(x, y, r, 0, 7); b.fill();
    }
    if (th.moon) {
      var mx = th.moon.x * cw, my = th.moon.y * ch, mr = th.moon.r * m * 1.6;
      var mg = b.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4);
      mg.addColorStop(0, 'rgba(220,230,255,.35)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
      b.fillStyle = mg; b.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
      b.fillStyle = '#f4f1e1'; b.beginPath(); b.arc(mx, my, mr, 0, 7); b.fill();
      b.fillStyle = 'rgba(200,195,170,.5)';
      [[-.3, -.2, .18], [.25, .15, .22], [-.05, .35, .12]].forEach(function (q) { b.beginPath(); b.arc(mx + q[0] * mr, my + q[1] * mr, q[2] * mr, 0, 7); b.fill(); });
    }
    th.hills.forEach(function (col, li) {
      var base = ch * (0.62 + li * 0.1), amp = ch * (0.07 - li * 0.012), fq = 1.6 + li * 1.3, ph = li * 2.1 + 0.7;
      b.fillStyle = col; b.beginPath(); b.moveTo(0, ch);
      for (var xx = 0; xx <= cw + 8; xx += 8) {
        var u = xx / cw;
        var yy = base - amp * (Math.sin(u * Math.PI * fq + ph) * 0.7 + Math.sin(u * Math.PI * fq * 2.7 + ph * 1.7) * 0.3);
        b.lineTo(xx, yy);
      }
      b.lineTo(cw, ch); b.closePath(); b.fill();
      if (li === 0) { // 먼 나무 몇 그루
        for (var t = 0; t < 14; t++) {
          var tx = seeded(t + 40) * cw, u2 = tx / cw;
          var ty = base - amp * (Math.sin(u2 * Math.PI * fq + ph) * 0.7 + Math.sin(u2 * Math.PI * fq * 2.7 + ph * 1.7) * 0.3);
          var tr = m * (0.008 + seeded(t + 90) * 0.008);
          b.fillStyle = th.hills[1]; b.beginPath(); b.arc(tx, ty - tr * 1.4, tr * 1.3, 0, 7); b.fill();
          b.fillRect(tx - tr * 0.15, ty - tr * 0.6, tr * 0.3, tr * 0.8);
        }
      }
    });
    return c;
  }

  /* ---------- 콩 ---------- */
  function newBean() {
    var S = world.S;
    return {
      x: L.spawn.x, y: L.spawn.y, w: 30 * S, h: 28 * S, dir: L.spawn.dir, vy: 0,
      state: 'sleep', t: 0, grounded: true, support: 'world', bumpT: 0, landT: 0,
      safe: { x: L.spawn.x, y: L.spawn.y, dir: L.spawn.dir }, blinkT: 2, again: false, squish: false, walkPh: 0, lift: 0
    };
  }

  function startStage(i) {
    stageIdx = clamp(i, 0, ST.length - 1);
    world = mode === 'real' ? realWorld() : virtWorld();
    if (mode === 'virtual') placeVwin();
    L = build(ST[stageIdx], world);
    C = newBean();
    parts = []; stageTime = 0; cleared = false; paused = false;
    prevV = null; firstPos = null; moveSeen = mode === 'virtual'; noMoveWarned = false;
    hideClear();
    updateHud();
    toast('<b>' + (stageIdx + 1) + '. ' + ST[stageIdx].name + '</b><br>' + ST[stageIdx].line, 7);
  }

  function placeVwin() {
    var w = clamp(Math.round(CW * 0.34), 120, world.maxW), h = clamp(Math.round(CH * 0.3), 100, world.maxH);
    if (!vwin) vwin = { x: Math.round(CW * 0.5 - w / 2), y: Math.round(CH * 0.62 - h / 2), w: w, h: h };
    vwin.w = clamp(vwin.w, 90, world.maxW); vwin.h = clamp(vwin.h, 70, world.maxH);
    keepVwin();
  }
  function keepVwin() {
    vwin.x = clamp(vwin.x, 0, Math.max(0, CW - vwin.w));
    vwin.y = clamp(vwin.y, BAR, Math.max(BAR, CH - vwin.h));
  }

  /* ---------- 물리 ---------- */
  var SPEED = 72, GRAV = 2200, VMAX = 1100;

  function bump(nd) { if (C.dir !== nd) { C.dir = nd; C.bumpT = 0.18; sfx('bump'); dust(C.x - nd * C.w / 2, C.y - C.h * 0.4, 3); } }
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function box(c, shrink) { var s = shrink || 0; return { x: c.x - c.w / 2 + s, y: c.y - c.h + s, w: c.w - 2 * s, h: c.h - 2 * s }; }

  function resolveBlock(c, b, prevY) {
    var r = c.w / 2, Lx = c.x - r, Rx = c.x + r, Tp = c.y - c.h, Bt = c.y;
    if (Rx <= b.x || Lx >= b.x + b.w || Bt <= b.y || Tp >= b.y + b.h) return;
    if (prevY <= b.y + 2 && c.vy >= 0) { c.y = b.y; c.vy = 0; c.grounded = true; c.support = 'world'; return; }
    if (prevY - c.h >= b.y + b.h - 2) { c.y = b.y + b.h + c.h; if (c.vy < 0) c.vy = 0; return; }
    var pushL = Rx - b.x, pushR = b.x + b.w - Lx;
    if (pushL < pushR) { c.x -= pushL; bump(-1); } else { c.x += pushR; bump(1); }
  }

  function step(h, Vi) {
    var c = C, S = world.S, r = c.w / 2;
    var prevY = c.y, wasG = c.grounded, prevVy = c.vy;
    if (c.state === 'walk') c.x += c.dir * SPEED * S * h * (c.grounded ? 1 : 0.7);
    c.vy = Math.min(c.vy + GRAV * S * h, VMAX * S);
    c.y += c.vy * h;
    c.grounded = false; c.support = null;
    for (var i = 0; i < L.blocks.length; i++) resolveBlock(c, L.blocks[i], prevY);
    for (i = 0; i < L.plats.length; i++) {
      var p = L.plats[i];
      if (c.vy >= 0 && prevY <= p.y + 1 && c.y >= p.y && c.x + r * 0.35 > p.x1 && c.x - r * 0.35 < p.x2) {
        c.y = p.y; c.vy = 0; c.grounded = true; c.support = 'world';
      }
    }
    // 창 벽: 콩은 창 밖으로 못 나감
    if (c.x - r < Vi.x) { c.x = Vi.x + r; bump(1); }
    if (c.x + r > Vi.x + Vi.w) { c.x = Vi.x + Vi.w - r; bump(-1); }
    if (c.y >= Vi.y + Vi.h) {
      var lifted = c.y - (Vi.y + Vi.h);
      c.y = Vi.y + Vi.h; if (c.vy > 0) c.vy = 0; c.grounded = true; c.support = 'window';
      if (lifted > 0.5) c.lift = 0.25;
    }
    if (c.y - c.h < Vi.y) { c.y = Vi.y + c.h; if (c.vy < 0) c.vy = 0; }
    // 창에 밀려 돌담에 끼었나
    var bx = box(c, 3 * S);
    for (i = 0; i < L.blocks.length; i++) if (overlap(bx, L.blocks[i])) { ouch('끼었어요! 콩이 마지막으로 서 있던 곳으로 돌아가요.'); return; }
    if (c.grounded && !wasG && prevVy > 500 * S) { c.landT = 0.14; sfx('land'); dust(c.x, c.y, 4); }
    checkThings(Vi);
  }

  function checkThings(Vi) {
    var c = C, S = world.S, i;
    var hb = box(c, 4 * S);
    for (i = 0; i < L.spikes.length; i++) if (overlap(hb, L.spikes[i].hit)) { ouch(); return; }
    for (i = 0; i < L.keys.length; i++) {
      var k = L.keys[i];
      if (!k.got && Math.abs(k.x - c.x) < 24 * S && Math.abs(k.y - (c.y - c.h / 2)) < 26 * S) {
        k.got = true; sfx('key'); sparkle(k.x, k.y, '#ffd34d', 16); updateHud();
        var left = L.keys.filter(function (q) { return !q.got; }).length;
        toast(left ? '열쇠를 주웠어요. ' + left + '개 남았어요.' : '열쇠를 다 모았어요. 문으로 가요.', 3);
      }
    }
    var d = L.door;
    if (d && Math.abs(c.x - d.x) < d.w * 0.45 && c.y > d.y - d.h + 6 * S && c.y - c.h < d.y + 4 * S) {
      var need = d.keys - L.keys.filter(function (q) { return q.got; }).length;
      var shyOk = !d.shy || (Vi.w <= L.shyW && Vi.h <= L.shyH);
      if (need <= 0 && shyOk) { win(); return; }
      if (T - doorMsgT > 3) {
        doorMsgT = T; sfx('locked');
        if (need > 0) toast('잠겨 있어요. 열쇠가 ' + need + '개 더 필요해요.', 3);
        else toast('문이 수줍어해요. 창을 가로 ' + Math.floor(L.shyW) + ', 세로 ' + Math.floor(L.shyH) + ' 이하로 줄여 주세요.', 4);
      }
    }
    // 안전한 자리 기억 (세상 발판 위, 가시에서 떨어진 곳)
    if (c.grounded && c.support === 'world') {
      var near = { x: c.x - 70 * S, y: c.y - c.h - 10 * S, w: 140 * S, h: c.h + 20 * S }, ok = true;
      for (i = 0; i < L.spikes.length; i++) if (overlap(near, L.spikes[i].hit)) { ok = false; break; }
      if (ok) { c.safe.x = c.x; c.safe.y = c.y; c.safe.dir = c.dir; }
    }
  }

  function ouch(msg) {
    if (C.state === 'ouch') return;
    C.state = 'ouch'; C.t = 0; sfx('ouch');
    sparkle(C.x, C.y - C.h / 2, '#ff6b6b', 12);
    toast(msg || '아야! 콩이 마지막으로 서 있던 곳으로 돌아가요.', 3);
  }

  function win() {
    C.state = 'win'; C.t = 0; cleared = true;
    sfx(L.door.home ? 'home' : 'door');
    sparkle(L.door.x, L.door.y - L.door.h / 2, '#fff1a8', 30);
    var t = Math.round(stageTime * 10) / 10;
    save.cleared[stageIdx] = true;
    if (!save.best[stageIdx] || t < save.best[stageIdx]) save.best[stageIdx] = t;
    store();
  }

  function insideView(c, Vi) {
    var r = c.w / 2;
    return c.x - r >= Vi.x - 1 && c.x + r <= Vi.x + Vi.w + 1 && c.y - c.h >= Vi.y - 1 && c.y <= Vi.y + Vi.h + 1;
  }

  function update(dt, A, B) {
    var c = C;
    c.t += dt; c.bumpT = Math.max(0, c.bumpT - dt); c.landT = Math.max(0, c.landT - dt); c.lift = Math.max(0, c.lift - dt);
    c.blinkT -= dt; if (c.blinkT < -0.12) c.blinkT = 2 + Math.random() * 3;
    if (!cleared) stageTime += dt;
    c.squish = false;
    if (c.state === 'sleep') {
      if (insideView(c, B) && B.w >= c.w + 4 && B.h >= c.h + 4) {
        c.state = 'wake'; c.t = 0; c.vy = 0; sfx('wake');
        if (!c.again && stageIdx === 0) toast('콩이 깼어요! 이제 문까지 데려다주세요.', 4);
        c.again = true;
      }
    } else if (c.state === 'ouch') {
      if (c.t > 0.9) {
        c.x = c.safe.x; c.y = c.safe.y; c.dir = c.safe.dir; c.vy = 0; c.state = 'sleep'; c.t = 0;
        // 깨자마자 같은 가시로 걸어가지 않게, 앞에 가시가 가까우면 반대로 돌려 둠
        var S2 = world.S, ahead = { x: c.dir > 0 ? c.x : c.x - 240 * S2, y: c.y - c.h - 20 * S2, w: 240 * S2, h: c.h + 30 * S2 };
        for (var q = 0; q < L.spikes.length; q++) if (overlap(ahead, L.spikes[q].hit)) { c.dir = -c.dir; break; }
      }
    } else if (c.state === 'win') {
      c.x += (L.door.x - c.x) * Math.min(1, dt * 6);
      if (c.t > 1.2 && !$('#clear').classList.contains('on')) showClear();
    } else {
      if (B.w < c.w + 2 || B.h < c.h + 2) {
        c.squish = true;
        c.x = clamp(c.x, B.x + Math.min(c.w, B.w) / 2, B.x + B.w - Math.min(c.w, B.w) / 2);
        c.y = clamp(c.y, B.y + Math.min(c.h, B.h), B.y + B.h);
      } else {
        var d = Math.max(Math.abs(B.x - A.x), Math.abs(B.y - A.y), Math.abs(B.w - A.w), Math.abs(B.h - A.h), Math.abs(c.vy) * dt, SPEED * world.S * dt);
        var n = Math.min(80, Math.max(1, Math.ceil(d / (5 * world.S))));
        for (var i = 0; i < n; i++) {
          var k = (i + 1) / n;
          step(dt / n, { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, w: A.w + (B.w - A.w) * k, h: A.h + (B.h - A.h) * k });
          if (c.state !== 'wake' && c.state !== 'walk') break;
        }
        if (c.state === 'walk') c.walkPh += dt * 10;
        if (c.state === 'wake' && c.t > 1.3) c.state = 'walk';
      }
    }
    for (var j = parts.length - 1; j >= 0; j--) {
      var p = parts[j]; p.life -= dt; if (p.life <= 0) { parts.splice(j, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
    }
  }

  function sparkle(x, y, col, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, s = (60 + Math.random() * 160) * world.S;
      parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60 * world.S, g: 300 * world.S, life: 0.5 + Math.random() * 0.5, max: 1, col: col, r: (2 + Math.random() * 2.5) * world.S });
    }
  }
  function dust(x, y, n) {
    for (var i = 0; i < n; i++) parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 80 * world.S, vy: -Math.random() * 50 * world.S, g: 60, life: 0.35, max: 0.35, col: 'rgba(255,255,255,.7)', r: 2.5 * world.S });
  }

  /* ---------- 그리기 ---------- */
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function drawWorld(Vv) {
    var w = world, S = w.S, th = L.th;
    g.drawImage(L.bg, w.ox, w.oy, w.W, w.H);
    // 구름
    g.fillStyle = th.cloud;
    L.clouds.forEach(function (cl) {
      var span = w.W + 400 * S, x = w.ox - 200 * S + ((cl.s * span + T * cl.v * S) % span), y = w.oy + cl.y * w.H, k = cl.k * S;
      g.beginPath(); g.ellipse(x, y, 60 * k, 18 * k, 0, 0, 7); g.ellipse(x - 34 * k, y + 4 * k, 34 * k, 13 * k, 0, 0, 7); g.ellipse(x + 30 * k, y - 6 * k, 36 * k, 16 * k, 0, 0, 7); g.fill();
    });
    // 돌담
    L.blocks.forEach(function (b) {
      g.fillStyle = th.stone; g.fillRect(b.x, b.y, b.w, b.h);
      g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
      g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1.5 * S;
      var bh = 16 * S, bw = 30 * S;
      for (var yy = b.y, row = 0; yy < b.y + b.h; yy += bh, row++) {
        g.beginPath(); g.moveTo(b.x, yy); g.lineTo(b.x + b.w, yy); g.stroke();
        for (var xx = b.x + (row % 2 ? bw / 2 : 0); xx < b.x + b.w; xx += bw) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy + bh); g.stroke(); }
      }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(b.x, b.y, b.w, 3 * S);
      g.restore();
    });
    // 발판
    L.plats.forEach(function (p) {
      var PT = L.PT;
      g.fillStyle = th.wood; rr(p.x1, p.y, p.x2 - p.x1, PT, 4 * S); g.fill();
      g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(p.x1 + 3 * S, p.y + 2 * S, p.x2 - p.x1 - 6 * S, 2.5 * S);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(p.x1 + 2 * S, p.y + PT - 3 * S, p.x2 - p.x1 - 4 * S, 3 * S);
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 1.2 * S;
      for (var x = p.x1 + 44 * S; x < p.x2 - 10 * S; x += 44 * S) { g.beginPath(); g.moveTo(x, p.y + 2 * S); g.lineTo(x, p.y + PT - 2 * S); g.stroke(); }
    });
    // 가시
    L.spikes.forEach(function (sp) {
      var n = Math.max(1, Math.round((sp.x2 - sp.x1) / (16 * S))), wd = (sp.x2 - sp.x1) / n, up = sp.dir !== 'down';
      for (var i = 0; i < n; i++) {
        var x = sp.x1 + i * wd;
        g.fillStyle = '#d8dce6';
        g.beginPath(); g.moveTo(x, sp.base); g.lineTo(x + wd / 2, sp.base + (up ? -L.SP : L.SP)); g.lineTo(x + wd, sp.base); g.closePath(); g.fill();
        g.fillStyle = '#9aa0ad';
        g.beginPath(); g.moveTo(x + wd / 2, sp.base); g.lineTo(x + wd / 2, sp.base + (up ? -L.SP : L.SP)); g.lineTo(x + wd, sp.base); g.closePath(); g.fill();
      }
    });
    drawDoor(Vv);
    // 열쇠
    L.keys.forEach(function (k) { if (!k.got) drawKey(k.x, k.y + Math.sin(T * 2.2 + k.ph) * 3 * S, S, 1); });
    // 처음 잠든 자리의 잎 침대
    if (C.state === 'sleep' && !C.again) {
      g.fillStyle = '#6fbf73'; g.beginPath(); g.ellipse(L.spawn.x, L.spawn.y - 2 * S, 26 * S, 7 * S, 0, 0, 7); g.fill();
      g.fillStyle = '#8fd694'; g.beginPath(); g.ellipse(L.spawn.x - 6 * S, L.spawn.y - 4 * S, 16 * S, 4 * S, -0.1, 0, 7); g.fill();
    }
    drawBean();
    parts.forEach(function (p) { g.globalAlpha = clamp(p.life / p.max, 0, 1); g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); });
    g.globalAlpha = 1;
  }

  function drawKey(x, y, S, a) {
    g.save(); g.globalAlpha = a;
    var gl = g.createRadialGradient(x, y, 2, x, y, 22 * S);
    gl.addColorStop(0, 'rgba(255,220,90,.55)'); gl.addColorStop(1, 'rgba(255,220,90,0)');
    g.fillStyle = gl; g.fillRect(x - 22 * S, y - 22 * S, 44 * S, 44 * S);
    g.strokeStyle = '#e9a820'; g.fillStyle = '#ffd34d'; g.lineWidth = 3.5 * S;
    g.beginPath(); g.arc(x - 6 * S, y, 5.5 * S, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x - 0.5 * S, y); g.lineTo(x + 11 * S, y); g.stroke();
    g.beginPath(); g.moveTo(x + 7 * S, y); g.lineTo(x + 7 * S, y + 5 * S); g.moveTo(x + 11 * S, y); g.lineTo(x + 11 * S, y + 4 * S); g.stroke();
    g.restore();
  }

  function doorOpen(Vv) {
    var d = L.door; var got = L.keys.filter(function (q) { return q.got; }).length;
    var shyOk = !d.shy || (Vv.w <= L.shyW && Vv.h <= L.shyH);
    return { keysOk: got >= d.keys, shyOk: shyOk, need: d.keys - got };
  }

  function drawDoor(Vv) {
    var d = L.door; if (!d) return;
    var S = world.S, x = d.x - d.w / 2, y = d.y - d.h, st = doorOpen(Vv), open = st.keysOk && st.shyOk;
    if (d.home) { // 집
      var hw = d.w * 2.4, hh = d.h * 1.25;
      g.fillStyle = '#f2e2c4'; g.fillRect(d.x - hw / 2, d.y - hh, hw, hh);
      g.fillStyle = '#c0583f'; g.beginPath(); g.moveTo(d.x - hw / 2 - 12 * S, d.y - hh); g.lineTo(d.x, d.y - hh - 46 * S); g.lineTo(d.x + hw / 2 + 12 * S, d.y - hh); g.closePath(); g.fill();
      g.fillStyle = '#8c4a3a'; g.fillRect(d.x + hw * 0.22, d.y - hh - 40 * S, 12 * S, 26 * S);
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (var i = 0; i < 3; i++) { var sy = (T * 14 * S + i * 14 * S) % (42 * S); g.beginPath(); g.arc(d.x + hw * 0.22 + 6 * S + Math.sin(T + i) * 4 * S, d.y - hh - 44 * S - sy, (4 + sy / (8 * S)) * S, 0, 7); g.fill(); }
      g.fillStyle = '#ffd98a'; g.fillRect(d.x + hw * 0.24, d.y - hh * 0.75, 18 * S, 16 * S);
      g.strokeStyle = '#8c4a3a'; g.lineWidth = 2 * S; g.strokeRect(d.x + hw * 0.24, d.y - hh * 0.75, 18 * S, 16 * S);
    }
    // 문 빛
    if (open) {
      var gl = g.createRadialGradient(d.x, d.y - d.h / 2, 4, d.x, d.y - d.h / 2, d.h * 1.1);
      gl.addColorStop(0, 'rgba(255,230,150,.55)'); gl.addColorStop(1, 'rgba(255,230,150,0)');
      g.fillStyle = gl; g.fillRect(d.x - d.h * 1.1, d.y - d.h * 1.6, d.h * 2.2, d.h * 2.2);
    }
    g.fillStyle = '#6b3f26';
    g.beginPath(); g.moveTo(x - 4 * S, d.y); g.lineTo(x - 4 * S, y + d.w / 2); g.arc(d.x, y + d.w / 2, d.w / 2 + 4 * S, Math.PI, 0); g.lineTo(x + d.w + 4 * S, d.y); g.closePath(); g.fill();
    var inner = g.createLinearGradient(0, y, 0, d.y);
    if (open) { inner.addColorStop(0, '#fff6cf'); inner.addColorStop(1, '#ffc86b'); }
    else { inner.addColorStop(0, '#3a2a22'); inner.addColorStop(1, '#22170f'); }
    g.fillStyle = inner;
    g.beginPath(); g.moveTo(x, d.y); g.lineTo(x, y + d.w / 2); g.arc(d.x, y + d.w / 2, d.w / 2, Math.PI, 0); g.lineTo(x + d.w, d.y); g.closePath(); g.fill();
    if (!st.keysOk) {
      g.fillStyle = '#ffd34d'; rr(d.x - 8 * S, d.y - d.h * 0.5, 16 * S, 13 * S, 3 * S); g.fill();
      g.strokeStyle = '#ffd34d'; g.lineWidth = 2.5 * S; g.beginPath(); g.arc(d.x, d.y - d.h * 0.5, 5 * S, Math.PI, 0); g.stroke();
      g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(12 * S) + 'px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(st.need, d.x, d.y - d.h * 0.5 + 30 * S);
    } else if (!st.shyOk) {
      g.fillStyle = '#e88aa6'; g.beginPath(); g.moveTo(x, d.y); g.lineTo(x, y + d.w / 2); g.arc(d.x, y + d.w / 2, d.w / 2, Math.PI, 0); g.lineTo(x + d.w, d.y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(120,40,70,.35)'; g.lineWidth = 2 * S;
      for (var cx2 = x + 7 * S; cx2 < x + d.w; cx2 += 8 * S) { g.beginPath(); g.moveTo(cx2, y + 10 * S); g.lineTo(cx2, d.y); g.stroke(); }
      g.fillStyle = '#5a2236'; g.font = Math.round(14 * S) + 'px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText('…', d.x, d.y - d.h * 0.45);
    }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - 6 * S, d.y, d.w + 12 * S, 3 * S);
  }

  function drawBean() {
    var c = C, S = world.S; if (!c) return;
    var x = c.x, y = c.y, w = c.w, h = c.h;
    var sx = 1, sy = 1;
    if (c.landT > 0) { sx = 1.18; sy = 0.82; }
    else if (!c.grounded && (c.state === 'walk' || c.state === 'wake') && c.vy > 200 * S) { sx = 0.9; sy = 1.1; }
    if (c.lift > 0) { sx = 1.1; sy = 0.9; }
    if (c.state === 'wake') { var st = Math.sin(clamp(c.t / 1.3, 0, 1) * Math.PI); sy *= 1 + st * 0.18; sx *= 1 - st * 0.08; }
    if (c.squish) { sx = clamp(V.w / w, 0.4, 1.4); sy = clamp(V.h / h, 0.35, 1); if (V.w < w) sy = Math.min(sy * 1.2, 1.3); }
    if (c.state === 'win') { var k = clamp(1 - (c.t - 0.4) / 0.8, 0, 1); sx *= k; sy *= k; }
    if (c.state === 'ouch') { sx = 1.1; sy = 0.9; x += Math.sin(c.t * 60) * 2 * S; }
    if (sx <= 0.01) return;
    var bw = w * sx, bh = h * sy, top = y - bh;
    // 그림자
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x, y + 1, bw * 0.45, 3 * S, 0, 0, 7); g.fill();
    // 발
    var walking = c.state === 'walk' && c.grounded;
    var f1 = walking ? Math.sin(c.walkPh) * 3 * S : 0;
    g.fillStyle = '#4f7d30';
    g.beginPath(); g.ellipse(x - bw * 0.22 + f1, y - 2 * S, 5 * S * sx, 3.5 * S, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + bw * 0.22 - f1, y - 2 * S, 5 * S * sx, 3.5 * S, 0, 0, 7); g.fill();
    // 몸
    var bg2 = g.createLinearGradient(0, top, 0, y);
    bg2.addColorStop(0, '#c4ea8e'); bg2.addColorStop(1, '#8cc95a');
    g.fillStyle = bg2; g.strokeStyle = '#4f7d30'; g.lineWidth = 2 * S;
    g.beginPath(); g.ellipse(x, top + bh * 0.52, bw / 2, bh * 0.52, 0, 0, 7); g.fill(); g.stroke();
    // 새싹
    g.strokeStyle = '#4f7d30'; g.lineWidth = 1.8 * S;
    g.beginPath(); g.moveTo(x, top + 1); g.quadraticCurveTo(x + 1 * S, top - 6 * S, x + 2 * S, top - 8 * S); g.stroke();
    g.fillStyle = '#6fbf3a'; g.beginPath(); g.ellipse(x + 6 * S, top - 8 * S, 5 * S, 2.6 * S, -0.5 + Math.sin(T * 3) * 0.15, 0, 7); g.fill();
    // 얼굴
    var ex = c.dir * bw * 0.08, ey = top + bh * 0.45, gap = bw * 0.18;
    g.fillStyle = '#ff9db0'; g.globalAlpha = 0.6;
    g.beginPath(); g.ellipse(x - gap - 5 * S + ex, ey + 6 * S, 3.6 * S, 2.2 * S, 0, 0, 7); g.ellipse(x + gap + 5 * S + ex, ey + 6 * S, 3.6 * S, 2.2 * S, 0, 0, 7); g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = '#2c3a1c'; g.fillStyle = '#2c3a1c'; g.lineWidth = 1.8 * S;
    if (c.state === 'sleep' || (c.state === 'wake' && c.t < 0.5)) {
      g.beginPath(); g.arc(x - gap + ex, ey, 3 * S, 0.15, Math.PI - 0.15); g.stroke();
      g.beginPath(); g.arc(x + gap + ex, ey, 3 * S, 0.15, Math.PI - 0.15); g.stroke();
    } else if (c.state === 'ouch' || c.squish) {
      [-1, 1].forEach(function (s) { var px = x + s * gap + ex; g.beginPath(); g.moveTo(px - 3 * S, ey - 3 * S); g.lineTo(px + 3 * S, ey + 3 * S); g.moveTo(px + 3 * S, ey - 3 * S); g.lineTo(px - 3 * S, ey + 3 * S); g.stroke(); });
    } else if (c.blinkT < 0) {
      g.beginPath(); g.moveTo(x - gap + ex - 3 * S, ey); g.lineTo(x - gap + ex + 3 * S, ey); g.moveTo(x + gap + ex - 3 * S, ey); g.lineTo(x + gap + ex + 3 * S, ey); g.stroke();
    } else {
      var big = (c.lift > 0 || (!c.grounded && c.vy > 300 * S)) ? 1.35 : 1;
      g.beginPath(); g.ellipse(x - gap + ex, ey, 2.6 * S * big, 3.4 * S * big, 0, 0, 7); g.ellipse(x + gap + ex, ey, 2.6 * S * big, 3.4 * S * big, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x - gap + ex + 0.8 * S, ey - 1.2 * S, 1 * S, 0, 7); g.arc(x + gap + ex + 0.8 * S, ey - 1.2 * S, 1 * S, 0, 7); g.fill();
    }
    // 입
    g.strokeStyle = '#2c3a1c'; g.lineWidth = 1.5 * S;
    if (c.state === 'ouch' || c.squish || c.lift > 0) { g.fillStyle = '#2c3a1c'; g.beginPath(); g.ellipse(x + ex, ey + 7 * S, 2.2 * S, 2.8 * S, 0, 0, 7); g.fill(); }
    else if (c.state !== 'sleep') { g.beginPath(); g.arc(x + ex, ey + 4.5 * S, 2.6 * S, 0.2, Math.PI - 0.2); g.stroke(); }
    // 잠
    if (c.state === 'sleep') {
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = 'bold ' + Math.round(11 * S) + 'px system-ui, sans-serif'; g.textAlign = 'left';
      for (var i = 0; i < 3; i++) { var p = (T * 0.6 + i / 3) % 1; g.globalAlpha = Math.sin(p * Math.PI); g.font = 'bold ' + Math.round((9 + p * 7) * S) + 'px system-ui, sans-serif'; g.fillText('z', x + 10 * S + p * 14 * S, top - 6 * S - p * 26 * S); }
      g.globalAlpha = 1;
    }
    if (c.bumpT > 0) {
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5 * S;
      var bx = x - c.dir * bw * 0.65;
      for (var j = -1; j <= 1; j++) { g.beginPath(); g.moveTo(bx, top + bh * 0.5 + j * 6 * S); g.lineTo(bx - c.dir * 6 * S, top + bh * 0.5 + j * 8 * S); g.stroke(); }
    }
  }

  function drawDesktop() {
    g.fillStyle = '#151722'; g.fillRect(0, 0, CW, CH);
    g.fillStyle = 'rgba(255,255,255,.045)';
    for (var y = 12; y < CH; y += 24) for (var x = 12; x < CW; x += 24) g.fillRect(x, y, 1.5, 1.5);
  }

  function drawFrame() {
    var v = vwin;
    g.fillStyle = '#ece6da'; rr(v.x - 3, v.y - BAR, v.w + 6, BAR + 4, 7); g.fill();
    g.strokeStyle = '#ece6da'; g.lineWidth = 3; g.strokeRect(v.x - 1.5, v.y - 1.5, v.w + 3, v.h + 3);
    ['#f07a6a', '#f2c14e', '#7cc76f'].forEach(function (col, i) { g.fillStyle = col; g.beginPath(); g.arc(v.x + 12 + i * 15, v.y - BAR / 2, 4.5, 0, 7); g.fill(); });
    g.fillStyle = '#4a4438'; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center';
    if (v.w > 150) g.fillText('콩의 방', v.x + v.w / 2, v.y - BAR / 2 + 4);
    g.textAlign = 'right'; g.fillStyle = '#8a8272'; g.font = '11px system-ui, sans-serif';
    if (v.w > 230) g.fillText(Math.round(v.w) + ' × ' + Math.round(v.h), v.x + v.w - 8, v.y - BAR / 2 + 4);
    g.strokeStyle = 'rgba(236,230,218,.9)'; g.lineWidth = 2;
    for (var i = 0; i < 3; i++) { g.beginPath(); g.moveTo(v.x + v.w - 4 - i * 5, v.y + v.h - 2); g.lineTo(v.x + v.w - 2, v.y + v.h - 4 - i * 5); g.stroke(); }
  }

  function targets() {
    var t = [];
    if (C.state === 'sleep') t.push({ x: C.x, y: C.y - C.h / 2, k: 'bean' });
    L.keys.forEach(function (k) { if (!k.got) t.push({ x: k.x, y: k.y, k: 'key' }); });
    if (L.door) t.push({ x: L.door.x, y: L.door.y - L.door.h / 2, k: 'door' });
    return t;
  }

  function drawArrows(scr, Vv) {
    var S = 1, pad = 18;
    targets().forEach(function (tg) {
      var sx = scr.x + (tg.x - Vv.x), sy = scr.y + (tg.y - Vv.y);
      if (sx > scr.x + 4 && sx < scr.x + scr.w - 4 && sy > scr.y + 4 && sy < scr.y + scr.h - 4) return;
      var cx = scr.x + scr.w / 2, cy = scr.y + scr.h / 2, dx = sx - cx, dy = sy - cy;
      var kx = (scr.w / 2 - pad) / Math.max(1e-6, Math.abs(dx)), ky = (scr.h / 2 - pad) / Math.max(1e-6, Math.abs(dy)), k = Math.min(kx, ky);
      var ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
      var col = tg.k === 'bean' ? '#a6dd6f' : tg.k === 'key' ? '#ffd34d' : '#ffb36b';
      var pulse = 0.75 + Math.sin(T * 4) * 0.25;
      g.save(); g.translate(ax, ay); g.rotate(a); g.globalAlpha = tg.k === 'bean' ? pulse : 0.85;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(1, 0, 12, 0, 7); g.fill();
      g.fillStyle = col; g.beginPath(); g.moveTo(10, 0); g.lineTo(-5, -5.5); g.lineTo(-2, 0); g.lineTo(-5, 5.5); g.closePath(); g.fill();
      g.restore();
    });
    g.globalAlpha = 1;
  }

  function mapRect() {
    var w = world, side = mode === 'real' ? Math.min(124, CW * 0.26, CH * 0.36) : Math.min(170, CW * 0.3);
    var sc = side / Math.max(w.W, w.H), mw = w.W * sc, mh = w.H * sc;
    return { x: CW - mw - 10, y: CH - mh - 10, w: mw, h: mh, sc: sc };
  }
  function drawMinimap() {
    if (!save.map) return;
    var m = mapRect(), w = world, sc = m.sc;
    var P = function (x, y) { return [m.x + (x - w.ox) * sc, m.y + (y - w.oy) * sc]; };
    g.save();
    g.fillStyle = 'rgba(12,14,22,.62)'; rr(m.x - 4, m.y - 4, m.w + 8, m.h + 8, 6); g.fill();
    g.beginPath(); g.rect(m.x, m.y, m.w, m.h); g.clip();
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(m.x, m.y, m.w, m.h);
    g.fillStyle = 'rgba(190,190,200,.75)';
    L.blocks.forEach(function (b) { var p = P(b.x, b.y); g.fillRect(p[0], p[1], Math.max(1.5, b.w * sc), Math.max(1.5, b.h * sc)); });
    g.fillStyle = 'rgba(214,160,100,.9)';
    L.plats.forEach(function (pl) { var p = P(pl.x1, pl.y); g.fillRect(p[0], p[1], (pl.x2 - pl.x1) * sc, 1.6); });
    g.fillStyle = 'rgba(255,110,110,.85)';
    L.spikes.forEach(function (s) { var p = P(s.x1, s.hit.y); g.fillRect(p[0], p[1], (s.x2 - s.x1) * sc, 1.6); });
    L.keys.forEach(function (k) { if (k.got) return; var p = P(k.x, k.y); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(p[0], p[1], 2.6, 0, 7); g.fill(); });
    if (L.door) { var dp = P(L.door.x, L.door.y); g.fillStyle = '#ffb36b'; g.fillRect(dp[0] - 2.5, dp[1] - 6, 5, 6); }
    var vp = P(V.x, V.y); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.2; g.strokeRect(vp[0], vp[1], V.w * sc, V.h * sc);
    var cp = P(C.x, C.y - C.h / 2);
    g.fillStyle = '#a6dd6f'; g.globalAlpha = C.state === 'sleep' ? 0.5 + Math.sin(T * 5) * 0.5 : 1;
    g.beginPath(); g.arc(cp[0], cp[1], 3, 0, 7); g.fill();
    g.restore();
  }

  function render() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (mode === 'real') {
      g.fillStyle = '#0b0d14'; g.fillRect(0, 0, CW, CH);
      g.save(); g.translate(-V.x, -V.y); drawWorld(V); g.restore();
      drawArrows({ x: 0, y: 0, w: CW, h: CH }, V);
    } else {
      drawDesktop();
      g.save(); g.beginPath(); g.rect(V.x, V.y, V.w, V.h); g.clip(); drawWorld(V); g.restore();
      drawArrows(V, V);
      drawFrame();
    }
    drawMinimap();
  }

  /* ---------- 루프 ---------- */
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0; lastT = now; T += dt;
    if (!running) return;
    if (window.innerWidth !== CW || window.innerHeight !== CH) onPageResize();
    var Vn = curView();
    if (mode === 'real') {
      if (!firstPos) firstPos = { x: Vn.x, y: Vn.y, w: Vn.w, h: Vn.h };
      else if (!moveSeen && (Math.abs(Vn.x - firstPos.x) > 2 || Math.abs(Vn.y - firstPos.y) > 2)) moveSeen = true;
      if (!moveSeen && !noMoveWarned && stageTime > 40 && C.state === 'sleep' && (Vn.w !== firstPos.w || Vn.h !== firstPos.h)) {
        noMoveWarned = true;
        toast('창을 옮겨도 그림이 그대로라면, 이 브라우저는 창 위치를 알려 주지 않는 거예요. 메뉴에서 가상 창으로 할 수 있어요.', 9);
      }
    }
    if (!prevV) prevV = Vn;
    var big = mode === 'real' && (Vn.w > world.maxW + 2 || Vn.h > world.maxH + 2);
    showBig(big, Vn);
    V = Vn;
    if (!big && !paused) update(dt, prevV, Vn);
    prevV = Vn;
    render();
    updateHudLive();
  }

  function onPageResize() {
    sizeCanvas();
    if (mode === 'virtual' && L) {
      var ow = world, nw = virtWorld();
      var fx = function (x) { return (x - ow.ox) / ow.W; }, fy = function (y) { return (y - ow.oy) / ow.H; };
      var cxF = fx(C.x), cyF = fy(C.y), sF = { x: fx(C.safe.x), y: fy(C.safe.y) };
      var vF = { x: fx(vwin.x), y: fy(vwin.y), w: vwin.w / ow.W, h: vwin.h / ow.H };
      var got = L.keys.map(function (k) { return k.got; });
      world = nw; L = build(ST[stageIdx], world);
      L.keys.forEach(function (k, i) { k.got = got[i]; });
      var S = world.S; C.w = 30 * S; C.h = 28 * S;
      C.x = world.ox + cxF * world.W; C.y = world.oy + cyF * world.H; C.safe.x = world.ox + sF.x * world.W; C.safe.y = world.oy + sF.y * world.H;
      vwin = { x: vF.x * world.W, y: vF.y * world.H, w: clamp(vF.w * world.W, 90, world.maxW), h: clamp(vF.h * world.H, 70, world.maxH) };
      keepVwin(); prevV = null;
    }
  }

  /* ---------- 가상 창 조작 ---------- */
  var drag = null;
  function hitVwin(px, py) {
    var v = vwin, e = coarse ? 18 : 9;
    var inX = px >= v.x - e && px <= v.x + v.w + e, inY = py >= v.y - BAR - e && py <= v.y + v.h + e;
    if (!inX || !inY) return null;
    var l = Math.abs(px - v.x) <= e, r = Math.abs(px - (v.x + v.w)) <= e, t = py <= v.y - BAR + e * 0.6 && py >= v.y - BAR - e, b = Math.abs(py - (v.y + v.h)) <= e;
    if (py < v.y && !t) return (l || r) ? { l: l, r: r, t: false, b: false } : { move: true };
    if (l || r || t || b) return { l: l, r: r, t: t, b: b };
    return { move: true };
  }
  function cursorFor(h) {
    if (!h) return 'default'; if (h.move) return 'grab';
    if ((h.l && h.t) || (h.r && h.b)) return 'nwse-resize';
    if ((h.r && h.t) || (h.l && h.b)) return 'nesw-resize';
    if (h.l || h.r) return 'ew-resize'; return 'ns-resize';
  }
  cv.addEventListener('pointerdown', function (e) {
    if (mode !== 'virtual' || !running) return;
    var h = hitVwin(e.clientX, e.clientY); if (!h) return;
    drag = { h: h, sx: e.clientX, sy: e.clientY, v: { x: vwin.x, y: vwin.y, w: vwin.w, h: vwin.h } };
    cv.setPointerCapture(e.pointerId); cv.style.cursor = h.move ? 'grabbing' : cursorFor(h);
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (mode !== 'virtual' || !running) return;
    if (!drag) { cv.style.cursor = cursorFor(hitVwin(e.clientX, e.clientY)); return; }
    applyDrag(drag, e.clientX - drag.sx, e.clientY - drag.sy);
  });
  function endDrag() { drag = null; cv.style.cursor = 'default'; }
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  function applyDrag(d, dx, dy) {
    var o = d.v, h = d.h, mw = world.maxW, mh = world.maxH, minW = 90, minH = 70;
    if (h.move) { vwin.x = o.x + dx; vwin.y = o.y + dy; keepVwin(); return; }
    var x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
    if (h.l) x1 = clamp(o.x + dx, Math.max(0, x2 - mw), x2 - minW);
    if (h.r) x2 = clamp(o.x + o.w + dx, x1 + minW, Math.min(CW, x1 + mw));
    if (h.t) y1 = clamp(o.y + dy, Math.max(BAR, y2 - mh), y2 - minH);
    if (h.b) y2 = clamp(o.y + o.h + dy, y1 + minH, Math.min(CH, y1 + mh));
    vwin.x = x1; vwin.y = y1; vwin.w = x2 - x1; vwin.h = y2 - y1;
  }
  addEventListener('keydown', function (e) {
    if (!running) return;
    var k = e.key;
    if (k === 'r' || k === 'R' || k === 'ㄱ') { restart(); return; }
    if (k === 'm' || k === 'M' || k === 'ㅡ') { toggleMap(); return; }
    if (k === 'Escape') { toMenu(); return; }
    if (k === 'Enter' && $('#clear').classList.contains('on')) { nextStage(); return; }
    if (mode !== 'virtual') return;
    var st = e.altKey ? 2 : 12, dx = 0, dy = 0;
    if (k === 'ArrowLeft') dx = -st; else if (k === 'ArrowRight') dx = st; else if (k === 'ArrowUp') dy = -st; else if (k === 'ArrowDown') dy = st; else return;
    e.preventDefault();
    if (e.shiftKey) applyDrag({ h: { r: true, b: true }, v: { x: vwin.x, y: vwin.y, w: vwin.w, h: vwin.h } }, dx, dy);
    else { vwin.x += dx; vwin.y += dy; keepVwin(); }
  });

  /* ---------- 화면 요소 ---------- */
  var toastTimer = null;
  function toast(html, secs) {
    var el = $('#toast'); el.innerHTML = html; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('on'); }, (secs || 3) * 1000);
  }
  function updateHud() {
    $('#hstage').textContent = (stageIdx + 1) + '. ' + ST[stageIdx].name;
    var need = L.door ? L.door.keys : 0;
    var got = L.keys.filter(function (q) { return q.got; }).length;
    $('#hkeys').textContent = need ? '열쇠 ' + got + '/' + need : '';
    $('#bmap').classList.toggle('off', !save.map);
    $('#bsound').textContent = save.sound ? '소리 켬' : '소리 끔';
  }
  var hudSizeLast = '';
  function updateHudLive() {
    var s = mode === 'real' ? Math.round(V.w) + '×' + Math.round(V.h) : '';
    if (s !== hudSizeLast) { hudSizeLast = s; $('#hsize').textContent = s; }
  }
  function showBig(on, Vn) {
    var el = $('#big');
    if (on) {
      $('#bigsize').textContent = '지금 ' + Math.round(Vn.w) + ' × ' + Math.round(Vn.h) + '  →  가로 ' + world.maxW + ', 세로 ' + world.maxH + ' 이하';
      if (!bigShown) { el.classList.add('on'); bigShown = true; }
    } else if (bigShown) { el.classList.remove('on'); bigShown = false; prevV = null; }
  }
  function showClear() {
    var last = stageIdx === ST.length - 1, t = Math.round(stageTime * 10) / 10;
    $('#ctitle').textContent = last ? '콩이 집에 왔어요' : (stageIdx + 1) + '번 방 통과';
    var tot = 0, all = true; for (var i = 0; i < ST.length; i++) { if (save.best[i]) tot += save.best[i]; else all = false; }
    $('#ctext').innerHTML = last
      ? '여덟 개의 방을 다 지났어요. 이제 창을 닫아도 콩은 집에 있어요.<br><span class="dim">' + t + '초' + (all ? ' · 여덟 방 최고 기록 합계 ' + Math.round(tot) + '초' : '') + '</span>'
      : '<span class="dim">' + t + '초 · 최고 ' + save.best[stageIdx] + '초</span>';
    $('#cnext').textContent = last ? '처음 화면' : '다음 방';
    $('#clear').classList.add('on');
  }
  function hideClear() { $('#clear').classList.remove('on'); }
  function nextStage() { if (stageIdx >= ST.length - 1) { toMenu(); return; } startStage(stageIdx + 1); }
  function restart() { startStage(stageIdx); }
  function toggleMap() { save.map = !save.map; store(); updateHud(); }

  $('#cnext').onclick = nextStage;
  $('#cagain').onclick = restart;
  $('#bmap').onclick = toggleMap;
  $('#bsound').onclick = function () { save.sound = !save.sound; store(); if (save.sound) audio(); updateHud(); };
  $('#bretry').onclick = restart;
  $('#bhint').onclick = function () { toast(ST[stageIdx].hint, 7); };
  $('#bmenu').onclick = toMenu;
  $('#bigvirt').onclick = function () { begin('virtual', stageIdx); };

  /* ---------- 시작 화면 ---------- */
  function toMenu() {
    running = false; hideClear(); $('#big').classList.remove('on'); bigShown = false;
    document.body.classList.remove('playing', 'real', 'virtual');
    renderMenu();
    $('#title').classList.add('on');
    var u = new URL(location.href); u.searchParams.delete('play'); u.searchParams.delete('stage');
    try { history.replaceState(null, '', u.pathname + (u.search || '')); } catch (e) {}
  }
  function begin(m, i) {
    mode = m; running = true;
    document.body.classList.add('playing'); document.body.classList.toggle('real', m === 'real'); document.body.classList.toggle('virtual', m === 'virtual');
    $('#title').classList.remove('on');
    sizeCanvas();
    if (m === 'virtual') vwin = null;
    startStage(i);
    try { history.replaceState(null, '', location.pathname + '?play=' + m + '&stage=' + (stageIdx + 1)); } catch (e) {}
  }
  var pick = 0;
  function renderMenu() {
    var box = $('#stages'); box.innerHTML = '';
    var open = maxOpen(); pick = Math.min(pick, open);
    ST.forEach(function (st, i) {
      var b = document.createElement('button');
      b.className = 'st' + (i === pick ? ' sel' : '') + (save.cleared[i] ? ' done' : '');
      b.disabled = i > open;
      b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="nm">' + (i > open ? '잠김' : st.name) + '</span>' + (save.best[i] ? '<span class="tm">' + save.best[i] + '초</span>' : '');
      b.onclick = function () { pick = i; renderMenu(); };
      box.appendChild(b);
    });
    var realOk = !inFrame && !phoneLike;
    $('#mreal').hidden = !realOk; $('#mpopup').hidden = !realOk || isPopup;
    $('#mnote-frame').hidden = !inFrame; $('#mnote-phone').hidden = !phoneLike || inFrame;
    $('#mhere').textContent = isPopup ? '이 창에서 시작' : '지금 이 창에서 시작';
  }
  $('#mpopup').onclick = function () {
    var w = Math.round(clamp(screen.availWidth * 0.3, 360, 520)), h = Math.round(clamp(screen.availHeight * 0.36, 280, 400));
    var left = (screen.availLeft || 0) + Math.round(screen.availWidth * 0.1), top = (screen.availTop || 0) + Math.round(screen.availHeight * 0.32);
    var url = location.pathname + '?play=real&stage=' + (pick + 1);
    var win = null;
    try { win = window.open(url, 'changteul', 'popup=yes,width=' + w + ',height=' + h + ',left=' + left + ',top=' + top); } catch (e) {}
    if (!win) { $('#mmsg').textContent = '작은 창이 막혔어요. 주소창 오른쪽에서 팝업을 허용하거나, 아래 버튼으로 이 창에서 해 주세요.'; return; }
    $('#mmsg').textContent = '작은 창이 열렸어요. 그 창을 끌어 옮기고, 가장자리를 잡아 크기를 바꾸면서 놀면 돼요.';
    try { win.focus(); } catch (e) {}
  };
  $('#mhere').onclick = function () { begin('real', pick); };
  $('#mvirt').onclick = function () { begin('virtual', pick); };
  $('#mreset').onclick = function () {
    if (!confirm('통과 기록을 지울까요?')) return;
    save.cleared = {}; save.best = {}; store(); pick = 0; renderMenu();
  };

  // 시작
  var pm = params.get('play'), ps = parseInt(params.get('stage') || '1', 10) - 1;
  requestAnimationFrame(loop);
  if (pm === 'real' && !inFrame) { pick = clamp(ps, 0, maxOpen()); begin('real', pick); }
  else if (pm === 'virtual') { pick = clamp(ps, 0, maxOpen()); begin('virtual', pick); }
  else { if (!isNaN(ps)) pick = clamp(ps, 0, maxOpen()); toMenu(); }

  // 점검용
  window.CT = {
    get state() { return { mode: mode, stage: stageIdx, bean: C && { x: C.x, y: C.y, state: C.state, dir: C.dir, grounded: C.grounded }, view: V, world: world, cleared: cleared, keys: L && L.keys.map(function (k) { return k.got; }) }; },
    level: function () { return L; },
    setVwin: function (x, y, w, h) { vwin.x = x; vwin.y = y; vwin.w = w; vwin.h = h; },
    begin: begin
  };
})();
