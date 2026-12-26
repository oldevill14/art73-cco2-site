/* หลังบ้าน: อ่านและตรวจข้อมูลจาก API · ไฟล์นี้เหมือนกันทั้ง site, site-b, site-c (แก้แล้วคัดลอกให้ครบ) · เทสต์อยู่ที่ site/tests/ */
const ART73_API = (() => {
  'use strict';
  // Only http/https. Without a base, relative addresses are refused too.
  function safeUrl(u, base) {
    if (typeof u !== 'string' || !u.trim()) return null;
    try {
      const url = new URL(u, base);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch (e) { return null; }
  }

  // Only the two forms the back office stores (parseClip in backend/admin/admin/lib.js); anything else shows no clip.
  function clipOf(u) {
    const yt = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(u);
    if (yt) return { youtube: yt[1] };
    return /^https:\/\/(www\.facebook\.com|fb\.watch)\/[\w/?=-]+$/.test(u) ? { facebook: u } : null;
  }

  // Same shape as window.ART73. Codes and numbers go into the markup unescaped, so their type matters.
  const obj = x => !!x && typeof x === 'object';
  const str = (o, keys) => obj(o) && keys.every(k => typeof o[k] === 'string');
  const id = x => typeof x === 'string' && /^\d+$/.test(x);
  const list = (a, ok) => Array.isArray(a) && a.every(ok);
  const row = n => r => Array.isArray(r) && r.length === n && typeof r[0] === 'string' && r.slice(1).every(Number.isFinite);
  function validSite(d) {
    return obj(d) && str(d.meta, ['title', 'short', 'dates', 'source', 'fetched']) &&
      obj(d.stats) && ['schools', 'teams', 'students', 'teachers', 'referees', 'announced', 'total'].every(k => Number.isFinite(d.stats[k])) &&
      list(d.cats, c => str(c, ['name']) && id(c.id)) &&
      list(d.acts, a => str(a, ['name', 'place', 'date', 'time', 'note']) && id(a.code) && id(a.cat) &&
        list(a.results, r => Array.isArray(r) && typeof r[0] === 'string' && (r[1] === null || Number.isFinite(r[1])) && typeof r[2] === 'string' && typeof r[3] === 'string')) &&
      d.acts.some(a => a.date) &&
      list(d.medal, row(6)) && list(d.rank, row(5)) && list(d.reg, row(4)) && list(d.venues, v => typeof v === 'string');
  }

  // null = no back office here (GitHub Pages, offline, too slow, wrong shape): the page keeps data.js.
  async function loadSite(base) {
    const stop = new AbortController();
    let timer = setTimeout(() => stop.abort(), 4000);
    try {
      const res = await fetch(new URL('api/site', base), { signal: stop.signal });
      if (!res.ok) return null;
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), 15000); // it answered: give a slow phone time to download
      const d = await res.json();
      return validSite(d) ? d : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }

  return { safeUrl, clipOf, validSite, loadSite };
})();
if (typeof module === 'object') module.exports = ART73_API;
