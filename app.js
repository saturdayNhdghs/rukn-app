/* ركن هادئ — app. Talks to your private GitHub repo (data + GitHub Actions). */
'use strict';
const API = 'https://api.github.com';
const WF = 'rukn.yml';
let cfg = JSON.parse(localStorage.getItem('rukn_cfg') || '{}');
const sha = {};          // path -> sha (for updates)
const blobs = {};        // media cache
let busy = JSON.parse(localStorage.getItem('rukn_busy') || 'null');

// ------------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n || 0).toLocaleString('ar-SA');
const fmtT = s => { s = Math.max(0, s || 0); return `${num(Math.floor(s / 60))}:${String(Math.floor(s % 60)).padStart(2, '0').replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])}`; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: (window.SETTINGS || {}).timezone || 'Asia/Riyadh' });
function toast(msg, ms = 2800) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
const ICON = {
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>',
  list: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  pal: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/></svg>',
  set: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  mic: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  up: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F2B544" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg>',
  warn: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F2B544" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6A2 2 0 0 0 22 18L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
};
const STATUS = { new: ['جديد', 'n'], transcribing: ['يتفرّغ', 'n'], writing: ['يكتب القصة', 'n'], needs_review: ['يحتاج مراجعة', ''],
  ready: ['جاهز', 'ok'], rendering: ['يترسم', 'n'], rendered: ['بانتظار موافقتك', ''], publishing: ['ينرفع', 'n'],
  published: ['منشور', 'ok'], failed: ['فشل', 'bad'] };
const chip = st => { const [t, c] = STATUS[st] || [st || '—', 'n']; return `<span class="chip ${c}">${esc(t)}</span>`; };
const BG_AR = { room: 'غرفة', palace: 'قصر', house: 'بيت', street: 'شارع', market: 'سوق', desert: 'صحراء', sea: 'بحر', garden: 'حديقة' };

// ------------------------------------------------------------------ GitHub
function b64enc(str) { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(b64) { const s = atob(b64.replace(/\n/g, '')); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new TextDecoder().decode(b); }
async function bufB64(blob) { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }

async function gh(path, opt = {}) {
  const r = await fetch(API + path, { ...opt, headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) { const t = await r.text(); throw new Error(`GitHub ${r.status}: ${t.slice(0, 160)}`); }
  if (r.status === 204) return true;
  const ct = r.headers.get('content-type') || '';
  return ct.includes('json') ? r.json() : r.blob();
}
const repo = () => `/repos/${cfg.owner}/${cfg.repo}`;
async function getJSON(path, dflt = null) {
  const j = await gh(`${repo()}/contents/${path}?ref=main&t=${Date.now()}`);
  if (!j || !j.content) { if (j && j.sha) sha[path] = j.sha; return dflt; }
  sha[path] = j.sha;
  try { return JSON.parse(b64dec(j.content)); } catch (e) { return dflt; }
}
async function putRaw(path, b64, msg) {
  for (let k = 0; k < 3; k++) {
    if (!sha[path]) { const j = await gh(`${repo()}/contents/${path}?ref=main`); if (j && j.sha) sha[path] = j.sha; }
    try {
      const j = await gh(`${repo()}/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: msg || 'app: ' + path, content: b64, branch: 'main', ...(sha[path] ? { sha: sha[path] } : {}) }) });
      sha[path] = j.content.sha; return j;
    } catch (e) { if (String(e).includes('409') || String(e).includes('422')) { delete sha[path]; continue; } throw e; }
  }
  throw new Error('تعذر الحفظ، جرب مرة ثانية');
}
const putJSON = (path, obj, msg) => putRaw(path, b64enc(JSON.stringify(obj, null, 1)), msg);
async function updJSON(path, fn, dflt = {}) { const cur = await getJSON(path, dflt); const nw = fn(cur) || cur; await putJSON(path, nw); return nw; }
async function delFile(path) {
  const j = await gh(`${repo()}/contents/${path}?ref=main`); if (!j) return;
  await gh(`${repo()}/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message: 'app: delete ' + path, sha: j.sha, branch: 'main' }) });
}
async function media(eid, name) {
  const k = eid + '/' + name; if (blobs[k]) return blobs[k];
  const r = await fetch(`${API}${repo()}/contents/${k}?ref=media&t=${Date.now()}`, { headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github.raw' } });
  if (!r.ok) return null;
  return (blobs[k] = URL.createObjectURL(await r.blob()));
}
async function dispatch(action, id = '', arg = '', label = '') {
  await gh(`${repo()}/actions/workflows/${WF}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { action, id, arg } }) });
  busy = { action, id, label: label || action, at: Date.now() }; localStorage.setItem('rukn_busy', JSON.stringify(busy));
  showBusy(); pollBusy();
}
function showBusy() {
  let el = $('.busy');
  if (!busy) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.className = 'busy'; document.body.appendChild(el); }
  const m = Math.floor((Date.now() - busy.at) / 60000);
  el.innerHTML = `<span class="spin"></span> جاري: ${esc(busy.label)}… ${m ? `(${num(m)} د)` : ''} عادة ٢ إلى ٤ دقايق`;
}
let pollT;
async function pollBusy() {
  clearTimeout(pollT); if (!busy) return;
  try {
    const j = await gh(`${repo()}/actions/workflows/${WF}/runs?event=workflow_dispatch&per_page=3`);
    const run = (j.workflow_runs || []).find(r => new Date(r.created_at).getTime() > busy.at - 60000);
    if (run && run.status === 'completed') {
      const ok = run.conclusion === 'success'; busy = null; localStorage.removeItem('rukn_busy'); showBusy();
      Object.keys(blobs).forEach(k => delete blobs[k]);
      toast(ok ? 'خلص الشغل' : 'صار خطأ، شوف الإشعار أو سجل GitHub'); route(); return;
    }
    if (Date.now() - busy.at > 45 * 60000) { busy = null; localStorage.removeItem('rukn_busy'); }
  } catch (e) { }
  showBusy(); pollT = setTimeout(pollBusy, 15000);
}

// ------------------------------------------------------------------ data
async function loadCore() {
  const [s, q, st, styles] = await Promise.all([getJSON('data/settings.json', {}), getJSON('data/queue.json', { items: [], ideas: [] }),
    getJSON('data/state.json', {}), getJSON('data/styles.json', [])]);
  window.SETTINGS = s; q.items = q.items || []; q.ideas = q.ideas || [];
  return { s, q, st, styles };
}
const metaPath = id => `data/episodes/${id}/meta.json`;
const getMeta = id => getJSON(metaPath(id), { id });
const newId = () => new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + Math.random().toString(16).slice(2, 8);

// ------------------------------------------------------------------ layout
function page(html, tab, foot = '') {
  $('#app').innerHTML = `<main>${html}</main>` + (foot ? `<div class="foot"><div>${foot}</div></div>` :
    tab ? `<nav class="tabs">${[['home', 'الرئيسية', ICON.home], ['queue', 'القائمة', ICON.list], ['styles', 'الستايلات', ICON.pal], ['settings', 'الإعدادات', ICON.set]]
      .map(([h, t, i]) => `<a href="#${h}" class="${h === tab ? 'on' : ''}">${i}${t}</a>`).join('')}</nav>` : '');
  window.scrollTo(0, 0);
}
const topBar = (title, back = '#home', extra = '') => `<div class="top"><a class="back" href="${back}" aria-label="رجوع">${ICON.back}</a><h1 class="grow" style="font-size:20px">${title}</h1>${extra}</div>`;
const sw = (id, on, label, sub = '') => `<div class="card"><div class="row"><div class="grow"><div>${label}</div>${sub ? `<div class="mut small">${sub}</div>` : ''}</div><button class="sw ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}"></button></div></div>`;
function bindSw(id, fn) { const b = $('#' + id); if (b) b.onclick = () => { b.classList.toggle('on'); b.setAttribute('aria-checked', b.classList.contains('on')); fn(b.classList.contains('on')); }; }
function loading() { $('#app').innerHTML = `<main><div class="empty"><span class="spin"></span></div></main>`; }

// ------------------------------------------------------------------ views
async function vHome() {
  const { s, q, st } = await loadCore();
  const tid = (st.days || {})[today()];
  const tm = tid ? await getMeta(tid) : null;
  const left = q.items.length;
  let todayHtml;
  if (tm) {
    const th = await media(tid, 'thumb.jpg');
    const go = tm.status === 'needs_review' ? `#review=${tid}` : `#editor=${tid}`;
    todayHtml = `<div class="card"><div class="row"><b class="grow">حلقة اليوم</b>${chip(tm.status)}</div>
      <div class="row" style="align-items:stretch">${th ? `<img class="thumb" src="${th}" alt="">` : '<div class="thumb"></div>'}
      <div class="grow" style="display:flex;flex-direction:column;gap:6px"><b style="font-size:17px;line-height:1.5">${esc(tm.title || 'بدون عنوان')}</b>
      ${tm.source_name ? `<span class="mut">المصدر: ${esc(tm.source_name)}</span>` : ''}
      ${tm.video_duration ? `<span class="mut">المدة: ${fmtT(tm.video_duration)}</span>` : ''}
      ${tm.status === 'rendered' && !tm.approved ? `<span class="mut" style="color:var(--warn);margin-top:auto">${s.if_no_review === 'auto' ? `ينشر تلقائي ${esc(s.publish_time)} لو ما راجعت` : 'ينتظر موافقتك قبل النشر'}</span>` : ''}
      ${tm.approved && tm.status === 'rendered' ? `<span class="mut" style="color:var(--acc2);margin-top:auto">موافَق عليها، تنتشر ${esc(s.publish_time)}</span>` : ''}
      ${tm.status === 'published' && tm.youtube_id ? `<a href="https://youtube.com/shorts/${esc(tm.youtube_id)}" target="_blank" style="margin-top:auto">افتحها في يوتيوب</a>` : ''}
      ${tm.status === 'failed' ? `<span class="mut" style="color:var(--warn)">${esc(tm.error || '')}</span>` : ''}</div></div>
      <div class="btns"><a class="btn pri" href="${go}">راجع الحلقة</a>${tm.status === 'rendered' ? `<a class="btn" href="#publish=${tid}">النشر</a>` : ''}</div></div>`;
  } else {
    todayHtml = `<div class="card"><b>حلقة اليوم</b><div class="mut">تتجهّز تلقائي الساعة ${esc(s.publish_time || '18:00')} ناقص ${num(s.review_hours || 2)} ساعة، وبيجيك إشعار.</div>
      <button class="btn ghost" id="prepNow">جهّز حلقة اليوم الحين</button></div>`;
  }
  const dirs = (await gh(`${repo()}/contents/data/episodes?ref=main`) || []).filter(d => d.type === 'dir').map(d => d.name).sort().reverse().slice(0, 6);
  const recent = await Promise.all(dirs.filter(d => d !== tid).slice(0, 5).map(getMeta));
  page(`<div class="row"><div class="grow"><div class="mut">أهلًا</div><h1>${esc(s.brand || 'ركن هادئ')}</h1></div></div>
    ${todayHtml}
    ${left <= (s.alert_threshold || 2) ? `<a class="banner" href="#add">${ICON.warn}<span class="grow">القائمة قربت تخلص: باقي ${num(left)} مقاطع</span><b>أضف</b></a>` : ''}
    <div class="grid3"><div class="stat"><b>${num(left)}</b><span class="mut small">في القائمة</span></div>
      <div class="stat"><b>${num(q.ideas.length)}</b><span class="mut small">أفكار</span></div>
      <div class="stat"><b>${esc(s.publish_time || '18:00')}</b><span class="mut small">وقت النشر</span></div></div>
    <h2>آخر الحلقات</h2>
    ${recent.map(m => `<a class="card row" href="#editor=${m.id}" style="color:var(--tx)"><div class="grow"><div>${esc(m.title || m.id)}</div><div class="mut small">${esc(m.source_name || (m.generated ? 'قصة من Claude' : ''))}</div></div>${chip(m.status)}</a>`).join('') || '<div class="empty">ما فيه حلقات للحين. ابدأ بإضافة مقطع.</div>'}
    <a class="btn pri" href="#add">+ أضف مقطع</a>`, 'home');
  const p = $('#prepNow'); if (p) p.onclick = () => dispatch('prepare', today(), '', 'تجهيز حلقة اليوم');
}

async function vReview(id) {
  const [m, tr] = await Promise.all([getMeta(id), getJSON(`data/episodes/${id}/transcript.json`)]);
  if (!tr) { page(topBar('مراجعة النص') + `<div class="empty">النص لسه ما جهز. ${chip(m.status)}</div>`); return; }
  const audio = await media(id, (await audioName(id)) || 'audio.mp3');
  const flagged = tr.segments.filter(x => x.flag).length;
  page(topBar('مراجعة النص', '#home', '') + `<div class="mut">${esc(m.title || '')} · ${num(tr.segments.length)} سطر</div>
    ${audio ? `<audio id="au" controls src="${audio}" style="width:100%"></audio>` : ''}
    ${flagged ? `<div class="banner ok">الأسطر المعلّمة (${num(flagged)}) المفرّغ مو متأكد منها. اضغط على أي سطر عشان تسمعه وتعدّله.</div>` : ''}
    ${tr.segments.map((sg, i) => `<div class="line ${sg.flag ? 'flag' : ''}" data-i="${i}"><span class="t" data-play="${sg.start}">${fmtT(sg.start)}</span>
      <textarea class="grow" rows="2" data-i="${i}">${esc(sg.text)}</textarea></div>`).join('')}`, null,
    `<div class="btns"><button class="btn pri" id="ok">اعتمد النص</button></div>`);
  $$('[data-play]').forEach(e => e.onclick = () => { const a = $('#au'); if (a) { a.currentTime = +e.dataset.play; a.play(); } });
  $$('textarea').forEach(t => { t.style.height = t.scrollHeight + 'px'; t.onfocus = () => { const a = $('#au'); if (a) { a.currentTime = tr.segments[+t.dataset.i].start; } }; });
  $('#ok').onclick = async () => {
    $('#ok').disabled = true;
    $$('textarea').forEach(t => { const sg = tr.segments[+t.dataset.i]; const v = t.value.trim(); if (v !== sg.text) { sg.text = v; sg.words = []; } sg.flag = false; });
    await putJSON(`data/episodes/${id}/transcript.json`, tr, 'app: review text');
    const rendered = ['rendered', 'failed', 'published'].includes(m.status);
    await updJSON(metaPath(id), x => { if (!rendered) x.status = 'ready'; x.text_reviewed = true; return x; });
    if (rendered && confirm('النص تغيّر. أعيد رسم الحلقة بالنص الجديد؟')) await dispatch('replan', id, '', 'إعادة رسم الحلقة');
    toast('انحفظ النص'); location.hash = rendered ? `#editor=${id}` : '#home';
  };
}
async function audioName(id) {
  const l = await gh(`${repo()}/contents/${id}?ref=media`); if (!Array.isArray(l)) return null;
  const f = l.find(x => x.name.startsWith('audio')); return f && f.name;
}

async function vEditor(id) {
  const [m, plan, core] = await Promise.all([getMeta(id), getJSON(`data/episodes/${id}/plan.json`), loadCore()]);
  const video = await media(id, 'video.mp4');
  const scenes = (plan && plan.scenes) || [];
  const tr = await getJSON(`data/episodes/${id}/transcript.json`, { segments: [] });
  let sel = 0;
  const styleOpts = [['auto', 'تلقائي']].concat(core.styles.filter(x => x.status === 'ready').map(x => [x.id, x.name]));
  page(topBar('محرّر الحلقة', '#home', chip(m.status)) +
    (m.status === 'needs_review' || m.status === 'ready' ? `<div class="banner">الحلقة لسه ما انرسمت.</div>
      <div class="btns">${m.status === 'needs_review' ? `<a class="btn" href="#review=${id}">راجع النص</a>` : ''}<button class="btn pri" id="draw">ارسمها الحين</button></div>` : '') +
    (video ? `<video src="${video}" controls playsinline poster=""></video>` : (m.status === 'rendering' ? '<div class="empty"><span class="spin"></span> يترسم…</div>' : '')) +
    (scenes.length ? `<div class="scenes">${scenes.map((sc, i) => { const t0 = i === 0 ? 0 : ((tr.segments[sc.from] || {}).start || 0);
      return `<button data-sc="${i}" class="${i === 0 ? 'on' : ''}"><b>${num(i + 1)}</b><span class="mut small">${esc(BG_AR[sc.bg] || sc.bg)}${sc.dream ? ' · حلم' : ''}</span><span class="mut small">${fmtT(t0)}</span></button>`; }).join('')}</div>
    <div class="card"><b id="scT">المشهد ١</b><label class="l" for="req">اطلب تعديل بالكلام</label>
      <textarea id="req" rows="2" placeholder="مثلاً: خلّ الحرامي يطيح على الأرض"></textarea>
      <div class="pills">${['غيّر الخلفية', 'زِد الحركة', 'خلّ الوجوه أكثر تعبير', 'أضف فقاعة تفكير'].map(x => `<button data-q="${x}">${x}</button>`).join('')}</div>
      <div class="btns"><button class="btn pri" id="apply">طبّق على هذا المشهد</button><button class="btn" id="applyAll">على الحلقة كلها</button></div></div>` : '') +
    `<h2>لمستك</h2>
    <div class="btns"><a class="btn" href="#record=${id}&intro">سجّل مقدمة ${m.has_intro ? '✓' : ''}</a><a class="btn" href="#record=${id}&outro">سجّل ختام ${m.has_outro ? '✓' : ''}</a></div>
    <div class="card"><label class="l" for="lesson">كلمتك في الختام (العبرة)</label><textarea id="lesson" rows="2">${esc(m.lesson || '')}</textarea></div>
    ${sw('mascot', m.mascot_outro !== false, 'شخصية القناة في الختام', 'تقول كلمتك ثم: اشترك عشان يوصلك الجديد')}
    <div class="card"><label class="l" for="style">الستايل</label><select id="style">${styleOpts.map(([v, t]) => `<option value="${esc(v)}" ${m.style === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
    <div class="btns"><button class="btn" id="save">احفظ وأعد الرسم</button><button class="btn ghost" id="replan">ارسمها من جديد كليًا</button></div>`,
    null, m.status === 'rendered' || m.status === 'failed' ? `<div class="btns"><a class="btn pri" href="#publish=${id}">التالي: النشر</a></div>` : '');
  $$('[data-sc]').forEach(b => b.onclick = () => { $$('[data-sc]').forEach(x => x.classList.remove('on')); b.classList.add('on'); sel = +b.dataset.sc; $('#scT').textContent = 'المشهد ' + num(sel + 1); });
  $$('[data-q]').forEach(b => b.onclick = () => { $('#req').value = b.dataset.q; });
  const ask = async (scene) => { const r = $('#req').value.trim(); if (!r) return toast('اكتب التعديل أول'); await dispatch('edit', id, JSON.stringify({ scene, request: r }), 'تعديل: ' + r.slice(0, 30)); $('#req').value = ''; };
  if ($('#apply')) { $('#apply').onclick = () => ask(sel); $('#applyAll').onclick = () => ask(-1); }
  bindSw('mascot', v => { m.mascot_outro = v; });
  const saveMeta = () => updJSON(metaPath(id), x => { x.lesson = $('#lesson').value.trim(); x.mascot_outro = $('#mascot').classList.contains('on'); x.style = $('#style').value; return x; });
  $('#save').onclick = async () => { await saveMeta(); await dispatch('render', id, '', 'إعادة الرسم'); };
  $('#replan').onclick = async () => { if (!confirm('بيرسم المشاهد من الصفر ويضيع تعديلاتك على المشاهد. أكمل؟')) return; await saveMeta(); await dispatch('replan', id, '', 'رسم الحلقة من جديد'); };
  const d = $('#draw'); if (d) d.onclick = async () => { await saveMeta(); await dispatch('replan', id, '', 'رسم الحلقة'); };
}

async function vRecord(id, kind) {
  page(topBar(kind === 'intro' ? 'سجّل مقدمة' : 'سجّل ختام', `#editor=${id}`) +
    `<div class="card mut" style="font-size:14px;color:#CFE0DC"><span class="small mut">اقتراح تقوله:</span><br>${kind === 'intro' ? 'حيّاكم في ركن هادئ، قصة اليوم…' : 'وش رأيكم في القصة؟ اكتبوا لي في التعليقات'}</div>
    <div style="text-align:center;padding:20px 0"><div id="tm" style="font-size:34px;font-weight:700">٠:٠٠</div></div>
    <button class="rec" id="rec" aria-label="ابدأ التسجيل">${ICON.mic}</button>
    <div class="mut" id="hint" style="text-align:center">اضغط وابدأ التسجيل</div>
    <audio id="pb" controls style="width:100%;display:none"></audio>
    <button class="btn ghost" id="del">احذف التسجيل الحالي من الحلقة</button>`, null,
    `<div class="btns"><button class="btn pri" id="use" disabled>استخدم التسجيل</button></div>`);
  let rec, chunks = [], blob, t0, tick;
  const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || '';
  $('#rec').onclick = async () => {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec = new MediaRecorder(st, mime ? { mimeType: mime } : {}); chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => { st.getTracks().forEach(t => t.stop()); clearInterval(tick); blob = new Blob(chunks, { type: rec.mimeType });
        $('#pb').src = URL.createObjectURL(blob); $('#pb').style.display = ''; $('#use').disabled = false; $('#rec').classList.remove('on'); $('#hint').textContent = 'اسمع التسجيل، أو سجّل من جديد'; };
      rec.start(); t0 = Date.now(); $('#rec').classList.add('on'); $('#hint').textContent = 'اضغط للإيقاف';
      tick = setInterval(() => { $('#tm').textContent = fmtT((Date.now() - t0) / 1000); }, 300);
    } catch (e) { toast('ما قدرت أفتح المايك: اسمح للتطبيق باستخدامه'); }
  };
  $('#use').onclick = async () => {
    $('#use').disabled = true; $('#use').innerHTML = '<span class="spin"></span>';
    const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
    await putRaw(`data/inbox/${id}-${kind}.${ext}`, await bufB64(blob), 'app: record ' + kind);
    await updJSON(metaPath(id), x => { x['has_' + kind] = true; delete x['remove_' + kind]; return x; });
    await dispatch('render', id, '', 'تركيب صوتك في الحلقة'); location.hash = `#editor=${id}`;
  };
  $('#del').onclick = async () => { await updJSON(metaPath(id), x => { x['remove_' + kind] = true; x['has_' + kind] = false; return x; }); toast('بينحذف مع الرسم الجاي'); };
}

async function vPublish(id) {
  const [m, { s, st }] = await Promise.all([getMeta(id), loadCore()]);
  let mode = 'api';
  const isToday = (st.days || {})[today()] === id;
  page(topBar('النشر', `#editor=${id}`) +
    `<div><label class="l" for="ti">العنوان</label><input type="text" id="ti" value="${esc(m.title || '')}" maxlength="90"></div>
    <div><label class="l" for="de">الوصف</label><textarea id="de" rows="4">${esc(m.description || '')}</textarea>
      <div class="mut small" style="color:var(--acc2)">${m.source_name ? 'سطر المصدر ورابطه ينضافون تلقائي' : ''}</div></div>
    <div><label class="l" for="tg">الوسوم (افصل بفاصلة)</label><input type="text" id="tg" value="${esc((m.tags || []).join('، '))}"></div>
    ${sw('ai', m.ai_disclosure ?? s.ai_disclosure_default, 'تصريح المحتوى المولّد', 'غير مطلوب للكرتون. فعّله لو فيه صوت مولّد يشبه شخص حقيقي')}
    <span class="l">طريقة الرفع</span><div class="seg"><button class="on" data-m="api">تلقائي</button><button data-m="manual">يدوي</button></div>
    <div id="apiBox" class="card"><div class="mut">لو مشروعك في جوجل لسه ما انقبل في مراجعة يوتيوب، الفيديو بينرفع "خاص"، وبيجيك إشعار تحوّله لعلني من YouTube Studio.</div></div>
    <div id="manBox" class="card" style="display:none"><div class="btns"><button class="btn sm" id="cpT">انسخ العنوان</button><button class="btn sm" id="cpD">انسخ الوصف</button></div>
      <div class="mut">نزّل الفيديو وارفعه من تطبيق يوتيوب، وبعدها علّمها منشورة.</div><button class="btn ghost" id="mark">علّمها منشورة</button></div>`, null,
    `<div class="btns" id="fa"><button class="btn pri" id="now">انشر الحين</button>${isToday ? `<button class="btn" id="sched">بموعدها ${esc(s.publish_time)}</button>` : ''}</div>`);
  $$('[data-m]').forEach(b => b.onclick = () => { $$('[data-m]').forEach(x => x.classList.remove('on')); b.classList.add('on'); mode = b.dataset.m;
    $('#apiBox').style.display = mode === 'api' ? '' : 'none'; $('#manBox').style.display = mode === 'api' ? 'none' : '';
    $('#fa').innerHTML = mode === 'api' ? `<button class="btn pri" id="now">انشر الحين</button>${isToday ? `<button class="btn" id="sched">بموعدها ${esc(s.publish_time)}</button>` : ''}` : `<button class="btn pri" id="dl">نزّل الفيديو</button>`; bindF(); });
  bindSw('ai', () => { });
  const save = (extra = {}) => updJSON(metaPath(id), x => Object.assign(x, { title: $('#ti').value.trim(), description: $('#de').value.trim(),
    tags: $('#tg').value.split(/[،,]/).map(t => t.trim()).filter(Boolean), ai_disclosure: $('#ai').classList.contains('on') }, extra));
  const fullDesc = () => $('#de').value.trim() + (m.source_name || m.source_url ? `\n\nالمصدر: ${m.source_name || ''} ${m.source_url || ''}` : '');
  function bindF() {
    const n = $('#now'); if (n) n.onclick = async () => { await save({ approved: true }); await dispatch('publish', id, '', 'رفع الحلقة على يوتيوب'); location.hash = '#home'; };
    const sc = $('#sched'); if (sc) sc.onclick = async () => { await save({ approved: true }); toast('تمام، بتنتشر بموعدها'); location.hash = '#home'; };
    const dl = $('#dl'); if (dl) dl.onclick = async () => { await save(); const u = await media(id, 'video.mp4'); if (!u) return toast('الفيديو مو موجود');
      const a = document.createElement('a'); a.href = u; a.download = (($('#ti').value || 'video').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 40) || 'video') + '.mp4'; a.click(); };
  }
  bindF();
  $('#cpT').onclick = () => navigator.clipboard.writeText($('#ti').value + ' #shorts').then(() => toast('انتسخ'));
  $('#cpD').onclick = () => navigator.clipboard.writeText(fullDesc()).then(() => toast('انتسخ'));
  $('#mark').onclick = async () => { await save({ status: 'published', published_at: new Date().toISOString(), manual: true });
    await updJSON('data/queue.json', q => { q.items = (q.items || []).filter(x => x !== id); return q; }); toast('تم'); location.hash = '#home'; };
}

async function vQueue() {
  const { s, q } = await loadCore();
  const metas = await Promise.all(q.items.map(getMeta));
  page(`<div class="row"><h1 class="grow">قائمة المقاطع</h1><a class="btn pri sm" href="#add">+ أضف</a></div>
    ${q.items.length <= (s.alert_threshold || 2) ? `<div class="banner">باقي ${num(q.items.length)} مقاطع. بنذكّرك لما توصل ${num(s.alert_threshold || 2)}.</div>` : ''}
    <div class="seg"><button data-o="seq" class="${s.order !== 'random' ? 'on' : ''}">بالترتيب</button><button data-o="random" class="${s.order === 'random' ? 'on' : ''}">عشوائي</button></div>
    ${metas.map((m, i) => `<div class="card"><div class="row"><span class="chip n">${num(i + 1)}</span><div class="grow"><div>${esc(m.title || m.topic || m.id)}</div>
      <div class="mut small">${esc(m.source_name || (m.generated ? 'قصة مولّدة' : ''))}${m.duration ? ' · ' + fmtT(m.duration) : ''}${m.flagged ? ` · ${num(m.flagged)} أسطر تحتاج نظرة` : ''}</div></div>${chip(m.status)}</div>
      <div class="btns"><a class="btn sm" href="#${m.status === 'needs_review' ? 'review' : 'editor'}=${m.id}">افتح</a><button class="btn sm" data-up="${i}" ${i === 0 ? 'disabled' : ''}>لفوق</button><button class="btn sm ghost" data-del="${m.id}">احذف</button></div></div>`).join('') || '<div class="empty">القائمة فاضية</div>'}
    <h2>أفكار بدون صوت</h2><div class="mut">Claude يكتب القصة ويطلّع لها صوت راوي، وتراجعها قبل النشر</div>
    ${q.ideas.map((x, i) => `<div class="card row"><span class="grow">${esc(x.text)}</span><button class="btn sm ghost" data-di="${i}">احذف</button></div>`).join('')}
    <div class="row"><input type="text" id="idea" placeholder="مثلاً: قصة التاجر والجمل الأعرج" class="grow"><button class="btn sm pri" id="addIdea">أضف</button></div>
    ${sw('auto', s.auto_topics, 'لو خلصت القائمة، Claude يختار موضوع من عنده', esc(s.auto_topic_theme || ''))}`, 'queue');
  $$('[data-o]').forEach(b => b.onclick = async () => { $$('[data-o]').forEach(x => x.classList.remove('on')); b.classList.add('on'); await updJSON('data/settings.json', x => { x.order = b.dataset.o; return x; }); });
  $$('[data-up]').forEach(b => b.onclick = async () => { const i = +b.dataset.up; await updJSON('data/queue.json', x => { const a = x.items; [a[i - 1], a[i]] = [a[i], a[i - 1]]; return x; }); route(); });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('تحذف المقطع من القائمة؟')) return; await updJSON('data/queue.json', x => { x.items = x.items.filter(y => y !== b.dataset.del); return x; }); route(); });
  $$('[data-di]').forEach(b => b.onclick = async () => { await updJSON('data/queue.json', x => { x.ideas.splice(+b.dataset.di, 1); return x; }); route(); });
  $('#addIdea').onclick = async () => { const v = $('#idea').value.trim(); if (!v) return; await updJSON('data/queue.json', x => { x.ideas = x.ideas || []; x.ideas.push({ id: newId(), text: v }); return x; }); route(); };
  bindSw('auto', v => updJSON('data/settings.json', x => { x.auto_topics = v; return x; }));
}

async function vAdd(prefill = '') {
  const { s, styles } = await loadCore();
  let file = null, st = 'auto', meta = {};
  page(topBar('إضافة مقطع', '#queue') +
    `<b>١. رابط المقطع الأصلي</b><div class="row"><input type="url" id="url" dir="ltr" placeholder="https://youtube.com/shorts/…" value="${esc(prefill)}" class="grow"><button class="btn sm" id="paste">الصق</button></div>
    <div id="info" class="mut"></div>
    <div><label class="l" for="src">اسم المصدر (الشيخ أو القناة)</label><input type="text" id="src"></div>
    <div><label class="l" for="ti">عنوان مبدئي</label><input type="text" id="ti"></div>
    <b>٢. ملف الصوت</b><label class="drop" for="file">${ICON.up}<span>اختر ملف من جوالك</span><span class="mut small">MP3 أو M4A أو WAV، أقل من ٤٠ ميقا</span></label>
    <input type="file" id="file" accept="audio/*,video/mp4" hidden><div id="fname" class="banner ok" style="display:none"></div>
    <b>٣. الستايل</b><div class="pills">${[['auto', 'تلقائي (ينوّع)']].concat(styles.filter(x => x.status === 'ready').map(x => [x.id, x.name])).map(([v, t], i) => `<button data-st="${esc(v)}" class="${i === 0 ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>`, null,
    `<div class="btns"><button class="btn pri" id="go">أضف للقائمة</button></div>`);
  const look = async () => { const u = $('#url').value.trim(); if (!/^https?:/.test(u)) return;
    try { const j = await (await fetch('https://noembed.com/embed?url=' + encodeURIComponent(u))).json();
      if (j.title) { meta = j; $('#info').textContent = `${j.title} · ${j.author_name || ''}`; if (!$('#src').value) $('#src').value = j.author_name || ''; if (!$('#ti').value) $('#ti').value = j.title.slice(0, 80); } } catch (e) { } };
  $('#url').onchange = look; if (prefill) look();
  $('#paste').onclick = async () => { try { $('#url').value = await navigator.clipboard.readText(); look(); } catch (e) { toast('الصق يدوي'); } };
  $('#file').onchange = e => { file = e.target.files[0]; if (file) { $('#fname').style.display = ''; $('#fname').textContent = `✓ ${file.name} · ${(file.size / 1048576).toFixed(1)} ميقا`; } };
  $$('[data-st]').forEach(b => b.onclick = () => { $$('[data-st]').forEach(x => x.classList.remove('on')); b.classList.add('on'); st = b.dataset.st; });
  $('#go').onclick = async () => {
    if (!file) return toast('اختر ملف الصوت');
    if (file.size > 40 * 1048576) return toast('الملف كبير، قصّه أو حوّله MP3');
    const go = $('#go'); go.disabled = true; go.innerHTML = '<span class="spin"></span> يرفع…';
    try {
      const id = newId(); const ext = (file.name.split('.').pop() || 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp3';
      await putRaw(`data/inbox/${id}.${ext}`, await bufB64(file), 'app: upload audio');
      await putJSON(metaPath(id), { id, status: 'new', created: new Date().toISOString(), title: $('#ti').value.trim(), source_name: $('#src').value.trim(),
        source_url: $('#url').value.trim(), style: st, mascot_outro: true });
      await updJSON('data/queue.json', q => { q.items = q.items || []; q.items.push(id); return q; }, { items: [], ideas: [] });
      await dispatch('process', id, '', 'تفريغ المقطع');
      toast('انضاف، والتفريغ شغّال'); location.hash = '#queue';
    } catch (e) { toast(String(e.message || e)); go.disabled = false; go.textContent = 'أضف للقائمة'; }
  };
}

async function vStyles() {
  const { s, styles } = await loadCore();
  const thumbs = await Promise.all(styles.map(x => media('styles', x.id + '.jpg')));
  let file = null;
  page(`<h1>مكتبة الستايلات</h1>
    <div class="grid2">${styles.map((x, i) => `<div class="card" style="padding:0;overflow:hidden;gap:0">${thumbs[i] ? `<img src="${thumbs[i]}" alt="" style="width:100%;height:120px;object-fit:cover">` : '<div style="height:120px;background:var(--s2)"></div>'}
      <div style="padding:10px 12px"><b>${esc(x.name || x.owner_name)}</b><div class="mut small">${x.status === 'ready' ? 'جاهز' : 'يتحلل…'}</div>
      <button class="btn sm ghost" data-rm="${esc(x.id)}" style="margin-top:6px;width:100%">احذف</button></div></div>`).join('')}</div>
    ${styles.length ? '' : '<div class="empty">ما فيه ستايلات للحين. الشكل الافتراضي هو اللي يستخدم.</div>'}
    <div class="card"><b>ستايل جديد</b>
      <label class="drop" for="vf">${ICON.up}<span>ارفع فيديو عاجبك</span><span class="mut small">أقل من ٤٠ ميقا</span></label><input type="file" id="vf" accept="video/*" hidden>
      <div id="vn" class="mut"></div>
      <label class="l" for="nm">اسم الستايل</label><input type="text" id="nm" placeholder="مثلاً: ليل وفوانيس">
      <label class="l" for="nt">ملاحظاتك عليه</label><textarea id="nt" rows="3" placeholder="مثلاً: أبي الألوان الدافية هذي، بس الحركة أسرع والخط أكبر"></textarea>
      <div class="mut small">Claude يقص لقطات من الفيديو، ويحللها مع ملاحظاتك، ويحفظها كستايل تختاره لأي حلقة.</div>
      <button class="btn pri" id="an">حلّل واحفظ</button></div>
    ${sw('mix', s.mix_styles, 'نوّع بين الستايلات تلقائي', 'عشان القناة ما تبان قالب واحد')}`, 'styles');
  $('#vf').onchange = e => { file = e.target.files[0]; if (file) $('#vn').textContent = '✓ ' + file.name; };
  $('#an').onclick = async () => {
    if (!file) return toast('اختر الفيديو'); if (file.size > 40 * 1048576) return toast('الفيديو كبير');
    $('#an').disabled = true; $('#an').innerHTML = '<span class="spin"></span> يرفع…';
    const id = 'st' + Math.random().toString(16).slice(2, 8); const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
    await putRaw(`data/inbox/style-${id}.${ext}`, await bufB64(file), 'app: style video');
    await updJSON('data/styles.json', x => { x = Array.isArray(x) ? x : []; x.push({ id, owner_name: $('#nm').value.trim(), owner_notes: $('#nt').value.trim(), status: 'analysing' }); return x; }, []);
    await dispatch('style', id, '', 'تحليل الستايل'); route();
  };
  $$('[data-rm]').forEach(b => b.onclick = async () => { if (!confirm('تحذف الستايل؟')) return; await updJSON('data/styles.json', x => x.filter(y => y.id !== b.dataset.rm), []); route(); });
  bindSw('mix', v => updJSON('data/settings.json', x => { x.mix_styles = v; return x; }));
}

async function vSettings() {
  const { s } = await loadCore();
  const prov = s.llm_provider === 'groq' ? 'groq' : (s.claude_model || '').includes('sonnet') ? 'sonnet' : 'haiku';
  page(`<h1>الإعدادات</h1>
    <h2 class="mut">الجدول والمراجعة</h2>
    <div class="card"><label class="l" for="pt">وقت النشر اليومي</label><input type="time" id="pt" value="${esc(s.publish_time || '18:00')}">
      <label class="l" for="rh">مهلة المراجعة قبل النشر (ساعات)</label><input type="number" id="rh" min="1" max="12" value="${esc(s.review_hours || 2)}">
      <span class="l">لو ما راجعت الحلقة</span><div class="seg"><button data-nr="wait" class="${s.if_no_review !== 'auto' ? 'on' : ''}">ينتظرني</button><button data-nr="auto" class="${s.if_no_review === 'auto' ? 'on' : ''}">ينشر لحاله</button></div></div>
    ${sw('rt', s.review_text !== false, 'أبي أراجع النص قبل الرسم', 'يجيك إشعار بعد التفريغ')}
    <div class="card row"><span class="grow">نبّهني لما يبقى في القائمة</span><input type="number" id="al" min="0" max="20" value="${esc(s.alert_threshold ?? 2)}" style="width:80px"></div>
    <h2 class="mut">الذكاء الاصطناعي</h2>
    <div class="card"><span class="l">نموذج كتابة المشاهد</span><div class="seg"><button data-pv="haiku" class="${prov === 'haiku' ? 'on' : ''}">Claude Haiku</button><button data-pv="sonnet" class="${prov === 'sonnet' ? 'on' : ''}">Claude Sonnet</button><button data-pv="groq" class="${prov === 'groq' ? 'on' : ''}">مجاني</button></div>
      <div class="mut small">Haiku رخيص جدًا، Sonnet أذكى، والمجاني Llama من Groq بدون أي تكلفة.</div></div>
    <div class="card"><label class="l" for="th">موضوع القصص التلقائية</label><input type="text" id="th" value="${esc(s.auto_topic_theme || '')}">
      <label class="l" for="vo">صوت الراوي</label><select id="vo">${[['ar-SA-HamedNeural', 'حامد (سعودي، رجالي)'], ['ar-SA-ZariyahNeural', 'زارية (سعودية، نسائي)'], ['ar-EG-ShakirNeural', 'شاكر (مصري، رجالي)'], ['ar-AE-HamdanNeural', 'حمدان (إماراتي، رجالي)'], ['ar-KW-FahedNeural', 'فهد (كويتي، رجالي)']].map(([v, t]) => `<option value="${v}" ${s.tts_voice === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <h2 class="mut">القناة</h2>
    <div class="card"><label class="l" for="br">اسم القناة</label><input type="text" id="br" value="${esc(s.brand || 'ركن هادئ')}">
      <label class="l" for="tg">وسوم ثابتة لكل حلقة</label><input type="text" id="tg" value="${esc((s.default_tags || []).join('، '))}"></div>
    ${sw('sub', s.subscribe_line !== false, 'جملة "اشترك" في الختام والوصف')}
    <button class="btn pri" id="sv">احفظ الإعدادات</button>
    <h2 class="mut">الاتصال</h2>
    <div class="card"><div class="mut">المستودع: ${esc(cfg.owner)}/${esc(cfg.repo)}</div>
      ${cfg.ntfy ? `<a class="btn" href="https://ntfy.sh/${encodeURIComponent(cfg.ntfy)}" target="_blank">افتح الإشعارات في ntfy</a>` : ''}
      <a class="btn ghost" href="https://github.com/${esc(cfg.owner)}/${esc(cfg.repo)}/actions" target="_blank">سجل التشغيل في GitHub</a>
      <button class="btn ghost" id="out">غيّر بيانات الاتصال</button></div>`, 'settings');
  let nr = s.if_no_review || 'wait', pv = prov;
  $$('[data-nr]').forEach(b => b.onclick = () => { $$('[data-nr]').forEach(x => x.classList.remove('on')); b.classList.add('on'); nr = b.dataset.nr; });
  $$('[data-pv]').forEach(b => b.onclick = () => { $$('[data-pv]').forEach(x => x.classList.remove('on')); b.classList.add('on'); pv = b.dataset.pv; });
  bindSw('rt', () => { }); bindSw('sub', () => { });
  $('#sv').onclick = async () => {
    await updJSON('data/settings.json', x => Object.assign(x, { publish_time: $('#pt').value || '18:00', review_hours: Math.max(1, +$('#rh').value || 2), if_no_review: nr,
      review_text: $('#rt').classList.contains('on'), alert_threshold: +$('#al').value || 0, llm_provider: pv === 'groq' ? 'groq' : 'claude',
      claude_model: pv === 'sonnet' ? 'claude-sonnet-5-5' : 'claude-haiku-5-5', auto_topic_theme: $('#th').value.trim(), tts_voice: $('#vo').value,
      brand: $('#br').value.trim() || 'ركن هادئ', default_tags: $('#tg').value.split(/[،,]/).map(t => t.trim()).filter(Boolean), subscribe_line: $('#sub').classList.contains('on') }));
    toast('انحفظت');
  };
  $('#out').onclick = () => { location.hash = '#setup'; };
}

function vSetup() {
  page(`<h1>ربط التطبيق</h1><div class="mut">التطبيق يحفظ بياناتك في مستودع GitHub الخاص فيك. البيانات هذي تنحفظ في جوالك بس.</div>
    <div class="card"><label class="l" for="ow">اسم حسابك في GitHub</label><input type="text" id="ow" dir="ltr" value="${esc(cfg.owner || '')}">
      <label class="l" for="rp">اسم المستودع</label><input type="text" id="rp" dir="ltr" value="${esc(cfg.repo || 'rukn')}">
      <label class="l" for="tk">المفتاح (Token)</label><input type="text" id="tk" dir="ltr" value="${esc(cfg.token || '')}" autocomplete="off">
      <label class="l" for="nf">اسم قناة الإشعارات في ntfy (اختياري)</label><input type="text" id="nf" dir="ltr" value="${esc(cfg.ntfy || '')}"></div>
    <button class="btn pri" id="sv">اتصل</button><div class="mut small">الخطوات بالتفصيل في دليل التركيب.</div>`);
  $('#sv').onclick = async () => {
    cfg = { owner: $('#ow').value.trim(), repo: $('#rp').value.trim(), token: $('#tk').value.trim(), ntfy: $('#nf').value.trim() };
    try { const r = await gh(repo()); if (!r) throw new Error('المستودع غير موجود أو المفتاح ما له صلاحية');
      localStorage.setItem('rukn_cfg', JSON.stringify(cfg)); toast('تم الاتصال'); location.hash = '#home'; }
    catch (e) { toast(String(e.message || e)); }
  };
}

// ------------------------------------------------------------------ router
async function route() {
  const h = decodeURIComponent(location.hash.slice(1) || 'home');
  if (!cfg.token && h !== 'setup') { vSetup(); return; }
  const ix = h.indexOf('='); const k = ix < 0 ? h : h.slice(0, ix); const rest = ix < 0 ? '' : h.slice(ix + 1);
  loading();
  try {
    if (k === 'setup') vSetup();
    else if (k === 'review') await vReview(rest);
    else if (k === 'editor' || k === 'ep') await vEditor(rest);
    else if (k === 'record') { const [id, kind] = rest.split('&'); await vRecord(id, kind || 'intro'); }
    else if (k === 'publish') await vPublish(rest);
    else if (k === 'queue') await vQueue();
    else if (k === 'add') await vAdd(rest || '');
    else if (k === 'styles') await vStyles();
    else if (k === 'settings') await vSettings();
    else await vHome();
  } catch (e) {
    page(`<div class="empty">صار خطأ: ${esc(e.message || e)}<br><br><button class="btn" onclick="route()">جرّب مرة ثانية</button></div>`, 'home');
  }
  showBusy();
}
window.addEventListener('hashchange', route);
// shared from YouTube app (share target)
(() => { const p = new URLSearchParams(location.search); const u = p.get('url') || (p.get('text') || '').match(/https?:\/\/\S+/)?.[0];
  if (u) { history.replaceState(null, '', location.pathname + '#add=' + encodeURIComponent(u)); } })();
if (navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => { });
route(); if (busy) pollBusy();
