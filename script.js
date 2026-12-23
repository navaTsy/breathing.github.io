(function(){
  "use strict";

  var BOX_MIN = 3, BOX_MAX = 14;
  var SESSION_MINUTES = [1,2,3,5,10,15];
  var BAR_MAX = [62,86,112,138,152,138,112,86,62];
  var BAR_FLOOR_RATIO = 0.22;

  var STRINGS = {
    en: {
      modeBox:'Box', mode478:'4-7-8',
      session:'Session', phaseLength:'Phase length', unit:'s',
      ready:'Ready', complete:'Complete',
      inhale:'Inhale', hold:'Hold', exhale:'Exhale',
      timeLeft:'Time left',
      start:'Start', pause:'Pause', resume:'Resume', reset:'Reset',
      hint:'Follow the shape and breathe at your own pace.',
      min:function(n){ return n + ' min'; }
    },
    uk: {
      modeBox:'Квадрат', mode478:'4-7-8',
      session:'Тривалість', phaseLength:'Тривалість фази', unit:'с',
      ready:'Готово', complete:'Завершено',
      inhale:'Вдих', hold:'Затримка', exhale:'Видих',
      timeLeft:'Залишилось',
      start:'Почати', pause:'Пауза', resume:'Продовжити', reset:'Скинути',
      hint:'Слідуйте за рухом і дихайте у своєму темпі.',
      min:function(n){ return n + ' хв'; }
    }
  };

  var $ = function(id){ return document.getElementById(id); };
  var langBtns = Array.prototype.slice.call(document.querySelectorAll('.langBtn'));
  var themeToggle = $('themeToggle');
  var soundToggle = $('soundToggle');
  var modeBtns = Array.prototype.slice.call(document.querySelectorAll('.modeBtn'));

  var settingsBox = $('settingsBox');
  var settings478 = $('settings478');
  var lblSession = $('lblSession');
  var lblPhase = $('lblPhase');
  var lbl478Session = $('lbl478Session');
  var boxSession = $('boxSession');
  var s478Session = $('s478Session');
  var phaseMinus = $('phaseMinus');
  var phasePlus = $('phasePlus');
  var phaseVal = $('phaseVal');

  var lblRemaining = $('lblRemaining');
  var bigClock = $('bigClock');
  var barsWrap = $('barsWrap');
  var phaseName = $('phaseName');
  var phaseNum = $('phaseNum');
  var liveRegion = $('liveRegion');

  var startBtn = $('startBtn');
  var pauseBtn = $('pauseBtn');
  var resetBtn = $('resetBtn');
  var hintText = $('hintText');

  // scenery: sun rays (triangles) and stars (4-point shapes)

  (function buildRays(){
    var rays = $('rays');
    var COUNT = 12;
    for (var i = 0; i < COUNT; i++){
      var r = document.createElement('span');
      r.className = 'ray';
      r.style.setProperty('--a', (i * (360 / COUNT)) + 'deg');
      r.style.setProperty('--rh', 'calc(var(--S) * ' + (i % 2 === 0 ? '.34' : '.22') + ')');
      rays.appendChild(r);
    }
  })();

  (function buildStars(){
    var box = $('stars');
    var seed = 7;
    function rnd(){ seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < 46; i++){
      var st = document.createElement('span');
      st.className = 'star';
      var size = 5 + Math.round(rnd() * 9);
      st.style.width = size + 'px';
      st.style.height = size + 'px';
      st.style.left = (rnd() * 100) + '%';
      st.style.top = (rnd() * 100) + '%';
      st.style.animationDelay = (-rnd() * 4) + 's';
      st.style.animationDuration = (3 + rnd() * 3) + 's';
      box.appendChild(st);
    }
  })();


  // language / theme / sound   (brand text is fixed English, never translated)

  var lang = 'uk';
  var dark = false;
  var soundOn = true;
  function T(){ return STRINGS[lang]; }

  langBtns.forEach(function(btn){
    btn.addEventListener('click', function(){
      lang = btn.dataset.lang;
      langBtns.forEach(function(b){ b.classList.toggle('active', b === btn); });
      renderStrings();
    });
  });

  themeToggle.addEventListener('click', function(){
    dark = !dark;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    themeToggle.setAttribute('aria-checked', String(dark));
  });

  soundToggle.addEventListener('click', function(){
    soundOn = !soundOn;
    soundToggle.setAttribute('aria-checked', String(soundOn));
  });

  function fillSelect(sel, values, formatFn){
    var prev = sel.value;
    sel.innerHTML = '';
    values.forEach(function(v){
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = formatFn(v);
      sel.appendChild(opt);
    });
    if (prev && values.indexOf(parseInt(prev,10)) !== -1) sel.value = prev;
    else sel.value = '3';
  }

  function renderStrings(){
    var t = T();
    document.documentElement.lang = lang;
    modeBtns.forEach(function(b){
      b.textContent = b.dataset.mode === 'box' ? t.modeBox : t.mode478;
    });
    lblSession.textContent = t.session;
    lblPhase.textContent = t.phaseLength;
    lbl478Session.textContent = t.session;
    lblRemaining.textContent = t.timeLeft;
    fillSelect(boxSession, SESSION_MINUTES, t.min);
    fillSelect(s478Session, SESSION_MINUTES, t.min);
    startBtn.textContent = t.start;
    pauseBtn.textContent = status === 'paused' ? t.resume : t.pause;
    resetBtn.textContent = t.reset;
    hintText.textContent = t.hint;
    refreshIdleDisplay();
  }


  // phase-length stepper (box mode only)

  var boxPhaseSec = 4;
  function renderPhaseVal(){ phaseVal.textContent = pad2(boxPhaseSec); }
  phaseMinus.addEventListener('click', function(){
    if (boxPhaseSec > BOX_MIN){ boxPhaseSec--; renderPhaseVal(); if (status==='idle') updateClockPreview(); }
  });
  phasePlus.addEventListener('click', function(){
    if (boxPhaseSec < BOX_MAX){ boxPhaseSec++; renderPhaseVal(); if (status==='idle') updateClockPreview(); }
  });

 
  // mode switching

  var mode = 'box';
  modeBtns.forEach(function(btn){
    btn.addEventListener('click', function(){
      if (status !== 'idle' && status !== 'complete') return;
      mode = btn.dataset.mode;
      modeBtns.forEach(function(b){
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-selected', String(b === btn));
      });
      settingsBox.hidden = mode !== 'box';
      settings478.hidden = mode !== '478';
      status = 'idle';
      refreshIdleDisplay();
      updateClockPreview();
    });
  });

  [boxSession, s478Session].forEach(function(sel){
    sel.addEventListener('change', function(){ if (status === 'idle') updateClockPreview(); });
  });


  // bars (breath visualization) — driven every frame

  (function buildBars(){
    BAR_MAX.forEach(function(max){
      var el = document.createElement('span');
      el.className = 'bar';
      el.style.height = Math.round(max * BAR_FLOOR_RATIO) + 'px';
      barsWrap.appendChild(el);
    });
  })();
  var barEls = Array.prototype.slice.call(barsWrap.querySelectorAll('.bar'));

  function easeInOutSine(t){ return -(Math.cos(Math.PI * t) - 1) / 2; }

  function setBarsFraction(frac, kind){
    var f = Math.max(0, Math.min(1, frac));
    for (var i=0;i<barEls.length;i++){
      var max = BAR_MAX[i];
      var floor = max * BAR_FLOOR_RATIO;
      var h = floor + (max - floor) * f;
      barEls[i].style.height = h + 'px';
      barEls[i].classList.toggle('c2', kind === 'hold');
    }
  }
  function resetBarsVisual(){
    for (var i=0;i<barEls.length;i++){
      barEls[i].style.height = Math.round(BAR_MAX[i] * BAR_FLOOR_RATIO) + 'px';
      barEls[i].classList.remove('c2');
    }
  }

  function announce(text){ liveRegion.textContent = text; }
  function pad2(n){ return (n < 10 ? '0' : '') + n; }

  function setPhaseName(key, kind){
    var t = T();
    phaseName.textContent = t[key] || key;
    phaseName.className = 'phaseName' + (kind === 'breathe' ? ' kind-breathe' : (kind === 'hold' ? ' kind-hold' : ''));
    announce(phaseName.textContent);
  }

  function refreshIdleDisplay(){
    if (status === 'idle'){
      setPhaseName('ready', 'idle');
      phaseNum.textContent = '';
      resetBarsVisual();
    } else if (status === 'complete'){
      setPhaseName('complete', 'idle');
      phaseNum.textContent = '';
      resetBarsVisual();
    }
  }


  // synthesized cue sounds (no external audio, no voice)

  var audioCtx = null;
  function ensureAudio(){
    if (!audioCtx){
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function playCue(kind){
    if (!soundOn) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try{
      var freq = kind === 'in' ? 600 : (kind === 'out' ? 420 : 500);
      var t0 = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.25);
    }catch(e){ /* audio is a non-essential enhancement */ }
  }


  // phase engine

  var status = 'idle'; // idle | running | paused | complete
  var rafId = null;
  var lastShownSessionSec = null;
  var lastShownPhaseSec = null;

  var state = {
    phases:[], phaseIndex:0, phaseStart:0, phaseDuration:0, phaseElapsedAtPause:0,
    sessionStart:0, sessionDurationMs:0, sessionElapsedAtPause:0,
    holdBaseFrac:0
  };

  function buildBoxPhases(){
    var d = boxPhaseSec * 1000;
    return [
      { key:'inhale', dur:d, dir:'in', kind:'breathe', cue:'in' },
      { key:'hold', dur:d, kind:'hold', cue:'hold', holdAfter:'in' },
      { key:'exhale', dur:d, dir:'out', kind:'breathe', cue:'out' },
      { key:'hold', dur:d, kind:'hold', cue:'hold', holdAfter:'out' }
    ];
  }
  function build478Phases(){
    return [
      { key:'inhale', dur:4000, dir:'in', kind:'breathe', cue:'in' },
      { key:'hold', dur:7000, kind:'hold', cue:'hold', holdAfter:'in' },
      { key:'exhale', dur:8000, dir:'out', kind:'breathe', cue:'out' }
    ];
  }

  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function formatClock(ms){
    var totalSec = Math.max(0, Math.round(ms / 1000));
    return pad(Math.floor(totalSec / 60)) + ':' + pad(totalSec % 60);
  }
  function updateClockPreview(){
    var minutes = mode === 'box' ? parseInt(boxSession.value,10) : parseInt(s478Session.value,10);
    bigClock.textContent = formatClock((minutes || 3) * 60000);
  }

  function beginPhase(idx){
    var p = state.phases[idx];
    state.phaseIndex = idx;
    state.phaseStart = Date.now();
    state.phaseDuration = p.dur;
    setPhaseName(p.key, p.kind);
    lastShownPhaseSec = null;
    if (p.kind === 'hold'){
      state.holdBaseFrac = p.holdAfter === 'in' ? 1 : 0;
      setBarsFraction(state.holdBaseFrac, 'hold');
    }
    playCue(p.cue);
  }

  function advancePhase(){
    var next = (state.phaseIndex + 1) % state.phases.length;
    if (Date.now() - state.sessionStart >= state.sessionDurationMs){
      finishSession();
      return;
    }
    beginPhase(next);
  }

  function frame(){
    if (status !== 'running') return;
    var now = Date.now();

    var remaining = Math.max(0, state.sessionDurationMs - (now - state.sessionStart));
    var sessionSec = Math.ceil(remaining / 1000);
    if (sessionSec !== lastShownSessionSec){ lastShownSessionSec = sessionSec; bigClock.textContent = formatClock(remaining); }

    var p = state.phases[state.phaseIndex];
    var elapsed = now - state.phaseStart;
    var t = Math.min(1, elapsed / state.phaseDuration);

    var remainingPhaseSec = Math.ceil(Math.max(0, state.phaseDuration - elapsed) / 1000);
    if (remainingPhaseSec !== lastShownPhaseSec){ lastShownPhaseSec = remainingPhaseSec; phaseNum.textContent = pad2(remainingPhaseSec); }

    if (p.kind === 'breathe'){
      var eased = easeInOutSine(t);
      var frac = p.dir === 'in' ? eased : (1 - eased);
      setBarsFraction(frac, 'breathe');
    } else {
      var wobble = Math.sin(now / 450) * 0.035;
      setBarsFraction(state.holdBaseFrac + wobble, 'hold');
    }

    if (elapsed >= state.phaseDuration) advancePhase();

    rafId = requestAnimationFrame(frame);
  }

  function setSettingsDisabled(disabled){
    modeBtns.forEach(function(b){ b.disabled = disabled; });
    boxSession.disabled = disabled;
    s478Session.disabled = disabled;
    phaseMinus.disabled = disabled;
    phasePlus.disabled = disabled;
  }

  function start(){
    ensureAudio();
    status = 'running';
    lastShownSessionSec = null;
    lastShownPhaseSec = null;
    setSettingsDisabled(true);
    startBtn.hidden = true;
    pauseBtn.hidden = false;
    resetBtn.hidden = false;
    pauseBtn.textContent = T().pause;

    state.phases = mode === 'box' ? buildBoxPhases() : build478Phases();
    state.sessionStart = Date.now();
    var minutes = mode === 'box' ? parseInt(boxSession.value,10) : parseInt(s478Session.value,10);
    state.sessionDurationMs = (minutes || 3) * 60000;
    beginPhase(0);

    rafId = requestAnimationFrame(frame);
  }

  function pause(){
    if (status !== 'running') return;
    status = 'paused';
    if (rafId) cancelAnimationFrame(rafId);
    var now = Date.now();
    state.phaseElapsedAtPause = now - state.phaseStart;
    state.sessionElapsedAtPause = now - state.sessionStart;
    pauseBtn.textContent = T().resume;
  }

  function resume(){
    if (status !== 'paused') return;
    status = 'running';
    var now = Date.now();
    state.phaseStart = now - state.phaseElapsedAtPause;
    state.sessionStart = now - state.sessionElapsedAtPause;
    pauseBtn.textContent = T().pause;
    rafId = requestAnimationFrame(frame);
  }

  function finishSession(){
    status = 'complete';
    if (rafId) cancelAnimationFrame(rafId);
    pauseBtn.hidden = true;
    resetBtn.hidden = true;
    resetBarsVisual();
    playCue('hold');
    startBtn.hidden = false;
    setSettingsDisabled(false);
    refreshIdleDisplay();
  }

  function stop(){
    status = 'idle';
    if (rafId) cancelAnimationFrame(rafId);
    pauseBtn.hidden = true;
    resetBtn.hidden = true;
    resetBarsVisual();
    startBtn.hidden = false;
    setSettingsDisabled(false);
    refreshIdleDisplay();
    updateClockPreview();
  }

  startBtn.addEventListener('click', function(){
    if (status === 'idle' || status === 'complete') start();
  });
  pauseBtn.addEventListener('click', function(){
    if (status === 'running') pause(); else if (status === 'paused') resume();
  });
  resetBtn.addEventListener('click', stop);

  document.addEventListener('keydown', function(e){
    var tag = document.activeElement.tagName;
    if (e.code === 'Space' && tag !== 'SELECT' && tag !== 'BUTTON'){
      e.preventDefault();
      if (status === 'idle' || status === 'complete') start();
      else if (status === 'running') pause();
      else if (status === 'paused') resume();
    }
  });

  renderPhaseVal();
  renderStrings();
  updateClockPreview();
})();
