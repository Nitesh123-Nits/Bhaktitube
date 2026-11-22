/* Bhakti Tube — simple, safe bhakti video PWA for elders (built on the Nanhi Seekh engine)
 *
 * Safety model
 *  1. Curated + trusted only: videos come from videos.js, parent additions, or (with an API key)
 *     trusted bhakti channels / hand-picked playlists via feeds.js — each one must be
 *     embeddable, public and pass a blocklist (controversy, politics, news, remix, vulgar).
 *  2. Locked player: the YouTube frame never receives a touch (pointer-events:none + shield),
 *     so YouTube's logo, title link, "More videos" and end-screen suggestions can't be opened.
 *  3. Self-healing: removed / non-embeddable videos are detected and hidden.
 *  4. Parent Zone (PIN): hide/add videos and channels, screen-time limit, API key, backup.
 */
(() => {
  'use strict';

  // ── helpers ─────────────────────────────────────────────────
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const thumb = (id, q = 'mqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const today = () => new Date().toISOString().slice(0, 10);
  const ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

  const store = {
    get(k, d) { try { const v = localStorage.getItem('bt.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('bt.' + k, JSON.stringify(v)); } catch { /* full */ } },
  };

  // ── state ───────────────────────────────────────────────────
  const state = {
    lang: store.get('lang', 'all'),
    level: store.get('level', 'all'),
    favs: new Set(store.get('favs', [])),
    hidden: new Set(store.get('hidden', [])),
    broken: new Set(store.get('broken', [])),
    custom: store.get('custom', []),
    favItems: store.get('favItems', {}), // snapshot of fav'd API videos so they survive cache expiry
    settings: Object.assign({ limitMin: 0, autoplay: true }, store.get('settings', {})),
    usage: store.get('usage', { date: today(), sec: 0 }),
    parentOpen: false,
  };
  const save = {
    favs: () => { store.set('favs', [...state.favs]); store.set('favItems', state.favItems); },
    hidden: () => store.set('hidden', [...state.hidden]),
    broken: () => store.set('broken', [...state.broken]),
    custom: () => store.set('custom', state.custom),
    settings: () => store.set('settings', state.settings),
    usage: () => store.set('usage', state.usage),
  };

  const F = window.Feeds;
  const catById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
  const STATIC_IDS = new Set([...VIDEOS, ...REELS].map((v) => v.id));

  // Registry of every API video we have seen (id → item)
  const apiItems = new Map();
  function register(items) { items.forEach((it) => { if (!STATIC_IDS.has(it.id)) apiItems.set(it.id, it); }); return items; }
  CATEGORIES.forEach((c) => register(F.cached('cat:' + c.id)));
  register(F.cached('reels'));
  Object.values(state.favItems).forEach((it) => apiItems.set(it.id, it));

  const staticVideos = () => [...VIDEOS, ...state.custom.filter((v) => !v.reel)];
  const staticReels = () => [...REELS, ...state.custom.filter((v) => v.reel)];
  const catVideos = (cid) => {
    const s = staticVideos().filter((v) => v.c === cid);
    const seen = new Set(s.map((v) => v.id));
    return [...s, ...F.cached('cat:' + cid).filter((v) => !seen.has(v.id))];
  };
  const findItem = (id) => staticVideos().find((v) => v.id === id) || staticReels().find((v) => v.id === id) || apiItems.get(id);
  const isReel = (v) => !!v && (v.reel || REELS.some((r) => r.id === v.id));
  const playable = (v) => !state.hidden.has(v.id) && !state.broken.has(v.id);
  const langOk = (v) => state.lang === 'all' || v.l === 'both' || v.l === state.lang;
  const levelOk = (v) => state.level === 'all' || !v.lv || v.lv === 'all' || v.lv === state.level;
  const visible = (v) => playable(v) && langOk(v) && levelOk(v);
  const langBadge = (l) => (l === 'hi' ? '<span class="badge hi">हिं</span>' : l === 'both' ? '<span class="badge">EN·हिं</span>' : '<span class="badge en">EN</span>');
  const skipSet = () => new Set([...STATIC_IDS, ...state.hidden, ...state.broken]);

  // ── toast ───────────────────────────────────────────────────
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2200);
  }

  // ── broken-video detection ──────────────────────────────────
  function markBroken(id) {
    if (state.broken.has(id)) return;
    state.broken.add(id); save.broken();
    $$(`[data-id="${CSS.escape(id)}"]`).forEach((el) => { if (!el.closest('#reelFeed')) el.remove(); });
  }
  document.addEventListener('load', (e) => {
    const img = e.target;
    if (img.tagName === 'IMG' && img.dataset.vid && img.naturalWidth === 120) markBroken(img.dataset.vid);
  }, true);
  function checkThumb(id) {
    return new Promise((res) => {
      const i = new Image();
      i.onload = () => res(i.naturalWidth !== 120);
      i.onerror = () => res(false);
      i.src = thumb(id) + '?v=' + Date.now();
    });
  }

  // ── cards ───────────────────────────────────────────────────
  function card(v, ctx) {
    return `<button class="card" data-id="${esc(v.id)}" data-ctx="${esc(ctx)}">
      <div class="thumb"><img loading="lazy" data-vid="${esc(v.id)}" src="${thumb(v.id)}" alt=""><span class="play">▶</span></div>
      ${state.favs.has(v.id) ? '<span class="fav-dot">❤️</span>' : ''}
      <div class="meta"><span class="title">${esc(v.t)}</span>${langBadge(v.l)}</div>
    </button>`;
  }
  // Context lists drive "Up next"
  const lists = {};
  const ctxList = (ctx) => (lists[ctx] || []).filter(visible);

  // ── infinite scroll plumbing ────────────────────────────────
  // One sentinel per view; when it scrolls into view, the view's loader runs.
  const loaders = new Map(); // sentinel element → async fn
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { const fn = loaders.get(en.target); fn && fn(); } });
  }, { rootMargin: '600px 0px' });
  function attachSentinel(el, fn) {
    loaders.set(el, fn); io.unobserve(el); io.observe(el);
  }
  function setSentinel(el, mode) { // 'loading' | 'more' | 'end' | 'none'
    el.className = 'sentinel ' + mode;
    el.innerHTML = mode === 'loading' ? '<span class="spinner"></span> और वीडियो आ रहे हैं…'
      : mode === 'end' ? '🙏 इस भाग के सभी वीडियो देख लिए' : '';
  }

  // ── filters UI ──────────────────────────────────────────────
  function syncSeg() {
    $$('#langSeg button').forEach((b) => b.classList.toggle('on', b.dataset.lang === state.lang));
    $$('#levelSeg button').forEach((b) => b.classList.toggle('on', b.dataset.level === state.level));
  }
  $('#langSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.lang = b.dataset.lang; store.set('lang', state.lang); syncSeg(); reelBuilt = ''; route();
  });
  $('#levelSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.level = b.dataset.level; store.set('level', state.level); syncSeg(); route();
  });

  // ── Home ────────────────────────────────────────────────────
  const SHELF_N = 16;
  // Home = ONE feed, like YouTube: everything mixed, scroll down forever. No categories.
  const FEED_FIRST = 20, FEED_STEP = 12;
  let homeShown = new Set(), homeQueue = [], homeBusy = false, homeRR = 0, homeRendered = false;
  function mixedList() {
    // round-robin across all types so the feed is varied (satsang, bhajan, katha, aarti…)
    const per = CATEGORIES.map((c) => catVideos(c.id).filter(visible));
    const out = [], seen = new Set();
    for (let i = 0; per.some((l) => i < l.length); i++) {
      per.forEach((l) => { const v = l[i]; if (v && !seen.has(v.id)) { seen.add(v.id); out.push(v); } });
    }
    return out;
  }
  function renderHome() {
    $('#catGrid').innerHTML = '';
    const all = mixedList();
    const first = all.slice(0, FEED_FIRST);
    homeShown = new Set(first.map((v) => v.id));
    homeQueue = all.slice(FEED_FIRST);
    lists.home = all;
    $('#shelves').innerHTML = `<div class="grid feed" id="homeFeed">${first.map((v) => card(v, 'home')).join('')}</div>
      <div class="sentinel" id="homeSentinel"></div>`;
    const sen = $('#homeSentinel');
    setSentinel(sen, 'more');
    attachSentinel(sen, loadMoreHome);
    homeRendered = true;
  }
  async function loadMoreHome() {
    if (homeBusy || currentView !== 'home') return;
    const sen = $('#homeSentinel'); if (!sen) return;
    homeBusy = true; setSentinel(sen, 'loading');
    let batch = [];
    try {
      batch = homeQueue.splice(0, FEED_STEP).filter((v) => visible(v) && !homeShown.has(v.id));
      // queue empty → fetch more, rotating through every type of bhakti
      for (let tries = 0; !batch.length && tries < CATEGORIES.length; tries++) {
        const c = CATEGORIES[homeRR++ % CATEGORIES.length];
        if (F.exhausted('cat:' + c.id, F.sourcesFor(c.id).length)) continue;
        const got = register(await F.more('cat:' + c.id, F.sourcesFor(c.id), 'main', { want: FEED_STEP, skip: skipSet(), cat: c.id }));
        batch = got.filter((v) => visible(v) && !homeShown.has(v.id));
      }
      if (batch.length) {
        batch.forEach((v) => homeShown.add(v.id));
        lists.home = [...(lists.home || []), ...batch];
        $('#homeFeed').insertAdjacentHTML('beforeend', batch.map((v) => card(v, 'home')).join(''));
      }
    } catch { /* network hiccup: next scroll retries */ }
    finally { homeBusy = false; }
    const allDone = !homeQueue.length && CATEGORIES.every((c) => F.exhausted('cat:' + c.id, F.sourcesFor(c.id).length));
    if (allDone && !batch.length) { setSentinel(sen, 'end'); loaders.delete(sen); return; }
    setSentinel(sen, 'more');
    io.unobserve(sen); io.observe(sen); // still near the bottom? keep filling
  }

  // ── Category (infinite) ─────────────────────────────────────
  let catShown = new Set();
  function renderCat(cid) {
    const c = catById[cid]; if (!c) { location.hash = '#home'; return; }
    $('#catTitle').innerHTML = `${c.emoji} ${esc(c.hi)}`;
    lists['cat:' + cid] = catVideos(cid);
    const list = ctxList('cat:' + cid);
    catShown = new Set(list.map((v) => v.id));
    $('#catList').innerHTML = list.map((v) => card(v, 'cat:' + cid)).join('');
    const sen = $('#catSentinel');
    if (F.exhausted('cat:' + cid, F.sourcesFor(cid).length)) {
      setSentinel(sen, list.length ? 'end' : 'none');
      if (!list.length) $('#catList').innerHTML = `<div class="empty"><b>🙏</b>थोड़ी देर में वीडियो आएंगे…</div>`;
      loaders.delete(sen); return;
    }
    setSentinel(sen, 'more');
    attachSentinel(sen, () => loadMoreCat(cid));
  }
  let catLoading = false;
  async function loadMoreCat(cid) {
    if (catLoading || currentView !== 'cat' || currentArg !== cid) return;
    const sen = $('#catSentinel');
    catLoading = true; setSentinel(sen, 'loading');
    try {
      let added = 0, rounds = 0;
      while (added < 8 && rounds < 3) {
        rounds++;
        const got = register(await F.more('cat:' + cid, F.sourcesFor(cid), 'main', { want: 16, skip: skipSet(), cat: cid }));
        if (currentView !== 'cat' || currentArg !== cid) return;
        lists['cat:' + cid] = catVideos(cid);
        const fresh = got.filter((v) => visible(v) && !catShown.has(v.id));
        fresh.forEach((v) => catShown.add(v.id));
        if (fresh.length) {
          $('#catList .empty')?.remove();
          $('#catList').insertAdjacentHTML('beforeend', fresh.map((v) => card(v, 'cat:' + cid)).join(''));
        }
        added += fresh.length;
        if (!got.length) break;
      }
      const done = F.exhausted('cat:' + cid, F.sourcesFor(cid).length);
      setSentinel(sen, done ? 'end' : 'more');
      if (!done) { io.unobserve(sen); io.observe(sen); } // re-trigger if still visible
    } catch { setSentinel(sen, 'more'); }
    finally { catLoading = false; }
  }

  // ── Favourites ──────────────────────────────────────────────
  function renderFavs() {
    const items = [...state.favs].map(findItem).filter(Boolean).filter(playable);
    lists.favs = items.filter((v) => !isReel(v));
    lists.reelfav = items.filter(isReel);
    $('#favList').innerHTML = (lists.favs.map((v) => card(v, 'favs')).join('') + lists.reelfav.map((v) => card(v, 'reelfav')).join('')) ||
      `<div class="empty"><b>🤍</b>किसी भी वीडियो पर ❤️ दबाएँ, वह यहाँ आ जाएगा।</div>`;
  }

  document.addEventListener('click', (e) => {
    const c = e.target.closest('button.card'); if (!c) return;
    const id = c.dataset.id, ctx = c.dataset.ctx;
    if (ctx === 'reelfav') { location.hash = '#reels/' + id; return; }
    openPlayer(id, ctx);
  });

  // ── router ──────────────────────────────────────────────────
  let currentView = 'home', currentArg = '';
  function showView(name) {
    currentView = name;
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
    $$('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name || (name === 'cat' && a.dataset.tab === 'home')));
    $('.top').classList.toggle('hidden', name === 'reels' || name === 'parent');
    document.body.classList.toggle('reels-open', name === 'reels');
  }
  let lastRoute = '';
  function route() {
    const h = location.hash.slice(1) || 'home';
    const fromPlay = !$('#player').classList.contains('hidden'); // player overlay was open
    lastRoute = h.split('/')[0];
    const i = h.indexOf('/');
    const name = i < 0 ? h : h.slice(0, i);
    const arg = i < 0 ? '' : decodeURIComponent(h.slice(i + 1));
    if (name !== 'play') closePlayerUI();
    if (name !== 'reels') pauseReel();
    if (name !== 'parent') state.parentOpen = false;
    if (name !== 'pooja') window.BT_POOJA?.close();
    if (name !== 'play') currentArg = arg;
    switch (name) {
      case 'cat': showView('cat'); renderCat(arg); break;
      case 'favs': showView('favs'); renderFavs(); break;
      case 'reels': showView('reels'); openReels(arg); break;
      case 'parent': showView('parent'); renderParent(); break;
      case 'pooja': showView('pooja'); window.BT_POOJA?.open(); break;
      case 'play': break;
      default:
        showView('home');
        if (fromPlay && homeRendered) return; // keep rows and scroll positions as they were
        renderHome();
    }
    if (name !== 'play') window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // ── YouTube IFrame API ──────────────────────────────────────
  let ytReadyResolve;
  const ytReady = new Promise((r) => (ytReadyResolve = r));
  window.onYouTubeIframeAPIReady = () => ytReadyResolve();
  (function loadYT() {
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => toast('इंटरनेट चेक करें');
    document.head.appendChild(s);
  })();
  const PLAYER_VARS = {
    controls: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3,
    fs: 0, disablekb: 1, cc_load_policy: 0, enablejsapi: 1, origin: location.origin,
  };
  const BAD_ERRORS = new Set([2, 5, 100, 101, 150]);

  // ── screen time ─────────────────────────────────────────────
  let anyPlaying = false;
  setInterval(() => {
    if (state.usage.date !== today()) state.usage = { date: today(), sec: 0 };
    if (!anyPlaying || document.hidden) return;
    state.usage.sec++;
    if (state.usage.sec % 10 === 0) save.usage();
    if (state.settings.limitMin > 0 && state.usage.sec >= state.settings.limitMin * 60) lockNow();
  }, 1000);
  const overLimit = () => state.settings.limitMin > 0 && state.usage.date === today() && state.usage.sec >= state.settings.limitMin * 60;
  function lockNow() {
    save.usage();
    try { main && main.pauseVideo(); } catch {}
    try { reel && reel.pauseVideo(); } catch {}
    $('#lock').classList.remove('hidden');
  }
  $('#lockUnlock').addEventListener('click', async () => {
    if (await askPin('परिवार PIN डालें')) {
      state.usage.sec = Math.max(0, state.settings.limitMin * 60 - 15 * 60); save.usage();
      $('#lock').classList.add('hidden'); toast('Unlocked for 15 more minutes');
    }
  });

  // ── main player ─────────────────────────────────────────────
  let savedScrollY = 0;
  let main = null, mainReady = false, cur = { id: null, ctx: null }, progT = null, seeking = false;
  const P = { player: $('#player'), poster: $('#poster'), posterImg: $('#posterImg'), end: $('#endcard'), play: $('#ctlPlay'), seek: $('#ctlSeek'), time: $('#ctlTime') };

  function queue() {
    let q = ctxList(cur.ctx);
    if (!q.some((v) => v.id === cur.id)) { const it = findItem(cur.id); if (it) q = [it, ...q]; }
    return q;
  }
  function neighbour(step) {
    const q = queue(); if (q.length < 2) return null;
    const i = q.findIndex((v) => v.id === cur.id);
    return q[(i + step + q.length) % q.length];
  }
  // Keep the queue growing when watching near the end of an infinite section
  async function topUpQueue() {
    if (cur.ctx === 'home') {
      const q = queue(), i = q.findIndex((v) => v.id === cur.id);
      if (q.length - i <= 5) { await loadMoreHome(); renderUpNext(); }
      return;
    }
    if (!cur.ctx || !cur.ctx.startsWith('cat:')) return;
    const q = queue(), i = q.findIndex((v) => v.id === cur.id);
    if (q.length - i > 5) return;
    const cid = cur.ctx.slice(4);
    register(await F.more('cat:' + cid, F.sourcesFor(cid), 'main', { want: 12, skip: skipSet(), cat: cid }));
    lists['cat:' + cid] = catVideos(cid);
    renderUpNext();
  }

  async function openPlayer(id, ctx) {
    if (overLimit()) { lockNow(); return; }
    const v = findItem(id); if (!v || !playable(v)) return;
    cur = { id, ctx: ctx || 'cat:' + v.c };
    if (!lists[cur.ctx]) lists[cur.ctx] = catVideos(v.c);
    const alreadyOpen = !P.player.classList.contains('hidden');
    if (!alreadyOpen) savedScrollY = window.scrollY;
    if (location.hash !== '#play/' + id) history[alreadyOpen ? 'replaceState' : 'pushState'](null, '', '#play/' + id);
    P.player.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    $('#plTitle').textContent = v.t;
    $('#plFav').textContent = state.favs.has(id) ? '❤️' : '🤍';
    P.posterImg.src = thumb(id, 'hqdefault');
    P.poster.classList.remove('hidden'); P.end.classList.add('hidden');
    P.seek.value = 0; P.time.textContent = '0:00'; P.play.textContent = '▶';
    renderUpNext();
    P.player.scrollTop = 0;
    pauseReel();
    topUpQueue();
    await ytReady;
    if (!main) {
      main = new YT.Player('ytMain', {
        host: 'https://www.youtube-nocookie.com',
        videoId: id,
        playerVars: { ...PLAYER_VARS, autoplay: 1 },
        events: {
          onReady: (e) => { mainReady = true; e.target.playVideo(); },
          onStateChange: onMainState,
          onError: (e) => { if (BAD_ERRORS.has(e.data)) skipBroken(cur.id); },
        },
      });
    } else if (mainReady) {
      main.loadVideoById(id);
    }
  }
  function renderUpNext() {
    const q = queue();
    const i = Math.max(0, q.findIndex((v) => v.id === cur.id));
    const ordered = [...q.slice(i + 1), ...q.slice(0, i)].slice(0, 16);
    $('#upNext').innerHTML = ordered.map((v) => card(v, cur.ctx)).join('');
  }
  function skipBroken(id) {
    markBroken(id);
    toast('यह वीडियो उपलब्ध नहीं — अगला चल रहा है');
    const n = neighbour(1);
    setTimeout(() => (n && n.id !== id ? openPlayer(n.id, cur.ctx) : closePlayer()), 1200);
  }
  function onMainState(e) {
    const s = e.data;
    if (s === YT.PlayerState.PLAYING) {
      if (overLimit()) { lockNow(); return; }
      // Double-check the real title while playing (catches feed items that came without one)
      try {
        const real = (main.getVideoData() || {}).title || '';
        const it = findItem(cur.id);
        if (real && F._internals.BLOCK.test(real)) { state.hidden.add(cur.id); save.hidden(); skipBroken(cur.id); return; }
        if (real && it && it.t.startsWith('▶')) { it.t = real.length > 70 ? real.slice(0, 67) + '…' : real; $('#plTitle').textContent = it.t; }
      } catch {}
      anyPlaying = true;
      P.poster.classList.add('hidden'); P.end.classList.add('hidden'); P.play.textContent = '⏸';
      startProgress();
    } else {
      anyPlaying = false; P.play.textContent = '▶';
      if (s === YT.PlayerState.PAUSED || s === YT.PlayerState.CUED) P.poster.classList.remove('hidden');
      if (s === YT.PlayerState.ENDED) showEndCard();
    }
  }
  function showEndCard() {
    const n = neighbour(1);
    $('#endNextTitle').textContent = n ? 'अगला: ' + n.t : '';
    $('#nextBtn').classList.toggle('hidden', !n);
    P.end.classList.remove('hidden');
    if (state.settings.autoplay && n) setTimeout(() => { if (!P.end.classList.contains('hidden')) openPlayer(n.id, cur.ctx); }, 4000);
  }
  function startProgress() {
    clearInterval(progT);
    progT = setInterval(() => {
      if (!main || !mainReady || seeking) return;
      const d = main.getDuration() || 0, t = main.getCurrentTime() || 0;
      if (d > 0) P.seek.value = Math.round((t / d) * 1000);
      P.time.textContent = fmt(t);
    }, 500);
  }
  function togglePlay() {
    if (!main || !mainReady) return;
    if (main.getPlayerState() === YT.PlayerState.PLAYING) main.pauseVideo();
    else { if (overLimit()) return lockNow(); main.playVideo(); }
  }
  $('#shield').addEventListener('click', togglePlay);
  P.poster.addEventListener('click', togglePlay);
  P.play.addEventListener('click', togglePlay);
  $('#ctlNext').addEventListener('click', () => { const n = neighbour(1); n && openPlayer(n.id, cur.ctx); });
  $('#ctlPrev').addEventListener('click', () => { const n = neighbour(-1); n && openPlayer(n.id, cur.ctx); });
  $('#nextBtn').addEventListener('click', () => { const n = neighbour(1); n && openPlayer(n.id, cur.ctx); });
  $('#replayBtn').addEventListener('click', () => { if (main) { main.seekTo(0, true); main.playVideo(); } });
  P.seek.addEventListener('input', () => { seeking = true; });
  P.seek.addEventListener('change', () => {
    if (main && mainReady) { const d = main.getDuration() || 0; main.seekTo((P.seek.value / 1000) * d, true); }
    seeking = false;
  });
  $('#plFav').addEventListener('click', () => { toggleFav(cur.id); $('#plFav').textContent = state.favs.has(cur.id) ? '❤️' : '🤍'; });
  // Parent-only: block the current video forever
  $('#plBlock').addEventListener('click', async () => {
    try { main && mainReady && main.pauseVideo(); } catch {}
    if (!(await askPin('परिवार PIN डालें (वीडियो ब्लॉक करने के लिए)'))) return;
    const id = cur.id;
    state.hidden.add(id); save.hidden();
    $$(`[data-id="${CSS.escape(id)}"]`).forEach((el) => el.remove());
    toast('ब्लॉक किया — यह फिर कभी नहीं दिखेगा');
    const n = neighbour(1);
    if (n && n.id !== id) openPlayer(n.id, cur.ctx); else closePlayer();
  });
  $('#ctlFull').addEventListener('click', async () => {
    const el = P.player;
    if (document.fullscreenElement || el.classList.contains('fs')) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      el.classList.remove('fs');
      return;
    }
    if (el.requestFullscreen) {
      await el.requestFullscreen().catch(() => el.classList.add('fs'));
      try { await screen.orientation.lock('landscape'); } catch {}
    } else el.classList.add('fs');
  });
  $('#plBack').addEventListener('click', () => history.back());

  function closePlayerUI() {
    if (P.player.classList.contains('hidden')) return;
    try { main && mainReady && main.pauseVideo(); } catch {}
    anyPlaying = false; clearInterval(progT);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    P.player.classList.remove('fs');
    P.player.classList.add('hidden');
    document.body.style.overflow = '';
    const y = savedScrollY;
    window.scrollTo(0, y); requestAnimationFrame(() => window.scrollTo(0, y));
  }
  function closePlayer() { history.back(); }

  function toggleFav(id) {
    if (state.favs.has(id)) { state.favs.delete(id); delete state.favItems[id]; toast('पसंदीदा से हटाया'); }
    else {
      state.favs.add(id);
      const it = apiItems.get(id); if (it) state.favItems[id] = it;
      toast('पसंदीदा में जोड़ा ❤️');
    }
    save.favs();
  }

  // ── reels (infinite, native scroll-snap) ────────────────────
  // One YouTube player lives on a layer above the feed. While the child swipes, the layer is
  // moved with the card (transform, every animation frame), so the video slides like real reels.
  // When the swipe settles on a new card, the next video loads into the same player.
  let reel = null, reelReady = false, reelList = [], reelIdx = -1, reelBuilt = '', reelLoading = false;
  let settleT = null, rafPending = false, userPaused = false;
  const feed = $('#reelFeed'), layer = $('#reelLayer');
  const HAS_SCROLLEND = 'onscrollend' in document.createElement('div');
  const reelH = () => feed.clientHeight || 1;
  const reelHTML = (v, i) => `<div class="reel" data-i="${i}" data-id="${esc(v.id)}">
      <img class="bg" loading="lazy" src="${thumb(v.id)}" alt="">
      <img class="fg" loading="lazy" data-vid="${esc(v.id)}" src="${thumb(v.id, 'hqdefault')}" alt="">
    </div>`;

  function buildReels() {
    const seen = new Set();
    reelList = [...staticReels(), ...F.cached('reels')].filter((v) => {
      if (seen.has(v.id) || !playable(v) || !langOk(v)) return false; seen.add(v.id); return true;
    });
    const sig = state.lang + '|' + reelList.map((v) => v.id).join(',');
    if (sig === reelBuilt) return false;
    reelBuilt = sig;
    feed.innerHTML = reelList.length ? reelList.map(reelHTML).join('')
      : `<div class="empty" style="color:#fff;padding-top:30vh"><b>🎬</b>No reels for this language.</div>`;
    return true;
  }
  async function moreReels() {
    if (reelLoading) return;
    reelLoading = true;
    try {
      const got = register(await F.more('reels', F.reelSources(), 'reel', { want: 12, skip: skipSet() }));
      const have = new Set(reelList.map((v) => v.id));
      const fresh = got.filter((v) => !have.has(v.id) && playable(v) && langOk(v));
      if (fresh.length && currentView === 'reels') {
        const start = reelList.length;
        reelList.push(...fresh);
        feed.insertAdjacentHTML('beforeend', fresh.map((v, k) => reelHTML(v, start + k)).join(''));
        reelBuilt = state.lang + '|' + reelList.map((v) => v.id).join(',');
      }
    } finally { reelLoading = false; }
  }
  function openReels(startId) {
    const rebuilt = buildReels();
    if (!reelList.length) { moreReels(); return; }
    let i = startId ? reelList.findIndex((v) => v.id === startId) : (rebuilt ? 0 : Math.max(0, reelIdx));
    if (i < 0) i = 0;
    feed.scrollTop = i * reelH();
    reelIdx = -1; userPaused = false;
    activateReel(i);
    if (!store.get('reelHintSeen', false)) {
      $('#reelHint').classList.remove('hidden');
      setTimeout(() => $('#reelHint').classList.add('hidden'), 6000);
    }
  }
  function positionLayer() {
    rafPending = false;
    if (reelIdx < 0) return;
    layer.style.transform = `translate3d(0,${reelIdx * reelH() - feed.scrollTop}px,0)`;
  }
  function settle() {
    clearTimeout(settleT);
    if (currentView !== 'reels' || !reelList.length) return;
    const i = Math.max(0, Math.min(reelList.length - 1, Math.round(feed.scrollTop / reelH())));
    activateReel(i);
  }
  async function activateReel(i) {
    if (i >= reelList.length - 4) moreReels();
    if (!reelList[i]) return;
    if (i === reelIdx) { // landed back on the same card
      positionLayer();
      if (!userPaused && reel && reelReady && reel.getPlayerState() !== YT.PlayerState.PLAYING) reel.playVideo();
      return;
    }
    if (overLimit()) { lockNow(); return; }
    if (reelIdx >= 0 && i !== reelIdx) { store.set('reelHintSeen', true); $('#reelHint').classList.add('hidden'); }
    reelIdx = i; userPaused = false;
    const v = reelList[i];
    layer.classList.remove('show');            // instant: the card's thumbnail shows while loading
    layer.style.transform = 'translate3d(0,0,0)';
    $('#reelTitle').textContent = v.t;
    $('#reelLang').outerHTML = langBadge(v.l).replace('class="badge', 'id="reelLang" class="badge');
    $('#reelFav').textContent = state.favs.has(v.id) ? '❤️' : '🤍';
    $('#reelPaused').classList.add('hidden');
    await ytReady;
    if (currentView !== 'reels' || reelIdx !== i) return;
    if (!reel) {
      reel = new YT.Player('ytReel', {
        host: 'https://www.youtube-nocookie.com',
        videoId: v.id,
        playerVars: { ...PLAYER_VARS, autoplay: 1 },
        events: {
          onReady: (e) => { reelReady = true; if (currentView === 'reels') e.target.playVideo(); },
          onStateChange: onReelState,
          onError: (e) => {
            if (!BAD_ERRORS.has(e.data)) return;
            const bad = reelList[reelIdx]; if (bad) markBroken(bad.id);
            toast('यह वीडियो उपलब्ध नहीं — अगला');
            goReel(reelIdx + 1);
          },
        },
      });
    } else if (reelReady) reel.loadVideoById(v.id);
    // If the browser blocked autoplay, show a big ▶ so the child knows to tap.
    setTimeout(() => {
      if (reelIdx === i && reel && reelReady && reel.getPlayerState() !== YT.PlayerState.PLAYING) $('#reelPaused').classList.remove('hidden');
    }, 2000);
  }
  function goReel(i) {
    if (i < 0 || i >= reelList.length) return;
    feed.scrollTo({ top: i * reelH(), behavior: 'smooth' });
  }
  function onReelState(e) {
    const s = e.data;
    if (s === YT.PlayerState.PLAYING) {
      if (overLimit()) { lockNow(); return; }
      anyPlaying = true; positionLayer(); layer.classList.add('show'); $('#reelPaused').classList.add('hidden');
    } else {
      anyPlaying = false;
      if (s === YT.PlayerState.PAUSED && userPaused) $('#reelPaused').classList.remove('hidden');
      if (s === YT.PlayerState.ENDED) goReel(reelIdx + 1 < reelList.length ? reelIdx + 1 : 0);
    }
  }
  function toggleReel() {
    if (!reel || !reelReady) return;
    if (reel.getPlayerState() === YT.PlayerState.PLAYING) { userPaused = true; reel.pauseVideo(); }
    else { if (overLimit()) return lockNow(); userPaused = false; $('#reelPaused').classList.add('hidden'); reel.playVideo(); }
  }
  function pauseReel() {
    try { reel && reelReady && reel.pauseVideo(); } catch {}
    layer.classList.remove('show');
  }
  feed.addEventListener('scroll', () => {
    if (!rafPending) { rafPending = true; requestAnimationFrame(positionLayer); }
    clearTimeout(settleT);
    settleT = setTimeout(settle, HAS_SCROLLEND ? 500 : 140); // safety net when 'scrollend' is missing
  }, { passive: true });
  if (HAS_SCROLLEND) feed.addEventListener('scrollend', settle);
  // Tap = play/pause, but never after a swipe
  let down = null;
  feed.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; }, { passive: true });
  feed.addEventListener('click', (e) => {
    const moved = down ? Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) : 0;
    down = null;
    if (moved > 12) return;
    toggleReel();
  });
  window.addEventListener('keydown', (e) => {
    if (currentView !== 'reels') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); goReel(reelIdx + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); goReel(reelIdx - 1); }
    if (e.key === ' ') { e.preventDefault(); toggleReel(); }
  });
  window.addEventListener('resize', () => {
    if (currentView !== 'reels' || reelIdx < 0) return;
    feed.scrollTop = reelIdx * reelH(); positionLayer();
  });
  $('#reelFav').addEventListener('click', (e) => {
    e.stopPropagation(); const v = reelList[reelIdx]; if (!v) return;
    toggleFav(v.id); $('#reelFav').textContent = state.favs.has(v.id) ? '❤️' : '🤍';
  });

  // ── PIN ─────────────────────────────────────────────────────
  async function hash(s) {
    if (crypto.subtle) {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bhakti-tube:' + s));
      return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
    }
    return 'p:' + s;
  }
  function askPin(title) {
    return new Promise((res) => {
      if (!store.get('pin', null)) { toast('पहले सेटिंग में PIN बनाएँ'); res(false); return; }
      const m = $('#pinModal'), inp = $('#pinInput'), err = $('#pinErr');
      $('#pinTitle').textContent = title; inp.value = ''; err.textContent = '';
      m.classList.remove('hidden'); setTimeout(() => inp.focus(), 50);
      const done = (v) => { m.classList.add('hidden'); $('#pinOk').onclick = $('#pinCancel').onclick = inp.onkeydown = null; res(v); };
      const check = async () => {
        if ((await hash(inp.value)) === store.get('pin', null)) done(true);
        else { err.textContent = 'Wrong PIN'; inp.value = ''; }
      };
      $('#pinOk').onclick = check;
      $('#pinCancel').onclick = () => done(false);
      inp.onkeydown = (e) => { if (e.key === 'Enter') check(); };
    });
  }

  // ── Parent Zone ─────────────────────────────────────────────
  function renderParent() {
    const gate = $('#parentGate'), panel = $('#parentPanel');
    if (state.parentOpen) { gate.classList.add('hidden'); panel.classList.remove('hidden'); renderPanel(); return; }
    panel.classList.add('hidden'); gate.classList.remove('hidden');
    const hasPin = !!store.get('pin', null);
    gate.innerHTML = hasPin
      ? `<div style="font-size:56px">🔒</div><h2>परिवार सेटिंग</h2><p>4 अंकों का PIN डालें</p>
         <input id="gPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••"><p class="err" id="gErr"></p>
         <button class="pill primary" id="gGo">Open</button>`
      : `<div style="font-size:56px">🙏</div><h2>परिवार PIN बनाएँ</h2><p>यह सेटिंग परिवार के लिए है (बेटा/बेटी) — चैनल जोड़ना, वीडियो ब्लॉक करना।</p>
         <input id="gPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="PIN">
         <input id="gPin2" type="password" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="Again"><p class="err" id="gErr"></p>
         <button class="pill primary" id="gGo">Save PIN</button>`;
    const go = async () => {
      const p = $('#gPin').value;
      if (!/^\d{4}$/.test(p)) { $('#gErr').textContent = 'PIN must be 4 digits'; return; }
      if (!hasPin) {
        if (p !== $('#gPin2').value) { $('#gErr').textContent = 'PINs do not match'; return; }
        store.set('pin', await hash(p));
      } else if ((await hash(p)) !== store.get('pin', null)) { $('#gErr').textContent = 'Wrong PIN'; $('#gPin').value = ''; return; }
      state.parentOpen = true; renderParent();
    };
    $('#gGo').onclick = go;
    $$('#parentGate input').forEach((i) => (i.onkeydown = (e) => e.key === 'Enter' && go()));
  }

  let mFilter = '';
  function renderPanel() {
    const used = state.usage.date === today() ? Math.round(state.usage.sec / 60) : 0;
    const limits = [0, 15, 30, 45, 60, 90, 120];
    const keyOn = F.hasKey();
    const fromConfig = !!(window.KIDSTUBE_CONFIG || {}).youtubeApiKey && !store.get('apikey', '');
    const custCh = F.customChannels();
    $('#parentPanel').innerHTML = `
      <div class="view-head"><h1>⚙️ परिवार सेटिंग</h1><span style="flex:1"></span><button class="pill" id="pLock">Lock</button></div>

      <div class="box">
        <h3>♾️ Unlimited videos</h3>
        <p>Status: <b style="color:var(--ok)">${keyOn ? (F.quotaOut() ? 'Key ON — daily limit reached, using free mode until tomorrow' : 'Key ON — fastest, most complete') : 'Free mode — unlimited videos from trusted bhakti channels'}</b>
          ${keyOn ? ` · ${F.units().toLocaleString()} / 10,000 units used today` : ''}</p>
        <p>Every section and Reels keep loading new videos as they scroll — no setup needed. Videos come only from trusted bhakti channels and hand-picked playlists, and every title is checked against a blocklist (controversy, politics, news, remix, vulgar).
          <b>Optional:</b> add a free YouTube API key for faster, more complete loading.</p>
        <label class="field">YouTube Data API key ${fromConfig ? '(set in config.js)' : ''}
          <input id="kKey" placeholder="AIza…" value="${esc(store.get('apikey', ''))}" autocomplete="off" spellcheck="false"></label>
        <div class="row-btns">
          <button class="pill primary" id="kSave">Save & test</button>
          ${store.get('apikey', '') ? '<button class="pill" id="kClear">Remove key</button>' : ''}
          <button class="pill" id="kRefresh">Refresh feeds</button>
        </div>
        <p class="err" id="kErr"></p>
        <details class="howto"><summary>How to get a free key (5 minutes)</summary>
          <ol>
            <li>Open <b>console.cloud.google.com</b> and sign in with your Google account.</li>
            <li>Create a project (any name, e.g. “Nanhi Seekh”).</li>
            <li>Go to <b>APIs & Services → Library</b>, search <b>YouTube Data API v3</b>, click <b>Enable</b>.</li>
            <li>Go to <b>APIs & Services → Credentials → Create credentials → API key</b>. Copy it.</li>
            <li>Click the key → <b>Application restrictions: Websites</b> → add <code>https://nitesh123-nits.github.io/*</code>.
              <b>API restrictions:</b> YouTube Data API v3. Save.</li>
            <li>Paste the key above and tap <b>Save & test</b>. It’s free (10,000 units/day ≈ 4,000+ videos a day). You can reuse the Kidstube key (both apps then share the daily quota).</li>
          </ol>
        </details>
      </div>

      <div class="box">
        <h3>📺 Trusted channels</h3>
        <p>Built in: ${esc(F.builtInChannels().join(', '))}.</p>
        ${custCh.length ? `<div class="mlist" style="max-height:none">${custCh.map((c) => `<div class="mitem"><div class="mt">${esc(c.name)}<small>${esc(catById[c.c]?.en || c.c)} · ${c.l === 'hi' ? 'Hindi' : c.l === 'auto' ? 'Both' : 'English'}</small></div><button class="pill danger" data-rmch="${esc(c.id)}">Remove</button></div>`).join('')}</div>` : ''}
        <label class="field">Add a channel you trust (link or @handle)<input id="cUrl" placeholder="https://www.youtube.com/@…"></label>
        <div class="fields">
          <label class="field">Section<select id="cCat">${CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.en)}</option>`).join('')}</select></label>
          <label class="field">Language<select id="cLang"><option value="en">English</option><option value="hi">Hindi</option><option value="auto">Both</option></select></label>
        </div>
        <button class="pill primary" id="cAdd" ${keyOn ? '' : 'disabled'}>Add channel</button>
        ${keyOn ? '' : '<p>Needs the API key above.</p>'}
        <p class="err" id="cErr"></p>
      </div>

      <div class="box">
        <h3>⏱ Daily time limit (optional)</h3>
        <p>Watched today: <span class="stat">${used}</span> min</p>
        <div class="fields">
          <label class="field">Daily limit
            <select id="pLimit">${limits.map((m) => `<option value="${m}" ${m === state.settings.limitMin ? 'selected' : ''}>${m ? m + ' minutes' : 'No limit'}</option>`).join('')}</select>
          </label>
        </div>
        <div class="row-btns">
          <label class="check"><input type="checkbox" id="pAuto" ${state.settings.autoplay ? 'checked' : ''}> Autoplay next video</label>
          <button class="pill" id="pResetUse">Reset today</button>
        </div>
      </div>

      <div class="box">
        <h3>➕ Add a single video</h3>
        <p>Paste a YouTube link of any bhajan, katha or satsang they like.</p>
        <label class="field">YouTube link or ID<input id="aUrl" placeholder="https://youtu.be/…"></label>
        <label class="field">Title they will see<input id="aTitle" maxlength="70" placeholder="जैसे: हनुमान चालीसा"></label>
        <div class="fields">
          <label class="field">Category<select id="aCat">${CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.en)}</option>`).join('')}</select></label>
          <label class="field">Language<select id="aLang"><option value="en">English</option><option value="hi">Hindi</option><option value="both">Both</option></select></label>
          <label class="field">Class<select id="aLv"><option value="all">All</option><option value="little">Nursery–KG</option><option value="big">Class 1–5</option></select></label>
        </div>
        <div class="row-btns">
          <label class="check"><input type="checkbox" id="aReel"> Short / Reel</label>
          <button class="pill primary" id="aAdd">Add video</button>
        </div>
        <p class="err" id="aErr"></p>
      </div>

      <div class="box">
        <h3>🎛 Manage built-in videos</h3>
        <p>Untick to hide. ${state.hidden.size} hidden/blocked · ${state.broken.size} unavailable.
          Tip: to block any video from the unlimited feeds, tap <b>🚫</b> while it plays.</p>
        <label class="field"><input id="mFilter" placeholder="Filter by title…" value="${esc(mFilter)}"></label>
        <div class="mlist" id="mList"></div>
        <div class="row-btns" style="margin-top:10px">
          <button class="pill" id="pRecheck">Re-check unavailable videos</button>
          <button class="pill" id="pShowAll">Unhide / unblock all</button>
        </div>
      </div>

      <div class="box">
        <h3>💾 Backup</h3>
        <p>Save your added videos, channels, hidden list and settings, or move them to another phone. (The API key is not included.)</p>
        <div class="row-btns">
          <button class="pill" id="pExport">Export</button>
          <label class="pill" style="cursor:pointer">Import<input type="file" id="pImport" accept="application/json" hidden></label>
          <button class="pill" id="pInstall">📲 Install app</button>
          <button class="pill" id="pPin">Change PIN</button>
        </div>
      </div>

      <div class="box">
        <h3>👴👵 Setting it up for Mummy & Papa</h3>
        <ul class="tips">
          <li>Open the app link on their phone → browser menu → <b>Add to Home screen</b>. A 🪔 Bhakti Tube icon appears — they just tap it.</li>
          <li>Autoplay is on: bhajans and satsang continue one after another. Turn it off above if they prefer.</li>
          <li>Tap ❤️ on their favourite bhajans — they stay in the ❤️ tab forever.</li>
          <li>If any video is not right, tap 🚫 while it plays (needs your PIN) — it never shows again.</li>
          <li>Add any other bhakti channel they love from “Trusted channels” (needs the API key).</li>
          <li>YouTube may show short ads on some videos — that is controlled by YouTube.</li>
        </ul>
      </div>`;
    renderManageList();
    bindPanel();
  }

  function renderManageList() {
    const f = mFilter.trim().toLowerCase();
    const groups = CATEGORIES.map((c) => {
      const items = [...staticVideos(), ...staticReels()].filter((v) => v.c === c.id && (!f || v.t.toLowerCase().includes(f)));
      if (!items.length) return '';
      return `<div class="mgroup">${c.emoji} ${esc(c.en)}</div>` + items.map((v) => {
        const isCustom = state.custom.some((x) => x.id === v.id);
        const off = state.hidden.has(v.id) || state.broken.has(v.id);
        return `<div class="mitem ${off ? 'off' : ''}">
          <img loading="lazy" src="${thumb(v.id)}" alt="">
          <div class="mt">${esc(v.t)}<small>${isReel(v) ? 'Reel · ' : ''}${v.l === 'hi' ? 'Hindi' : v.l === 'both' ? 'Both' : 'English'}${state.broken.has(v.id) ? ' · unavailable' : ''}${isCustom ? ' · added by you' : ''}</small></div>
          ${isCustom ? `<button class="pill danger" data-del="${esc(v.id)}">Delete</button>` : ''}
          <input type="checkbox" style="width:24px;height:24px;accent-color:var(--accent)" data-toggle="${esc(v.id)}" ${state.hidden.has(v.id) ? '' : 'checked'}>
        </div>`;
      }).join('');
    }).join('');
    $('#mList').innerHTML = groups || '<p>No match.</p>';
  }

  function bindPanel() {
    $('#pLock').onclick = () => { state.parentOpen = false; location.hash = '#home'; };
    // API key
    $('#kSave').onclick = async () => {
      const k = $('#kKey').value.trim(), err = $('#kErr');
      err.style.color = ''; err.textContent = '';
      if (!/^AIza[0-9A-Za-z_-]{30,}$/.test(k)) { err.textContent = 'That does not look like a Google API key (it starts with “AIza”).'; return; }
      F.setKey(k); err.textContent = 'Testing…';
      try {
        if (await F.testKey()) { err.style.color = 'var(--ok)'; err.textContent = '✅ Key works! Unlimited videos are on.'; F.clearFeeds(); reelBuilt = ''; }
        else err.textContent = 'The key answered, but no video came back. Try again.';
      } catch (e) {
        err.textContent = e.status === 403 ? 'Key refused (403). Check that YouTube Data API v3 is enabled and the website restriction includes this site.' :
          e.status === 400 ? 'Key is not valid (400). Copy it again.' : 'Could not test the key: ' + e.message;
      }
    };
    $('#kClear') && ($('#kClear').onclick = () => { F.setKey(''); F.clearFeeds(); reelBuilt = ''; renderPanel(); toast('Key removed'); });
    $('#kRefresh').onclick = () => { F.clearFeeds(); apiItems.clear(); Object.values(state.favItems).forEach((it) => apiItems.set(it.id, it)); reelBuilt = ''; toast('Feeds will reload fresh'); };
    // channels
    $('#cAdd').onclick = async () => {
      const err = $('#cErr'); err.style.color = ''; err.textContent = 'Checking…';
      try {
        const name = await F.addChannel($('#cUrl').value, $('#cCat').value, $('#cLang').value);
        reelBuilt = ''; toast('Added ' + name); renderPanel();
      } catch (e) { err.textContent = e.message || 'Could not add that channel.'; }
    };
    $$('[data-rmch]').forEach((b) => (b.onclick = () => { F.removeChannel(b.dataset.rmch); reelBuilt = ''; renderPanel(); }));
    // screen time
    $('#pLimit').onchange = (e) => { state.settings.limitMin = +e.target.value; save.settings(); toast('Saved'); };
    $('#pAuto').onchange = (e) => { state.settings.autoplay = e.target.checked; save.settings(); };
    $('#pResetUse').onclick = () => { state.usage = { date: today(), sec: 0 }; save.usage(); renderPanel(); };
    // manage
    $('#mFilter').oninput = (e) => { mFilter = e.target.value; renderManageList(); };
    $('#mList').onchange = (e) => {
      const id = e.target.dataset.toggle; if (!id) return;
      if (e.target.checked) state.hidden.delete(id); else state.hidden.add(id);
      save.hidden(); e.target.closest('.mitem').classList.toggle('off', !e.target.checked);
      reelBuilt = '';
    };
    $('#mList').onclick = (e) => {
      const id = e.target.dataset.del; if (!id) return;
      state.custom = state.custom.filter((v) => v.id !== id); save.custom(); reelBuilt = ''; renderPanel();
    };
    $('#pShowAll').onclick = () => { state.hidden.clear(); save.hidden(); reelBuilt = ''; renderPanel(); };
    $('#pRecheck').onclick = async () => {
      const ids = [...state.broken]; if (!ids.length) { toast('Nothing to re-check'); return; }
      toast('Checking…');
      for (const id of ids) if (await checkThumb(id)) state.broken.delete(id);
      save.broken(); reelBuilt = ''; renderPanel();
      toast(`${ids.length - state.broken.size} video(s) back`);
    };
    // add single video
    $('#aAdd').onclick = async () => {
      const err = $('#aErr'); err.textContent = '';
      const id = parseId($('#aUrl').value);
      const t = $('#aTitle').value.trim();
      if (!id) { err.textContent = 'That does not look like a YouTube link.'; return; }
      if (!t) { err.textContent = 'Please type a title.'; return; }
      if ([...staticVideos(), ...staticReels()].some((v) => v.id === id)) { err.textContent = 'This video is already in the list.'; return; }
      $('#aAdd').disabled = true;
      const ok = await checkThumb(id);
      $('#aAdd').disabled = false;
      if (!ok) { err.textContent = 'Could not find that video. Check the link.'; return; }
      state.custom.push({ id, t, c: $('#aCat').value, l: $('#aLang').value, lv: $('#aLv').value, reel: $('#aReel').checked });
      state.broken.delete(id); state.hidden.delete(id); save.broken(); save.hidden(); save.custom(); reelBuilt = '';
      toast('Video added ✅'); renderPanel();
    };
    // backup
    $('#pExport').onclick = () => {
      const data = { app: 'bhakti-tube', v: 1, custom: state.custom, hidden: [...state.hidden], favs: [...state.favs], favItems: state.favItems, settings: state.settings, channels: F.customChannels() };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = `bhakti-tube-backup-${today()}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $('#pImport').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (d.app !== 'bhakti-tube') throw new Error('not a backup');
        state.custom = (d.custom || []).filter((v) => v && ID_RE.test(v.id) && typeof v.t === 'string' && catById[v.c]).map((v) => ({
          id: v.id, t: v.t.slice(0, 70), c: v.c, l: ['en', 'hi', 'both'].includes(v.l) ? v.l : 'en',
          lv: ['all', 'little', 'big'].includes(v.lv) ? v.lv : 'all', reel: !!v.reel,
        }));
        state.hidden = new Set((d.hidden || []).filter((x) => ID_RE.test(x)));
        state.favs = new Set((d.favs || []).filter((x) => ID_RE.test(x)));
        state.favItems = {};
        Object.values(d.favItems || {}).forEach((it) => {
          if (it && ID_RE.test(it.id) && typeof it.t === 'string' && catById[it.c]) state.favItems[it.id] = { id: it.id, t: it.t.slice(0, 70), c: it.c, l: it.l === 'hi' ? 'hi' : 'en', lv: 'all', reel: !!it.reel, api: 1 };
        });
        state.settings = { limitMin: Number(d.settings?.limitMin) || 0, autoplay: d.settings?.autoplay !== false };
        const chans = (d.channels || []).filter((c) => c && /^UC[A-Za-z0-9_-]{22}$/.test(c.id) && catById[c.c])
          .map((c) => ({ key: 'c_' + c.id, id: c.id, name: String(c.name || c.id).slice(0, 60), l: ['en', 'hi', 'auto'].includes(c.l) ? c.l : 'en', c: c.c }));
        store.set('channels', chans);
        save.custom(); save.hidden(); save.favs(); save.settings(); F.clearFeeds(); reelBuilt = '';
        toast('Backup restored'); renderPanel();
      } catch { toast('यह Bhakti Tube का बैकअप नहीं है'); }
    };
    $('#pInstall').onclick = doInstall;
    $('#pPin').onclick = async () => {
      const p = prompt('New 4-digit PIN');
      if (p == null) return;
      if (!/^\d{4}$/.test(p)) { toast('PIN must be 4 digits'); return; }
      store.set('pin', await hash(p)); toast('PIN changed');
    };
  }
  function parseId(s) {
    s = (s || '').trim();
    if (ID_RE.test(s)) return s;
    try {
      const u = new URL(s);
      const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
      let id = null;
      if (host === 'youtu.be') id = u.pathname.slice(1, 12);
      else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
        id = u.searchParams.get('v') || (u.pathname.match(/\/(shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/) || [])[2];
      }
      return id && ID_RE.test(id) ? id : null;
    } catch { return null; }
  }

  // ── install prompt ──────────────────────────────────────────
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferredPrompt = e;
    if (!store.get('installDismissed', false)) $('#installBar').classList.remove('hidden');
  });
  async function doInstall() {
    if (!deferredPrompt) { toast('Use the browser menu → “Add to Home screen”'); return; }
    deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null;
    $('#installBar').classList.add('hidden');
  }
  $('#installBtn').onclick = doInstall;
  $('#installClose').onclick = () => { $('#installBar').classList.add('hidden'); store.set('installDismissed', true); };

  // ── kid-proofing ────────────────────────────────────────────
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) P.player.classList.remove('fs'); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { save.usage(); try { main && mainReady && main.pauseVideo(); } catch {} pauseReel(); }
  });
  const net = () => $('#offline').classList.toggle('hidden', navigator.onLine);
  window.addEventListener('online', net); window.addEventListener('offline', net); net();

  // ── boot ────────────────────────────────────────────────────
  syncSeg();
  if (location.hash.startsWith('#play/')) {
    const id = location.hash.slice(6);
    history.replaceState(null, '', '#home'); route();
    if (findItem(id)) openPlayer(id);
  } else route();
  if (overLimit()) lockNow();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // When a new version is installed, reload once so the latest app shows immediately.
    let reloaded = false;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded || !hadController) return;
      reloaded = true; location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
        .then((reg) => { reg.update().catch(() => {}); setInterval(() => reg.update().catch(() => {}), 30 * 60e3); })
        .catch(() => {});
    });
  }
})();
