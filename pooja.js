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

  const whenYT = () => new Promise((res) => { const t = setInterval(() => { if (window.YT && YT.Player) { clearInterval(t); res(); } }, 150); });
  // Pictures: public-domain Raja Ravi Varma paintings (Wikimedia Commons), shown as small thumbnails.
  const godImg = (f) => `https://commons.wikimedia.org/wiki/Special:FilePath/${f}?width=200`;
  // Each aarti has backups: if a video is removed or blocked, the next one plays.
  const AARTIS = [
    { t: 'हनुमान चालीसा', img: 'Hanuman_fetches_the_herb-bearing_mountain,_in_a_print_from_the_Ravi_Varma_Press,_1910%27s.jpg', s: 'Hanuman Chalisa', e: '🚩', ids: ['AETFvQonfV8', 'ET1ctADiFfg', 'bIN52UbeGE4'] },
    { t: 'ॐ जय जगदीश हरे', img: 'Raja_Ravi_Varma,_Lord_Garuda.jpg', s: 'Om Jai Jagdish Hare', e: '🙏', ids: ['ILxQnzoy554', '9ehSskFl0HI', 'uOW2RRtJMp0'] },
    { t: 'लक्ष्मी जी की आरती', img: 'Raja_Ravi_Varma,_Goddess_Lakshmi,_1896.jpg', s: 'Om Jai Lakshmi Mata', e: '🪷', ids: ['KWlcoLVz89g', 'SVj9Njkgpn8', 'zdZ67AM47u8'] },
    { t: 'गणेश जी की आरती', img: 'Ganapati1.jpg', s: 'Jai Ganesh Deva', e: '🐘', ids: ['Yuex2EnsGiY', 'mI83z5Se86s', 'hBxyStlsz2w'] },
    { t: 'शिव जी की आरती', img: 'Shiva_as_an_ascetic.jpg', s: 'Om Jai Shiv Omkara', e: '🔱', ids: ['AHQrgIz0WGg', 'KM4r40jDaac', 'YTm7mM_ltG0'] },
    { t: 'दुर्गा माँ की आरती', img: 'Durga_by_Raja_Ravi_Varma.jpg', s: 'Ambe Tu Hai Jagdambe Kali', e: '🌺', ids: ['2RuB3sayguE', 'yergs8DU1ds', 'AD6eKACKhis'] },
    { t: 'कुंज बिहारी की आरती', img: 'Radha_Madhavam.jpg', s: 'Aarti Kunj Bihari Ki', e: '🦚', ids: ['v8Hasz1MlHo', 'CApODbt6oFs', '_O0etszYEas'] },
    { t: 'श्री राम स्तुति', img: 'Rama-Varuna.jpg', s: 'Shri Ramchandra Kripalu', e: '🏹', ids: ['_nGygyx1UJk', '3lRt8gUSPB0', 'EiBdfBciDA0'] },
  ];

  // ── sound ────────────────────────────────────────────────────────────────────
  // If real recordings are placed at sounds/ghanti.mp3 and sounds/shankh.mp3 they are used;
  // otherwise the bell and conch are synthesised (Web Audio — works offline, no files needed).
  let ctx = null, master = null;
  const samples = {};
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      setup(ctx, ctx.destination);
      ['ghanti', 'shankh'].forEach((k) => fetch(`sounds/${k}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((b) => ctx.decodeAudioData(b)).then((buf) => { samples[k] = buf; }).catch(() => {}));
    }
    if (ctx.state === 'suspended' && !(window.OfflineAudioContext && ctx instanceof OfflineAudioContext)) ctx.resume();
    return ctx;
  }
  function setup(ac, dest) {
    // loud but clean: gain → compressor (acts as a limiter) → output
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.25;
    master = ac.createGain(); master.gain.value = 1.6;
    master.connect(comp).connect(dest);
    // short "room" so sounds are not dry — a tiny feedback-delay reverb
    const send = ac.createGain(); send.gain.value = 0.18;
    const d1 = ac.createDelay(), d2 = ac.createDelay(), fb = ac.createGain(), lp = ac.createBiquadFilter();
    d1.delayTime.value = 0.037; d2.delayTime.value = 0.053; fb.gain.value = 0.55; lp.type = 'lowpass'; lp.frequency.value = 4500;
    send.connect(d1).connect(d2).connect(lp).connect(fb).connect(d1); lp.connect(comp);
    master.reverb = send;
  }
  function playSample(k, vol = 1) {
    const ac = audio(); if (!ac || !samples[k]) return false;
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = samples[k]; g.gain.value = vol; src.connect(g).connect(master); src.start();
    return true;
  }
  const noiseBuf = (ac, sec) => {
    const len = Math.floor(ac.sampleRate * sec), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  };

  // Ghanti: a small brass puja bell. Bright partials (~1.1 kHz fundamental), each split into a slightly
  // detuned pair so the ring "shimmers" (beats) like real brass; a hard metallic clapper click on top.
  function strike(ac, t, base, vol) {
    const P = [ // [ratio, amp, decay s]
      [1, 1, 2.6], [1.52, 0.55, 2.0], [2.06, 0.7, 1.6], [2.74, 0.45, 1.2], [3.42, 0.35, 0.9],
      [4.18, 0.28, 0.7], [5.05, 0.2, 0.5], [6.2, 0.14, 0.35], [7.4, 0.1, 0.25],
    ];
    P.forEach(([r, amp, dec]) => {
      [-1, 1].forEach((side) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = base * r * (1 + side * (0.0018 + r * 0.0004));
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp * vol * 0.16, t + 0.0015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(master); g.connect(master.reverb); o.start(t); o.stop(t + dec + 0.05);
      });
    });
    const n = ac.createBufferSource(), hp = ac.createBiquadFilter(), ng = ac.createGain();
    n.buffer = noiseBuf(ac, 0.02); hp.type = 'highpass'; hp.frequency.value = 3000; ng.gain.value = vol * 0.6;
    ng.gain.setValueAtTime(vol * 0.6, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    n.connect(hp).connect(ng).connect(master); n.start(t);
  }
  // One tap = the clapper hitting 3 times quickly, the way a ghanti is actually rung.
  function bell(hits = 3, vol = 1) {
    if (playSample('ghanti', vol)) return;
    const ac = audio(); if (!ac) return;
    const t0 = ac.currentTime + 0.01, base = 1080 + Math.random() * 60;
    for (let i = 0; i < hits; i++) strike(ac, t0 + i * (0.13 + Math.random() * 0.03), base, vol * (i ? 0.85 : 1));
  }

  // Real sounds from YouTube, played in one tiny hidden player: the shankh, and a ~30 s temple-aarti clip
  // (ghanti only, loops until stopped). Each has backups in case a video is removed. Offline → a short message.
  const CLIPS = {
    shankh: [
      { id: 'uKGcsdS45J4', start: 0, secs: 8 },   // Shankh Sound Effect (short)
      { id: 'mbd4PXvv4Dc', start: 1, secs: 8 },   // Shankh naad with echo effect
      { id: 'IyOMZS3qBzY', start: 0, secs: 9 },   // Shankh naad, Kalbhairo temple, Varanasi
      { id: 'jGZz8dhy4YE', start: 0, secs: 9 },   // Shank naad, Pushkar
    ],
    aarti: [ // ghanti only — rings continuously until आरती रोकें is tapped
      { id: 'hw3vQ0_-Bgw', start: 0, secs: 0 },   // Loop Small Ghanti Sound (1 hour)
      { id: 'PPbgqEoCDyI', start: 0, secs: 0 },   // temple bell sound during aarti
      { id: 'psG_75OOjIc', start: 0, secs: 0 },   // Temple Bells Aarti Sound — ghanti
    ],
  };
  const clipIdx = { shankh: 0, aarti: 0 };
  let sp = null, spReady = false, spKind = null, spStop = null, spFade = null, spWant = null, spDone = null;
  function clipPlayer() {
    if (sp || !window.YT || !YT.Player) return;
    const host = document.createElement('div'); host.className = 'shankh-host'; host.innerHTML = '<div id="ytShankh"></div>';
    document.body.appendChild(host);
    sp = new YT.Player('ytShankh', {
      host: 'https://www.youtube-nocookie.com', width: 200, height: 200,
      playerVars: { autoplay: 0, controls: 0, playsinline: 1, rel: 0, fs: 0, disablekb: 1 },
      events: {
        onStateChange: (e) => { // a looping clip reached its end → start again
          if (e.data === 0 && spKind && !CLIPS[spKind][clipIdx[spKind]].secs) { const c = CLIPS[spKind][clipIdx[spKind]]; sp.seekTo(c.start, true); sp.playVideo(); }
        },
        onReady: () => { spReady = true; if (spWant) { const w = spWant; spWant = null; playClip(w.kind, w.done); } },
        onError: () => { // this video is unavailable → next backup
          const k = spKind; if (!k) return;
          if (clipIdx[k] < CLIPS[k].length - 1) { clipIdx[k]++; const d = spDone; spDone = null; playClip(k, d); }
          else { stopClip(); showToast('आवाज़ अभी नहीं चल पा रही'); }
        },
      },
    });
  }
  // Play a clip; `done` runs when it finishes or is stopped.
  function playClip(kind, done) {
    if (playSample(kind)) { done && setTimeout(done, 4000); return; }
    if (!navigator.onLine) { showToast('इसके लिए इंटरनेट चाहिए'); done && done(); return; }
    if (!sp || !spReady) { spWant = { kind, done }; clipPlayer(); if (!sp) whenYT().then(clipPlayer); return; }
    stopClip(true);
    const c = CLIPS[kind][clipIdx[kind]];
    spKind = kind; spDone = done || null;
    sp.setVolume(100); sp.unMute(); sp.loadVideoById({ videoId: c.id, startSeconds: c.start });
    if (c.secs) spStop = setTimeout(() => stopClip(), c.secs * 1000); // secs 0 = play until stopped
  }
  // Fade out (or cut immediately) and stop.
  function stopClip(now) {
    clearTimeout(spStop); clearInterval(spFade);
    const done = spDone; spDone = null; spKind = null;
    if (sp && spReady) {
      if (now) { try { sp.pauseVideo(); } catch { /* ignore */ } }
      else {
        let v = 100;
        spFade = setInterval(() => { v -= 10; try { if (v <= 0) { clearInterval(spFade); sp.pauseVideo(); sp.setVolume(100); } else sp.setVolume(v); } catch { clearInterval(spFade); } }, 80);
      }
    }
    if (done) done();
  }
  const shankh = () => playClip('shankh');
  window.BT_SOUND = { bell, _use(ac) { ctx = ac; setup(ac, ac.destination); } }; // _use: offline rendering for tests

  // ── state & DOM ──────────────────────────────────────────────────────────────
  let built = false, root, player = null, playerReady = false, cur = null, curIdx = 0;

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
      <div class="pj-songs">${AARTIS.map((a, i) => `<button class="pj-song" data-i="${i}"><span class="god"><img src="${godImg(a.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.textContent='${a.e}'"></span><span class="t">${a.t}<small>${a.s}</small></span><span class="play">▶</span></button>`).join('')}</div>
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
    bell(3);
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
  }
  // Aarti: tap once → diya and agarbatti light, the thali circles and the ghanti rings continuously; tap again → stop.
  let aartiOn = false;
  function startAarti() {
    if (aartiOn) return stopAarti(true);
    aartiOn = true;
    toggleDiya(true); toggleAgarbatti(true);
    $('#mandir').classList.add('aarti');
    setLabel('aarti', 'आरती रोकें', true);
    playClip('aarti', () => { if (aartiOn) stopAarti(); });
  }
  function stopAarti(stopSound) {
    if (stopSound && aartiOn && spKind === 'aarti') { aartiOn = false; stopClip(); }
    aartiOn = false;
    $('#mandir')?.classList.remove('aarti');
    if (root) setLabel('aarti', 'आरती करें', false);
  }
  function onAction(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    ({ bell: ring, shankh: () => shankh(), diya: () => toggleDiya(), agarbatti: () => toggleAgarbatti(), flowers, aarti: startAarti })[b.dataset.act]?.();
  }

  // ── aarti songs (locked YouTube player) ───────────────────────────────────────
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
    open() { if (!built) build(); whenYT().then(clipPlayer); },
    close() { stopAarti(); stopClip(true); try { if (playerReady) player.pauseVideo(); } catch { /* ignore */ } },
  };
})();
