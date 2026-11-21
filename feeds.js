/*
 * Bhakti Tube — unlimited bhakti feeds (free mode, or YouTube Data API v3 with a key).
 *
 * Every video that comes in through here must pass ALL of:
 *   • from a trusted bhakti channel or a hand-picked playlist (below / family-added)
 *   • embeddable, public, not live
 *   • title not matching the blocklist (controversy / politics / news / remix / vulgar)
 *   • fits the section's topic filter (for mixed channels)
 *
 * Quota (free key = 10,000 units/day): a page of 50 videos costs ~2 units.
 * Results are cached on the device for 12 h.
 */
(() => {
  'use strict';

  // ── Trusted bhakti channels (official / authorised) ─────────
  const CHANNELS = {
    premanand_vrm: { id: 'UCD2j_fwM7NO4a1KFk5k_TUQ', name: 'प्रेमानंद जी महाराज (Vrindavan Ras Mahima)', l: 'hi' },
    premanand_bm:  { id: 'UC_fmMgNql89jbFI8TNcq9Vg', handle: '@BhajanMarg', name: 'प्रेमानंद जी महाराज', l: 'hi' },
    bhajanmarg:    { handle: '@BhajanMarg', name: 'Bhajan Marg – प्रेमानंद जी', l: 'hi' },
    aniruddha:     { id: 'UCDe0DwkMVFfSIoiYdQUPQmQ', name: 'अनिरुद्धाचार्य जी', l: 'hi' },
    aniruddhashorts: { id: 'UC58nWuJ36o86MKAesTbr0rw', name: 'अनिरुद्धाचार्य जी Shorts', l: 'hi' },
    gaurigopal:    { id: 'UCLkH40KZQXWKUWERAPhcVDg', name: 'गौरी गोपाल आश्रम', l: 'hi' },
    jaya:          { id: 'UCfwa_zKl8-zC9rQDWIEixgg', name: 'जया किशोरी जी', l: 'hi' },
    devkinandan:   { id: 'UCyaFD-eJXr20FL5CPHzlqzw', handle: '@DevkinandanThakurJiMaharaj', name: 'देवकीनंदन ठाकुर जी', l: 'hi' },
    indresh:       { id: 'UCsjMAEPcv7-oNGHtRU9Vg6w', name: 'इंद्रेश उपाध्याय जी (BhaktiPath)', l: 'hi' },
    pradeep:       { id: 'UCUUIz69kK3Ib5bD4hWLKAwA', name: 'पं. प्रदीप मिश्रा जी', l: 'hi' },
    morari:        { handle: '@MorariBapu', name: 'मोरारी बापू (Chitrakutdham)', l: 'hi' },
    snd:           { id: 'UCpJuVGUhdubsS7QAjHMACOQ', name: 'मोरारी बापू (Sangeetni Duniya)', l: 'hi' },
    tseries:       { id: 'UCaayLD9i5x4MmIoVZxXSv_g', name: 'T-Series Bhakti Sagar', l: 'hi' },
    tilak:         { handle: '@Tilak', name: 'Tilak', l: 'hi' },
    ramayan:       { id: 'UCE8bLPZhE5Ws4BSCNV1uuUw', name: 'रामायण (Tilak)', l: 'hi' },
    satsangtv:     { id: 'UCJeQx6mAyNdPUc9sJA866Xw', name: 'Satsang TV (Sanskar)', l: 'hi' },
    anup:          { handle: '@Anup-Jalota', name: 'अनूप जलोटा', l: 'hi' },
    sharda:        { id: 'UCAaE0bNji_X3R3dzgwA31pg', name: 'शारदा सिन्हा', l: 'hi' },
  };

  // ── Topic filters for mixed channels ───────────────────────
  const RX = {
    katha: /(katha|कथा|bhagwat|भागवत|mahapuran|महापुराण|ram ?katha|राम कथा|shiv ?puran|शिव पुराण|day\s*-?\s*\d|दिन\s*\d)/i,
    pravachan: /(pravachan|प्रवचन|satsang|सत्संग|vartalaap|वार्तालाप|prashn|प्रश्न|प्रसंग|motivat|जीवन|सीख|बात|क्या करें|कैसे|क्यों)/i,
    bhajan: /(bhajan|भजन|kirtan|कीर्तन|sankirtan|संकीर्तन|song|गीत|aarti|आरती|naam ?jap|नाम ?जप|dhun|धुन)/i,
    krishna: /(krishna|krishn|radhe|radha|shyam|kanha|kanhaiya|govind|gopal|banke|bihari|vrindavan|कृष्ण|राधे|राधा|श्याम|कान्हा|कन्हैया|गोविंद|गोपाल|बांके|बिहारी|वृंदावन)/i,
    ram: /(\bram\b|shri ram|sita|siya|hanuman|bajrang|balaji|ramayan|chaupai|राम|सीता|सिया|हनुमान|बजरंग|बालाजी|रामायण|चौपाई|सुंदरकांड|sundarkand)/i,
    shiv: /(shiv|shiva|mahadev|bholenath|bhole|shankar|mahakal|rudra|शिव|महादेव|भोले|शंकर|महाकाल|रुद्र|नमः शिवाय)/i,
    devi: /(mata|maiya|maa\b|durga|devi|ambe|jagdambe|kali|navratri|vaishno|sherawali|माता|मैया|माँ|दुर्गा|देवी|अम्बे|जगदम्बे|काली|नवरात्रि|वैष्णो|शेरावाली)/i,
    aarti: /(aarti|arti|chalisa|mantra|stuti|amritwani|stotra|path|आरती|चालीसा|मंत्र|स्तुति|अमृतवाणी|स्तोत्र|पाठ)/i,
    lok: /(chhath|छठ|bhojpuri|भोजपुरी|maithili|मैथिली|lok ?geet|लोकगीत|deenanath|दीनानाथ|sharda sinha|शारदा सिन्हा)/i,
  };

  // ── Sources per section ─────────────────────────────────────
  const FEEDS = {
    satsang: [
      { ch: 'premanand_vrm' }, { ch: 'premanand_bm' }, { ch: 'bhajanmarg' },
      { ch: 'aniruddha', exclude: RX.katha }, { ch: 'jaya', exclude: RX.bhajan }, { ch: 'gaurigopal' },
      { ch: 'devkinandan', match: RX.pravachan }, { ch: 'indresh', match: RX.pravachan },
    ],
    katha: [
      { ch: 'aniruddha', match: RX.katha }, { ch: 'devkinandan', match: RX.katha }, { ch: 'indresh', match: RX.katha },
      { ch: 'pradeep', match: RX.katha }, { ch: 'morari' }, { ch: 'snd' }, { ch: 'satsangtv', match: RX.katha },
    ],
    bhajan: [
      { pl: 'PLbxgEIX3Oy3ZJrjjAbMTKntBlKeTkaPnm' }, { pl: 'PLzRbcbIdYvQEuM4CyDtwhWDxYhykuC7nm' }, { pl: 'PLzRbcbIdYvQEB5XfUpL7Pa2velkPnlSbJ' },
      { pl: 'PLWmH5rY00JwUp1jZnwRQXSRNcbPFXrcEh' }, { pl: 'PLZ7ncc5qY3WwH37bfk73l3h8v1QS2U1AJ' }, { ch: 'anup' },
      { ch: 'tseries', match: RX.bhajan }, { ch: 'satsangtv', match: RX.bhajan }, { ch: 'indresh', match: RX.bhajan },
    ],
    krishna: [
      { ch: 'tseries', match: RX.krishna }, { ch: 'indresh', match: RX.krishna }, { ch: 'jaya', match: RX.krishna },
      { ch: 'satsangtv', match: RX.krishna }, { ch: 'premanand_vrm', match: RX.bhajan },
    ],
    ram: [
      { pl: 'PLs2ExaTpuOgiZg5j6hl_RIjBYQGgZ9kP1' }, { pl: 'PLFPJRCFRDARR5bMJBMG0Gzr1J55O1Uj0t' },
      { ch: 'tseries', match: RX.ram }, { ch: 'snd', match: RX.ram }, { ch: 'satsangtv', match: RX.ram },
    ],
    shiv: [
      { ch: 'tseries', match: RX.shiv }, { ch: 'pradeep', exclude: RX.katha }, { pl: 'PL_0dp3i8VV-wNfyO1b5PpoTJhVNGD0t5s' },
      { ch: 'satsangtv', match: RX.shiv },
    ],
    devi: [
      { ch: 'tseries', match: RX.devi }, { ch: 'satsangtv', match: RX.devi },
    ],
    aarti: [
      { ch: 'tseries', match: RX.aarti }, { ch: 'tilak', match: RX.aarti }, { pl: 'PLs2ExaTpuOgiZg5j6hl_RIjBYQGgZ9kP1' },
      { ch: 'satsangtv', match: RX.aarti },
    ],
    ramayan: [
      { pl: 'PLFPJRCFRDARTHQ6y1AsRzzcv3EtJKVqbz' }, { ch: 'ramayan' }, { pl: 'PLFPJRCFRDARSSzF_KOVhjkUMiuoczr3bQ' },
    ],
    lok: [
      { ch: 'sharda' }, { ch: 'tseries', match: RX.lok },
    ],
  };
  // Reels: each trusted channel's Shorts shelf
  const REEL_SOURCES = [
    { ch: 'aniruddhashorts' }, { ch: 'premanand_vrm' }, { ch: 'premanand_bm' }, { ch: 'bhajanmarg' }, { ch: 'aniruddha' },
    { ch: 'jaya' }, { ch: 'indresh' }, { ch: 'devkinandan' }, { ch: 'pradeep' }, { ch: 'tseries' }, { ch: 'gaurigopal' },
  ];

  // Never allowed, whatever the source: controversy / clickbait / politics / news / vulgar / remix
  const BLOCK = /(\b(controversy|controversial|exposed?|scam|fraud|fake|arrest(ed)?|roast(ed)?|reaction|news|breaking|debate|politics?|political|election|bjp|congress|modi|rahul|owaisi|yogi adityanath|vs|fight|slap|thappad|gussa|bhadke|bhadak|viral|prank|dj|remix|sexy|hot|item|arkestra|meme|comedy|funny|horror|ghost|bhoot|bhut|chudail)\b|विवाद|गिरफ्तार|भड़के|भड़का|गुस्सा|थप्पड़|बवाल|लड़ाई|पोल खोल|खुलासा|राजनीति|चुनाव|भूत|चुड़ैल|डीजे|रीमिक्स)/i;
  const REQUIRE_MADE_FOR_KIDS = false; // bhakti videos are not "made for kids"

  const TTL = 12 * 3600e3;
  const MAX_ITEMS = 400;
  const API = 'https://www.googleapis.com/youtube/v3/';

  // ── storage ────────────────────────────────────────────────
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('bt.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('bt.' + k, JSON.stringify(v)); } catch { /* full */ } },
    del(k) { try { localStorage.removeItem('bt.' + k); } catch {} },
  };
  const today = () => new Date().toISOString().slice(0, 10);
  // purge caches left by the old search feature
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('bt.search.')).forEach((k) => {
      const v = JSON.parse(localStorage.getItem(k) || '{}'); if (!v.ts || Date.now() - v.ts > 24 * 3600e3) localStorage.removeItem(k);
    });
  } catch {}

  // ── key + quota ────────────────────────────────────────────
  const key = () => (LS.get('apikey', '') || (window.KIDSTUBE_CONFIG || {}).youtubeApiKey || '').trim();
  const hasKey = () => !!key();
  let quotaHitDate = LS.get('quotaHit', '');
  const quotaOut = () => quotaHitDate === today();
  function addUnits(n) {
    const u = LS.get('units', { date: today(), n: 0 });
    if (u.date !== today()) { u.date = today(); u.n = 0; }
    u.n += n; LS.set('units', u);
  }
  function units() { const u = LS.get('units', { date: today(), n: 0 }); return u.date === today() ? u.n : 0; }

  async function api(path, params, cost = 1) {
    const k = key();
    if (!k) { const e = new Error('no key'); e.noKey = true; throw e; }
    if (quotaOut()) { const e = new Error('quota'); e.quota = true; throw e; }
    const u = new URL(API + path);
    Object.entries(params).forEach(([a, b]) => { if (b !== '' && b != null) u.searchParams.set(a, b); });
    u.searchParams.set('key', k);
    const r = await fetch(u.toString());
    addUnits(cost);
    if (!r.ok) {
      let reason = '';
      try { const j = await r.json(); reason = j?.error?.errors?.[0]?.reason || j?.error?.status || ''; } catch {}
      const e = new Error(reason || ('HTTP ' + r.status)); e.status = r.status; e.reason = reason;
      if (/quota|rateLimit|dailyLimit/i.test(reason)) { e.quota = true; quotaHitDate = today(); LS.set('quotaHit', quotaHitDate); }
      throw e;
    }
    return r.json();
  }

  // ── channels ───────────────────────────────────────────────
  const customChannels = () => LS.get('channels', []);
  function allChannels() {
    const out = { ...CHANNELS };
    customChannels().forEach((c) => { out[c.key] = c; });
    return out;
  }
  const chMap = LS.get('chmap', {});
  async function channelId(chKey) {
    const c = allChannels()[chKey]; if (!c) return null;
    if (c.id) return c.id;
    if (chMap[c.handle] !== undefined) return chMap[c.handle];
    try {
      const j = await api('channels', { part: 'id', forHandle: c.handle });
      chMap[c.handle] = j.items?.[0]?.id || null;
    } catch (e) { if (e.quota || e.noKey) throw e; chMap[c.handle] = null; }
    LS.set('chmap', chMap);
    return chMap[c.handle];
  }
  function sourcesFor(cat) {
    const extra = customChannels().filter((c) => c.c === cat).map((c) => ({ ch: c.key }));
    return [...(FEEDS[cat] || []), ...extra];
  }
  function reelSources() {
    return [...REEL_SOURCES, ...customChannels().map((c) => ({ ch: c.key }))];
  }

  // ── fetching ───────────────────────────────────────────────
  async function playlistFor(src, kind) {
    if (src.pl) return src.pl;
    const id = await channelId(src.ch); if (!id) return null;
    const tail = id.slice(2);
    if (kind === 'reel') return 'UUSH' + tail;      // channel's Shorts shelf
    return (src._uu ? 'UU' : 'UULF') + tail;        // long-form uploads (fallback: all uploads)
  }
  async function fetchPage(src, kind, token) {
    const pl = await playlistFor(src, kind);
    if (!pl) return { ids: [], next: null };
    try {
      const j = await api('playlistItems', { part: 'contentDetails', playlistId: pl, maxResults: 50, pageToken: token || '' });
      return { ids: (j.items || []).map((i) => i.contentDetails?.videoId).filter(Boolean), next: j.nextPageToken || null };
    } catch (e) {
      if (e.status === 404 && src.ch && kind !== 'reel' && !src._uu) { src._uu = true; return fetchPage(src, kind, ''); }
      throw e;
    }
  }
  async function details(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const j = await api('videos', { part: 'snippet,contentDetails,status', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
      out.push(...(j.items || []));
    }
    return out;
  }
  function dur(iso) {
    const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '');
    if (!m) return 0;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  }
  function cleanTitle(t) {
    let s = String(t || '').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();
    const cut = s.split(/\s[|｜•]\s|\s-\s(?=[A-Z][A-Za-z ]*(TV|Kids|Songs|Rhymes|Channel))/)[0].trim();
    if (cut.length >= 6) s = cut;
    return s.length > 70 ? s.slice(0, 67).trim() + '…' : s;
  }
  function detectLang(title, chLang, srcLang) {
    const deva = /[ऀ-ॿ]/.test(title);
    const hiWords = /\b(hindi|balgeet|bal geet|kahani|kahaniya|ginti|pahada|varnamala|varnmala|hindi rhymes)\b/i.test(title);
    if (srcLang) return srcLang;
    if (chLang === 'hi') return /\benglish\b/i.test(title) && !deva ? 'en' : 'hi';
    if (chLang === 'en') return deva || hiWords ? 'hi' : 'en';
    return deva || hiWords ? 'hi' : 'en';
  }
  function accept(v, kind, src) {
    const s = v.status || {}, sn = v.snippet || {};
    if (!s.embeddable || s.privacyStatus !== 'public') return false;
    if (REQUIRE_MADE_FOR_KIDS && s.madeForKids !== true) return false;
    if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') return false;
    const d = dur(v.contentDetails?.duration);
    if (kind === 'reel' ? (d < 5 || d > 75) : (d < 60 || d > 4 * 3600)) return false;
    const title = sn.title || '';
    if (BLOCK.test(title)) return false;
    if (src?.match && !src.match.test(title)) return false;
    if (src?.exclude && src.exclude.test(title)) return false;
    if (src?.lang) {
      const chLang = src.ch ? allChannels()[src.ch]?.l : '';
      if (detectLang(title, chLang) !== src.lang) return false;
    }
    return true;
  }
  function toItem(v, src, cat, kind) {
    const sn = v.snippet || {};
    const chLang = src?.ch ? allChannels()[src.ch]?.l : (TRUSTED_LANG.get(sn.channelId) || 'auto');
    return {
      id: v.id, t: cleanTitle(sn.title), c: cat, l: detectLang(sn.title || '', chLang, src?.lang),
      lv: 'all', d: dur(v.contentDetails?.duration), ch: sn.channelId, by: sn.channelTitle || '', reel: kind === 'reel', api: 1,
    };
  }
  const TRUSTED_LANG = new Map(); // channelId -> lang (filled lazily)

  // ── feed engine (round-robin over sources, paged, cached) ──
  const busy = {};
  const mode = () => (hasKey() && !quotaOut() ? 'api' : 'free');
  function stateFor(feedKey, n) {
    const st = LS.get('feed.' + feedKey, null);
    if (st && st.n === n && st.mode === mode() && Date.now() - st.ts < TTL) return st;
    return { ts: Date.now(), n, mode: mode(), items: [], src: Array.from({ length: n }, () => ({ token: '', done: false, ids: null, pos: 0 })), rr: 0 };
  }
  function cached(feedKey) {
    const st = LS.get('feed.' + feedKey, null);
    return st && Date.now() - st.ts < TTL ? st.items : [];
  }
  function exhausted(feedKey, n) {
    const st = LS.get('feed.' + feedKey, null);
    return !!st && st.n === n && st.mode === mode() && st.src.every((s) => s.done);
  }
  /**
   * Load more items for a feed.
   * @param feedKey  'cat:abc' | 'reels'
   * @param sources  array of {ch|pl, match?, exclude?, lang?}
   * @param kind     'main' | 'reel'
   * @param opts     { want, skip:Set<id>, cat }
   */
  function more(feedKey, sources, kind, opts = {}) {
    if (busy[feedKey]) return busy[feedKey];
    if (mode() === 'free') {
      busy[feedKey] = moreFree(feedKey, sources, kind, opts);
      return busy[feedKey].finally(() => { busy[feedKey] = null; });
    }
    const want = opts.want || 16, skip = opts.skip || new Set();
    busy[feedKey] = (async () => {
      const st = stateFor(feedKey, sources.length);
      const seen = new Set(st.items.map((i) => i.id));
      const out = [];
      let calls = 0;
      while (out.length < want && calls < 10) {
        const live = st.src.map((_, i) => i).filter((i) => !st.src[i].done);
        if (!live.length) break;
        const i = live[st.rr % live.length]; st.rr++; calls++;
        const s = st.src[i], src = sources[i];
        try {
          const { ids, next } = await fetchPage(src, kind, s.token);
          s.token = next || ''; if (!next) s.done = true;
          const fresh = ids.filter((id) => !seen.has(id) && !skip.has(id));
          if (!fresh.length) continue;
          const vids = await details(fresh);
          for (const v of vids) {
            if (!accept(v, kind, src)) continue;
            const it = toItem(v, src, opts.cat || '', kind);
            if (seen.has(it.id)) continue;
            seen.add(it.id); out.push(it);
          }
        } catch (e) {
          if (e.quota || e.noKey) break;
          s.done = true; // broken source: skip it from now on
        }
      }
      st.items.push(...out);
      if (st.items.length > MAX_ITEMS) st.items = st.items.slice(st.items.length - MAX_ITEMS);
      st.ts = st.ts || Date.now();
      LS.set('feed.' + feedKey, st);
      return out;
    })();
    return busy[feedKey].finally(() => { busy[feedKey] = null; });
  }


  // ── key-free engine ────────────────────────────────────────
  // Reads whole playlists (a channel's uploads/Shorts shelf or a topic playlist, up to 200
  // videos each) through a hidden, muted YouTube player (cuePlaylist + getPlaylist).
  // Titles come from noembed.com (a public oEmbed service) so the blocklist and topic
  // filters still apply. If a title can't be fetched, mixed-topic sources are skipped.
  const waitYT = () => new Promise((res) => {
    if (window.YT && window.YT.Player) return res();
    const t = setInterval(() => { if (window.YT && window.YT.Player) { clearInterval(t); res(); } }, 200);
  });
  let loaderP = null, loaderQueue = Promise.resolve();
  function loader() {
    if (loaderP) return loaderP;
    loaderP = waitYT().then(() => new Promise((res) => {
      const box = document.createElement('div');
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;opacity:0;pointer-events:none;';
      const d = document.createElement('div'); d.id = 'btListLoader'; box.appendChild(d); document.body.appendChild(box);
      const pl = new YT.Player('btListLoader', {
        host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 0, controls: 0, mute: 1, playsinline: 1, origin: location.origin },
        events: { onReady: () => res(pl) },
      });
    }));
    return loaderP;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function readPlaylist(listId) {
    const c = LS.get('pl.' + listId, null);
    if (c && Date.now() - c.ts < 24 * 3600e3) return c.ids;
    // one playlist at a time through the single hidden player
    const job = loaderQueue.then(async () => {
      const p = await loader();
      let before = '';
      try { before = JSON.stringify(p.getPlaylist() || []); } catch {}
      try { p.cuePlaylist({ listType: 'playlist', list: listId, index: 0 }); } catch { return []; }
      for (let t = 0; t < 32; t++) { // up to ~8 s
        await sleep(250);
        let ids = null;
        try { ids = p.getPlaylist(); } catch {}
        if (ids && ids.length && JSON.stringify(ids) !== before) return ids.filter((x) => /^[A-Za-z0-9_-]{11}$/.test(x));
      }
      return [];
    });
    loaderQueue = job.catch(() => []);
    const ids = await job;
    LS.set('pl.' + listId, { ts: Date.now(), ids });
    return ids;
  }
  const titleCache = LS.get('titles', {});
  let titleDirty = 0;
  async function titleOf(id) {
    if (titleCache[id] !== undefined) return titleCache[id];
    try {
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch('https://noembed.com/embed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: ctl.signal });
      clearTimeout(to);
      const j = await r.json();
      titleCache[id] = j && !j.error && j.title ? { t: j.title, a: j.author_name || '' } : null;
    } catch { return undefined; } // network hiccup: don't cache
    if (++titleDirty % 20 === 0) saveTitles();
    return titleCache[id];
  }
  function saveTitles() {
    const keys = Object.keys(titleCache);
    if (keys.length > 4000) keys.slice(0, keys.length - 4000).forEach((k) => delete titleCache[k]);
    LS.set('titles', titleCache);
  }
  async function mapLimit(arr, n, fn) {
    const out = new Array(arr.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, arr.length) }, async () => { while (i < arr.length) { const k = i++; out[k] = await fn(arr[k]); } }));
    return out;
  }
  async function freeListFor(src, kind, s) {
    if (src.pl) return readPlaylist(src.pl);
    const ch = allChannels()[src.ch]; if (!ch || !ch.id) return [];
    const tail = ch.id.slice(2);
    if (kind === 'reel') return readPlaylist('UUSH' + tail);
    let ids = await readPlaylist('UULF' + tail);
    if (!ids.length) ids = await readPlaylist('UU' + tail);
    return ids;
  }
  async function moreFree(feedKey, sources, kind, opts) {
    const want = opts.want || 16, skip = opts.skip || new Set();
    const st = stateFor(feedKey, sources.length);
    const seen = new Set(st.items.map((i) => i.id));
    const out = [];
    let rounds = 0;
    while (out.length < want && rounds < 12) {
      const live = st.src.map((_, i) => i).filter((i) => !st.src[i].done);
      if (!live.length) break;
      const i = live[st.rr % live.length]; st.rr++; rounds++;
      const s = st.src[i], src = sources[i];
      if (!s.ids) { try { s.ids = await freeListFor(src, kind, s); } catch { s.ids = []; } }
      const chunk = s.ids.slice(s.pos, s.pos + 12); s.pos += chunk.length;
      if (s.pos >= s.ids.length) s.done = true;
      const fresh = chunk.filter((id) => !seen.has(id) && !skip.has(id));
      if (!fresh.length) continue;
      const titles = await mapLimit(fresh, 6, titleOf);
      const chLang = src.ch ? allChannels()[src.ch]?.l : 'auto';
      const label = src.ch ? allChannels()[src.ch]?.name : '';
      fresh.forEach((id, k) => {
        const tt = titles[k];
        const raw = tt ? tt.t : '';
        if (!raw && (src.match || src.lang)) return;          // can't verify topic → skip
        if (raw && BLOCK.test(raw)) return;
        if (raw && src.match && !src.match.test(raw)) return;
        if (raw && src.exclude && src.exclude.test(raw)) return;
        const l = raw ? detectLang(raw, chLang, src.lang) : (src.lang || (chLang === 'hi' ? 'hi' : 'en'));
        if (src.lang && l !== src.lang) return;
        seen.add(id);
        out.push({ id, t: raw ? cleanTitle(raw) : (label ? '▶ ' + label : '▶ Learning video'), c: opts.cat || '', l, lv: 'all', by: tt?.a || label || '', reel: kind === 'reel', api: 1 });
      });
    }
    saveTitles();
    st.items.push(...out);
    if (st.items.length > MAX_ITEMS) st.items = st.items.slice(st.items.length - MAX_ITEMS);
    LS.set('feed.' + feedKey, st);
    return out;
  }

  // ── parent tools ───────────────────────────────────────────
  function setKey(k) { LS.set('apikey', (k || '').trim()); quotaHitDate = ''; LS.del('quotaHit'); }
  async function testKey() {
    const j = await api('videos', { part: 'id', id: 'XqZsoesa55w' });
    return (j.items || []).length > 0;
  }
  function parseChannel(input) {
    const s = (input || '').trim();
    if (/^UC[A-Za-z0-9_-]{22}$/.test(s)) return { id: s };
    if (/^@[\w.-]{3,}$/.test(s)) return { handle: s };
    try {
      const u = new URL(s);
      const m = u.pathname.match(/\/channel\/(UC[A-Za-z0-9_-]{22})/); if (m) return { id: m[1] };
      const h = u.pathname.match(/\/(@[\w.-]{3,})/); if (h) return { handle: h[1] };
    } catch {}
    return null;
  }
  async function addChannel(input, cat, lang) {
    const p = parseChannel(input); if (!p) throw new Error('That is not a YouTube channel link.');
    const j = await api('channels', p.id ? { part: 'snippet', id: p.id } : { part: 'snippet', forHandle: p.handle });
    const it = j.items?.[0]; if (!it) throw new Error('Channel not found.');
    const list = customChannels().filter((c) => c.id !== it.id);
    list.push({ key: 'c_' + it.id, id: it.id, name: it.snippet?.title || it.id, l: lang, c: cat });
    LS.set('channels', list);
    clearFeeds();
    return it.snippet?.title || it.id;
  }
  function removeChannel(id) { LS.set('channels', customChannels().filter((c) => c.id !== id)); clearFeeds(); }
  function clearFeeds() {
    try { Object.keys(localStorage).filter((k) => k.startsWith('bt.feed.') || k.startsWith('bt.pl.')).forEach((k) => localStorage.removeItem(k)); } catch {}
  }

  window.Feeds = {
    hasKey, quotaOut, units, mode, more, cached, exhausted, sourcesFor, reelSources,
    setKey, testKey, addChannel, removeChannel, customChannels, clearFeeds,
    builtInChannels: () => Object.values(CHANNELS).map((c) => c.name),
    _internals: { accept, cleanTitle, detectLang, dur, BLOCK },
  };
})();
