(function () {
  'use strict';
  const D = window.ART73;
  const main = document.getElementById('main');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- helpers ---------- */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => Number(n).toLocaleString('en-US');
  const icon = n => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const flower = '<svg class="flower" aria-hidden="true"><use href="#flower"/></svg>';
  const norm = s => String(s).toLowerCase()
    .replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0x0E50)
    .replace(/\s+/g, '');
  const normSchool = s => norm(s).replace(/^โรงเรียน/, '');
  const schoolHref = n => '#/school/' + encodeURIComponent(n);
  const schoolLink = n => `<a class="slink" href="${schoolHref(n)}">${esc(n)}</a>`;
  const startMin = t => { const m = /(\d{1,2})\.(\d{2})/.exec(t); return m ? m[1] * 60 + +m[2] : 9999; };
  const timeText = t => /^\d{2}\.\d{2}$/.test(t) ? t + ' น.' : t.replace('-', '–').replace(/(\d)$/, '$1 น.');

  /* ---------- derived data ---------- */
  const PLACE = { 'ชนะเลิศ': 1, 'รองชนะเลิศอันดับที่ ๑': 2, 'รองชนะเลิศอันดับที่ ๒': 3 };
  const placeOf = r => PLACE[r] || (/^\d+$/.test(r) ? +r : 999);
  const PLACE_FULL = { 1: 'ชนะเลิศ', 2: '<span class="nb">รองชนะเลิศ</span><span class="nb">อันดับที่ ๑</span>', 3: '<span class="nb">รองชนะเลิศ</span><span class="nb">อันดับที่ ๒</span>' };
  const PLACE_SHORT = { 1: 'ชนะเลิศ', 2: 'รองฯ ๑', 3: 'รองฯ ๒' };
  const MEDALS = [['ทอง', 'g'], ['เงิน', 's'], ['ทองแดง', 'b'], ['เข้าร่วม', 'j']];
  const MCLASS = Object.fromEntries(MEDALS);

  const catName = Object.fromEntries(D.cats.map(c => [c.id, c.name.replace(/\s*-\s*/, ' – ')]));
  const actByCode = new Map(D.acts.map(a => [a.code, a]));
  const rankBy = new Map(D.rank.map(r => [r[0], r]));
  const medalBy = new Map(D.medal.map(r => [r[0], r]));
  const regBy = new Map(D.reg.map(r => [r[0], r]));
  const entries = new Map();
  const tally = { 'ทอง': 0, 'เงิน': 0, 'ทองแดง': 0, 'เข้าร่วม': 0 };
  D.acts.forEach(a => {
    a.venue = D.venues.find(v => a.place.startsWith(v)) || a.place;
    a.room = a.place.slice(a.venue.length).trim();
    a.key = norm(a.name + a.code);
    a.note = a.note.replace(/\*/g, '').replace(/^\((.*)\)$/, '$1').trim();
    a.results.forEach(r => {
      if (!entries.has(r[0])) entries.set(r[0], []);
      entries.get(r[0]).push({ act: a, score: r[1], medal: r[2], rank: r[3] });
      if (r[2] in tally) tally[r[2]]++;
    });
  });
  const schools = [...new Set([...regBy.keys(), ...medalBy.keys()])].sort((a, b) => a.localeCompare(b, 'th'));
  const days = [...new Set(D.acts.map(a => a.date))];
  const catCount = id => D.acts.filter(a => a.cat === id).length;
  const winners = a => a.results.filter(r => placeOf(r[3]) === 1);

  const badge = m => MCLASS[m]
    ? `<span class="badge m-${MCLASS[m]}"><i></i>${m}</span>`
    : '<span class="badge none">ไม่มีผลคะแนน</span>';
  const rankTag = r => {
    const p = placeOf(r);
    if (p <= 3) return `<span class="place p${p}">${PLACE_SHORT[p]}</span>`;
    return r ? `<span class="place">${p === 999 ? esc(r) : p}</span>` : '<span class="place" aria-label="ไม่มีอันดับ">–</span>';
  };

  /* ---------- router ---------- */
  const pages = { '': home, results, medals, schools: schoolList, school, schedule };
  const scrolls = new Map();
  let current = null, viaLink = false;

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

  function route() {
    if (current !== null) scrolls.set(current, scrollY);
    const first = current === null;
    const r = parse();
    const fn = Object.hasOwn(pages, r.page) ? pages[r.page] : notFound;
    const title = fn(r.arg, r.q);
    current = location.hash;
    document.title = (title ? title + ' | ' : '') + D.meta.title + ' ' + D.meta.short;
    const tab = { '': 'home', school: 'schools' }[r.page] || r.page;
    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.dataset.nav === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (!first) {
      const h1 = main.querySelector('h1');
      if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    }
    scrollTo({ top: viaLink || first ? 0 : scrolls.get(current) || 0, behavior: 'instant' });
    viaLink = false;
  }

  const head = (title, sub) => `<header class="phead"><div class="wrap"><h1>${title}</h1><p>${sub}</p></div></header>`;
  const searchBox = (id, label, ph, val) => `<div class="search"><label class="vh" for="${id}">${label}</label>${icon('search')}<input id="${id}" type="search" autocomplete="off" enterkeyhint="search" placeholder="${ph}" value="${esc(val)}"></div>`;
  const empty = (t, s) => `<div class="empty">${flower}<p><b>${t}</b></p><p>${s}</p></div>`;

  function notFound() {
    main.innerHTML = `<div class="wrap">${`<div class="empty">${flower}<h1>ไม่พบหน้าที่ต้องการ</h1><p>ลิงก์อาจไม่ครบหรือชื่อเปลี่ยนไป</p><p><a class="btn" href="#/results">ดูผลการแข่งขันทั้งหมด</a></p></div>`}</div>`;
    return 'ไม่พบหน้า';
  }

  /* ---------- home ---------- */
  function home() {
    const s = D.stats;
    const judged = Object.values(tally).reduce((a, b) => a + b, 0);
    const top = D.rank.slice().sort((a, b) => b[1] - a[1] || b[2] - a[2] || b[3] - a[3]).slice(0, 3);
    const cats = D.cats.map(c => [c.id, catCount(c.id)]).sort((a, b) => b[1] - a[1]);
    const maxCat = cats[0][1];
    const tile = (cls, n, label) => `<div class="tile ${cls}"><dt>${label}</dt><dd data-count="${n}">${nf(n)}</dd></div>`;

    // One dot per judged entry.
    const cols = 32, step = 10;
    let k = 0, dots = '';
    MEDALS.forEach(([m, c]) => {
      let g = '';
      for (let i = 0; i < tally[m]; i++, k++) g += `<circle cx="${(k % cols) * step + 5}" cy="${Math.floor(k / cols) * step + 5}" r="3.700"/>`;
      dots += `<g class="d-${c}"><title>${m} ${tally[m]} ผลงาน</title>${g}</g>`;
    });
    const rows = Math.ceil(k / cols);

    main.innerHTML = `
    <section class="hero">
      <div class="wrap hero-in">
        <div class="hero-text">
          <p class="chip-ok">${icon('check')}ประกาศผลแล้ว ${s.announced}/${s.total} กิจกรรม</p>
          <h1><span class="nb">งานศิลปหัตถกรรม</span><span class="nb">นักเรียน</span> <span class="nb ed">ครั้งที่ 73</span></h1>
          <p class="org">${esc(D.meta.org).replace(/เขต (\d+)$/, '<span class="nb">เขต $1</span>')}</p>
          <p class="when">${icon('calendar')}${esc(D.meta.dates)} <span>${esc(D.meta.year)}</span></p>
          <div class="finder">
            ${searchBox('find', 'ค้นหาโรงเรียนหรือกิจกรรม', 'พิมพ์ชื่อโรงเรียนหรือกิจกรรม', '')}
            <div id="found" class="found" aria-live="polite"></div>
          </div>
        </div>
        <dl class="bento">
          ${tile('t-a', s.students, 'นักเรียนเข้าแข่งขัน')}
          ${tile('t-b', s.schools, 'โรงเรียน')}
          ${tile('t-c', s.total, 'กิจกรรม')}
          ${tile('t-d', s.teams, 'ทีม')}
          ${tile('t-e', s.teachers, 'ครูผู้ฝึกสอน')}
          ${tile('t-f', s.referees, 'กรรมการ')}
        </dl>
      </div>
    </section>

    <section class="wrap block" aria-labelledby="h-top">
      <div class="bhead"><h2 id="h-top">โรงเรียนที่ชนะเลิศมากที่สุด</h2><p>เรียงตามจำนวนกิจกรรมที่ได้รางวัลชนะเลิศ</p></div>
      <ol class="podium">
        ${top.map((r, i) => `<li class="pod pod${i + 1}"><div class="who">${schoolLink(r[0])}<p>${nf((medalBy.get(r[0]) || [])[1] || 0)} เหรียญทอง</p></div><div class="step"><span class="vh">อันดับ ${i + 1}</span><b>${r[1]}</b><small>ชนะเลิศ</small></div></li>`).join('')}
      </ol>
      <p class="more"><a class="btn" href="#/medals">ดูสรุปเหรียญทั้ง ${D.medal.length} โรงเรียน</a></p>
    </section>

    <section class="wrap block duo">
      <div class="panel" aria-labelledby="h-med">
        <h2 id="h-med">${nf(tally['ทอง'])} จาก ${nf(judged)} <span class="nb">ผลงาน</span><span class="nb">ได้เหรียญทอง</span></h2>
        <p class="sub">หนึ่งจุดคือหนึ่งผลงานที่มีผลการตัดสิน</p>
        <svg class="dots" viewBox="0 0 ${cols * step} ${rows * step}" role="img" aria-label="${MEDALS.map(([m]) => m + ' ' + tally[m]).join(' ')} ผลงาน">${dots}</svg>
        <ul class="legend">${MEDALS.map(([m, c]) => `<li class="m-${c}"><i></i>${m}<b>${nf(tally[m])}</b></li>`).join('')}</ul>
      </div>
      <div class="panel" aria-labelledby="h-cat">
        <h2 id="h-cat">กิจกรรมในแต่ละหมวด</h2>
        <p class="sub">แตะหมวดเพื่อดูผลการแข่งขัน</p>
        <ul class="bars">${cats.map(([id, n]) => `<li><a href="#/results?cat=${id}"><span>${esc(catName[id])}</span><b>${n}</b><i style="--w:${(n / maxCat * 100).toFixed(1)}%"></i></a></li>`).join('')}</ul>
      </div>
    </section>`;

    const input = document.getElementById('find'), out = document.getElementById('found');
    input.addEventListener('input', () => {
      const q = norm(input.value), qs = normSchool(input.value);
      if (!q) { out.innerHTML = ''; return; }
      const sc = qs ? schools.filter(n => norm(n).includes(qs)) : [];
      const ac = D.acts.filter(a => a.key.includes(q));
      const more = (n, href, what) => n > 5 ? `<li><a class="all" href="${href}?q=${encodeURIComponent(input.value.trim())}">ดู${what}ทั้งหมด ${n} รายการ</a></li>` : '';
      out.innerHTML = !sc.length && !ac.length ? '<p>ไม่พบโรงเรียนหรือกิจกรรมที่ตรงกับคำค้น</p>' :
        (sc.length ? `<h2>โรงเรียน</h2><ul>${sc.slice(0, 5).map(n => `<li><a href="${schoolHref(n)}">${esc(n)}</a></li>`).join('')}${more(sc.length, '#/schools', 'โรงเรียน')}</ul>` : '') +
        (ac.length ? `<h2>กิจกรรม</h2><ul>${ac.slice(0, 5).map(a => `<li><a href="#/results/${a.code}">${esc(a.name)}</a></li>`).join('')}${more(ac.length, '#/results', 'กิจกรรม')}</ul>` : '');
    });
    countUp();
    return '';
  }

  let counted = false;
  function countUp() {
    if (counted || calm.matches || document.hidden) return;
    counted = true;
    const els = [...main.querySelectorAll('[data-count]')], t0 = performance.now(), dur = 900;
    (function tick(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      els.forEach(el => { el.textContent = nf(Math.round(el.dataset.count * e)); });
      if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  /* ---------- results ---------- */
  function results(code, query) {
    if (code) return activity(code);
    let q = query.get('q') || '', cat = catName[query.get('cat')] ? query.get('cat') : '';
    main.innerHTML = head('ผลการแข่งขัน', `ครบทั้ง ${D.acts.length} กิจกรรมใน ${D.cats.length} หมวด`) + `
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
      main.querySelector('.count').textContent = `พบ ${hit.length} กิจกรรม`;
      list.innerHTML = hit.length ? D.cats.map(c => {
        const g = hit.filter(a => a.cat === c.id);
        return g.length ? `<section class="group"><h2>${esc(catName[c.id])}</h2><ul class="cards">${g.map(card).join('')}</ul></section>` : '';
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
      <p class="code">รหัส ${a.code}</p>
      <h3><a class="stretch" href="#/results/${a.code}">${esc(a.name)}</a></h3>
      <p class="win">${w.length ? `<span class="place p1">ชนะเลิศ</span> ${w.map(r => schoolLink(r[0])).join(' ')}` : '<span class="mute">ไม่มีผู้ได้รางวัลชนะเลิศ</span>'}</p>
      <p class="meta">${esc(a.date)}<span>${a.results.length} โรงเรียน</span></p>
    </li>`;
  }

  function activity(code) {
    const a = actByCode.get(code);
    if (!a) return notFound();
    const pods = [1, 2, 3].map(p => [p, a.results.filter(r => placeOf(r[3]) === p)]).filter(x => x[1].length);
    main.innerHTML = `
    <header class="phead"><div class="wrap">
      <a class="back" href="#/results?cat=${a.cat}">${icon('back')}${esc(catName[a.cat])}</a>
      <h1 class="long">${esc(a.name)}</h1>
      <ul class="facts">
        <li>${icon('calendar')}<span>${esc(a.date)}</span></li>
        <li>${icon('clock')}<span>${esc(timeText(a.time))}</span></li>
        <li>${icon('pin')}<span>${esc(a.venue)}${a.room ? `<small>${esc(a.room)}</small>` : ''}</span></li>
      </ul>
      ${a.note ? `<p class="note">หมายเหตุ: ${esc(a.note)}</p>` : ''}
    </div></header>
    <div class="wrap detail">
      ${pods.length ? `<section aria-labelledby="h-pod"><h2 id="h-pod">ผู้ได้รับรางวัล</h2><ol class="podium n${pods.length}">
        ${pods.map(([p, rs]) => `<li class="pod pod${p}"><div class="who">${rs.map(r => `<div>${schoolLink(r[0])}<p>${r[1] == null ? '' : r[1] + ' คะแนน'}</p></div>`).join('')}</div><div class="step"><b>${p}</b><small>${PLACE_FULL[p]}</small></div></li>`).join('')}
      </ol></section>` : empty('ไม่มีผู้ได้รับรางวัลในกิจกรรมนี้', 'เว็บไซต์ต้นทางไม่ได้ระบุคะแนนและอันดับ')}
      <section aria-labelledby="h-all"><h2 id="h-all">ผลทั้งหมด ${a.results.length} โรงเรียน</h2>
      <table class="rt"><caption class="vh">ผลการแข่งขัน ${esc(a.name)}</caption>
        <thead><tr><th scope="col">อันดับ</th><th scope="col">โรงเรียน</th><th scope="col" class="n">คะแนน</th><th scope="col">ผล</th></tr></thead>
        <tbody>${a.results.map(r => `<tr class="${placeOf(r[3]) <= 3 ? 'lead' : ''}"><td>${rankTag(r[3])}</td><th scope="row">${schoolLink(r[0])}${r[1] == null ? '' : `<i class="sbar" style="--w:${Math.min(100, r[1])}%"></i>`}</th><td class="n">${r[1] == null ? '–' : r[1]}</td><td>${badge(r[2])}</td></tr>`).join('')}</tbody>
      </table><p class="mute small">แถบคะแนนเทียบจากคะแนนเต็ม 100</p></section>
    </div>`;
    return a.name;
  }

  /* ---------- medals ---------- */
  const MCOLS = [['order', 'ลำดับ'], ['name', 'โรงเรียน'], ['g', 'ทอง'], ['s', 'เงิน'], ['b', 'ทองแดง'], ['j', 'เข้าร่วม'], ['total', 'รวมเหรียญ'], ['w1', 'ชนะเลิศ'], ['w2', 'รองฯ ๑'], ['w3', 'รองฯ ๒']];
  const medalRows = D.medal.map((m, i) => {
    const r = rankBy.get(m[0]) || [0, 0, 0, 0];
    return { order: i + 1, name: m[0], g: m[1], s: m[2], b: m[3], j: m[4], total: m[5], w1: r[1], w2: r[2], w3: r[3] };
  });

  function medals(arg, query) {
    if (arg) return notFound();
    const ascFirst = k => k === 'order' || k === 'name';
    let q = query.get('q') || '';
    let key = MCOLS.some(c => c[0] === query.get('sort')) ? query.get('sort') : 'order';
    let asc = query.get('dir') ? query.get('dir') === 'asc' : ascFirst(key);
    const maxT = Math.max(...medalRows.map(r => r.total + r.j));
    main.innerHTML = head('สรุปเหรียญรางวัล', `${D.medal.length} โรงเรียนที่มีผลการแข่งขัน`) + `
    <div class="wrap">
      <div class="tools row">
        ${searchBox('q', 'ค้นหาโรงเรียน', 'พิมพ์ชื่อโรงเรียน', q)}
        <label class="sel mob"><span>เรียงตาม</span><select id="sort">${MCOLS.map(([k, t]) => `<option value="${k}">${k === 'order' ? 'ลำดับเดิม' : t}</option>`).join('')}</select></label>
      </div>
      <p class="count" aria-live="polite"></p>
      <table class="mt" role="table"><caption class="vh">จำนวนเหรียญและรางวัลของแต่ละโรงเรียน กดหัวตารางเพื่อเรียงลำดับ</caption>
        <thead role="rowgroup"><tr role="row">${MCOLS.map(([k, t]) => `<th role="columnheader" scope="col" data-k="${k}"><button type="button">${t}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button></th>`).join('')}</tr></thead>
        <tbody role="rowgroup"></tbody>
      </table>
      <div id="none"></div>
      <p class="mute small">ลำดับเรียงตามเว็บไซต์ต้นทาง ช่องรวมเหรียญนับเฉพาะทอง เงิน และทองแดง</p>
    </div>`;
    const body = main.querySelector('tbody'), sel = main.querySelector('#sort');
    const cell = (r, k, t) => `<td role="cell" class="c-${k}${r[k] ? '' : ' zero'}" data-l="${t}">${r[k]}</td>`;
    const draw = () => {
      const k = normSchool(q);
      const rows = medalRows.filter(r => norm(r.name).includes(k)).sort((x, y) =>
        (key === 'name' ? x.name.localeCompare(y.name, 'th') : x[key] - y[key]) * (asc ? 1 : -1) || x.order - y.order);
      main.querySelector('.count').textContent = `แสดง ${rows.length} โรงเรียน`;
      main.querySelectorAll('th[data-k]').forEach(th => {
        if (th.dataset.k === key) th.setAttribute('aria-sort', asc ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
      });
      sel.value = key;
      body.innerHTML = rows.map(r => `<tr role="row" class="${r.order <= 3 ? 'lead' : ''}"><td role="cell" class="c-order">${r.order}</td><th role="rowheader" scope="row">${schoolLink(r.name)}<i class="mbar" style="width:${((r.total + r.j) / maxT * 100).toFixed(1)}%">${['g', 's', 'b', 'j'].filter(c => r[c]).map(c => `<i class="f-${c}" style="flex:${r[c]}"></i>`).join('')}</i></th>${MCOLS.slice(2).map(([c, t]) => cell(r, c, t)).join('')}</tr>`).join('');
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
    main.innerHTML = head('โรงเรียน', `ค้นหาโรงเรียนเพื่อดูผลทุกกิจกรรมที่ส่งเข้าแข่งขัน`) + `
    <div class="wrap"><div class="tools">${searchBox('q', 'ค้นหาโรงเรียน', 'พิมพ์ชื่อโรงเรียน', q)}</div>
    <p class="count" aria-live="polite"></p><div id="list"></div></div>`;
    const draw = () => {
      const hit = schools.filter(n => norm(n).includes(normSchool(q)));
      main.querySelector('.count').textContent = `แสดง ${hit.length} โรงเรียน`;
      document.getElementById('list').innerHTML = hit.length ? `<ul class="slist">${hit.map(n => {
        const g = regBy.get(n), m = medalBy.get(n);
        return `<li><a href="${schoolHref(n)}"><b>${esc(n)}</b><span>${g ? nf(g[1]) + ' ทีม' : ''}</span>${m ? `<span class="badge m-g"><i></i>ทอง ${m[1]}</span>` : '<span class="mute">ไม่มีผลแข่งขัน</span>'}</a></li>`;
      }).join('')}</ul>` : empty('ไม่พบโรงเรียนที่ตรงกับคำค้น', 'ลองพิมพ์เฉพาะบางส่วนของชื่อ');
    };
    main.querySelector('#q').addEventListener('input', e => { q = e.target.value; saveQuery('schools', { q }); draw(); });
    draw();
    return 'โรงเรียน';
  }

  function school(name) {
    if (!name) return schoolList('', new URLSearchParams());
    if (!regBy.has(name) && !medalBy.has(name)) return notFound();
    const m = medalBy.get(name), r = rankBy.get(name), g = regBy.get(name);
    const list = (entries.get(name) || []).slice().sort((x, y) => placeOf(x.rank) - placeOf(y.rank) || (y.score || 0) - (x.score || 0));
    main.innerHTML = `
    <header class="phead"><div class="wrap">
      <a class="back" href="#/schools">${icon('back')}โรงเรียนทั้งหมด</a>
      <h1><small>โรงเรียน</small>${esc(name)}</h1>
      ${g ? `<p>ลงทะเบียน ${nf(g[1])} ทีม นักเรียน ${nf(g[2])} คน ครู ${nf(g[3])} คน</p>` : ''}
    </div></header>
    <div class="wrap detail">
      ${m ? `<section class="sumup" aria-label="สรุปรางวัล">
        <dl class="mset">${MEDALS.map(([t, c], i) => `<div class="m-${c}"><dt><i></i>${t}</dt><dd>${m[i + 1]}</dd></div>`).join('')}</dl>
        <dl class="wset">${[1, 2, 3].map(p => `<div><dt>${PLACE_FULL[p]}</dt><dd>${r ? r[p] : 0}</dd></div>`).join('')}</dl>
      </section>` : ''}
      ${list.length ? `<section aria-labelledby="h-ent"><h2 id="h-ent">ผลแข่งขัน ${list.length} กิจกรรม</h2>
      <ul class="ents">${list.map(e => `<li>
        <div class="e-rank">${rankTag(e.rank)}</div>
        <div class="e-name"><a class="stretch" href="#/results/${e.act.code}">${esc(e.act.name)}</a><p>${esc(catName[e.act.cat])}</p></div>
        <div class="e-res">${e.score == null ? '' : `<b>${e.score}</b>`}${badge(e.medal)}</div></li>`).join('')}</ul></section>`
      : empty('ไม่มีผลการแข่งขันของโรงเรียนนี้', 'เว็บไซต์ต้นทางมีชื่อโรงเรียน แต่ไม่มีรายการผลการแข่งขัน')}
    </div>`;
    return 'โรงเรียน' + name;
  }

  /* ---------- schedule ---------- */
  function schedule(arg, query) {
    if (arg) return notFound();
    let day = Math.min(days.length - 1, Math.max(0, (parseInt(query.get('day'), 10) || 1) - 1));
    let ven = D.venues[query.get('venue') - 1] ? query.get('venue') : '';
    main.innerHTML = head('ตารางแข่งขัน', `${esc(D.meta.dates)} ที่สนามแข่งขัน ${D.venues.length} แห่ง`) + `
    <div class="wrap"><div class="tools row">
      <div class="seg" role="group" aria-label="เลือกวัน">${days.map((d, i) => `<button type="button" data-day="${i}">${esc(d.replace(/ \d{4}$/, ''))} <small>${D.acts.filter(a => a.date === d).length}</small></button>`).join('')}</div>
      <label class="sel"><span>สนาม</span><select id="venue"><option value="">ทุกสนาม</option>${D.venues.map((v, i) => `<option value="${i + 1}">${esc(v)}</option>`).join('')}</select></label>
    </div><p class="count" aria-live="polite"></p><div id="list"></div></div>`;
    const sel = main.querySelector('#venue'), btns = [...main.querySelectorAll('[data-day]')];
    sel.value = ven;
    const draw = () => {
      btns.forEach((b, i) => b.setAttribute('aria-pressed', i === day));
      const hit = D.acts.filter(a => a.date === days[day] && (!ven || a.venue === D.venues[ven - 1]));
      main.querySelector('.count').textContent = `${days[day]} มี ${hit.length} กิจกรรม`;
      document.getElementById('list').innerHTML = hit.length ? D.venues.map(v => {
        const at = hit.filter(a => a.venue === v);
        if (!at.length) return '';
        const times = [...new Set(at.map(a => a.time))].sort((x, y) => startMin(x) - startMin(y) || x.localeCompare(y));
        return `<section class="venue"><h2>${icon('pin')}<span>${esc(v)}</span><small>${at.length} กิจกรรม</small></h2>
        <ol class="line">${times.map(t => `<li><h3>${esc(timeText(t))}</h3><ul>${at.filter(a => a.time === t).map(a => `<li><a href="#/results/${a.code}">${esc(a.name)}</a>${a.room ? `<p>${esc(a.room)}</p>` : ''}${a.note ? `<p class="note">${esc(a.note)}</p>` : ''}</li>`).join('')}</ul></li>`).join('')}</ol></section>`;
      }).join('') : empty('สนามนี้ไม่มีการแข่งขันในวันที่เลือก', 'ลองเลือกอีกวัน หรือเลือกทุกสนาม');
    };
    const save = () => saveQuery('schedule', { day: day ? String(day + 1) : '', venue: ven });
    btns.forEach((b, i) => b.addEventListener('click', () => { day = i; save(); draw(); }));
    sel.addEventListener('change', () => { ven = sel.value; save(); draw(); });
    draw();
    return 'ตารางแข่งขัน';
  }

  /* ---------- shell ---------- */
  const tbtn = document.getElementById('theme'), root = document.documentElement;
  const paintTheme = () => {
    const dark = root.dataset.theme === 'dark';
    tbtn.querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
    tbtn.setAttribute('aria-label', dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด');
  };
  tbtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('art73-theme', root.dataset.theme); } catch (e) { /* private mode: choice lasts for this page */ }
    paintTheme();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    let saved = null;
    try { saved = localStorage.getItem('art73-theme'); } catch (x) { /* ignore */ }
    if (!saved) { root.dataset.theme = e.matches ? 'dark' : 'light'; paintTheme(); }
  });
  paintTheme();

  document.querySelectorAll('[data-fetched]').forEach(e => { e.textContent = D.meta.fetched; });
  document.querySelectorAll('[data-source]').forEach(a => { a.href = D.meta.source; });
  document.querySelectorAll('[data-source-text]').forEach(a => { a.textContent = D.meta.source.replace(/^https?:\/\/|\/$/g, ''); });

  document.querySelector('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (a.getAttribute('href') === (location.hash || '#/')) scrollTo({ top: 0 });
    else viaLink = true;
  });
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  route();
})();
