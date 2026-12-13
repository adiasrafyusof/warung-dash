(function() {
  'use strict';

  var canvas = document.getElementById('c');
  var ctx = canvas.getContext('2d');
  var safeEl = document.getElementById('safe');

  var btnPause = document.getElementById('btn-pause');
  var btnSnd = document.getElementById('btn-snd');
  var ovMenu = document.getElementById('ov-menu');
  var ovPause = document.getElementById('ov-pause');
  var ovEnd = document.getElementById('ov-end');

  var nickInput = document.getElementById('nick');
  var lvlDescEl = document.getElementById('lvl-desc');
  var unlockedLbl = document.getElementById('unlocked-lbl');
  var totalLvlsLbl = document.getElementById('total-lvls-lbl');
  var lvlGrid = document.getElementById('lvl-grid');
  var bankLbl = document.getElementById('bank-lbl');
  var offlineStatus = document.getElementById('offline-status');

  var STORAGE_KEY = 'warung_dash_kids_v1';

  var THEMES = [
    { name: 'Sunny Kitchen', bg: '#4fc3f7', floor1: '#fff9c4', floor2: '#ffe082', wall: '#ff8a65', key: 261.63 },
    { name: 'Candy Picnic', bg: '#f48fb1', floor1: '#fce4ec', floor2: '#f8bbd0', wall: '#ec407a', key: 293.66 },
    { name: 'Treehouse Cafe', bg: '#81c784', floor1: '#e8f5e9', floor2: '#c8e6c9', wall: '#43a047', key: 329.63 },
    { name: 'Rainbow Warung', bg: '#ba68c8', floor1: '#f3e5f5', floor2: '#e1bee7', wall: '#8e24aa', key: 349.23 },
    { name: 'Starlight Party', bg: '#5c6bc0', floor1: '#e8eaf6', floor2: '#c5cae9', wall: '#3949ab', key: 392.00 }
  ];

  var LEVELS = [];
  for (var idx = 0; idx < 20; idx++) {
    var th = THEMES[idx % THEMES.length];
    var cycle = Math.floor(idx / THEMES.length) + 1;
    var tblCount = idx < 4 ? 2 : (idx < 10 ? 3 : 4);
    var stageGoal = 120 + idx * 55 + (cycle - 1) * 40;
    var dur = 75 + Math.min(35, idx * 2);
    var spRate = Math.max(7.2, 13.0 - idx * 0.28);
    var cTime = Math.max(3.0, 4.0 - idx * 0.04);
    var eTime = Math.max(3.6, 4.5 - idx * 0.04);
    var pat = Math.max(26, 38 - idx * 0.5);
    LEVELS.push({
      name: th.name + (cycle > 1 ? ' ' + cycle : ''),
      goal: stageGoal,
      tables: tblCount,
      duration: dur,
      spawnRate: spRate,
      cookTime: cTime,
      eatTime: eTime,
      patience: pat,
      bg: th.bg,
      floor1: th.floor1,
      floor2: th.floor2,
      wall: th.wall,
      tempo: 118 + idx * 2,
      key: th.key
    });
  }

  var TOTAL_LEVELS = LEVELS.length;

  var DISHES = [
    { id: 0, name: 'Burger', color: '#ff8a65', top: '#ffb74d' },
    { id: 1, name: 'Cupcake', color: '#f06292', top: '#fff59d' },
    { id: 2, name: 'Melon', color: '#66bb6a', top: '#ef5350' }
  ];

  var BUDDIES = [
    { name: 'Bunny', body: '#fff5f7', ear: '#f48fb1', type: 'bunny' },
    { name: 'Bear', body: '#d7ccc8', ear: '#8d6e63', type: 'bear' },
    { name: 'Kitty', body: '#ffe082', ear: '#ffa726', type: 'cat' },
    { name: 'Panda', body: '#ffffff', ear: '#37474f', type: 'panda' },
    { name: 'Froggy', body: '#a5d6a7', ear: '#43a047', type: 'frog' }
  ];

  var save = {
    nick: 'Chef Adi',
    bank: 0,
    unlocked: 1,
    shoes: 1,
    stove: 1,
    coffee: 1,
    speedMul: 1.5
  };

  function loadSave() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.nick === 'string' && parsed.nick.length > 0) save.nick = parsed.nick.slice(0, 16);
          if (typeof parsed.bank === 'number') save.bank = Math.max(0, Math.floor(parsed.bank));
          if (typeof parsed.unlocked === 'number') save.unlocked = Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(parsed.unlocked)));
          if (typeof parsed.shoes === 'number') save.shoes = Math.min(4, Math.max(1, Math.floor(parsed.shoes)));
          if (typeof parsed.stove === 'number') save.stove = Math.min(4, Math.max(1, Math.floor(parsed.stove)));
          if (typeof parsed.coffee === 'number') save.coffee = Math.min(4, Math.max(1, Math.floor(parsed.coffee)));
          if (typeof parsed.speedMul === 'number' && parsed.speedMul >= 0.8 && parsed.speedMul <= 2.5) {
            save.speedMul = parsed.speedMul;
          }
        }
      }
    } catch (e) {}
  }

  function writeSave() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (e) {}
  }

  loadSave();

  var state = 'menu';
  var selectedLevel = 0;
  var W = 375;
  var H = 667;
  var dpr = 1;
  var topPad = 36;
  var animTime = 0;

  // Offscreen cached floor tile canvas per level to save GPU/CPU on iPhone 6 (A8)
  var floorCache = { key: '', canvas: null };

  var layout = {
    hudY: 36,
    hudH: 48,
    kitchenY: 94,
    kitchenH: 76,
    floorY: 180,
    floorH: 360,
    doorY: 550,
    doorH: 96,
    counterSlots: [],
    trashRect: null,
    coffeeRect: null,
    tables: [],
    doorSlots: []
  };

  function getViewportSize() {
    var w = window.innerWidth || document.documentElement.clientWidth || (canvas && canvas.clientWidth) || 375;
    var h = window.innerHeight || document.documentElement.clientHeight || (canvas && canvas.clientHeight) || 667;
    if (w < 200) w = 375;
    if (h < 300) h = 667;
    return { w: w, h: h };
  }

  function buildFloorCache(lvl) {
    var fw = Math.max(60, W - 20);
    var fh = Math.max(60, layout.floorH);
    var cKey = selectedLevel + ':' + fw + 'x' + fh;
    if (floorCache.key === cKey && floorCache.canvas) return;
    try {
      var off = document.createElement('canvas');
      off.width = fw;
      off.height = fh;
      var octx = off.getContext('2d');
      var tile = 36;
      for (var fy = 0; fy < fh; fy += tile) {
        for (var fx = 0; fx < fw; fx += tile) {
          var odd = (Math.floor(fx / tile) + Math.floor(fy / tile)) % 2 === 0;
          octx.fillStyle = odd ? lvl.floor1 : lvl.floor2;
          octx.fillRect(fx, fy, tile, tile);
        }
      }
      floorCache.key = cKey;
      floorCache.canvas = off;
    } catch (e) {
      floorCache.canvas = null;
    }
  }

  function computeLayout() {
    var vp = getViewportSize();
    W = vp.w;
    H = vp.h;
    // Cap DPR at 1.5 on older iOS devices for smooth 30-60fps rendering
    var rawDpr = window.devicePixelRatio || 1;
    dpr = rawDpr > 1.5 ? 1.5 : rawDpr;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var safeH = safeEl ? safeEl.offsetHeight : 0;
    var screenH = (window.screen && window.screen.height) ? window.screen.height : H;
    topPad = Math.max(30, safeH + 10, screenH >= 812 ? 58 : 0);

    btnPause.style.top = topPad + 'px';
    btnSnd.style.top = topPad + 'px';

    var overlays = [ovMenu, ovPause, ovEnd];
    for (var i = 0; i < overlays.length; i++) {
      overlays[i].style.paddingTop = (topPad + 6) + 'px';
    }

    var usableH = H - topPad - 10;
    layout.hudY = topPad;
    layout.hudH = 48;
    layout.kitchenY = layout.hudY + layout.hudH + 8;
    layout.kitchenH = Math.max(68, Math.floor(usableH * 0.13));
    layout.doorH = Math.max(84, Math.floor(usableH * 0.15));
    layout.doorY = H - layout.doorH - 8;
    layout.floorY = layout.kitchenY + layout.kitchenH + 8;
    layout.floorH = Math.max(180, layout.doorY - layout.floorY - 8);

    var padX = 12;
    var innerW = W - padX * 2;
    var slotW = Math.floor((innerW - 24) / 5);
    var slotH = layout.kitchenH - 12;
    var sy = layout.kitchenY + 6;
    layout.counterSlots = [];
    for (var s = 0; s < 3; s++) {
      layout.counterSlots.push({
        x: padX + s * (slotW + 6),
        y: sy,
        w: slotW,
        h: slotH
      });
    }
    layout.coffeeRect = {
      x: padX + 3 * (slotW + 6),
      y: sy,
      w: slotW,
      h: slotH
    };
    layout.trashRect = {
      x: padX + 4 * (slotW + 6),
      y: sy,
      w: slotW,
      h: slotH
    };

    var lvl = LEVELS[selectedLevel];
    var tCount = lvl.tables;
    layout.tables = [];
    var cols = 2;
    var rows = tCount > 2 ? 2 : 1;
    var cellW = (innerW - 16) / cols;
    var cellH = (layout.floorH - 12) / rows;
    for (var t = 0; t < tCount; t++) {
      var c = t % cols;
      var r = Math.floor(t / cols);
      var cx = padX + c * cellW + cellW * 0.5 + 8;
      var cy = layout.floorY + r * cellH + cellH * 0.5 + 6;
      layout.tables.push({
        id: t,
        cx: cx,
        cy: cy,
        r: Math.min(cellW * 0.34, cellH * 0.34, 42)
      });
    }

    layout.doorSlots = [];
    var dSlotW = Math.floor((innerW - 16) / 3);
    for (var d = 0; d < 3; d++) {
      layout.doorSlots.push({
        x: padX + d * (dSlotW + 8),
        y: layout.doorY + 22,
        w: dSlotW,
        h: layout.doorH - 28
      });
    }

    buildFloorCache(lvl);
  }

  function rr(x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawDishIcon(dishId, cx, cy, rad) {
    if (dishId === 0) {
      ctx.fillStyle = '#ffb74d';
      ctx.beginPath();
      ctx.arc(cx, cy - rad * 0.1, rad * 0.85, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#66bb6a';
      ctx.fillRect(cx - rad * 0.9, cy - rad * 0.1, rad * 1.8, rad * 0.25);
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(cx - rad * 0.85, cy + rad * 0.15, rad * 1.7, rad * 0.3);
      ctx.fillStyle = '#ffb74d';
      ctx.fillRect(cx - rad * 0.8, cy + rad * 0.45, rad * 1.6, rad * 0.3);
    } else if (dishId === 1) {
      ctx.fillStyle = '#4fc3f7';
      ctx.beginPath();
      ctx.moveTo(cx - rad * 0.7, cy);
      ctx.lineTo(cx + rad * 0.7, cy);
      ctx.lineTo(cx + rad * 0.5, cy + rad * 0.8);
      ctx.lineTo(cx - rad * 0.5, cy + rad * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f48fb1';
      ctx.beginPath();
      ctx.arc(cx, cy - rad * 0.1, rad * 0.78, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ef5350';
      ctx.beginPath();
      ctx.arc(cx, cy - rad * 0.85, rad * 0.25, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#43a047';
      ctx.beginPath();
      ctx.arc(cx, cy - rad * 0.25, rad * 0.9, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ff5252';
      ctx.beginPath();
      ctx.arc(cx, cy - rad * 0.25, rad * 0.72, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#3e2723';
      ctx.beginPath();
      ctx.arc(cx - rad * 0.25, cy + rad * 0.1, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + rad * 0.25, cy + rad * 0.1, 1.5, 0, Math.PI * 2);
      ctx.arc(cx, cy + rad * 0.25, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBuddyFace(buddy, cx, cy, rad) {
    ctx.fillStyle = buddy.ear;
    if (buddy.type === 'bunny') {
      ctx.beginPath();
      ctx.ellipse(cx - rad * 0.45, cy - rad * 1.1, rad * 0.26, rad * 0.65, -0.15, 0, Math.PI * 2);
      ctx.ellipse(cx + rad * 0.45, cy - rad * 1.1, rad * 0.26, rad * 0.65, 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (buddy.type === 'cat') {
      ctx.beginPath();
      ctx.moveTo(cx - rad * 0.85, cy - rad * 0.3);
      ctx.lineTo(cx - rad * 0.55, cy - rad * 1.15);
      ctx.lineTo(cx - rad * 0.15, cy - rad * 0.75);
      ctx.moveTo(cx + rad * 0.85, cy - rad * 0.3);
      ctx.lineTo(cx + rad * 0.55, cy - rad * 1.15);
      ctx.lineTo(cx + rad * 0.15, cy - rad * 0.75);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx - rad * 0.65, cy - rad * 0.72, rad * 0.38, 0, Math.PI * 2);
      ctx.arc(cx + rad * 0.65, cy - rad * 0.72, rad * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = buddy.body;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#5d4037';
    ctx.stroke();

    ctx.fillStyle = '#3e2723';
    ctx.beginPath();
    ctx.arc(cx - rad * 0.34, cy - rad * 0.08, rad * 0.13, 0, Math.PI * 2);
    ctx.arc(cx + rad * 0.34, cy - rad * 0.08, rad * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff8a80';
    ctx.beginPath();
    ctx.arc(cx - rad * 0.52, cy + rad * 0.18, rad * 0.15, 0, Math.PI * 2);
    ctx.arc(cx + rad * 0.52, cy + rad * 0.18, rad * 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy + rad * 0.12, rad * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  var audioCtx = null;
  var soundOn = false;
  var musicTimer = null;
  var musicStep = 0;

  function initAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          audioCtx = new AC();
        } catch (e) {}
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
  }

  function playTone(freq, type, dur, vol, slideTo) {
    if (!soundOn || !audioCtx) return;
    try {
      var now = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
      }
      gain.gain.setValueAtTime(vol || 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (e) {}
  }

  function sfxTap() { playTone(620, 'sine', 0.07, 0.08, 840); }
  function sfxOrder() { playTone(523.25, 'triangle', 0.12, 0.09, 784); }
  function sfxCookDone() { playTone(880, 'sine', 0.16, 0.09, 1174); }
  function sfxServe() {
    playTone(659.25, 'triangle', 0.10, 0.1);
    setTimeout(function() { playTone(987.77, 'triangle', 0.16, 0.1); }, 70);
  }
  function sfxCash() {
    playTone(1046.5, 'sine', 0.09, 0.11);
    setTimeout(function() { playTone(1318.5, 'sine', 0.18, 0.11); }, 65);
  }
  function sfxAngry() { playTone(240, 'triangle', 0.22, 0.08, 170); }

  function startMusic() {
    stopMusic();
    if (!soundOn) return;
    musicStep = 0;
    var intervalMs = Math.max(120, Math.round(240 / save.speedMul));
    musicTimer = setInterval(function() {
      if (!soundOn || state !== 'play' || !audioCtx) return;
      var lvl = LEVELS[selectedLevel];
      var base = lvl.key;
      var scale = [1, 1.125, 1.25, 1.5, 1.667, 2];
      var idx = [0, 2, 4, 2, 5, 4, 2, 1][musicStep % 8];
      playTone(base * scale[idx], 'sine', 0.12, 0.035);
      if (musicStep % 2 === 0) {
        playTone(base * 0.5, 'triangle', 0.16, 0.04);
      }
      musicStep++;
    }, intervalMs);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  btnSnd.addEventListener('click', function() {
    soundOn = !soundOn;
    if (soundOn) {
      initAudio();
      btnSnd.textContent = 'SFX On';
      sfxTap();
      if (state === 'play') startMusic();
    } else {
      btnSnd.textContent = 'SFX Off';
      stopMusic();
    }
  });

  var chef = {
    x: 180,
    y: 300,
    tx: 180,
    ty: 300,
    speed: 255,
    hands: [],
    actionQueue: []
  };

  var tables = [];
  var queue = [];
  var counter = [null, null, null];
  var toasts = [];
  var floaters = [];

  var shiftTime = 0;
  var shiftDuration = 75;
  var shiftEarned = 0;
  var shiftGoal = 120;
  var spawnTimer = 2.0;
  var selectedPartyIdx = -1;
  var comboCount = 0;
  var lastActionKind = '';
  var nextPartyId = 1;

  function addToast(msg) {
    toasts.push({ text: msg, t: 2.2 });
    if (toasts.length > 2) toasts.shift();
  }

  function addFloater(x, y, text, color) {
    floaters.push({ x: x, y: y, text: text, color: color || '#e65100', t: 1.2 });
  }

  function startShift(lvlIdx) {
    selectedLevel = Math.min(TOTAL_LEVELS - 1, Math.max(0, lvlIdx));
    computeLayout();
    var lvl = LEVELS[selectedLevel];
    shiftTime = 0;
    shiftDuration = lvl.duration;
    shiftEarned = 0;
    shiftGoal = lvl.goal;
    spawnTimer = 1.2;
    selectedPartyIdx = -1;
    comboCount = 0;
    lastActionKind = '';

    chef.x = W * 0.5;
    chef.y = layout.floorY + layout.floorH * 0.5;
    chef.tx = chef.x;
    chef.ty = chef.y;
    chef.speed = 260 + (save.shoes - 1) * 50;
    chef.hands = [];
    chef.actionQueue = [];

    counter = [null, null, null];
    queue = [];
    toasts = [];
    floaters = [];

    tables = [];
    for (var i = 0; i < layout.tables.length; i++) {
      tables.push({
        id: i,
        state: 'empty',
        party: null,
        dishId: 0,
        timer: 0,
        patience: lvl.patience,
        maxPatience: lvl.patience,
        hearts: 3
      });
    }

    spawnParty();
    state = 'play';
    ovMenu.className = 'ov';
    ovPause.className = 'ov';
    ovEnd.className = 'ov';
    btnPause.style.display = 'block';
    draw();
    if (soundOn) {
      initAudio();
      startMusic();
    }
  }

  function spawnParty() {
    if (queue.length >= 3) return;
    var lvl = LEVELS[selectedLevel];
    var buddy = BUDDIES[nextPartyId % BUDDIES.length];
    var size = (nextPartyId % 2 === 0) ? 2 : 1;
    queue.push({
      id: nextPartyId++,
      size: size,
      buddy: buddy,
      patience: lvl.patience + 4,
      maxPatience: lvl.patience + 4
    });
  }

  function enqueueChefAction(tx, ty, fn) {
    chef.actionQueue.push({ tx: tx, ty: ty, fn: fn });
  }

  function registerCombo(kind, x, y) {
    if (lastActionKind === kind) {
      comboCount++;
      if (comboCount >= 2) {
        var bonus = comboCount * 5;
        shiftEarned += bonus;
        addFloater(x, y - 24, 'Super Combo x' + comboCount + ' +$' + bonus, '#0288d1');
      }
    } else {
      lastActionKind = kind;
      comboCount = 1;
    }
  }

  function handleTap(px, py) {
    if (state !== 'play') return;
    initAudio();

    for (var d = 0; d < queue.length; d++) {
      var slot = layout.doorSlots[d];
      if (slot && px >= slot.x && px <= slot.x + slot.w && py >= slot.y && py <= slot.y + slot.h) {
        selectedPartyIdx = (selectedPartyIdx === d) ? -1 : d;
        sfxTap();
        return;
      }
    }

    var cf = layout.coffeeRect;
    if (px >= cf.x && px <= cf.x + cf.w && py >= cf.y && py <= cf.y + cf.h) {
      sfxTap();
      enqueueChefAction(cf.x + cf.w * 0.5, cf.y + cf.h + 18, function() {
        if (chef.hands.length < 2) {
          chef.hands.push({ kind: 'coffee', dishId: -1 });
          addToast('Yummy juice ready! Tap a table');
        } else {
          addToast('Hands full!');
        }
      });
      return;
    }

    var tr = layout.trashRect;
    if (px >= tr.x && px <= tr.x + tr.w && py >= tr.y && py <= tr.y + tr.h) {
      sfxTap();
      enqueueChefAction(tr.x + tr.w * 0.5, tr.y + tr.h + 18, function() {
        if (chef.hands.length > 0) {
          chef.hands = [];
          addToast('Hands all clean!');
        }
      });
      return;
    }

    for (var s = 0; s < 3; s++) {
      var cs = layout.counterSlots[s];
      if (px >= cs.x && px <= cs.x + cs.w && py >= cs.y && py <= cs.y + cs.h) {
        (function(slotIdx) {
          sfxTap();
          enqueueChefAction(cs.x + cs.w * 0.5, cs.y + cs.h + 18, function() {
            var item = counter[slotIdx];
            if (item && item.ready && chef.hands.length < 2) {
              chef.hands.push({ kind: 'dish', dishId: item.dishId });
              counter[slotIdx] = null;
              sfxTap();
            } else if (item && !item.ready) {
              addToast('Baking in oven...');
            } else if (chef.hands.length >= 2) {
              addToast('Hands full! Serve a table');
            }
          });
        })(s);
        return;
      }
    }

    for (var t = 0; t < layout.tables.length; t++) {
      var lt = layout.tables[t];
      var dx = px - lt.cx;
      var dy = py - lt.cy;
      if (dx * dx + dy * dy <= (lt.r + 16) * (lt.r + 16)) {
        (function(tableIdx) {
          var tbl = tables[tableIdx];
          sfxTap();

          if (tbl.state === 'empty') {
            var pIdx = selectedPartyIdx;
            if (pIdx < 0 && queue.length > 0) pIdx = 0;
            if (pIdx >= 0 && queue[pIdx]) {
              var party = queue.splice(pIdx, 1)[0];
              selectedPartyIdx = -1;
              tbl.state = 'deciding';
              tbl.party = party;
              tbl.timer = 1.8;
              tbl.maxPatience = LEVELS[selectedLevel].patience;
              tbl.patience = tbl.maxPatience;
              tbl.hearts = 3;
              registerCombo('seat', lt.cx, lt.cy);
              addFloater(lt.cx, lt.cy - 20, 'Welcome!', '#2e7d32');
            } else {
              addToast('Tap cute friends below first!');
            }
            return;
          }

          enqueueChefAction(lt.cx, lt.cy + lt.r * 0.7, function() {
            var cur = tables[tableIdx];
            if (cur.state === 'ordering') {
              var openSlot = -1;
              for (var k = 0; k < 3; k++) {
                if (!counter[k]) { openSlot = k; break; }
              }
              if (openSlot === -1) {
                addToast('Oven counter is full!');
                return;
              }
              var lvl = LEVELS[selectedLevel];
              var cookSpd = 1 + (save.stove - 1) * 0.22;
              counter[openSlot] = {
                dishId: cur.dishId,
                ready: false,
                progress: 0,
                total: lvl.cookTime / cookSpd
              };
              cur.state = 'waiting';
              cur.patience = Math.min(cur.maxPatience, cur.patience + 7);
              sfxOrder();
              registerCombo('order', lt.cx, lt.cy);
              addFloater(lt.cx, lt.cy - 20, DISHES[cur.dishId].name + '!', '#e65100');
              return;
            }

            if ((cur.state === 'waiting' || cur.state === 'ordering' || cur.state === 'deciding') && chef.hands.length > 0) {
              for (var h = 0; h < chef.hands.length; h++) {
                if (chef.hands[h].kind === 'coffee') {
                  chef.hands.splice(h, 1);
                  var boost = 12 + (save.coffee - 1) * 4;
                  cur.patience = Math.min(cur.maxPatience, cur.patience + boost);
                  sfxServe();
                  addFloater(lt.cx, lt.cy - 20, 'Happy Hearts!', '#2e7d32');
                  return;
                }
              }
            }

            if (cur.state === 'waiting') {
              for (var h2 = 0; h2 < chef.hands.length; h2++) {
                if (chef.hands[h2].kind === 'dish' && chef.hands[h2].dishId === cur.dishId) {
                  chef.hands.splice(h2, 1);
                  cur.state = 'eating';
                  cur.timer = LEVELS[selectedLevel].eatTime;
                  sfxServe();
                  registerCombo('serve', lt.cx, lt.cy);
                  addFloater(lt.cx, lt.cy - 20, 'Yummy!', '#e65100');
                  return;
                }
              }
              addToast('Wants ' + DISHES[cur.dishId].name + '!');
              return;
            }

            if (cur.state === 'dirty') {
              cur.state = 'empty';
              cur.party = null;
              sfxCash();
              registerCombo('bus', lt.cx, lt.cy);
              addFloater(lt.cx, lt.cy - 20, 'Sparkling!', '#0288d1');
              return;
            }
          });
        })(t);
        return;
      }
    }

    if (py >= layout.floorY && py <= layout.floorY + layout.floorH) {
      chef.actionQueue = [{ tx: px, ty: py, fn: null }];
    }
  }

  function update(rawDt) {
    var dt = rawDt * save.speedMul;
    animTime += dt;
    if (state !== 'play') return;

    var lvl = LEVELS[selectedLevel];
    shiftTime += dt;
    if (shiftTime >= shiftDuration) {
      finishShift();
      return;
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnParty();
      spawnTimer = lvl.spawnRate;
    }

    for (var q = queue.length - 1; q >= 0; q--) {
      queue[q].patience -= dt;
      if (queue[q].patience <= 0) {
        queue.splice(q, 1);
        if (selectedPartyIdx >= queue.length) selectedPartyIdx = -1;
        sfxAngry();
        addToast('Friends wandered off!');
      }
    }

    for (var s = 0; s < 3; s++) {
      var item = counter[s];
      if (item && !item.ready) {
        item.progress += dt;
        if (item.progress >= item.total) {
          item.ready = true;
          sfxCookDone();
        }
      }
    }

    if (chef.actionQueue.length > 0) {
      var act = chef.actionQueue[0];
      var dx = act.tx - chef.x;
      var dy = act.ty - chef.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 10) {
        chef.x = act.tx;
        chef.y = act.ty;
        chef.actionQueue.shift();
        if (act.fn) act.fn();
      } else {
        var step = chef.speed * dt;
        chef.x += (dx / dist) * Math.min(step, dist);
        chef.y += (dy / dist) * Math.min(step, dist);
      }
    }

    for (var t = 0; t < tables.length; t++) {
      var tbl = tables[t];
      var lt = layout.tables[t];
      if (tbl.state === 'deciding') {
        tbl.timer -= dt;
        if (tbl.timer <= 0) {
          tbl.state = 'ordering';
          tbl.dishId = Math.floor(Math.random() * DISHES.length);
          sfxOrder();
        }
      } else if (tbl.state === 'ordering' || tbl.state === 'waiting') {
        tbl.patience -= dt;
        if (tbl.patience <= 0) {
          tbl.hearts--;
          if (tbl.hearts > 0) {
            tbl.patience = tbl.maxPatience * 0.5;
            sfxAngry();
            addFloater(lt.cx, lt.cy - 20, 'Hungry!', '#d84315');
          } else {
            tbl.state = 'dirty';
            tbl.party = null;
            sfxAngry();
            addFloater(lt.cx, lt.cy - 20, 'Bye bye!', '#d84315');
          }
        }
      } else if (tbl.state === 'eating') {
        tbl.timer -= dt;
        if (tbl.timer <= 0) {
          var tipRatio = Math.max(0.25, tbl.patience / tbl.maxPatience);
          var basePay = 32 + selectedLevel * 8;
          var earned = Math.round(basePay + tipRatio * 20);
          shiftEarned += earned;
          tbl.state = 'dirty';
          sfxCash();
          addFloater(lt.cx, lt.cy - 20, '+$' + earned + '!', '#2e7d32');
        }
      }
    }

    for (var i = toasts.length - 1; i >= 0; i--) {
      toasts[i].t -= dt;
      if (toasts[i].t <= 0) toasts.splice(i, 1);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      floaters[f].t -= dt;
      floaters[f].y -= 26 * dt;
      if (floaters[f].t <= 0) floaters.splice(f, 1);
    }
  }

  function finishShift() {
    state = 'end';
    stopMusic();
    btnPause.style.display = 'none';

    save.bank += shiftEarned;
    var won = shiftEarned >= shiftGoal;
    if (won && selectedLevel + 1 >= save.unlocked && save.unlocked < TOTAL_LEVELS) {
      save.unlocked = selectedLevel + 2;
    }
    writeSave();

    document.getElementById('end-title').textContent = won ? 'Yay! Great Job!' : 'Time Up!';
    document.getElementById('end-sub').textContent = won
      ? 'Super star chef! Next stage unlocked!'
      : 'Good try! Upgrade toys or play again.';
    document.getElementById('st-chef').textContent = save.nick;
    document.getElementById('st-earned').textContent = '$' + shiftEarned;
    document.getElementById('st-goal').textContent = '$' + shiftGoal;
    document.getElementById('st-bank').textContent = '$' + save.bank;

    var btnNext = document.getElementById('btn-next');
    if (won && selectedLevel < TOTAL_LEVELS - 1) {
      btnNext.style.display = 'block';
    } else {
      btnNext.style.display = 'none';
    }

    ovEnd.className = 'ov show';
  }

  function draw() {
    var lvl = LEVELS[selectedLevel];
    ctx.fillStyle = lvl.bg;
    ctx.fillRect(0, 0, W, H);

    // Lightweight cloud
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    var cloudX = (animTime * 14) % (W + 120) - 60;
    ctx.beginPath();
    ctx.arc(cloudX, layout.hudY + 18, 20, 0, Math.PI * 2);
    ctx.arc(cloudX + 20, layout.hudY + 15, 22, 0, Math.PI * 2);
    ctx.fill();

    // Top HUD Card
    var barW = Math.max(115, W - 180);
    ctx.fillStyle = '#fffde7';
    rr(10, layout.hudY - 2, barW + 14, 52, 12);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#5d4037';
    ctx.stroke();

    var timeLeft = Math.max(0, Math.ceil(shiftDuration - shiftTime));
    ctx.fillStyle = '#e65100';
    ctx.font = '800 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('$' + shiftEarned + ' / $' + shiftGoal, 18, layout.hudY + 13);

    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = timeLeft <= 12 ? '#d32f2f' : '#5d4037';
    ctx.fillText('Stage ' + (selectedLevel + 1) + '  |  ' + timeLeft + 's  |  ' + save.speedMul + 'x', 18, layout.hudY + 31);

    var pct = Math.min(1, shiftEarned / Math.max(1, shiftGoal));
    ctx.fillStyle = '#ffe082';
    rr(18, layout.hudY + 40, barW - 4, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#43a047';
    rr(18, layout.hudY + 40, (barW - 4) * pct, 6, 3);
    ctx.fill();

    // Kitchen Counter
    ctx.fillStyle = lvl.wall;
    rr(10, layout.kitchenY, W - 20, layout.kitchenH, 14);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5d4037';
    ctx.stroke();

    for (var s = 0; s < 3; s++) {
      var cs = layout.counterSlots[s];
      ctx.fillStyle = '#fff8e1';
      rr(cs.x, cs.y, cs.w, cs.h, 10);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#8d6e63';
      ctx.stroke();

      var item = counter[s];
      if (item) {
        var rDish = Math.min(cs.w, cs.h) * 0.28;
        drawDishIcon(item.dishId, cs.x + cs.w * 0.5, cs.y + cs.h * 0.4, rDish);
        if (item.ready) {
          ctx.strokeStyle = '#2e7d32';
          ctx.lineWidth = 3;
          rr(cs.x + 2, cs.y + 2, cs.w - 4, cs.h - 4, 9);
          ctx.stroke();
          ctx.fillStyle = '#2e7d32';
          ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('YUM!', cs.x + cs.w * 0.5, cs.y + cs.h - 9);
        } else {
          var pRatio = Math.min(1, item.progress / item.total);
          ctx.fillStyle = '#ffe082';
          ctx.fillRect(cs.x + 8, cs.y + cs.h - 12, cs.w - 16, 6);
          ctx.fillStyle = '#ff7043';
          ctx.fillRect(cs.x + 8, cs.y + cs.h - 12, (cs.w - 16) * pRatio, 6);
        }
      } else {
        ctx.fillStyle = '#a1887f';
        ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('OVEN', cs.x + cs.w * 0.5, cs.y + cs.h * 0.52);
      }
    }

    var cf = layout.coffeeRect;
    ctx.fillStyle = '#fff59d';
    rr(cf.x, cf.y, cf.w, cf.h, 10);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#f57f17';
    ctx.stroke();
    ctx.fillStyle = '#e65100';
    ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JUICE', cf.x + cf.w * 0.5, cf.y + cf.h * 0.52);

    var tr = layout.trashRect;
    ctx.fillStyle = '#ffcdd2';
    rr(tr.x, tr.y, tr.w, tr.h, 10);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e53935';
    ctx.stroke();
    ctx.fillStyle = '#c62828';
    ctx.fillText('BIN', tr.x + tr.w * 0.5, tr.y + tr.h * 0.52);

    // Draw cached dining floor
    buildFloorCache(lvl);
    if (floorCache.canvas) {
      ctx.save();
      rr(10, layout.floorY, W - 20, layout.floorH, 16);
      ctx.clip();
      ctx.drawImage(floorCache.canvas, 10, layout.floorY);
      ctx.restore();
    } else {
      ctx.fillStyle = lvl.floor1;
      rr(10, layout.floorY, W - 20, layout.floorH, 16);
      ctx.fill();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5d4037';
    rr(10, layout.floorY, W - 20, layout.floorH, 16);
    ctx.stroke();

    for (var t = 0; t < layout.tables.length; t++) {
      var lt = layout.tables[t];
      var tbl = tables[t];
      if (!tbl) continue;

      ctx.fillStyle = '#8d6e63';
      ctx.beginPath();
      ctx.arc(lt.cx - lt.r - 10, lt.cy, 13, 0, Math.PI * 2);
      ctx.arc(lt.cx + lt.r + 10, lt.cy, 13, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = tbl.state === 'empty' ? '#fffde7' : '#ffffff';
      ctx.beginPath();
      ctx.arc(lt.cx, lt.cy, lt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = tbl.state === 'ordering' ? '#ffb300' : (tbl.state === 'dirty' ? '#ff7043' : '#6d4c41');
      ctx.stroke();

      if (tbl.party) {
        drawBuddyFace(tbl.party.buddy, lt.cx - lt.r - 10, lt.cy, 11);
        if (tbl.party.size > 1) {
          drawBuddyFace(tbl.party.buddy, lt.cx + lt.r + 10, lt.cy, 11);
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (tbl.state === 'empty') {
        ctx.fillStyle = '#8d6e63';
        ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('Table ' + (t + 1), lt.cx, lt.cy);
      } else if (tbl.state === 'deciding') {
        ctx.fillStyle = '#6d4c41';
        ctx.font = '800 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('Reading...', lt.cx, lt.cy);
      } else if (tbl.state === 'ordering') {
        drawDishIcon(tbl.dishId, lt.cx, lt.cy - 6, 13);
        ctx.fillStyle = '#e65100';
        ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('ORDER!', lt.cx, lt.cy + 16);
      } else if (tbl.state === 'waiting') {
        drawDishIcon(tbl.dishId, lt.cx, lt.cy - 6, 13);
        ctx.fillStyle = '#3e2723';
        ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText(DISHES[tbl.dishId].name, lt.cx, lt.cy + 16);
      } else if (tbl.state === 'eating') {
        ctx.fillStyle = '#2e7d32';
        ctx.font = '800 13px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('NOM NOM!', lt.cx, lt.cy);
      } else if (tbl.state === 'dirty') {
        ctx.fillStyle = '#d84315';
        ctx.font = '800 12px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.fillText('CLEAN!', lt.cx, lt.cy);
      }

      if (tbl.state === 'ordering' || tbl.state === 'waiting') {
        var pPct = Math.max(0, tbl.patience / tbl.maxPatience);
        var bw = lt.r * 1.5;
        ctx.fillStyle = '#5d4037';
        rr(lt.cx - bw * 0.5 - 1, lt.cy - lt.r - 15, bw + 2, 8, 4);
        ctx.fill();
        ctx.fillStyle = pPct > 0.4 ? '#66bb6a' : '#ff7043';
        rr(lt.cx - bw * 0.5, lt.cy - lt.r - 14, bw * pPct, 6, 3);
        ctx.fill();
      }
    }

    if (state === 'play' || state === 'pause') {
      var bob = Math.sin(animTime * 8) * 2;
      ctx.fillStyle = 'rgba(93, 64, 55, 0.25)';
      ctx.beginPath();
      ctx.ellipse(chef.x, chef.y + 18, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe0b2';
      ctx.beginPath();
      ctx.arc(chef.x, chef.y + bob, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#5d4037';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(chef.x - 6, chef.y - 14 + bob, 7, 0, Math.PI * 2);
      ctx.arc(chef.x + 6, chef.y - 14 + bob, 7, 0, Math.PI * 2);
      ctx.arc(chef.x, chef.y - 17 + bob, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3e2723';
      ctx.beginPath();
      ctx.arc(chef.x - 5, chef.y - 1 + bob, 2.2, 0, Math.PI * 2);
      ctx.arc(chef.x + 5, chef.y - 1 + bob, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8a80';
      ctx.beginPath();
      ctx.arc(chef.x - 8, chef.y + 3 + bob, 2.5, 0, Math.PI * 2);
      ctx.arc(chef.x + 8, chef.y + 3 + bob, 2.5, 0, Math.PI * 2);
      ctx.fill();

      for (var h = 0; h < chef.hands.length; h++) {
        var hx = chef.x + (h === 0 ? -22 : 22);
        var hy = chef.y + bob;
        var handItem = chef.hands[h];
        if (handItem.kind === 'coffee') {
          ctx.fillStyle = '#ffca28';
          ctx.beginPath();
          ctx.arc(hx, hy, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#5d4037';
          ctx.stroke();
        } else {
          drawDishIcon(handItem.dishId, hx, hy, 10);
        }
      }
    }

    ctx.fillStyle = lvl.wall;
    rr(10, layout.doorY, W - 20, layout.doorH, 14);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5d4037';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CUTE FRIENDS WAITING (TAP FRIEND THEN TABLE)', 18, layout.doorY + 13);

    for (var q = 0; q < queue.length; q++) {
      var ds = layout.doorSlots[q];
      var party = queue[q];
      var isSel = (selectedPartyIdx === q);
      ctx.fillStyle = isSel ? '#fff59d' : '#fff8e1';
      rr(ds.x, ds.y, ds.w, ds.h, 10);
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ff7043' : '#8d6e63';
      ctx.lineWidth = isSel ? 3.5 : 2;
      ctx.stroke();

      var cxP = ds.x + ds.w * 0.5;
      var cyP = ds.y + ds.h * 0.46;
      if (party.size > 1) {
        drawBuddyFace(party.buddy, cxP - 13, cyP, 11);
        drawBuddyFace(party.buddy, cxP + 13, cyP, 11);
      } else {
        drawBuddyFace(party.buddy, cxP, cyP, 12);
      }

      var qp = Math.max(0, party.patience / party.maxPatience);
      ctx.fillStyle = '#d7ccc8';
      rr(ds.x + 8, ds.y + ds.h - 10, ds.w - 16, 6, 3);
      ctx.fill();
      ctx.fillStyle = qp > 0.35 ? '#66bb6a' : '#ff7043';
      rr(ds.x + 8, ds.y + ds.h - 10, (ds.w - 16) * qp, 6, 3);
      ctx.fill();
    }

    for (var f = 0; f < floaters.length; f++) {
      var fl = floaters[f];
      ctx.fillStyle = fl.color;
      ctx.font = '800 15px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fl.text, fl.x, fl.y);
    }

    for (var ti = 0; ti < toasts.length; ti++) {
      var ty = layout.floorY + 20 + ti * 30;
      ctx.fillStyle = '#fffde7';
      rr(W * 0.5 - 125, ty - 13, 250, 26, 10);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ff7043';
      ctx.stroke();
      ctx.fillStyle = '#3e2723';
      ctx.font = '800 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(toasts[ti].text, W * 0.5, ty);
    }
  }

  function syncSpeedButtons() {
    var pairs = [
      ['spd-slow', 'pspd-slow', 1.0],
      ['spd-med', 'pspd-med', 1.5],
      ['spd-fast', 'pspd-fast', 2.0]
    ];
    for (var i = 0; i < pairs.length; i++) {
      var active = Math.abs(save.speedMul - pairs[i][2]) < 0.05;
      var b1 = document.getElementById(pairs[i][0]);
      var b2 = document.getElementById(pairs[i][1]);
      if (b1) b1.className = 'spd-btn' + (active ? ' sel' : '');
      if (b2) b2.className = 'spd-btn' + (active ? ' sel' : '');
    }
  }

  function setSpeed(mul) {
    save.speedMul = mul;
    writeSave();
    syncSpeedButtons();
    sfxTap();
    if (soundOn && state === 'play') {
      startMusic();
    }
    draw();
  }

  document.getElementById('spd-slow').addEventListener('click', function() { setSpeed(1.0); });
  document.getElementById('spd-med').addEventListener('click', function() { setSpeed(1.5); });
  document.getElementById('spd-fast').addEventListener('click', function() { setSpeed(2.0); });
  document.getElementById('pspd-slow').addEventListener('click', function() { setSpeed(1.0); });
  document.getElementById('pspd-med').addEventListener('click', function() { setSpeed(1.5); });
  document.getElementById('pspd-fast').addEventListener('click', function() { setSpeed(2.0); });

  function refreshMenuUI() {
    nickInput.value = save.nick;
    unlockedLbl.textContent = String(save.unlocked);
    totalLvlsLbl.textContent = String(TOTAL_LEVELS);
    bankLbl.textContent = String(save.bank);
    syncSpeedButtons();

    var lvl = LEVELS[selectedLevel];
    lvlDescEl.textContent = 'Stage ' + (selectedLevel + 1) + ': ' + lvl.name + ' · Goal $' + lvl.goal;

    lvlGrid.innerHTML = '';
    for (var i = 0; i < TOTAL_LEVELS; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl-btn' + (i === selectedLevel ? ' sel' : '') + (i + 1 > save.unlocked ? ' lock' : '');
      b.textContent = String(i + 1);
      (function(idx) {
        b.addEventListener('click', function() {
          if (idx + 1 > save.unlocked) return;
          selectedLevel = idx;
          sfxTap();
          refreshMenuUI();
        });
      })(i);
      lvlGrid.appendChild(b);
    }

    updateUpgradeBtn('shoes', save.shoes, 40);
    updateUpgradeBtn('stove', save.stove, 50);
    updateUpgradeBtn('coffee', save.coffee, 60);
  }

  function updateUpgradeBtn(key, lv, basePrice) {
    var btn = document.getElementById('upg-' + key);
    var lvEl = document.getElementById('lv-' + key);
    var prEl = document.getElementById('pr-' + key);
    lvEl.textContent = String(lv);
    if (lv >= 4) {
      btn.className = 'upg-btn maxed';
      prEl.textContent = 'MAX';
    } else {
      btn.className = 'upg-btn';
      prEl.textContent = '$' + (basePrice * lv);
    }
  }

  function buyUpgrade(key, basePrice) {
    var lv = save[key];
    if (lv >= 4) return;
    var cost = basePrice * lv;
    if (save.bank >= cost) {
      save.bank -= cost;
      save[key] = lv + 1;
      writeSave();
      initAudio();
      sfxCash();
      refreshMenuUI();
    }
  }

  document.getElementById('upg-shoes').addEventListener('click', function() { buyUpgrade('shoes', 40); });
  document.getElementById('upg-stove').addEventListener('click', function() { buyUpgrade('stove', 50); });
  document.getElementById('upg-coffee').addEventListener('click', function() { buyUpgrade('coffee', 60); });

  nickInput.addEventListener('input', function() {
    var v = nickInput.value.trim();
    save.nick = v.length > 0 ? v.slice(0, 16) : 'Chef Adi';
    writeSave();
  });

  document.getElementById('btn-start').addEventListener('click', function() {
    startShift(selectedLevel);
  });

  btnPause.addEventListener('click', function() {
    if (state === 'play') {
      state = 'pause';
      stopMusic();
      syncSpeedButtons();
      ovPause.className = 'ov show';
    }
  });

  document.getElementById('btn-resume').addEventListener('click', function() {
    if (state === 'pause') {
      state = 'play';
      ovPause.className = 'ov';
      if (soundOn) startMusic();
    }
  });

  function goMenu() {
    state = 'menu';
    stopMusic();
    btnPause.style.display = 'none';
    ovPause.className = 'ov';
    ovEnd.className = 'ov';
    refreshMenuUI();
    ovMenu.className = 'ov show';
  }

  document.getElementById('btn-quit').addEventListener('click', goMenu);
  document.getElementById('btn-home').addEventListener('click', goMenu);
  document.getElementById('btn-retry').addEventListener('click', function() {
    startShift(selectedLevel);
  });
  document.getElementById('btn-next').addEventListener('click', function() {
    if (selectedLevel < TOTAL_LEVELS - 1) {
      startShift(selectedLevel + 1);
    } else {
      goMenu();
    }
  });

  document.addEventListener('visibilitychange', function() {
    if (document.hidden && state === 'play') {
      state = 'pause';
      stopMusic();
      syncSpeedButtons();
      ovPause.className = 'ov show';
    }
  });

  canvas.addEventListener('touchstart', function(e) {
    e.preventDefault();
    if (e.touches && e.touches.length > 0) {
      handleTap(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  document.addEventListener('touchmove', function(e) {
    if (e.target && e.target.closest && e.target.closest('.ov')) {
      return;
    }
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('gesturestart', function(e) {
    e.preventDefault();
  });

  canvas.addEventListener('mousedown', function(e) {
    handleTap(e.clientX, e.clientY);
  });

  window.addEventListener('resize', function() {
    computeLayout();
    draw();
  });

  var lastTs = 0;
  function tick(ts) {
    var now = ts || Date.now();
    if (!lastTs) lastTs = now;
    var rawDt = (now - lastTs) / 1000;
    lastTs = now;
    if (rawDt > 1 / 20) rawDt = 1 / 20;
    if (rawDt < 0) rawDt = 0;

    update(rawDt);
    draw();
  }

  function loop(ts) {
    tick(ts);
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(loop);
    }
  }

  setInterval(function() {
    if (Date.now() - lastTs > 90) {
      tick(Date.now());
    }
  }, 60);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function(reg) {
      try { reg.update(); } catch (e) {}
    }).catch(function() {});
    navigator.serviceWorker.ready.then(function() {
      offlineStatus.textContent = 'Ready to play offline';
    }).catch(function() {});
  }

  computeLayout();
  refreshMenuUI();
  draw();
  if (window.requestAnimationFrame) {
    window.requestAnimationFrame(loop);
  }
})();
