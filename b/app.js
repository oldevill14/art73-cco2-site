(function () {
  'use strict';
  const API_BASE = ''; // ที่อยู่หลังบ้าน ว่าง = ที่เดียวกับหน้านี้ ถ้าอยู่เว็บอื่นใส่เช่น 'https://example.go.th/' (ต้องมี / ท้าย)
  const DESIGN = 'b'; // แบบของโฟลเดอร์นี้ ใช้เลือกภาพจากหลังบ้าน
  const { safeUrl, clipOf, loadSite } = ART73_API;
  const apiBase = new URL(API_BASE, document.baseURI).href;
  const main = document.getElementById('main');
  let D, news, images;

  /* ---------- helpers ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => Number(n).toLocaleString('en-US');
  const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  // Picture set in the back office, else the built-in file. A category added later has no file of its own.
  const builtIn = new Set(window.ART73.cats.map(c => 'cat-' + c.id));
  const slotUrl = n => {
    const slot = n.startsWith('hero') ? images.hero : n.startsWith('cat-') ? (images.cats || {})[n.slice(4)] : null;
    return safeUrl(slot && slot[DESIGN], apiBase) && slot[DESIGN];
  };
  // The built-in description fits only the built-in picture.
  const altOf = (n, own) => { const u = slotUrl(n); return u ? esc((images.alt || {})[u] || '') : own; };
  const pic = n => safeUrl(slotUrl(n), apiBase) || `img/${n.startsWith('cat-') && !builtIn.has(n) ? 'trophy' : n}.jpg`;
  const art = (n, alt = '', cls = 'art-i') => `<img class="${cls}" src="${esc(pic(n))}" width="256" height="256" alt="${altOf(n, alt)}" loading="lazy">`;
  // Bar sizes go through the DOM: the server's CSP refuses style="…" in markup.
  const sizeBars = () => main.querySelectorAll('[data-w]').forEach(e => e.style.setProperty('--w', e.dataset.w));
  const norm = s => String(s).toLowerCase()
    .replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0x0E50)
    .replace(/\s+/g, '');
  const normSchool = s => norm(s).replace(/^(โรงเรียน|ร\.?ร\.?)/, '');
  const schoolHref = n => '#/school/' + encodeURIComponent(n);
  const schoolLink = n => `<a class="slink${meClass(n)}" href="${schoolHref(n)}">${esc(n)}</a>`;
  const startMin = t => { const m = /(\d{1,2})\.(\d{2})/.exec(t); return m ? m[1] * 60 + +m[2] : 9999; };
  const timeText = t => /^\d{2}\.\d{2}$/.test(t) ? t + ' น.' : t.replace('-', '–').replace(/(\d)$/, '$1 น.');

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* private mode: choice lasts for this page */ } }
  };
  const NO_SCORE = 'เว็บต้นทางไม่ได้ระบุคะแนนและอันดับ';
  const NO_ROWS = 'พบข้อมูลลงทะเบียน แต่ไม่พบรายการผลบนเว็บต้นทาง';

  /* ---------- derived data ---------- */
  const PLACE = { 'ชนะเลิศ': 1, 'รองชนะเลิศอันดับที่ ๑': 2, 'รองชนะเลิศอันดับที่ ๒': 3 };
  const placeOf = r => PLACE[r] || (/^\d+$/.test(r) ? +r : 999);
  const PLACE_FULL = { 1: 'ชนะเลิศ', 2: '<span class="nb">รองชนะเลิศ</span><span class="nb">อันดับที่ ๑</span>', 3: '<span class="nb">รองชนะเลิศ</span><span class="nb">อันดับที่ ๒</span>' };
  const PLACE_SHORT = { 1: 'ชนะเลิศ', 2: 'รองฯ ๑', 3: 'รองฯ ๒' };
  const MEDALS = [['ทอง', 'g'], ['เงิน', 's'], ['ทองแดง', 'b'], ['เข้าร่วม', 'j']];
  const MCLASS = Object.fromEntries(MEDALS);

  let catName, actByCode, rankBy, medalBy, regBy, entries, tally, schools, days, calTile, medalRows, pin, last;
  // Runs for data.js, then once more if the back office answers.
  function use(data) {
    D = data;
    news = Array.isArray(D.news) ? D.news.filter(n => n && typeof n.title === 'string') : [];
    images = D.images || {};
    catName = Object.fromEntries(D.cats.map(c => [c.id, c.name.replace(/\s*-\s*/, ' – ')]));
    actByCode = new Map(D.acts.map(a => [a.code, a]));
    rankBy = new Map(D.rank.map(r => [r[0], r]));
    medalBy = new Map(D.medal.map(r => [r[0], r]));
    regBy = new Map(D.reg.map(r => [r[0], r]));
    entries = new Map();
    tally = { 'ทอง': 0, 'เงิน': 0, 'ทองแดง': 0, 'เข้าร่วม': 0 };
    D.acts.forEach(a => {
      a.venue = D.venues.find(v => a.place.startsWith(v)) || a.place;
      a.room = a.place.slice(a.venue.length).trim();
      a.key = norm(a.name + a.code);
      a.placeKey = norm(a.place);
      a.note = a.note.replace(/\*/g, '').replace(/^\((.*)\)$/, '$1').trim();
      a.results.forEach(r => {
        if (!entries.has(r[0])) entries.set(r[0], []);
        entries.get(r[0]).push({ act: a, score: r[1], medal: r[2], rank: r[3] });
        if (r[2] in tally) tally[r[2]]++;
      });
    });
    schools = [...new Set([...regBy.keys(), ...medalBy.keys()])].sort((a, b) => a.localeCompare(b, 'th'));
    days = [...new Set(D.acts.map(a => a.date))].filter(Boolean);
    calTile = `<span class="cal" aria-hidden="true"><i>${esc(days[0].split(' ')[1] || '')}</i><b>${days.map(d => parseInt(d, 10)).join('–')}</b></span>`;
    medalRows = D.medal.map((m, i) => {
      const r = rankBy.get(m[0]) || [0, 0, 0, 0];
      return { order: i + 1, name: m[0], teams: (regBy.get(m[0]) || [])[1] || 0, g: m[1], s: m[2], b: m[3], j: m[4], total: m[5], w1: r[1], w2: r[2], w3: r[3] };
    });
    pin = known(store.get('art73-pin')); last = known(store.get('art73-last'));

    document.querySelectorAll('[data-fetched]').forEach(e => { e.textContent = D.meta.fetched; });
    if (D.meta.short) document.querySelector('[data-short]').textContent = D.meta.short;
    const source = safeUrl(D.meta.source);
    if (source) {
      document.querySelectorAll('[data-source]').forEach(a => { a.href = source; });
      document.querySelectorAll('[data-source-text]').forEach(a => { a.textContent = D.meta.source.replace(/^https?:\/\/|\/$/g, ''); });
    }
    const ribbon = D.settings && D.settings.ribbon;
    if (typeof ribbon === 'string' && ribbon.trim()) {
      const e = document.querySelector('[data-ribbon]');
      e.textContent = ribbon; e.classList.remove('nb'); // any length: let it wrap
    }
    // Only the back office can switch the notice off; without it (data.js, GitHub Pages) it always shows.
    // shortcut: noindex is lifted by script, serve the tag from the server if search engines still skip the site.
    const official = !!D.settings && D.settings.prototype === false;
    document.querySelectorAll('[data-prototype]').forEach(e => { e.hidden = official; });
    document.querySelector('meta[name="robots"]').content = official ? 'all' : 'noindex, nofollow';
    document.querySelectorAll('[data-news]').forEach(e => { e.hidden = !news.length; });
  }
  const catCount = id => D.acts.filter(a => a.cat === id).length;
  const medalChips = m => MEDALS.map(([t, c], i) => `<span class="badge m-${c}"><i></i>${t} ${m[i + 1]}</span>`).join('');

  // โรงเรียนของฉัน: a pin wins over the last opened school.
  const known = n => regBy.has(n) || medalBy.has(n) ? n : null;
  const setPin = n => { pin = n; store.set('art73-pin', n); };
  const setLast = n => { last = n; store.set('art73-last', n); };
  const meClass = n => n === (pin || last) ? ' me' : '';

  const winners = a => a.results.filter(r => placeOf(r[3]) === 1);

  const badge = m => MCLASS[m]
    ? `<span class="badge m-${MCLASS[m]}"><i></i>${m}</span>`
    : `<span class="badge none">${NO_SCORE}</span>`;
  const rankTag = r => {
    const p = placeOf(r);
    if (p <= 3) return `<span class="rk p${p}"><b aria-hidden="true">${p}</b><small>${PLACE_SHORT[p]}</small></span>`;
    return r ? `<span class="rk"><b>${p === 999 ? esc(r) : p}</b></span>` : '<span class="rk"><b aria-hidden="true">–</b><span class="vh">ไม่มีอันดับ</span></span>';
  };

  /* ---------- router ---------- */
  const pages = { '': home, results, medals, schools: schoolList, school, schedule, news: newsPage };
  const scrolls = new Map();
  let current = null, viaLink = false, loading = true, quiet = false;

  function parse() {
    const h = location.hash.startsWith('#/') ? location.hash.slice(2) : '';
    const cut = h.indexOf('?');
    const path = cut < 0 ? h : h.slice(0, cut);
    const slash = path.indexOf('/');
    let arg = slash < 0 ? '' : path.slice(slash + 1);
    try { arg = decodeURIComponent(arg); } catch (e) { /* keep the raw text; it ends in the not-found page */ }
    return { page: slash < 0 ? path : path.slice(0, slash), arg, q: new URLSearchParams(cut < 0 ? '' : h.slice(cut + 1)) };
  }

  // Filters live in the URL, so a filtered list can be shared and survives Back.
  function saveQuery(page, params) {
    const u = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v) u.set(k, v); });
    const s = u.toString();
    history.replaceState(null, '', '#/' + page + (s ? '?' + s : ''));
    current = location.hash;
  }

  function render() {
    const r = parse();
    const fn = Object.hasOwn(pages, r.page) ? pages[r.page] : notFound;
    const title = fn(r.arg, r.q);
    current = location.hash;
    document.title = (title ? title + ' | ' : '') + D.meta.title + ' ' + D.meta.short;
    const tab = { '': 'home', school: 'schools' }[r.page] || r.page;
    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.dataset.nav === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function route() {
    if (current !== null) scrolls.set(current, scrollY);
    const first = current === null;
    render();
    if (!first) {
      const h1 = main.querySelector('h1');
      if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    }
    scrollTo({ top: viaLink || first ? 0 : scrolls.get(current) || 0, behavior: 'instant' });
    viaLink = false;
  }

  // Same page, new data: keep the scroll, the typed text and the caret, and do not replay the entrances.
  function refresh() {
    const y = scrollY, old = main.querySelector('input[type="search"]');
    const typing = old && old === document.activeElement;
    quiet = true;
    render();
    quiet = false;
    const box = main.querySelector('input[type="search"]');
    if (old && box && old.id === box.id) {
      box.value = old.value;
      if (typing) { box.focus({ preventScroll: true }); box.setSelectionRange(old.selectionStart, old.selectionEnd); }
    }
    main.getAnimations({ subtree: true }).forEach(a => { if (a.effect.getComputedTiming().endTime !== Infinity) a.finish(); });
    scrollTo({ top: y, behavior: 'instant' });
  }

  const head = (title, sub, pic) => `<header class="phead"><div class="wrap">${pic}<h1>${title}</h1><p>${sub}</p></div></header>`;
  const laurel = '<svg class="laurel" viewBox="0 0 200 180" aria-hidden="true"><use href="#laurel"/></svg>';
  const searchBox = (id, label, ph, val) => `<div class="search"><label class="vh" for="${id}">${label}</label>${icon('search')}<input id="${id}" type="search" autocomplete="off" enterkeyhint="search" placeholder="${ph}" value="${esc(val)}"></div>`;
  const empty = (t, s) => `<div class="empty">${art('school')}<p><b>${t}</b></p><p>${s}</p></div>`;

  function notFound() {
    if (loading) { // the back office may know this page
      main.innerHTML = '<div class="wrap"><p class="empty" data-loading>กำลังโหลดข้อมูล</p></div>';
      return '';
    }
    main.innerHTML = `<div class="wrap"><div class="empty">${art('school')}<h1>ไม่พบหน้าที่ต้องการ</h1><p>ลิงก์อาจไม่ครบหรือชื่อเปลี่ยนไป</p><p><a class="btn" href="#/results">ดูผลการแข่งขันทั้งหมด</a></p></div></div>`;
    return 'ไม่พบหน้า';
  }

  /* ---------- home ---------- */
  function home() {
    const s = D.stats;
    const judged = Object.values(tally).reduce((a, b) => a + b, 0);
    const top = D.rank.slice().sort((a, b) => b[1] - a[1] || b[2] - a[2] || b[3] - a[3]).slice(0, 3);
    const cats = D.cats.map(c => [c.id, catCount(c.id)]).sort((a, b) => b[1] - a[1]);
    const stat = (n, label) => `<div><dt>${label}</dt><dd data-n="${n}">${nf(n)}</dd></div>`;
    const go = (page, pic, title, sub) => `<li><a href="#/${page}">${pic}<span><b>${title}</b><small>${sub}</small></span>${icon('next')}</a></li>`;

    main.innerHTML = `
    <section class="hero">
      <picture class="hero-art"><source media="(min-width: 700px)" srcset="${esc(pic('hero'))}" width="1672" height="941"><img src="${esc(pic('hero-square'))}" width="800" height="800" fetchpriority="high" alt="${altOf('hero', 'ภาพวาดนักเรียนไทยบนเวทียามค่ำ รำไทย ตีระนาด ถือภาพวาด และชูเหรียญรางวัล')}"></picture>
      <div class="wide hero-in">
        <p class="chip-ok">${icon('check')}ประกาศผลแล้ว ${s.announced}/${s.total} กิจกรรม</p>
        <h1><span class="nb">งานศิลปหัตถกรรม</span><span class="nb">นักเรียน</span> <span class="nb ed">ครั้งที่ <b>73</b></span></h1>
        <p class="when"><span class="nb">${icon('pin')}${esc(D.meta.short)}</span> <span class="nb">${icon('calendar')}${esc(D.meta.dates)}</span></p>
        <div class="finder">
          ${searchBox('find', 'ค้นหาโรงเรียนหรือกิจกรรม', 'ชื่อโรงเรียน กิจกรรม หรือรหัส', '')}
          <div id="found" class="found" aria-live="polite"></div>
        </div>
      </div>
      <dl class="wide stats" aria-label="ภาพรวมงาน">${stat(s.schools, 'โรงเรียน')}${stat(s.teams, 'ทีม')}${stat(s.students, 'นักเรียน')}${stat(s.teachers, 'ครูผู้ฝึกสอน')}${stat(s.referees, 'กรรมการ')}</dl>
    </section>

    <div class="wrap" id="mine"></div>${homeClip()}
${newsBlock()}
    <section class="wrap block champs" aria-labelledby="h-top">
      <div class="bhead mid"><h2 id="h-top">โรงเรียนที่ชนะเลิศมากที่สุด</h2><p>เรียงตามจำนวนกิจกรรมที่ได้รางวัลชนะเลิศ</p></div>
      <ol class="honours">
        ${top.map((r, i) => `<li class="h${i + 1}"><span class="vh">อันดับ ${i + 1}</span><div class="wreath">${laurel}<p><b>${r[1]}</b><small>ชนะเลิศ</small></p></div>${schoolLink(r[0])}<p class="sub">${nf((medalBy.get(r[0]) || [])[1] || 0)} เหรียญทอง</p></li>`).join('')}
      </ol>
      <p class="more"><a class="btn alt" href="#/medals">ดูสรุปเหรียญทั้ง ${D.medal.length} โรงเรียน</a></p>
    </section>

    <section class="wrap block split" aria-labelledby="h-med">
      <div class="bhead"><h2 id="h-med"><b class="huge">${nf(tally['ทอง'])}</b> <span class="nb">จาก ${nf(judged)} ผลงาน</span> <span class="nb">ได้เหรียญทอง</span></h2><p>นับจากผลงานที่มีผลการตัดสิน</p></div>
      <dl class="mrows">${MEDALS.map(([m, c]) => `<div class="m-${c}"><dt>${m}</dt><dd>${nf(tally[m])}</dd><i class="track" aria-hidden="true"><i class="f-${c}" data-w="${(tally[m] / judged * 100).toFixed(1)}%"></i></i></div>`).join('')}</dl>
    </section>

    <section class="wrap block split" aria-labelledby="h-cat">
      <div class="bhead"><h2 id="h-cat">เลือกดูตามหมวด<span class="nb">การแข่งขัน</span></h2><p>แตะหมวดเพื่อดูผลการแข่งขัน</p></div>
      <ul class="catlist">${cats.map(([id, n]) => `<li><a href="#/results?cat=${id}">${art('cat-' + id)}<b>${esc(catName[id])}</b><small>${n} กิจกรรม</small></a></li>`).join('')}</ul>
    </section>

    <section class="wrap block" aria-label="ไปต่อ">
      <ul class="quick">
        ${go('medals', art('medal'), 'สรุปเหรียญรางวัล', `${D.medal.length} โรงเรียนที่มีผล`)}
        ${go('schools', art('school'), 'ค้นหาโรงเรียน', 'ดูผลทุกกิจกรรมของโรงเรียน')}
        ${go('schedule', calTile, 'ตารางแข่งขัน', `${days.length} วัน ${D.venues.length} สนาม`)}
      </ul>
      <p class="mute small">จำนวนโรงเรียนต่างกันตามแหล่งข้อมูล: ${s.schools} จากสถิติหน้าแรกของเว็บต้นทาง, ${D.reg.length} จากรายชื่อลงทะเบียน, ${D.medal.length} คือโรงเรียนที่มีผลการแข่งขัน</p>
    </section>`;

    sizeBars();
    const input = document.getElementById('find'), out = document.getElementById('found');
    const suggest = () => {
      const q = norm(input.value), qs = normSchool(input.value);
      if (!q) { out.innerHTML = ''; return; }
      const sc = qs ? schools.filter(n => norm(n).includes(qs)) : [];
      const ac = D.acts.filter(a => a.key.includes(q));
      const more = (n, href, what) => n > 5 ? `<li><a class="all" href="${href}?q=${encodeURIComponent(input.value.trim())}">ดู${what}ทั้งหมด ${n} รายการ</a></li>` : '';
      out.innerHTML = !sc.length && !ac.length ? '<p>ไม่พบโรงเรียนหรือกิจกรรมที่ตรงกับคำค้น</p>' :
        (sc.length ? `<h2>โรงเรียน</h2><ul>${sc.slice(0, 5).map(n => `<li><a class="${meClass(n)}" href="${schoolHref(n)}"><b>${esc(n)}</b><span class="mc">${medalBy.has(n) ? medalChips(medalBy.get(n)) + `<small>${entries.get(n).length} กิจกรรม</small>` : '<small>ไม่พบรายการผล</small>'}</span></a></li>`).join('')}${more(sc.length, '#/schools', 'โรงเรียน')}</ul>` : '') +
        (ac.length ? `<h2>กิจกรรม</h2><ul>${ac.slice(0, 5).map(a => `<li><a href="#/results/${a.code}">${esc(a.name)}</a></li>`).join('')}${more(ac.length, '#/results', 'กิจกรรม')}</ul>` : '');
    };
    input.addEventListener('input', suggest);
    input.addEventListener('focus', suggest);
    input.addEventListener('keydown', e => { if (e.key === 'Escape') out.innerHTML = ''; });
    drawMine();
    enliven();
    return '';
  }

  // Sections below the fold rise in once; numbers count up on the first visit only.
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let counted = false;
  function enliven() {
    if (quiet || calm.matches) return;
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.remove('wait'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    main.querySelectorAll('.block').forEach(b => {
      if (b.getBoundingClientRect().top + scrollY > innerHeight) { b.classList.add('rv', 'wait'); io.observe(b); }
    });
    if (counted) return;
    counted = true;
    const nums = [...main.querySelectorAll('.stats [data-n]')], t0 = performance.now();
    const tick = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / 900));
      nums.forEach(d => { d.textContent = nf(Math.round(d.dataset.n * (1 - (1 - k) ** 3))); });
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function drawMine() {
    const n = pin || last, box = document.getElementById('mine');
    if (!n) { box.innerHTML = ''; return; }
    const m = medalBy.get(n), r = rankBy.get(n);
    box.innerHTML = `<section class="mine" aria-labelledby="h-mine">
      ${art('school')}
      <div><h2 id="h-mine">โรงเรียนของฉัน <small>${pin ? 'ปักหมุดไว้' : 'เปิดดูล่าสุด'}</small></h2>
      <a class="name" href="${schoolHref(n)}">${esc(n)}</a>
      ${m ? `<p class="mc">${medalChips(m)}</p><p>ชนะเลิศ ${r ? r[1] : 0} จาก ${entries.get(n).length} กิจกรรม</p>` : `<p>${NO_ROWS}</p>`}
      <p class="acts"><a class="btn" href="${schoolHref(n)}">ดูผลทั้งหมด</a><button class="btn alt" type="button">ล้าง</button></p></div>
    </section>`;
    box.querySelector('button').addEventListener('click', () => {
      setPin(null); setLast(null); drawMine();
      document.getElementById('find').focus();
    });
  }

  /* ---------- clips (back office only) ---------- */
  const play = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';
  function clip(link, title) {
    const c = clipOf(link), t = esc(title);
    if (!c) return '';
    if (c.facebook) return `<a class="clip-fb" href="${esc(c.facebook)}" target="_blank" rel="noopener noreferrer"><i>${play}</i><span><b>ดูคลิปบน Facebook</b><small>เปิดหน้าต่างใหม่</small></span><span class="vh">${t}</span></a>`;
    return `<div class="clip"><button type="button" data-yt="${c.youtube}" data-title="${t}"><img src="https://i.ytimg.com/vi/${c.youtube}/hqdefault.jpg" width="480" height="360" alt="" loading="lazy"><span class="clip-go">${play}เล่นคลิป<span class="vh"> ${t}</span></span></button></div>`;
  }
  // The YouTube player is requested only after this click.
  main.addEventListener('click', e => {
    const b = e.target.closest('[data-yt]');
    if (!b) return;
    const f = document.createElement('iframe');
    f.title = 'คลิป ' + b.dataset.title;
    f.loading = 'lazy';
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin'; // without a referrer YouTube answers "error 153"
    f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0`;
    b.replaceWith(f);
    f.focus();
  });
  const homeClip = () => {
    const html = clip(D.settings && D.settings.clip, D.meta.title);
    return html && `
    <section class="wrap block" aria-labelledby="h-clip">
      <div class="bhead"><h2 id="h-clip">คลิปเด่น</h2></div>
      ${html}
    </section>`;
  };

  /* ---------- news (back office only) ---------- */
  const thaiDay = new Intl.DateTimeFormat('th-TH-u-ca-buddhist-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' });
  function newsItem(n, tag) {
    const t = new Date(n.published_at || NaN), url = safeUrl(n.url), img = safeUrl(n.image, apiBase);
    const day = isNaN(t) ? '' : thaiDay.formatToParts(t).filter(p => p.type !== 'era').map(p => p.value).join('').trim();
    return `<li class="news-item">${img ? `<img class="news-pic" src="${esc(img)}" alt="${esc(n.image_alt || '')}" loading="lazy">` : ''}<div class="news-in">
      ${day ? `<time datetime="${t.toISOString()}">${day}</time>` : ''}<${tag}>${esc(n.title)}</${tag}>
      ${n.body ? `<p class="news-body">${esc(n.body)}</p>` : ''}${clip(n.clip, n.title)}
      ${url ? `<a class="news-go" href="${esc(url)}" target="_blank" rel="noopener">อ่านรายละเอียด<span class="vh"> ${esc(n.title)} (เปิดหน้าต่างใหม่)</span></a>` : ''}
    </div></li>`;
  }
  const newsBlock = () => !news.length ? '' : `
    <section class="wrap block news" aria-labelledby="h-news">
      <div class="bhead"><h2 id="h-news">ข่าวประชาสัมพันธ์</h2></div>
      <ul class="news-list n${Math.min(news.length, 3)}">${news.slice(0, 3).map(n => newsItem(n, 'h3')).join('')}</ul>
      <p class="more"><a class="btn alt" href="#/news">ดูข่าวทั้งหมด ${news.length} เรื่อง</a></p>
    </section>
`;
  function newsPage(arg) {
    if (arg || !news.length) return notFound();
    main.innerHTML = head('ข่าวประชาสัมพันธ์', `ทั้งหมด ${news.length} เรื่อง เรียงจากใหม่ไปเก่า`, art('school', '', 'art-h')) + `
    <div class="wrap"><ul class="news-list full">${news.map(n => newsItem(n, 'h2')).join('')}</ul></div>`;
    return 'ข่าวประชาสัมพันธ์';
  }

  /* ---------- results ---------- */
  function results(code, query) {
    if (code) return activity(code, query);
    let q = query.get('q') || '', cat = catName[query.get('cat')] ? query.get('cat') : '';
    main.innerHTML = head('ผลการแข่งขัน', `ครบทั้ง ${D.acts.length} กิจกรรมใน ${D.cats.length} หมวด`, art('trophy', '', 'art-h')) + `
    <div class="wrap">
      <div class="tools">
        ${searchBox('q', 'ค้นหาชื่อหรือรหัสกิจกรรม', 'ชื่อกิจกรรมหรือรหัส เช่น 014', q)}
        <div class="chips" role="group" aria-label="เลือกหมวด">
          <button type="button" data-cat="">ทุกหมวด <small>${D.acts.length}</small></button>
          ${D.cats.map(c => `<button type="button" data-cat="${c.id}">${esc(catName[c.id])} <small>${catCount(c.id)}</small></button>`).join('')}
        </div>
      </div>
      <p class="count" aria-live="polite"></p>
      <div id="list"></div>
    </div>`;
    const list = document.getElementById('list'), chips = [...main.querySelectorAll('[data-cat]')];
    const draw = () => {
      const k = norm(q);
      const hit = D.acts.filter(a => (!cat || a.cat === cat) && a.key.includes(k));
      chips.forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
      main.querySelector('.art-h').src = pic(cat ? 'cat-' + cat : 'trophy');
      main.querySelector('.count').textContent = `พบ ${hit.length} กิจกรรม`;
      list.innerHTML = hit.length ? D.cats.map(c => {
        const g = hit.filter(a => a.cat === c.id);
        return g.length ? `<section class="group t${c.id}"><h2>${art('cat-' + c.id)}<span>${esc(catName[c.id])}</span><small>${g.length} กิจกรรม</small></h2><ul class="rows">${g.map(card).join('')}</ul></section>` : '';
      }).join('') : empty('ไม่พบกิจกรรมที่ตรงกับคำค้น', 'ลองพิมพ์คำที่สั้นลง หรือเลือกทุกหมวด');
    };
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; saveQuery('results', { cat, q }); draw(); });
    chips.forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; saveQuery('results', { cat, q }); draw(); }));
    draw();
    const on = chips.find(b => b.dataset.cat === cat);
    if (cat) on.parentNode.scrollLeft = on.offsetLeft - 20;
    return 'ผลการแข่งขัน';
  }

  function card(a) {
    const w = winners(a);
    return `<li class="card">
      <p class="code"><small>รหัส</small> ${a.code}</p>
      <h3><a class="stretch" href="#/results/${a.code}">${esc(a.name)}</a></h3>
      <p class="win">${w.length ? `<small>ชนะเลิศ</small> ${w.map(r => schoolLink(r[0])).join(' ')}` : `<span class="mute">${NO_SCORE}</span>`}</p>
      <p class="meta">${esc(a.date)}<span>${a.results.length} โรงเรียน</span></p>
    </li>`;
  }

  function activity(code, query) {
    const a = actByCode.get(code);
    if (!a) return notFound();
    let q = query.get('q') || '';
    const aclip = clip(a.clip, a.name);
    main.innerHTML = `
    <header class="phead"><div class="wrap">
      ${art('cat-' + a.cat, '', 'art-h')}<a class="back" href="#/results?cat=${a.cat}">${icon('back')}${esc(catName[a.cat])}</a>
      <h1 class="long">${esc(a.name)}</h1>
      <ul class="facts">
        <li>${icon('calendar')}<span>${esc(a.date)}</span></li>
        <li>${icon('clock')}<span>${esc(timeText(a.time))}</span></li>
        <li>${icon('pin')}<span>${esc(a.venue)}${a.room ? `<small>${esc(a.room)}</small>` : ''}</span></li>
      </ul>
      ${a.note ? `<p class="note">หมายเหตุ: ${esc(a.note)}</p>` : ''}
    </div></header>
    <div class="wrap detail">
      ${aclip && `<section aria-labelledby="h-clip"><h2 id="h-clip">คลิปของกิจกรรมนี้</h2>${aclip}</section>`}
      <section aria-labelledby="h-all"><h2 id="h-all">ผลทั้งหมด ${a.results.length} โรงเรียน</h2>
      <div class="tools">${searchBox('q', 'หาโรงเรียนในกิจกรรมนี้', 'หาโรงเรียนในกิจกรรมนี้', q)}</div>
      <p class="count" aria-live="polite"></p>
      <table class="rt"><caption class="vh">ผลการแข่งขัน ${esc(a.name)}</caption>
        <thead><tr><th scope="col">อันดับ</th><th scope="col">โรงเรียน</th><th scope="col" class="n">คะแนน</th></tr></thead>
      </table>
      <p class="mute small">แถบคะแนนแสดงช่วง 60 ถึง 100 คะแนน คะแนน 60 หรือต่ำกว่าจะไม่มีแถบ</p></section>
    </div>`;
    const table = main.querySelector('.rt');
    const draw = () => {
      const hit = a.results.filter(r => norm(r[0]).includes(normSchool(q)));
      main.querySelector('.count').textContent = q ? `พบ ${hit.length} จาก ${a.results.length} โรงเรียน` : '';
      table.querySelectorAll('tbody').forEach(b => b.remove());
      table.insertAdjacentHTML('beforeend', [...new Set(hit.map(r => r[2]))].map(m => {
        const g = hit.filter(r => r[2] === m);
        return `<tbody><tr class="mgrp"><th colspan="3" scope="rowgroup">${badge(m)} <small>${g.length} โรงเรียน</small></th></tr>
        ${g.map(r => `<tr><td>${rankTag(r[3])}</td><th scope="row">${schoolLink(r[0])}${r[1] == null ? '' : `<i class="sbar" data-w="${Math.max(0, (r[1] - 60) / 40 * 100)}%"></i>`}</th><td class="n">${r[1] == null ? '–' : r[1]}</td></tr>`).join('')}</tbody>`;
      }).join(''));
      sizeBars();
    };
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; saveQuery('results/' + a.code, { q }); draw(); });
    draw();
    return a.name;
  }

  /* ---------- medals ---------- */
  const MCOLS = [['order', 'ลำดับต้นทาง'], ['name', 'โรงเรียน', 'ชื่อโรงเรียน'], ['teams', 'ทีมที่ส่ง', 'จำนวนทีมที่ส่ง'], ['g', 'ทอง', 'จำนวนเหรียญทอง'], ['s', 'เงิน', 'จำนวนเหรียญเงิน'], ['b', 'ทองแดง', 'จำนวนเหรียญทองแดง'], ['j', 'เข้าร่วม', 'จำนวนผลเข้าร่วม'], ['total', 'รวมเหรียญ', 'จำนวนเหรียญรวม'], ['w1', 'ชนะเลิศ', 'จำนวนรางวัลชนะเลิศ'], ['w2', 'รองฯ ๑', 'จำนวนรางวัลรองชนะเลิศอันดับที่ ๑'], ['w3', 'รองฯ ๒', 'จำนวนรางวัลรองชนะเลิศอันดับที่ ๒']];

  function medals(arg, query) {
    if (arg) return notFound();
    const ascFirst = k => k === 'order' || k === 'name';
    let q = query.get('q') || '';
    let key = MCOLS.some(c => c[0] === query.get('sort')) ? query.get('sort') : 'order';
    let asc = query.get('dir') ? query.get('dir') === 'asc' : ascFirst(key);
    const maxT = Math.max(...medalRows.map(r => r.total + r.j));
    main.innerHTML = head('สรุปเหรียญรางวัล', `${D.medal.length} โรงเรียนที่มีผลการแข่งขัน`, art('medal', '', 'art-h')) + `
    <div class="wrap">
      <div class="tools row">
        ${searchBox('q', 'ค้นหาโรงเรียน', 'พิมพ์ชื่อโรงเรียน', q)}
        <label class="sel mob"><span>เรียงตาม</span><select id="sort">${MCOLS.map(([k, t]) => `<option value="${k}">${k === 'order' ? 'ลำดับจากเว็บต้นทาง' : t}</option>`).join('')}</select></label>
      </div>
      <p class="count" aria-live="polite"></p>
      <table class="mt" role="table"><caption class="vh">จำนวนเหรียญและรางวัลของแต่ละโรงเรียน กดหัวตารางเพื่อเรียงลำดับ</caption>
        <thead role="rowgroup"><tr role="row">${MCOLS.map(([k, t]) => `<th role="columnheader" scope="col" data-k="${k}"><button type="button">${t}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button></th>`).join('')}</tr></thead>
        <tbody role="rowgroup"></tbody>
      </table>
      <div id="none"></div>
      <p class="mute small">ลำดับต้นทางคือลำดับบนเว็บไซต์ต้นทาง ไม่เปลี่ยนตามวิธีเรียง ช่องรวมเหรียญนับเฉพาะทอง เงิน และทองแดง</p>
    </div>`;
    const body = main.querySelector('tbody'), sel = main.querySelector('#sort');
    const cell = (r, k, t) => `<td role="cell" class="c-${k}${r[k] ? '' : ' zero'}" data-l="${t}">${r[k]}</td>`;
    const draw = () => {
      const k = normSchool(q);
      const rows = medalRows.filter(r => norm(r.name).includes(k)).sort((x, y) =>
        (key === 'name' ? x.name.localeCompare(y.name, 'th') : x[key] - y[key]) * (asc ? 1 : -1) || x.order - y.order);
      main.querySelector('.count').textContent = `แสดง ${rows.length} โรงเรียน ${key === 'order' ? 'ลำดับจากเว็บต้นทาง' : 'เรียงตาม' + MCOLS.find(c => c[0] === key)[2]}${asc === ascFirst(key) ? '' : asc ? ' จากน้อยไปมาก' : ' ย้อนกลับ'}`;
      main.querySelectorAll('th[data-k]').forEach(th => {
        if (th.dataset.k === key) th.setAttribute('aria-sort', asc ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
      });
      sel.value = key;
      body.innerHTML = rows.map(r => `<tr role="row" class="${key === 'order' && r.order <= 3 ? 'lead' : ''}"><td role="cell" class="c-order"><span>ลำดับต้นทาง </span>${r.order}</td><th role="rowheader" scope="row">${schoolLink(r.name)}<i class="mbar" data-w="${((r.total + r.j) / maxT * 100).toFixed(1)}%">${['g', 's', 'b', 'j'].filter(c => r[c]).map(c => `<i class="f-${c}" data-w="${r[c]}"></i>`).join('')}</i></th>${MCOLS.slice(2).map(([c, t]) => cell(r, c, t)).join('')}</tr>`).join('');
      sizeBars();
      main.querySelector('.mt').hidden = !rows.length;
      main.querySelector('#none').innerHTML = rows.length ? '' : empty('ไม่พบโรงเรียนที่ตรงกับคำค้น', 'ตารางนี้มีเฉพาะโรงเรียนที่มีผลการแข่งขัน');
    };
    const save = () => saveQuery('medals', { q, sort: key === 'order' && asc ? '' : key, dir: asc === ascFirst(key) ? '' : asc ? 'asc' : 'desc' });
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; save(); draw(); });
    sel.addEventListener('change', () => { key = sel.value; asc = ascFirst(key); save(); draw(); });
    main.querySelectorAll('th[data-k] button').forEach(b => b.addEventListener('click', () => {
      const k = b.parentNode.dataset.k;
      asc = k === key ? !asc : ascFirst(k); key = k; save(); draw();
    }));
    draw();
    return 'สรุปเหรียญรางวัล';
  }

  /* ---------- schools ---------- */
  function schoolList(arg, query) {
    if (arg) return notFound();
    let q = query.get('q') || '';
    main.innerHTML = head('โรงเรียน', `ค้นหาโรงเรียนเพื่อดูผลทุกกิจกรรมที่ส่งเข้าแข่งขัน`, art('school', '', 'art-h')) + `
    <div class="wrap"><div class="tools">${searchBox('q', 'ค้นหาโรงเรียน', 'พิมพ์ชื่อโรงเรียน', q)}</div>
    <p class="count" aria-live="polite"></p><div id="list"></div></div>`;
    const draw = () => {
      const hit = schools.filter(n => norm(n).includes(normSchool(q)));
      main.querySelector('.count').textContent = `แสดง ${hit.length} โรงเรียน`;
      document.getElementById('list').innerHTML = hit.length ? `<ul class="slist">${hit.map(n => {
        const g = regBy.get(n), m = medalBy.get(n);
        return `<li><a class="${meClass(n)}" href="${schoolHref(n)}"><b>${esc(n)}</b><span>${g ? nf(g[1]) + ' ทีม' : ''}</span>${m ? `<span class="badge m-g"><i></i>ทอง ${m[1]}</span>` : '<span class="mute">ไม่พบรายการผล</span>'}</a></li>`;
      }).join('')}</ul>` : empty('ไม่พบโรงเรียนที่ตรงกับคำค้น', 'ลองพิมพ์เฉพาะบางส่วนของชื่อ');
    };
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; saveQuery('schools', { q }); draw(); });
    draw();
    return 'โรงเรียน';
  }

  function school(name, query) {
    if (!name) return schoolList('', new URLSearchParams());
    if (!regBy.has(name) && !medalBy.has(name)) return notFound();
    setLast(name);
    const m = medalBy.get(name), r = rankBy.get(name), g = regBy.get(name);
    const list = (entries.get(name) || []).slice().sort((x, y) => placeOf(x.rank) - placeOf(y.rank) || (y.score || 0) - (x.score || 0));
    const cats = D.cats.map(c => [c.id, list.filter(e => e.act.cat === c.id).length]).filter(c => c[1]);
    let cat = cats.some(c => c[0] === query.get('cat')) ? query.get('cat') : '';
    main.innerHTML = `
    <header class="phead cert"><div class="wrap"><a class="back" href="#/schools">${icon('back')}โรงเรียนทั้งหมด</a>
    <div class="frame">${art('school', '', 'art-h')}
      <h1><small>โรงเรียน</small>${esc(name)}</h1>
      ${g ? `<p>ลงทะเบียน ${nf(g[1])} ทีม นักเรียน ${nf(g[2])} คน ครู ${nf(g[3])} คน</p>` : ''}
      <p class="acts"><button class="btn" type="button" id="pin"></button>${list.length ? '<button class="btn alt" type="button" id="copy">คัดลอกสรุปส่ง LINE</button>' : ''}<span role="status"></span></p>
    </div></div></header>
    <div class="wrap detail">
      ${m ? `<section class="sumup" aria-label="สรุปรางวัล">
        <dl class="mset">${MEDALS.map(([t, c], i) => `<div class="m-${c}"><dt><i></i>${t}</dt><dd>${m[i + 1]}</dd></div>`).join('')}</dl>
        <dl class="wset">${[1, 2, 3].map(p => `<div><dt>${PLACE_FULL[p]}</dt><dd>${r ? r[p] : 0}</dd></div>`).join('')}</dl>
      </section>` : ''}
      ${list.length ? `<section aria-labelledby="h-ent"><h2 id="h-ent">ผลแข่งขัน ${list.length} กิจกรรม</h2>
      ${cats.length > 1 ? `<div class="chips" role="group" aria-label="เลือกหมวด"><button type="button" data-cat="">ทุกหมวด <small>${list.length}</small></button>${cats.map(([id, n]) => `<button type="button" data-cat="${id}">${esc(catName[id])} <small>${n}</small></button>`).join('')}</div>
      <p class="count" aria-live="polite"></p>` : ''}
      <ul class="ents">${list.map(e => `<li data-in="${e.act.cat}">
        ${art('cat-' + e.act.cat)}<div class="e-rank">${rankTag(e.rank)}</div>
        <div class="e-name"><a class="stretch" href="#/results/${e.act.code}">${esc(e.act.name)}</a><p>${esc(catName[e.act.cat])}</p></div>
        <div class="e-res">${e.score == null ? '' : `<b>${e.score}</b>`}${badge(e.medal)}</div></li>`).join('')}</ul></section>`
      : empty(NO_ROWS, 'หากข้อมูลไม่ตรงกัน ให้ยึดตามเว็บไซต์ต้นทาง')}
    </div>`;
    const pinBtn = main.querySelector('#pin'), copyBtn = main.querySelector('#copy'), said = main.querySelector('[role="status"]');
    const paintPin = () => { pinBtn.textContent = pin === name ? 'เลิกปักหมุด' : 'ปักหมุดโรงเรียนนี้'; };
    pinBtn.addEventListener('click', () => {
      setPin(pin === name ? null : name); paintPin();
      said.textContent = pin ? 'ปักหมุดแล้ว ดูสรุปได้จากหน้าแรก' : 'เลิกปักหมุดแล้ว';
    });
    paintPin();
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      said.textContent = await copyText(summary(name, m, list)) ? 'คัดลอกแล้ว วางใน LINE ได้เลย' : 'คัดลอกไม่สำเร็จ ลองเปิดหน้านี้ในเบราว์เซอร์ปกติ';
    });
    const chips = [...main.querySelectorAll('[data-cat]')];
    const draw = () => {
      chips.forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === cat));
      main.querySelectorAll('[data-in]').forEach(li => { li.hidden = !!cat && li.dataset.in !== cat; });
      main.querySelector('.count').textContent = cat ? `${catName[cat]} ${cats.find(c => c[0] === cat)[1]} จาก ${list.length} กิจกรรม` : `แสดงทั้ง ${list.length} กิจกรรม`;
    };
    chips.forEach(b => b.addEventListener('click', () => { cat = b.dataset.cat; saveQuery('school/' + encodeURIComponent(name), { cat }); draw(); }));
    if (chips.length) draw();
    return 'โรงเรียน' + name;
  }

  function summary(name, m, list) {
    return [
      'โรงเรียน' + name,
      D.meta.title + ' ' + D.meta.short,
      MEDALS.map(([t], i) => `${t} ${m[i + 1]}`).join(' | '),
      '',
      ...list.map((e, i) => `${i + 1}. ${e.act.name}: ${MCLASS[e.medal] ? [/^\d+$/.test(e.rank) ? 'อันดับ ' + e.rank : e.rank, e.medal === 'เข้าร่วม' ? e.medal : 'เหรียญ' + e.medal].filter(Boolean).join(', ') : NO_SCORE}`),
      '',
      location.href.split(/[?#]/)[0] + schoolHref(name)
    ].join('\n');
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* in-app browsers often block this; use the old way */ }
    const t = document.createElement('textarea');
    t.value = text; t.className = 'vh';
    document.body.append(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }

  /* ---------- schedule ---------- */
  function schedule(arg, query) {
    if (arg) return notFound();
    let day = Math.min(days.length - 1, Math.max(0, (parseInt(query.get('day'), 10) || 1) - 1));
    let ven = D.venues[query.get('venue') - 1] ? query.get('venue') : '', q = query.get('q') || '';
    main.innerHTML = head('ตารางแข่งขัน', `${esc(D.meta.dates)} ที่สนามแข่งขัน ${D.venues.length} แห่ง`, calTile) + `
    <div class="wrap"><div class="tools">${searchBox('q', 'ค้นหาในตารางแข่ง', 'ชื่อกิจกรรม รหัส อาคาร หรือห้อง', q)}</div><div class="tools row">
      <div class="seg" role="group" aria-label="เลือกวัน">${days.map((d, i) => `<button type="button" data-day="${i}">${esc(d.replace(/ \d{4}$/, ''))} <small>${D.acts.filter(a => a.date === d).length}</small></button>`).join('')}</div>
      <label class="sel"><span>สนาม</span><select id="venue"><option value="">ทุกสนาม</option>${D.venues.map((v, i) => `<option value="${i + 1}">${esc(v)}</option>`).join('')}</select></label>
    </div><p class="count" aria-live="polite"></p><p id="other"></p><div id="list"></div></div>`;
    const sel = main.querySelector('#venue'), btns = [...main.querySelectorAll('[data-day]')];
    sel.value = ven;
    const draw = () => {
      btns.forEach((b, i) => b.setAttribute('aria-pressed', i === day));
      const k = norm(q), kp = normSchool(q);
      const found = D.acts.filter(a => (!ven || a.venue === D.venues[ven - 1]) && (a.key.includes(k) || a.placeKey.includes(kp)));
      const hit = found.filter(a => a.date === days[day]);
      main.querySelector('.count').textContent = `${days[day]} ${k ? 'พบ' : 'มี'} ${hit.length} กิจกรรม`;
      main.querySelector('#other').innerHTML = k ? days.map((d, i) => [i, found.filter(a => a.date === d).length]).filter(([i, n]) => i !== day && n)
        .map(([i, n]) => `<button class="btn alt" type="button" data-go="${i}">ดูอีก ${n} กิจกรรมที่พบในวันที่ ${esc(days[i])}</button>`).join(' ') : '';
      document.getElementById('list').innerHTML = hit.length ? [...new Set([...D.venues, ...hit.map(a => a.venue)])].map(v => {
        const at = hit.filter(a => a.venue === v);
        if (!at.length) return '';
        const times = [...new Set(at.map(a => a.time))].sort((x, y) => startMin(x) - startMin(y) || x.localeCompare(y));
        return `<section class="venue"><h2>${icon('pin')}<span>${esc(v)}</span><small>${at.length} กิจกรรม</small></h2>
        <ol class="line">${times.map(t => `<li><h3>${esc(timeText(t))}</h3><ul>${at.filter(a => a.time === t).map(a => `<li>${art('cat-' + a.cat)}<div><a class="stretch" href="#/results/${a.code}">${esc(a.name)}</a><p>รหัส ${a.code}</p>${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}</div><p class="room">${esc(a.room)}</p></li>`).join('')}</ul></li>`).join('')}</ol></section>`;
      }).join('') : empty(k ? 'ไม่พบกิจกรรมที่ตรงกับคำค้นในวันที่เลือก' : 'สนามนี้ไม่มีการแข่งขันในวันที่เลือก', 'ลองเลือกอีกวัน หรือเลือกทุกสนาม');
    };
    const save = () => saveQuery('schedule', { day: day ? String(day + 1) : '', venue: ven, q });
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; save(); draw(); });
    main.querySelector('#other').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { day = +b.dataset.go; save(); draw(); } });
    btns.forEach((b, i) => b.addEventListener('click', () => { day = i; save(); draw(); }));
    sel.addEventListener('change', () => { ven = sel.value; save(); draw(); });
    draw();
    return 'ตารางแข่งขัน';
  }

  /* ---------- shell ---------- */
  document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
  document.addEventListener('click', e => {
    const found = document.getElementById('found');
    if (found && !e.target.closest('.finder')) found.innerHTML = '';
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a.getAttribute('href') === (location.hash || '#/')) scrollTo({ top: 0 });
    else viaLink = true;
  });
  const bar = document.querySelector('.top');
  const glass = () => bar.classList.toggle('solid', scrollY > 60);
  addEventListener('scroll', glass, { passive: true });
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  use(window.ART73);
  route();
  loadSite(apiBase).then(data => {
    loading = false;
    if (data) use(data);
    if (data || main.querySelector('[data-loading]')) refresh();
  });
})();
