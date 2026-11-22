/* भक्ति ट्यूब — पूजा (Pooja) tab.
 * A simple home-mandir: ring the ghanti, blow the shankh, light the diya and agarbatti, offer flowers,
 * do aarti (the thali circles while the bell rings in rhythm), and play the daily aartis.
 * Bell and conch are synthesised with the Web Audio API — no sound files, works offline.
 * Aarti songs play in a small locked YouTube player on this screen, so bells can ring along.
 * app.js calls window.BT_POOJA.open() / .close() when the tab is shown / left.
 */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);

  // Each aarti has backups: if a video is removed or blocked, the next one plays.
  const AARTIS = [
    { t: 'हनुमान चालीसा', s: 'Hanuman Chalisa', e: '🚩', ids: ['AETFvQonfV8', 'ET1ctADiFfg', 'bIN52UbeGE4'] },
    { t: 'ॐ जय जगदीश हरे', s: 'Om Jai Jagdish Hare', e: '🙏', ids: ['ILxQnzoy554', '9ehSskFl0HI', 'uOW2RRtJMp0'] },
    { t: 'लक्ष्मी जी की आरती', s: 'Om Jai Lakshmi Mata', e: '🪷', ids: ['KWlcoLVz89g', 'SVj9Njkgpn8', 'zdZ67AM47u8'] },
    { t: 'गणेश जी की आरती', s: 'Jai Ganesh Deva', e: '🐘', ids: ['Yuex2EnsGiY', 'mI83z5Se86s', 'hBxyStlsz2w'] },
    { t: 'शिव जी की आरती', s: 'Om Jai Shiv Omkara', e: '🔱', ids: ['AHQrgIz0WGg', 'KM4r40jDaac', 'YTm7mM_ltG0'] },
    { t: 'दुर्गा माँ की आरती', s: 'Ambe Tu Hai Jagdambe Kali', e: '🌺', ids: ['2RuB3sayguE', 'yergs8DU1ds', 'AD6eKACKhis'] },
    { t: 'कुंज बिहारी की आरती', s: 'Aarti Kunj Bihari Ki', e: '🦚', ids: ['v8Hasz1MlHo', 'CApODbt6oFs', '_O0etszYEas'] },
    { t: 'श्री राम स्तुति', s: 'Shri Ramchandra Kripalu', e: '🏹', ids: ['_nGygyx1UJk', '3lRt8gUSPB0', 'EiBdfBciDA0'] },
  ];

  // ── sound: temple bell (ghanti) and conch (shankh), synthesised ─────────────
  let ctx = null, master = null;
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor(); // keeps many bells from clipping
      master.connect(comp).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // A brass bell: inharmonic partials that ring and fade at different speeds, plus a short metallic strike.
  function bell(base = 620, vol = 0.6) {
    const ac = audio(); if (!ac) return;
    const now = ac.currentTime;
    const partials = [[0.5, 0.35, 4.5], [1, 1, 3.6], [1.183, 0.5, 2.8], [1.506, 0.45, 2.4], [2, 0.32, 1.9], [2.514, 0.22, 1.5], [2.662, 0.2, 1.3], [3.011, 0.14, 1.0], [4.166, 0.1, 0.7]];
    partials.forEach(([ratio, amp, decay]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = base * ratio * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp * vol * 0.22, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      o.connect(g).connect(master); o.start(now); o.stop(now + decay + 0.05);
    });
    // strike: a tiny burst of filtered noise
    const len = Math.floor(ac.sampleRate * 0.03), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const n = ac.createBufferSource(), bp = ac.createBiquadFilter(), ng = ac.createGain();
    n.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = base * 3; bp.Q.value = 2; ng.gain.value = vol * 0.25;
    n.connect(bp).connect(ng).connect(master); n.start(now);
  }
  // A conch: a reedy low tone that swells, holds and fades, with a gentle rise in pitch and vibrato.
  function shankh(dur = 2.6) {
    const ac = audio(); if (!ac) return;
    const now = ac.currentTime, f = 233;
    const out = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, now); lp.frequency.linearRampToValueAtTime(1800, now + 0.6); lp.Q.value = 1.2;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(0.32, now + 0.45);
    out.gain.setValueAtTime(0.32, now + dur - 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    lp.connect(out).connect(master);
    const vib = ac.createOscillator(), vibG = ac.createGain();
    vib.frequency.value = 5.2; vibG.gain.value = 2.2; vib.connect(vibG);
    [[1, 'sawtooth', 0.55], [2, 'triangle', 0.35], [3, 'sine', 0.15]].forEach(([h, type, amp]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f * h * 0.97, now); o.frequency.linearRampToValueAtTime(f * h, now + 0.5);
      vibG.connect(o.frequency); g.gain.value = amp;
      o.connect(g).connect(lp); o.start(now); o.stop(now + dur + 0.05);
    });
    vib.start(now); vib.stop(now + dur + 0.05);
  }

  // ── state & DOM ──────────────────────────────────────────────────────────────
  let built = false, root, aartiTimer = null, aartiStop = null, player = null, playerReady = false, cur = null, curIdx = 0;

  function build() {
    root = $('#view-pooja');
    root.innerHTML = `
      <div class="mandir" id="mandir">
        <div class="garland" aria-hidden="true">${'🌼'.repeat(9)}</div>
        <div class="om-wrap"><div class="halo"></div><div class="om">ॐ</div></div>
        <div class="petals" id="petals" aria-hidden="true"></div>
        <div class="altar-row">
          <div class="agarbatti" id="agarbatti" aria-label="अगरबत्ती">
            <span class="stick"></span><span class="stick s2"></span><span class="stick s3"></span>
            <div class="smoke"><i></i><i></i><i></i><i></i><i></i></div>
          </div>
          <div class="diya" id="diya" aria-label="दीया"><div class="flame"></div><div class="bowl"></div></div>
          <div class="bellwrap"><div class="ghanti" id="ghantiIcon">🔔</div></div>
        </div>
        <div class="thali" id="thali" aria-hidden="true"><div class="plate">🪔</div></div>
      </div>
      <div class="pj-actions">
        <button class="pj-btn" data-act="bell"><span>🔔</span>घंटी बजाएँ</button>
        <button class="pj-btn" data-act="shankh"><span>🐚</span>शंख बजाएँ</button>
        <button class="pj-btn" data-act="diya"><span>🪔</span><b class="lbl">दीया जलाएँ</b></button>
        <button class="pj-btn" data-act="agarbatti"><span class="stick-ic">${stickIcon()}</span><b class="lbl">अगरबत्ती जलाएँ</b></button>
        <button class="pj-btn" data-act="flowers"><span>🌸</span>फूल चढ़ाएँ</button>
        <button class="pj-btn big" data-act="aarti"><span>🙏</span><b class="lbl">आरती करें</b></button>
      </div>
      <div class="pj-player hidden" id="pjPlayer">
        <div class="pj-video"><div id="ytPooja"></div><div class="pj-shield"></div></div>
        <div class="pj-ctrl"><b id="pjNow"></b>
          <button id="pjToggle" aria-label="रोकें / चलाएँ">⏸</button><button id="pjClose" aria-label="बंद करें">✕</button></div>
      </div>
      <h2 class="pj-h">🎵 आरती और चालीसा</h2>
      <div class="pj-songs">${AARTIS.map((a, i) => `<button class="pj-song" data-i="${i}"><span class="e">${a.e}</span><span class="t">${a.t}<small>${a.s}</small></span><span class="play">▶</span></button>`).join('')}</div>
      <p class="pj-tip">घंटी, शंख, दीया, अगरबत्ती और फूल — बटन दबाएँ। आरती गाना चलते समय भी घंटी बजा सकते हैं। 🙏</p>`;
    root.querySelector('.pj-actions').addEventListener('click', onAction);
    root.querySelector('.pj-songs').addEventListener('click', (e) => { const b = e.target.closest('.pj-song'); if (b) playAarti(+b.dataset.i); });
    $('#pjToggle').addEventListener('click', togglePlay);
    $('#pjClose').addEventListener('click', stopSong);
    $('#ghantiIcon').addEventListener('click', () => ring());
    $('#diya').addEventListener('click', () => toggleDiya());
    $('#agarbatti').addEventListener('click', () => toggleAgarbatti());
    built = true;
  }
  function stickIcon() {
    return '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M7 22 L10 6 M12 22 L12 5 M17 22 L14 6" stroke="#7a3b12" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="5" r="1.6" fill="#ff7a1a"/><circle cx="12" cy="4" r="1.6" fill="#ff7a1a"/><circle cx="14" cy="5" r="1.6" fill="#ff7a1a"/></svg>';
  }

  // ── actions ──────────────────────────────────────────────────────────────────
  function ring() {
    bell(600 + Math.random() * 60);
    const g = $('#ghantiIcon'); g.classList.remove('swing'); void g.offsetWidth; g.classList.add('swing');
    navigator.vibrate?.(30);
  }
  function setLabel(act, text, on) {
    const b = root.querySelector(`[data-act="${act}"]`);
    b.querySelector('.lbl').textContent = text; b.classList.toggle('on', on);
  }
  function toggleDiya(force) {
    const d = $('#diya'), on = force ?? !d.classList.contains('lit');
    d.classList.toggle('lit', on);
    setLabel('diya', on ? 'दीया बुझाएँ' : 'दीया जलाएँ', on);
  }
  function toggleAgarbatti(force) {
    const a = $('#agarbatti'), on = force ?? !a.classList.contains('lit');
    a.classList.toggle('lit', on);
    setLabel('agarbatti', on ? 'अगरबत्ती बुझाएँ' : 'अगरबत्ती जलाएँ', on);
  }
  function flowers() {
    const box = $('#petals'), kinds = ['🌸', '🌼', '🌺', '🏵️', '🌹'];
    for (let i = 0; i < 22; i++) {
      const p = document.createElement('span');
      p.textContent = kinds[i % kinds.length];
      p.style.left = Math.random() * 100 + '%';
      p.style.animationDelay = Math.random() * 0.9 + 's';
      p.style.animationDuration = 2.2 + Math.random() * 1.6 + 's';
      p.style.fontSize = 18 + Math.random() * 16 + 'px';
      box.appendChild(p);
      setTimeout(() => p.remove(), 4800);
    }
    bell(780, 0.35);
  }
  // Aarti: light the diya and agarbatti, circle the thali, ring the bell in rhythm (~45 s), shankh at start and end.
  function startAarti() {
    if (aartiTimer) return stopAarti();
    toggleDiya(true); toggleAgarbatti(true);
    $('#mandir').classList.add('aarti');
    setLabel('aarti', 'आरती रोकें', true);
    shankh(2.4);
    let n = 0;
    aartiTimer = setInterval(() => { bell(n % 2 ? 640 : 600, 0.5); n++; }, 900);
    aartiStop = setTimeout(() => { stopAarti(); shankh(2.2); flowers(); }, 45000);
  }
  function stopAarti() {
    clearInterval(aartiTimer); clearTimeout(aartiStop); aartiTimer = aartiStop = null;
    $('#mandir')?.classList.remove('aarti');
    if (root) setLabel('aarti', 'आरती करें', false);
  }
  function onAction(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    ({ bell: ring, shankh: () => shankh(), diya: () => toggleDiya(), agarbatti: () => toggleAgarbatti(), flowers, aarti: startAarti })[b.dataset.act]?.();
  }

  // ── aarti songs (locked YouTube player) ───────────────────────────────────────
  const whenYT = () => new Promise((res) => { const t = setInterval(() => { if (window.YT && YT.Player) { clearInterval(t); res(); } }, 150); });
  async function playAarti(i) {
    cur = AARTIS[i]; curIdx = 0;
    root.querySelectorAll('.pj-song').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    $('#pjNow').textContent = `${cur.e} ${cur.t}`;
    $('#pjPlayer').classList.remove('hidden');
    $('#pjPlayer').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('#pjToggle').textContent = '⏸';
    await whenYT();
    if (!player) {
      player = new YT.Player('ytPooja', {
        host: 'https://www.youtube-nocookie.com',
        videoId: cur.ids[0],
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3 },
        events: {
          onReady: (e) => { playerReady = true; e.target.playVideo(); },
          onStateChange: (e) => { $('#pjToggle').textContent = e.data === YT.PlayerState.PLAYING ? '⏸' : '▶'; },
          onError: () => { // removed / blocked → try the backup
            if (cur && curIdx < cur.ids.length - 1) { curIdx++; player.loadVideoById(cur.ids[curIdx]); }
            else showToast('यह आरती अभी उपलब्ध नहीं है');
          },
        },
      });
    } else if (playerReady) player.loadVideoById(cur.ids[0]);
  }
  function togglePlay() {
    if (!player || !playerReady) return;
    if (player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo(); else player.playVideo();
  }
  function stopSong() {
    try { player?.stopVideo(); } catch { /* not ready */ }
    $('#pjPlayer')?.classList.add('hidden');
    root?.querySelectorAll('.pj-song.on').forEach((b) => b.classList.remove('on'));
    cur = null;
  }
  function showToast(msg) {
    const t = $('#toast'); if (!t) return;
    t.textContent = msg; t.classList.remove('hidden'); setTimeout(() => t.classList.add('hidden'), 2400);
  }

  window.BT_POOJA = {
    open() { if (!built) build(); },
    close() { stopAarti(); try { if (playerReady) player.pauseVideo(); } catch { /* ignore */ } },
  };
})();
