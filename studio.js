// ---------------- الاستوديو v2: character editor (PES layout, app colours), picture → 3D model, bulk import, fetch from the internet ----------------
const PROP_AR = {"table": "طاولة", "round_table": "طاولة دائرية", "chair": "كرسي", "stool": "كرسي بار", "sofa": "كنبة", "armchair": "كرسي كنب", "bed": "سرير", "nightstand": "كوميدينة وأباجورة", "desk": "مكتب", "bookshelf": "رف كتب", "counter": "كاونتر مطبخ", "fridge": "ثلاجة", "plant": "نبتة", "cactus": "صبارة", "floor_lamp": "أباجورة طويلة", "tv": "تلفزيون وطاولته", "school_desk": "طاولة طالب", "clinic_bed": "سرير عيادة", "jalsa": "جلسة أرضية", "coffee_set": "دلة وفناجيل", "palm": "نخلة", "tree": "شجرة", "bush": "شجيرة", "rock": "صخرة", "bench": "كرسي حديقة", "street_lamp": "عمود إنارة", "tent": "خيمة بيت شعر", "campfire": "نار حطب", "stall": "بسطة سوق", "crate": "صندوق فواكه", "jar": "جرّة فخار", "goods_shelf": "رف بقالة", "cashier": "كاشير", "car": "سيارة", "goal": "مرمى كورة", "espresso": "كاونتر كوفي", "lantern": "فانوس", "fence": "سياج", "umbrella": "شمسية بحر", "boat": "قارب خشبي", "board": "سبورة", "tea_tray": "صينية شاي"};
// Loaded after app.js and uses its helpers (gh, putRaw, getJSON, updJSON, dispatch, sheet, page, toast, esc, rawURL, SK, SST, STUDIO).
// The 3D builder (three.js + our cartoon builder) is studio3d.js, the same file the engine uses on GitHub, so models match.
(() => {
  SST.queued = ['بالدور', 'warn'];
  if (!SK.some(k => k[0] === 'motion')) SK.push(['motion', 'حركات', '🎬'], ['story', 'قصص', '📖']);
  // the studio style: the story acted by the studio's own characters (only this style reads the studio)
  if (typeof TOON !== 'undefined' && !TOON.some(x => x.id === 'studio3d')) TOON.unshift({ id: 'studio3d', name: '★ استوديو 3D (شخصياتي)', desc: 'قصتك تمثّلها شخصيات الاستوديو بتعابيرها وحركاتها في أماكنه، بكاميرا سينمائية، مجاني', rec: true, status: 'ready', builtin: true, engine: 'studio3d' });
  if (typeof estMin === 'function' && !window._estStudio) { const _est = estMin; window._estStudio = true; window.estMin = (sid, q, styles, st, lenSec = 60) => sid === 'studio3d' ? Math.round(22 * Math.max(0.25, lenSec / 60)) + 4 : _est(sid, q, styles, st, lenSec); }
  if (typeof ACT_AR === 'object') Object.assign(ACT_AR, { studio_build: 'بناء مجسم في الاستوديو', studio_fetch: 'جلب صورة من النت للاستوديو' });
  const KAR = { char: 'شخصية', outfit: 'ملابس', place: 'مكان', prop: 'غرض', animal: 'حيوان', face: 'تعبير', motion: 'حركة', story: 'قصة' };
  const BUILDABLE = new Set(['char', 'outfit', 'place', 'prop', 'animal']);
  const can = () => !USER || USER.role !== 'viewer';
  const ver = (x) => encodeURIComponent(x.updated || x.built || '');
  const thumbOf = (x) => x.thumb ? rawURL(x.thumb) + '?v=' + ver(x) : ((x.files || []).find(f => isImg(f.name)) ? rawURL((x.files || []).find(f => isImg(f.name)).path) : '');
  let S3 = null; const lib3d = () => S3 || (S3 = import('./studio3d.js?v=10'));
  const loadScript = (src) => new Promise((ok, no) => { if ([...document.scripts].some(s => s.src === src)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('ما قدرت أحمّل مكتبة من النت')); document.head.appendChild(s); });
  const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', ZIP_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  // ids stay plain latin letters so file paths on GitHub never need encoding
  const newId = (name) => { const a = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18); return (a ? a + '-' : 's') + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5); };
  const blobB64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
  const dataB64 = (d) => String(d).split(',')[1];
  /** shrink a picture to ≤1600 px JPEG before it goes to GitHub (sheets with transparency go on white) */
  async function shrink(file, max = 1600) {
    try {
      const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
    } catch (e) { return file; }
  }
  // every sheet the studio opens gets the same dark PES skin as the editor
  const pesSheet = (title, inner, ready) => sheet(title, inner, (w, close) => { w.querySelector('.sheet').classList.add('stx-sheet'); ready && ready(w, close); });
  async function addItems(list) { await updJSON(STUDIO, L => { const ids = new Set(list.map(x => x.id)); const it = (L.items || []).filter(z => !ids.has(z.id)).concat(list); return { ...L, items: it }; }, { items: [] }); }
  async function saveItem(x) { x.updated = new Date().toISOString(); x.created = x.created || x.updated; await addItems([x]); }

  // ---------------- styles (PES look) ----------------
  const css = document.createElement('style'); css.textContent = `
  /* the studio follows the app's own colours (any theme): only var(--…) colours here */
  .stx-hero{position:relative;overflow:hidden;border-radius:var(--rad,20px);padding:18px;background:var(--s1);border:1px solid var(--line);color:var(--tx);display:flex;flex-direction:column;gap:12px}
  .stx-hero:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,color-mix(in srgb,var(--acc) 6%,transparent) 0 2px,transparent 2px 16px);pointer-events:none}
  .stx-hero>*{position:relative;z-index:1}
  .stx-hero h1{font-size:24px}.stx-hero .lime{color:var(--acc)}.stx-hero .sub{color:var(--mut);font-size:13px;line-height:1.6}
  .stx-count{display:flex;gap:6px;flex-wrap:wrap}.stx-count span{background:var(--s2);border:1px solid var(--line2);color:var(--tx);padding:3px 10px;border-radius:999px;font-size:12px}
  .stx-count span.busyc{border-color:var(--acc);color:var(--acc)}
  .stx-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .stx-act{display:flex;align-items:center;gap:10px;min-height:58px;padding:10px 12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);font-weight:700;text-align:start;border-radius:var(--rad-s,14px)}
  .stx-act i{font-style:normal;font-size:22px}.stx-act small{display:block;font-weight:400;color:var(--mut);font-size:11px;line-height:1.4}
  .stx-act.big{grid-column:1/-1;background:var(--acc);color:var(--onacc);border:0}.stx-act.big small{color:var(--onacc);opacity:.8}
  .stx-tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px}
  .stx-tabs button{flex:0 0 auto;height:40px;padding:0 14px;border:1px solid var(--line2);background:var(--s1);color:var(--mut);font-weight:700;border-radius:12px}
  .stx-tabs button b{font-size:11px;opacity:.7;margin-inline-start:2px}
  .stx-tabs button.on{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
  .stx-search{display:flex;align-items:center;gap:8px;background:var(--s1);border:1px solid var(--line2);border-radius:14px;padding:0 12px;height:48px}
  .stx-search span{color:var(--acc);font-size:20px}.stx-search input{flex:1;background:transparent;border:0;outline:none;color:var(--tx);height:100%;font-size:15px}
  .stx-sheet .btn.pri{font-weight:800}
  .stx-sheet .btns{flex-wrap:wrap}.stx-sheet .btns>*{flex:1 1 40%}
  .stx-mode .seg button{height:auto;min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.3;padding:6px}.stx-mode .seg button small{font-weight:400;font-size:11px;opacity:.8}
  .stx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
  .stx-card{position:relative;border-radius:16px;overflow:hidden;background:var(--s2);cursor:pointer;border:1px solid var(--line)}
  .stx-card img,.stx-card .ph{width:100%;aspect-ratio:4/5;object-fit:cover;display:block;background:linear-gradient(var(--s2),var(--s3))}
  .stx-card .ph{display:grid;place-items:center;font-size:46px}
  .stx-card .nm{position:absolute;inset:auto 0 0 0;padding:26px 10px 8px;background:linear-gradient(transparent,rgba(0,0,0,.72));color:#fff;font-weight:700;font-size:14px}
  .stx-card .bd{position:absolute;top:8px;inset-inline-start:8px;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff}
  .stx-card .bd.ok{background:var(--acc);color:var(--onacc)}.stx-card .bd.warn{background:var(--chipbg);color:var(--chiptx)}.stx-card .bd.bad{background:var(--badbg);color:var(--warn)}
  .stx-card .spinwrap{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--bg) 45%,transparent)}
  .stx-row{display:flex;gap:8px;align-items:center}
  .stx-tbl{display:flex;flex-direction:column;gap:6px;max-height:40vh;overflow:auto}
  .stx-tbl>div{display:flex;gap:8px;align-items:center;background:var(--s2);border-radius:10px;padding:6px}
  .stx-tbl img{width:44px;height:44px;object-fit:cover;border-radius:8px;background:var(--s3)}
  .stx-pill{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--s3);color:var(--mut);white-space:nowrap}
  /* ---------- editor ---------- */
  body.ped-open .sheet-bg{z-index:80}body.ped-open .toast{z-index:90}
  #ped{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);font-family:var(--font,'Tajawal',system-ui,sans-serif);animation:fadein .15s}
  #ped *{box-sizing:border-box}
  #ped .pbar{display:flex;align-items:center;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:var(--s1);border-bottom:2px solid var(--acc)}
  #ped .pbar .pt{flex:1;min-width:0;display:flex;flex-direction:column}
  #ped .pbar .pt small{color:var(--acc);font-size:11px;font-weight:700}
  #ped .pbar input{background:transparent;border:0;color:var(--tx);font-weight:700;font-size:17px;padding:0;outline:none;width:100%;height:auto}
  #ped .pib{width:40px;height:40px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);font-size:18px;display:grid;place-items:center;border-radius:12px}
  #ped .pib:disabled{opacity:.35}
  #ped .psave{height:40px;padding:0 14px;border:0;background:var(--acc);color:var(--onacc);font-weight:800;border-radius:12px}
  #ped .pbody{flex:1;min-height:0;display:flex;flex-direction:column}
  #ped .pstage{position:relative;flex:0 0 52%;min-height:0;touch-action:none}
  #ped canvas{width:100%;height:100%;display:block}
  #ped .pside{position:absolute;top:10px;inset-inline-start:10px;display:flex;flex-direction:column;gap:6px}
  #ped .pside .pib{background:color-mix(in srgb,var(--s1) 88%,transparent)}
  #ped .pside .pib.on{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
  #ped .pstat{position:absolute;top:10px;inset-inline-end:10px;background:color-mix(in srgb,var(--s1) 90%,transparent);border:1px solid var(--line2);padding:6px 12px;font-size:12px;line-height:1.5;border-radius:12px;color:var(--mut)}
  #ped .pstat b{color:var(--acc);font-size:16px}
  #ped .pstrip{position:absolute;bottom:8px;left:8px;right:8px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
  #ped .pstrip button{flex:0 0 auto;height:34px;padding:0 12px;border:1px solid var(--line2);background:color-mix(in srgb,var(--s1) 90%,transparent);color:var(--tx);font-size:13px;border-radius:999px}
  #ped .pstrip button.on{background:var(--acc);color:var(--onacc);border-color:var(--acc);font-weight:700}
  #ped .ptabs2{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;background:var(--s1);border-top:1px solid var(--line)}
  #ped .ptabs2 button{flex:0 0 auto;min-width:68px;padding:8px 10px 6px;border:0;background:transparent;color:var(--mut);font-size:12px;font-weight:700;display:flex;flex-direction:column;align-items:center;gap:2px;border-bottom:3px solid transparent}
  #ped .ptabs2 button i{font-style:normal;font-size:19px}
  #ped .ptabs2 button.on{color:var(--acc);border-bottom-color:var(--acc);background:color-mix(in srgb,var(--acc) 10%,transparent)}
  #ped .ppanel{flex:1;min-height:0;overflow-y:auto;padding:12px 12px calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:12px}
  #ped .ppanel>*{flex-shrink:0}
  #ped .pgrp{background:var(--s1);border:1px solid var(--line);padding:10px 12px;display:flex;flex-direction:column;gap:8px;border-radius:var(--rad-s,14px)}
  #ped .pgrp>.phd{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;color:var(--tx)}
  #ped .pgrp>.phd em{font-style:normal;color:var(--acc);font-size:15px}
  #ped .pchips{display:flex;flex-wrap:wrap;gap:6px}
  #ped .pchips button{height:36px;padding:0 14px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);font-size:13px;border-radius:10px}
  #ped .pchips button.on{background:var(--acc);color:var(--onacc);border-color:var(--acc);font-weight:800}
  #ped .psw{display:flex;flex-wrap:wrap;gap:7px;align-items:center}
  #ped .psw button{width:32px;height:32px;border-radius:50%;border:2px solid var(--line2);padding:0}
  #ped .psw button.on{outline:3px solid var(--acc);outline-offset:2px}
  #ped .psw label{width:32px;height:32px;border-radius:50%;border:2px dashed var(--mut);color:var(--mut);display:grid;place-items:center;font-size:16px;position:relative;overflow:hidden}
  #ped .psw label input{position:absolute;inset:0;opacity:0}
  #ped input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:30px;background:transparent;direction:ltr;border:0}
  #ped input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:999px;background:linear-gradient(90deg,var(--acc) var(--v,50%),var(--line2) var(--v,50%))}
  #ped input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;margin-top:-8px;border-radius:50%;background:var(--s1);border:4px solid var(--acc)}
  #ped input[type=range]::-moz-range-track{height:8px;background:var(--line2);border-radius:999px}#ped input[type=range]::-moz-range-progress{height:8px;background:var(--acc);border-radius:999px}
  #ped .ptg{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:4px 0}
  #ped .ptg button{width:52px;height:30px;border-radius:999px;border:0;background:var(--line2);position:relative}
  #ped .ptg button:after{content:"";position:absolute;top:3px;right:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:right .15s}
  #ped .ptg button.on{background:var(--acc)}#ped .ptg button.on:after{right:25px}
  #ped .pward{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  #ped .pward button{border:1px solid var(--line2);background:var(--s2);padding:0;color:var(--tx);font-size:12px;overflow:hidden;border-radius:12px}
  #ped .pward img{width:100%;aspect-ratio:4/5;object-fit:cover;display:block}
  #ped .pnote{font-size:12px;color:var(--mut);line-height:1.6}
  #ped .pbusy{position:absolute;inset:0;display:none;place-items:center;background:color-mix(in srgb,var(--bg) 80%,transparent);z-index:5;font-weight:700;text-align:center;padding:20px}
  #ped .pbusy.on{display:grid}
  @media (min-width:760px){#ped .pbody{flex-direction:row}#ped .pstage{flex:1 1 60%}#ped .prightc{flex:0 0 40%;display:flex;flex-direction:column;min-height:0;border-inline-start:2px solid var(--acc)}}
  @media (max-width:759px){#ped .prightc{flex:1;display:flex;flex-direction:column;min-height:0}}
  `; document.head.appendChild(css);

  // ---------------- the library page ----------------
  window.vStudio = async function vStudio() {
    const lib = await getJSON(STUDIO, { items: [] }, true) || { items: [] };
    const items = lib.items || [], q = studioQ.trim().toLowerCase();
    const list = items.filter(x => x.kind === studioKind && (!q || [x.name, x.desc, (x.tags || []).join(' ')].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
    const anyQ = q ? items.filter(x => [x.name, x.desc, (x.tags || []).join(' ')].join(' ').toLowerCase().includes(q)) : [];
    const kindName = (SK.find(k => k[0] === studioKind) || SK[0])[1];
    const card = (x) => { const st = SST[x.status || 'new'] || SST.new, t = thumbOf(x);
      return `<div class="stx-card" data-open="${esc(x.id)}">${t ? `<img src="${esc(t)}" alt="" loading="lazy">` : x.kind === 'story' ? `<div class="ph" style="font-size:14px;line-height:1.7;padding:14px;text-align:start;align-items:start;display:block;color:var(--tx)">📖<br>${esc((x.desc || '').slice(0, 110))}</div>` : `<div class="ph">${(SK.find(k => k[0] === x.kind) || SK[0])[2]}</div>`}
        <span class="bd ${x.status === 'ready' ? 'ok' : x.status === 'fix' ? 'bad' : (x.status === 'building' || x.status === 'queued') ? 'warn' : ''}">${esc(st[0])}</span>
        ${x.status === 'building' ? '<div class="spinwrap"><span class="spin"></span></div>' : ''}${x.bio && x.bio.type ? `<span class="bd" style="inset-inline-start:auto;inset-inline-end:8px;background:rgba(0,0,0,.55);color:#fff">${esc(x.bio.type)}</span>` : x.genre ? `<span class="bd" style="inset-inline-start:auto;inset-inline-end:8px">${esc(x.genre)}</span>` : ''}<div class="nm">${esc(x.name || 'يتسمّى من الصورة…')}</div></div>`; };
    page(`<div class="stx-hero"><div><h1>الاستوديو <span class="lime">3D</span></h1><div class="sub">صمّم شخصياتك، أو ارفع كاركتر شيت أو صورة ويرجع لك مجسم. يستخدمه الستايل الجديد بس.</div></div>
      <div class="stx-count"><span>${items.length} عنصر</span><span>${items.filter(x => x.status === 'ready').length} جاهز</span>${items.some(x => x.status === 'building' || x.status === 'queued') ? `<span class="busyc">${items.filter(x => x.status === 'building' || x.status === 'queued').length} يتجهّز الحين</span>` : ''}</div>
      ${can() ? `<div class="stx-acts">
        <button class="stx-act big" id="sxNew"><i>🧍</i><span>صمّم شخصية<small>محرّر كامل: الجسم والوجه والشعر والملابس والحركات</small></span></button>
        <button class="stx-act" id="sxPic"><i>🪄</i><span>من صورة<small>كاركتر شيت، غرض، حيوان أو مكان</small></span></button>
        <button class="stx-act" id="sxWeb"><i>🌐</i><span>جيبه من النت<small>اكتب اسمه ويبنيه</small></span></button>
        <button class="stx-act" id="sxBulk"><i>📦</i><span>استيراد مجموعة<small>صور + إكسل أو zip</small></span></button>
        <button class="stx-act" id="sxOutfit"><i>👕</i><span>صمّم ملابس<small>طقم جاهز تلبّسه أي شخصية</small></span></button>
        ${items.some(x => x.library === 'places3d') ? '' : `<button class="stx-act big" id="sxPlaces" style="grid-column:1/-1"><i>🏙️</i><span>ركّب الأماكن الجديدة<small>٢٦ مكان ثلاثي الأبعاد بألوان مرتبة (مطبخ، مجلس، كوفي، صحراء، كورنيش، سوق...) و٤٢ غرض لحالها. مجاني</small></span></button>`}
        <button class="stx-act" id="sxRedraw" style="grid-column:1/-1"><i>🎨</i><span>حدّث رسم الاستوديو<small>يعيد رسم كل الشخصيات والأغراض بالشكل الجديد (الشعر، الجزمات، العيون، الأكتاف). مجاني، تقريبًا ٢٠ دقيقة</small></span></button>
        ${items.some(x => x.library === 'starter') ? '' : `<button class="stx-act big" id="sxLib" style="grid-column:1/-1"><i>📚</i><span>ركّب مكتبة البداية<small>٢٥ شخصية بقصصها، ٢٥ تعبير، ٢٧ حركة، أطقم، أغراض، حيوانات، أماكن من النت، وقصص</small></span></button>`}</div>` : ''}</div>
      <div class="stx-tabs">${SK.map(([k, t, e]) => `<button data-sk="${k}" class="${k === studioKind ? 'on' : ''}">${e} ${t} <b>${items.filter(x => x.kind === k).length}</b></button>`).join('')}</div>
      <div class="stx-search"><span>⌕</span><input type="search" id="sq" placeholder="دوّر في ${esc(kindName)} بالاسم أو الوصف" value="${esc(studioQ)}"></div>
      ${list.length ? `<div class="stx-grid">${list.map(card).join('')}</div>`
        : q ? `<div class="card" style="text-align:center;gap:10px"><b>ما لقيت «${esc(studioQ)}» في ${esc(kindName)}</b>${anyQ.length ? `<div class="mut small">لقيته في: ${[...new Set(anyQ.map(x => KAR[x.kind]))].join('، ')}</div>` : ''}
            ${can() ? `<div class="btns">${['prop', 'animal'].includes(studioKind) ? `<button class="btn pri" id="sxFetchQ">🌐 جيبه من النت وابنيه</button>` : `<button class="btn pri" id="sxDescQ">🪄 صمّمه من الاسم</button>`}</div>` : ''}</div>`
        : `<div class="card mut" style="text-align:center;padding:28px">ما فيه ${esc(kindName)} للحين.</div>`}
      <div class="card" id="elCard" style="gap:8px"><b>🎙 اختبار ElevenLabs</b><div class="mut small">يجرب الصوت بنفس طريقة الحلقة بالضبط، بجملة قصيرة (تقريبًا ٨٠ حرف من رصيدك)، قبل لا تسوي حلقة.</div><div id="elRes"></div>${can() ? '<button class="btn" id="elRun">🎙 شغّل الاختبار</button>' : ''}</div>`, 'studio');
    $$('[data-sk]').forEach(b => b.onclick = () => { studioKind = b.dataset.sk; vStudio(); });
    const sq = $('#sq'); sq.oninput = () => { clearTimeout(sq._t); sq._t = setTimeout(() => { studioQ = sq.value; vStudio().then(() => { const n = $('#sq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 400); };
    const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
    on('sxNew', () => openEditor(null, 'char')); on('sxOutfit', () => openEditor(null, 'outfit'));
    on('sxPic', () => fromPicture());
    on('elRun', async () => { try { await dispatch('eleven_test', '', '', 'اختبار ElevenLabs'); toast('بدأ الاختبار. يوصلك إشعار خلال دقيقة أو دقيقتين', 'ok'); } catch (e) { toast(e.message, 'err'); } });
    getJSON('data/eleven_test.json', null, true).then(r => { const el = $('#elRes'); if (!el || !r) return;
      const when = r.time ? new Date(r.time).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : '';
      el.innerHTML = `<div class="banner ${r.ok ? 'ok' : 'bad'}">${r.ok ? '✅' : '⚠️'} ${esc(r.summary || '')}<div class="small" style="opacity:.75">آخر اختبار: ${esc(when)}</div></div>
        ${r.sample ? `<audio src="${esc(rawURL(r.sample))}?v=${encodeURIComponent(r.time || '')}" controls preload="none" style="width:100%"></audio>` : ''}
        ${r.ok && can() ? '<button class="btn pri" id="elVoices">🔊 سجّل أصوات كل الشخصيات</button>' : ''}
        <div style="display:flex;flex-direction:column;gap:4px">${(r.steps || []).map(st => `<div class="small" style="display:flex;gap:6px"><span>${st.ok ? '✅' : '⚠️'}</span><span><b>${esc(st.name)}:</b> ${esc(st.detail)}</span></div>`).join('')}</div>`;
      const vb = $('#elVoices'); if (vb) vb.onclick = async () => { if (!await ask('أسجّل صوت لكل شخصية ما لها صوت؟ كل شخصية تاخذ تقريبًا ٤٠ حرف من رصيد ElevenLabs.', 'سجّل')) return; try { await dispatch('studio_voice', '', '', 'أصوات الشخصيات'); toast('بدأ التسجيل، يوصلك إشعار لما يخلص', 'ok'); } catch (e) { toast(e.message, 'err'); } }; }).catch(() => { });
    on('sxLib', async () => { if (!await ask('أركّب مكتبة البداية؟ لازم يكون ملف starter.json مرفوع في data/library. الشخصيات والتعابير والحركات مجانية، والأماكن من النت تقريبًا ١٠ هللات للمكان.', 'ركّبها')) return; try { await dispatch('studio_import', '', 'data/library/starter.json', 'تركيب مكتبة البداية'); toast('بدأ التركيب. ياخذ تقريبًا ربع ساعة ويوصلك إشعار', 'ok'); } catch (e) { toast(e.message, 'err'); } }); on('sxWeb', () => fromWeb('', studioKind)); on('sxBulk', () => bulkImport());
    on('sxPlaces', async () => { if (!await ask('أركّب الأماكن الجديدة؟ لازم يكون ملف places3d.json مرفوع في data/library. الأماكن القديمة اللي بنفس الأسماء تتبدّل بالجديدة (المزرعة تبقى). مجاني بدون ذكاء اصطناعي.', 'ركّبها')) return; try { await dispatch('studio_import', '', 'data/library/places3d.json', 'تركيب الأماكن الجديدة'); toast('بدأ التركيب. ياخذ تقريبًا ١٠ دقايق ويوصلك إشعار', 'ok'); } catch (e) { toast(e.message, 'err'); } });
    on('sxRedraw', async () => { if (!await ask('أعيد رسم كل شي في الاستوديو بالشكل الجديد؟ ما يغيّر التصاميم، بس الصور والمجسمات. مجاني، ياخذ تقريبًا ٢٠ دقيقة.', 'حدّث')) return; try { await dispatch('studio_redraw', '', '', 'رسم الاستوديو من جديد'); toast('بدأ التحديث. يوصلك إشعار لما يخلص', 'ok'); } catch (e) { toast(e.message, 'err'); } });
    on('sxFetchQ', () => fromWeb(studioQ, studioKind)); on('sxDescQ', () => fromWeb(studioQ, studioKind));
    $$('[data-open]').forEach(c => c.onclick = () => { const x = items.find(z => z.id === c.dataset.open); x && (x.kind === 'char' && x.status === 'ready' ? charCard(x, items) : x.kind === 'story' ? storyCard(x, items) : itemSheet(x)); });
    if (items.some(x => x.status === 'building' || x.status === 'queued')) { clearTimeout(window._stxPoll); window._stxPoll = setTimeout(() => { if (location.hash.startsWith('#studio') && !document.querySelector('.sheet-bg,#ped')) vStudio(); }, 20000); }
  };

  // ---------------- one item ----------------
  function itemSheet(x) {
    if (!x) return;
    const glb = (x.files || []).find(f => isGLB(f.name)), sheetImg = (x.files || []).find(f => /sheet\.jpg$|preview_wide\.jpg$/.test(f.name)), t = thumbOf(x);
    if (glb) loadMV();
    const editable = (x.kind === 'char' || x.kind === 'outfit') && x.spec_path;
    pesSheet(x.name || KAR[x.kind], `<div style="display:flex;flex-direction:column;gap:10px;max-height:76vh;overflow:auto">
      ${glb ? `<model-viewer src="${esc(rawURL(glb.path))}?v=${ver(x)}" camera-controls auto-rotate shadow-intensity="1" exposure="1.1" style="width:100%;height:300px;background:var(--s2);border-radius:14px"></model-viewer>` : t ? `<img src="${esc(t)}" style="width:100%;max-height:300px;object-fit:contain;border-radius:14px;background:#0002">` : ''}
      ${sheetImg ? `<img src="${esc(rawURL(sheetImg.path))}?v=${ver(x)}" style="width:100%;border-radius:12px" loading="lazy">` : ''}
      <div class="stx-row"><span class="chip">${esc(KAR[x.kind] || '')}</span><span class="chip ${x.status === 'ready' ? 'ok' : x.status === 'fix' ? 'bad' : 'n'}">${esc((SST[x.status || 'new'] || SST.new)[0])}</span>${x.mode === 'pro' ? '<span class="chip">💎 احترافي</span>' : ''}</div>
      ${x.error ? `<div class="banner bad">${esc(x.error)}</div>` : ''}
      ${x.desc ? `<div class="mut">${esc(x.desc)}</div>` : ''}
      ${x.kind === 'place' ? '<div id="ixProps"></div>' : ''}
      ${x.mode === 'pro' && (x.pro_notes || []).length ? `<div class="card" style="padding:10px;gap:4px"><b style="font-size:13px">💎 وش صلّح في البناء الاحترافي</b>${x.pro_notes.map((n, i) => `<div class="mut small">${i + 1}. ${esc(n)}</div>`).join('')}</div>` : ''}
      ${x.source && x.source.page ? `<div class="mut small">الصورة من ${esc(x.source.from || 'النت')}: «${esc(x.source.title || '')}» تصوير ${esc(x.source.creator || 'غير معروف')} · رخصة ${esc(x.source.license || '')} · <a href="${esc(x.source.page)}" target="_blank" rel="noopener">المصدر ↗</a></div>` : ''}
      ${can() ? `<div class="btns" style="flex-wrap:wrap">
        ${editable ? '<button class="btn pri" id="ixEdit">✏️ افتح في المحرّر</button>' : ''}
        ${BUILDABLE.has(x.kind) && x.status !== 'building' && x.engine !== 'editor' ? `<button class="btn ${editable ? '' : 'pri'}" data-build="quick">🪄 ${x.status === 'ready' ? 'أعد البناء (سريع)' : 'بناء سريع'}</button>${PRO_KINDS.has(x.kind) ? `<button class="btn ${editable || x.mode === 'pro' ? '' : 'pri'}" data-build="pro">💎 بناء احترافي<small style="display:block;font-weight:400;font-size:11px">تقريبًا ريال</small></button>` : ''}` : ''}</div>
        <div class="btns">${glb ? `<a class="btn" href="${esc(rawURL(glb.path))}" target="_blank" rel="noopener" download>⬇️ نزّل المجسم GLB</a>` : ''}<button class="btn ghost" id="ixInfo">✎ الاسم والوصف والملفات</button></div>` : ''}
      <button class="btn ghost" data-close>سكّر</button></div>`, (w, close) => {
      const q1 = (s) => w.querySelector(s);
      if (x.kind === 'place' && x.spec_path && q1('#ixProps')) fetch(rawURL(x.spec_path) + '?v=' + ver(x)).then(r => r.json()).then(sp => { if (!sp.dressing || !sp.dressing.length) return;
        const nm = sp.dressing.map(d => d.prop ? (PROP_AR[d.prop] || d.prop) : '').filter(Boolean);
        q1('#ixProps').innerHTML = `<div class="card" style="padding:10px;gap:6px"><b style="font-size:13px">🪑 الأغراض في هذا المكان (كل واحد لحاله)</b><div class="stx-row" style="flex-wrap:wrap">${[...new Set(nm)].map(n => `<span class="chip">${esc(n)}</span>`).join('')}</div><div class="mut small">${sp.set === 'outdoor' ? 'مكان خارجي' : sp.set === 'sweep' ? 'خلفية استوديو' : 'مكان داخلي'} · ثلاثي الأبعاد</div></div>`; }).catch(() => { });
      if (q1('#ixEdit')) q1('#ixEdit').onclick = () => { close(); openEditor(x, x.kind); };
      if (q1('#ixInfo')) q1('#ixInfo').onclick = () => { close(); studioItem(x, {}); };
      w.querySelectorAll('[data-build]').forEach(b => b.onclick = async () => { const pro = b.dataset.build === 'pro';
        try { x.status = 'queued'; x.error = ''; x.pro = pro; await saveItem(x); await dispatch('studio_build', x.id, pro ? 'pro' : 'quick', (pro ? 'بناء احترافي «' : 'بناء «') + (x.name || KAR[x.kind]) + '»'); close(); toast(pro ? 'بدأ البناء الاحترافي. ياخذ ٥ إلى ١٠ دقايق ويوصلك إشعار' : 'بدأ البناء. يوصلك إشعار لما يجهز (دقيقة إلى ثلاث)', 'ok'); vStudio(); }
        catch (e) { toast(e.message, 'err'); }
      });
    });
  }

  // ---------------- character card: views, personality faces, real size, bio and story ideas ----------------
  const HR = (n) => String(Math.round(n)).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  function sizeSvg(h, build, belly, color) {
    const H = 150, px = (m) => m / 1.95 * H, ppl = [['طفل', 1.1, false], ['هو', h, true], ['رجل', 1.75, false]];
    const fig = ([lab, m, me], i) => { const x = 40 + i * 70, hh = px(m), w = (me ? 15 * Math.max(0.75, build || 1) * (1 + (belly || 0) * 0.25) : 14), hr = hh * (m < 1.3 ? 0.13 : 0.085), top = H + 10 - hh;
      return `<g opacity="${me ? 1 : .35}"><circle cx="${x}" cy="${top + hr}" r="${hr}" fill="${me ? color : 'var(--mut)'}"/><rect x="${x - w}" y="${top + hr * 2.1}" width="${w * 2}" height="${hh - hr * 2.1}" rx="${w * 0.7}" fill="${me ? color : 'var(--mut)'}"/>
        <text x="${x}" y="${H + 26}" text-anchor="middle" font-size="12" fill="var(--tx)" font-weight="${me ? 700 : 400}">${lab} ${HR(m * 100)}</text></g>`; };
    return `<svg viewBox="0 0 240 ${H + 34}" width="100%" style="max-width:320px;display:block;margin:auto">${[0.5, 1, 1.5].map(m => `<line x1="10" x2="230" y1="${H + 10 - px(m)}" y2="${H + 10 - px(m)}" stroke="var(--line2)" stroke-dasharray="3 4"/><text x="12" y="${H + 7 - px(m)}" font-size="9" fill="var(--mut)">${HR(m * 100)}</text>`).join('')}${ppl.map(fig).join('')}</svg>`;
  }
  async function charCard(x, items) {
    const b = x.bio || {}, t = thumbOf(x), sheetF = (x.files || []).find(f => f.name === 'sheet.jpg'), glb = (x.files || []).find(f => isGLB(f.name)), voiceF = (x.files || []).find(f => f.name === 'voice.mp3');
    const spec = x.spec_path ? await getJSON(x.spec_path, null).catch(() => null) : null, B = (spec && spec.body) || {};
    const h = B.height || 1.25, build = B.build || 1, belly = B.belly || 0;
    const shape = belly > 0.6 ? 'مليان وعنده كرش' : build > 1.2 ? 'عريض وقوي' : build < 0.88 ? 'نحيف' : 'متوسط';
    const stories = (items || []).filter(z => z.kind === 'story' && (z.characters || []).includes(x.id));
    const acc = getComputedStyle(document.body).getPropertyValue('--acc').trim() || '#A0522D';
    pesSheet(x.name, `<div style="display:flex;flex-direction:column;gap:12px;max-height:80vh;overflow:auto">
      <div style="display:flex;gap:12px;align-items:center">${t ? `<img src="${esc(t)}" style="width:96px;height:120px;object-fit:cover;border-radius:14px;flex:0 0 auto">` : ''}
        <div style="display:flex;flex-direction:column;gap:6px"><div class="stx-row" style="flex-wrap:wrap">${b.type ? `<span class="chip">${esc(b.type)}</span>` : ''}${b.age ? `<span class="chip n">${esc(b.age)}</span>` : ''}${x.mode === 'pro' ? '<span class="chip">💎 احترافي</span>' : ''}</div>
        ${b.catchphrase ? `<div style="font-weight:700;font-size:15px">«${esc(b.catchphrase)}»</div>` : ''}${b.personality ? `<div class="mut small">${esc(b.personality)}</div>` : x.desc ? `<div class="mut small">${esc(x.desc)}</div>` : ''}</div></div>
      ${sheetF ? `<img src="${esc(rawURL(sheetF.path))}?v=${ver(x)}" style="width:100%;border-radius:12px" loading="lazy">` : ''}
      <div class="card" style="padding:12px;gap:8px"><b style="font-size:14px">🔊 صوته</b>
        ${voiceF ? `<audio src="${esc(rawURL(voiceF.path))}?v=${ver(x)}" controls preload="none" style="width:100%"></audio><div class="mut small">${(x.voice || {}).voice_name ? 'الصوت: ' + esc(x.voice.voice_name) : ''}</div>` : '<div class="mut small">ما له صوت للحين. الصوت يتسوّى من ElevenLabs حسب شخصيته.</div>'}
        ${can() ? `<div class="btns"><button class="btn sm" data-voice="${voiceF ? 'next' : '0'}">${voiceF ? '🔁 جرّب صوت ثاني' : '🎙 سوّ له صوت'}</button></div>` : ''}</div>
      <div class="card" style="padding:12px;gap:6px"><b style="font-size:14px">📏 الحجم</b>${sizeSvg(h, build, belly, acc)}<div class="mut small" style="text-align:center">طوله ${HR(h * 100)} سم · جسمه ${shape}</div></div>
      ${b.story ? `<div class="card" style="padding:12px;gap:6px"><b style="font-size:14px">📜 نبذة</b><div style="line-height:1.8">${esc(b.story)}</div></div>` : ''}
      ${b.likes || b.fears ? `<div class="stx-row" style="align-items:stretch">${b.likes ? `<div class="card" style="padding:10px;gap:4px;flex:1"><b style="font-size:13px">❤️ يحب</b><div class="mut small">${esc(b.likes)}</div></div>` : ''}${b.fears ? `<div class="card" style="padding:10px;gap:4px;flex:1"><b style="font-size:13px">😨 يخاف من</b><div class="mut small">${esc(b.fears)}</div></div>` : ''}</div>` : ''}
      ${(b.hooks || []).length ? `<div class="card" style="padding:12px;gap:6px"><b style="font-size:14px">💡 أفكار حلقات</b>${b.hooks.map(hk => `<div class="mut">• ${esc(hk)}</div>`).join('')}</div>` : ''}
      ${stories.length ? `<div class="card" style="padding:12px;gap:6px"><b style="font-size:14px">📖 قصصه في المكتبة</b>${stories.map(st => `<a href="#" data-story="${esc(st.id)}">• ${esc(st.name)} <span class="mut small">(${esc(st.genre || '')})</span></a>`).join('')}</div>` : ''}
      ${(x.colors || []).length ? `<div class="stx-row" style="flex-wrap:wrap;gap:6px">${x.colors.map(c => `<span class="stx-pill" style="display:flex;gap:6px;align-items:center"><i style="width:14px;height:14px;border-radius:50%;background:${esc(c.c)};display:inline-block;border:1px solid #0002"></i>${esc(c.n || '')}</span>`).join('')}</div>` : ''}
      <div class="btns">${can() && x.spec_path ? '<button class="btn pri" id="ccEdit">✏️ افتح في المحرّر</button>' : ''}<button class="btn" id="ccMore">⋯ خيارات أكثر</button></div>
      ${glb ? `<a class="btn ghost" href="${esc(rawURL(glb.path))}" target="_blank" rel="noopener" download>⬇️ نزّل المجسم GLB</a>` : ''}
      <button class="btn ghost" data-close>سكّر</button></div>`, (w, close) => {
      const q1 = (sel) => w.querySelector(sel);
      if (q1('#ccEdit')) q1('#ccEdit').onclick = () => { close(); openEditor(x, 'char'); };
      q1('#ccMore').onclick = () => { close(); itemSheet(x); };
      const vb = w.querySelector('[data-voice]'); if (vb) vb.onclick = async () => { try { await dispatch('studio_voice', x.id, vb.dataset.voice, 'صوت «' + x.name + '»'); close(); toast('يسجّل الصوت الحين، يوصلك إشعار خلال دقيقتين', 'ok'); } catch (e) { toast(e.message, 'err'); } };
      w.querySelectorAll('[data-story]').forEach(a => a.onclick = (e) => { e.preventDefault(); close(); storyCard(stories.find(st => st.id === a.dataset.story), items); });
    });
  }
  function storyCard(x, items) {
    if (!x) return;
    const cast = (x.characters || []).map(id => (items || []).find(z => z.id === id)).filter(Boolean);
    pesSheet(x.name, `<div style="display:flex;flex-direction:column;gap:12px;max-height:80vh;overflow:auto">
      <div class="stx-row"><span class="chip">${esc(x.genre || 'قصة')}</span></div>
      <div style="font-weight:700;line-height:1.8">${esc(x.desc || '')}</div>
      ${cast.length ? `<div class="stx-row" style="flex-wrap:wrap;gap:8px">${cast.map(c => `<a href="#" data-cast="${esc(c.id)}" style="display:flex;flex-direction:column;align-items:center;gap:4px;width:70px;text-align:center">${thumbOf(c) ? `<img src="${esc(thumbOf(c))}" style="width:64px;height:80px;object-fit:cover;border-radius:12px">` : '<div style="width:64px;height:80px;border-radius:12px;background:var(--s2)"></div>'}<span class="small">${esc(c.name)}</span></a>`).join('')}</div>` : ''}
      <div class="card" style="padding:12px;gap:8px"><b style="font-size:14px">🎬 الأحداث</b>${(x.beats || []).map((bt, i) => `<div style="display:flex;gap:8px"><span class="chip n">${HR(i + 1)}</span><span>${esc(bt)}</span></div>`).join('')}</div>
      <button class="btn ghost" data-close>سكّر</button></div>`, (w, close) => {
      w.querySelectorAll('[data-cast]').forEach(a => a.onclick = (e) => { e.preventDefault(); close(); const c = cast.find(z => z.id === a.dataset.cast); c && charCard(c, items); });
    });
  }

  // ---------------- from a picture ----------------
  const PRO_KINDS = new Set(['char', 'prop', 'animal']);
  const HIDE_AR = { hair: 'الشعر', ear: 'الأذان', nose: 'الخشم', whisker: 'الشوارب', tail: 'الذيل', tailtip: 'طرف الذيل', print: 'الرسمة', beard: 'اللحية', lens: 'النظارة', cap: 'الكاب', beanie: 'الطاقية', ghutra: 'الغترة', hijab: 'الحجاب', crown: 'التاج', hood: 'الكبوس', backpack: 'الشنطة', chain: 'السلسال', shoe: 'الجزمة', sock: 'الشراب', paw: 'الكفوف', sleeve: 'الأكمام', skirt: 'التنورة', waist: 'الخصر' };
  const modeSeg = (pro) => `<div class="stx-mode"><span class="l">طريقة البناء</span><div class="seg"><button data-md="quick" class="${pro ? '' : 'on'}">🪄 سريع<small>دقيقتين · ١٠ هللات</small></button><button data-md="pro" class="${pro ? 'on' : ''}">💎 احترافي<small>٥ إلى ١٠ دقايق · تقريبًا ريال</small></button></div><div class="mut small" data-mdnote>${pro ? 'يبنيه، ويشوفه من ٤ زوايا، ويقارنه بالصورة ويصلّح، ٣ مرات. يضيف قطع خاصة مو موجودة في الخيارات.' : 'يختار من القطع الجاهزة. أسرع وأرخص.'}</div></div>`;
  const bindMode = (w, get, set) => { const wrap = w.querySelector('.stx-mode'); if (!wrap) return; wrap.querySelectorAll('[data-md]').forEach(b => b.onclick = () => { set(b.dataset.md === 'pro'); wrap.querySelectorAll('[data-md]').forEach(z => z.classList.toggle('on', z === b)); wrap.querySelector('[data-mdnote]').textContent = get() ? 'يبنيه، ويشوفه من ٤ زوايا، ويقارنه بالصورة ويصلّح، ٣ مرات. يضيف قطع خاصة مو موجودة في الخيارات.' : 'يختار من القطع الجاهزة. أسرع وأرخص.'; }); };
  function kindSeg(sel, kinds = ['char', 'outfit', 'prop', 'animal', 'place']) { return `<div class="seg" style="flex-wrap:wrap">${kinds.map(k => `<button data-fk="${k}" class="${k === sel ? 'on' : ''}">${(SK.find(z => z[0] === k) || [0, 0, ''])[2]} ${KAR[k]}</button>`).join('')}</div>`; }
  function fromPicture() {
    let kind = BUILDABLE.has(studioKind) ? studioKind : 'char', files = [], pro = false;
    pesSheet('حوّل صورة لمجسم', `<div style="display:flex;flex-direction:column;gap:10px;max-height:76vh;overflow:auto">
      <span class="l">وش في الصورة؟</span>${kindSeg(kind)}
      <label class="btn" style="text-align:center">📷 اختر الصورة (أو أكثر من زاوية)<input type="file" id="fpF" accept="image/*" multiple hidden></label>
      <div id="fpPrev" class="stx-row" style="flex-wrap:wrap"></div>
      <label class="l" for="fpN">الاسم (اختياري)</label><input type="text" id="fpN" placeholder="فاضي = يسمّيه من الصورة">
      <label class="l" for="fpD">ملاحظات (اختياري)</label><textarea id="fpD" rows="2" placeholder="أي شي تبيه يركّز عليه: الألوان، العمر، الطول…"></textarea>
      <div id="fpMode">${PRO_KINDS.has(kind) ? modeSeg(pro) : ''}</div>
      <div class="mut small">يقرأ الصورة Claude ويبني المجسم على GitHub. الكاركتر شيت الواضح يطلع أحسن.</div>
      <div class="btns"><button class="btn pri" id="fpGo">🪄 ابنِه</button><button class="btn ghost" data-close>إلغاء</button></div></div>`, (w, close) => {
      const q1 = (s) => w.querySelector(s);
      const mode = () => { q1('#fpMode').innerHTML = PRO_KINDS.has(kind) ? modeSeg(pro) : ''; bindMode(w, () => pro, v => pro = v); }; mode();
      w.querySelectorAll('[data-fk]').forEach(b => b.onclick = () => { w.querySelectorAll('[data-fk]').forEach(z => z.classList.remove('on')); b.classList.add('on'); kind = b.dataset.fk; mode(); });
      q1('#fpF').onchange = (e) => { files = [...e.target.files].slice(0, 3); q1('#fpPrev').innerHTML = files.map(f => `<img src="${URL.createObjectURL(f)}" style="width:72px;height:72px;object-fit:cover;border-radius:10px">`).join('');
        const guess = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); if (!q1('#fpN').value && /[\u0600-\u06ff]{2}|^[a-z ]{3,24}$/i.test(guess) && !/^(img|image|photo|screenshot|dsc|pxl|wa)\b/i.test(guess)) q1('#fpN').value = guess.slice(0, 30); };
      q1('#fpGo').onclick = async () => {
        const name = q1('#fpN').value.trim(); if (!files.length) return toast('اختر صورة', 'err');
        const b = q1('#fpGo'); b.disabled = true;
        try {
          const x = { id: newId(name), kind, name, desc: q1('#fpD').value.trim(), tags: [], colors: [], files: [], status: 'queued', auto_name: !name, pro: pro && PRO_KINDS.has(kind) };
          for (let i = 0; i < files.length; i++) { b.innerHTML = `<span class="spin"></span> رفع ${i + 1}/${files.length}`;
            const blob = await shrink(files[i]), path = `studio/${kind}/${x.id}/in${i + 1}.jpg`;
            await putRaw(path, await blobB64(blob), 'studio: ' + name); x.files.push({ name: `in${i + 1}.jpg`, path, size: blob.size }); }
          await saveItem(x); await dispatch('studio_build', x.id, x.pro ? 'pro' : 'quick', (x.pro ? 'بناء احترافي «' : 'بناء «') + (name || KAR[kind]) + '»');
          studioKind = kind; close(); toast('وصلت. يوصلك إشعار لما يجهز المجسم', 'ok'); vStudio();
        } catch (e) { toast(e.message, 'err'); b.disabled = false; b.textContent = '🪄 ابنِه'; }
      };
    });
  }

  // ---------------- from the internet / from a name ----------------
  function fromWeb(name = '', kind = 'prop') {
    kind = BUILDABLE.has(kind) ? kind : 'prop'; let pro = false;
    pesSheet('جيبه من النت أو صمّمه من اسمه', `<div style="display:flex;flex-direction:column;gap:10px">
      ${kindSeg(kind)}
      <label class="l" for="fwN">وش هو؟</label><input type="text" id="fwN" value="${esc(name)}" placeholder="مثلاً: دلة قهوة، صقر، خيمة بدوية، شرطي">
      <label class="l" for="fwD">وصف (اختياري)</label><textarea id="fwD" rows="2" placeholder="اللون، الحجم، الشكل…"></textarea>
      <div id="fwMode"></div><div class="mut small" id="fwHint"></div>
      <div class="btns"><button class="btn pri" id="fwGo">🌐 ابدأ</button><button class="btn ghost" data-close>إلغاء</button></div></div>`, (w, close) => {
      const q1 = (s) => w.querySelector(s);
      const hint = () => { q1('#fwHint').textContent = (kind === 'char' || kind === 'outfit') ? 'الشخصيات والملابس تتصمم من الوصف (ما نسحب صور ناس من النت).' : 'يدوّر صورة مجانية مسموح استخدامها (Openverse وWikimedia)، يختار أوضح وحدة ويبنيها، ويحفظ اسم صاحب الصورة.'; };
      const mode = () => { q1('#fwMode').innerHTML = PRO_KINDS.has(kind) ? modeSeg(pro) : ''; bindMode(w, () => pro, v => pro = v); };
      hint(); mode();
      w.querySelectorAll('[data-fk]').forEach(b => b.onclick = () => { w.querySelectorAll('[data-fk]').forEach(z => z.classList.remove('on')); b.classList.add('on'); kind = b.dataset.fk; hint(); mode(); });
      q1('#fwGo').onclick = async () => {
        const nm = q1('#fwN').value.trim(); if (!nm) return toast('اكتب الاسم', 'err');
        try { const x = { id: newId(nm), kind, name: nm, desc: q1('#fwD').value.trim(), tags: [], colors: [], files: [], status: 'queued', source_wanted: 'web', pro: pro && PRO_KINDS.has(kind) };
          await saveItem(x); await dispatch(kind === 'char' || kind === 'outfit' || kind === 'place' ? 'studio_build' : 'studio_fetch', x.id, kind === 'char' || kind === 'outfit' ? (x.pro ? 'pro' : 'quick') : '', 'تجهيز «' + nm + '»');
          studioKind = kind; studioQ = ''; close(); toast('بدأ. يوصلك إشعار لما يجهز', 'ok'); vStudio(); }
        catch (e) { toast(e.message, 'err'); }
      };
    });
  }

  // ---------------- bulk import: pictures + Excel/CSV, or a zip ----------------
  const KMAP = [[/^(char|شخص|شخصي|شخصية|شخصيات|ناس|كاركتر)/i, 'char'], [/^(outfit|ملابس|لبس|زي|ازياء|أزياء|طقم)/i, 'outfit'], [/^(place|مكان|اماكن|أماكن|خلفي)/i, 'place'],
    [/^(prop|object|غرض|اغراض|أغراض|اوبجكت|أوبجكت|ادوات|أدوات)/i, 'prop'], [/^(animal|حيوان|حيوانات)/i, 'animal'], [/^(face|تعبير|تعابير)/i, 'face']];
  const kindOf = (s, d = '') => { s = String(s || '').trim(); for (const [re, k] of KMAP) if (re.test(s)) return k; return d; };
  const COLS = { file: ['الصورة', 'الملف', 'صورة', 'ملف', 'file', 'image'], kind: ['النوع', 'نوع', 'kind', 'type'], name: ['الاسم', 'اسم', 'name'], desc: ['الوصف', 'وصف', 'desc', 'description'],
    tags: ['التاقات', 'تاقات', 'الكلمات', 'tags'], colors: ['الألوان', 'الالوان', 'ألوان', 'colors'], web: ['من النت', 'النت', 'web'] };
  const col = (row, key) => { for (const k of Object.keys(row)) if (COLS[key].includes(String(k).trim().toLowerCase()) || COLS[key].includes(String(k).trim())) return String(row[k] ?? '').trim(); return ''; };
  const parseColors = (s) => (String(s || '').match(/#[0-9a-fA-F]{6}[^#،,]*/g) || []).map(p => ({ c: p.slice(0, 7), n: p.slice(7).trim() })).slice(0, 8);
  const base = (n) => String(n || '').split('/').pop().replace(/\.[^.]+$/, '').trim().toLowerCase();
  async function templateFile() {
    await loadScript(XLSX_URL);
    const rows = [['الصورة', 'النوع', 'الاسم', 'الوصف', 'التاقات', 'الألوان', 'من النت'],
      ['walad.png', 'شخصية', 'ولد الحارة', 'ولد ١٠ سنين شعره كيرلي ولابس تيشيرت بيج وجوقر أسود', 'ولد، شبابي', '#D8C2A6 التيشيرت، #2C2825 البنطلون', ''],
      ['', 'شخصية', 'أبو سعد', 'رجل كبير بثوب أبيض وشماغ أحمر ولحية رمادية', 'رجل، كبير', '', ''],
      ['thobe.jpg', 'ملابس', 'ثوب العيد', 'ثوب أبيض مع غترة بيضاء ونعال بني', 'عيد', '', ''],
      ['', 'غرض', 'دلة قهوة', 'دلة نحاسية لامعة', 'قهوة، مجلس', '', 'نعم'],
      ['', 'حيوان', 'صقر', 'صقر بني فاتح واقف', 'طيور', '', 'نعم'],
      ['souq.jpg', 'مكان', 'سوق قديم', 'سوق شعبي فيه دكاكين خشب', 'سوق', '', '']];
    const help = [['العمود', 'وش تكتب فيه'], ['الصورة', 'اسم ملف الصورة بالضبط مثل walad.png (اختياري). ارفع الصور مع الإكسل أو حطهم كلهم في ملف zip'],
      ['النوع', 'شخصية · ملابس · مكان · غرض · حيوان · تعبير'], ['الاسم', 'لازم'], ['الوصف', 'كل ما وصفت أكثر طلع أقرب'], ['التاقات', 'كلمات تفصلها بفاصلة'],
      ['الألوان', 'اختياري: كود اللون وبعده مكانه، مثل #ffffff الثوب، #d63c3c الشماغ'], ['من النت', 'نعم = إذا ما فيه صورة يجيب صورة مجانية من النت (للأغراض والحيوانات والأماكن)'],
      ['بدون إكسل؟', 'سمّ الصورة «النوع - الاسم» مثل: شخصية - ولد الحارة.png ، أو حط الصور في مجلدات باسم النوع داخل zip']];
    const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 46 }, { wch: 16 }, { wch: 34 }, { wch: 9 }];
    const wh = XLSX.utils.aoa_to_sheet(help); wh['!cols'] = [{ wch: 14 }, { wch: 90 }];
    XLSX.utils.book_append_sheet(wb, ws, 'الاستوديو'); XLSX.utils.book_append_sheet(wb, wh, 'طريقة التعبئة');
    XLSX.writeFile(wb, 'قالب-الاستوديو.xlsx');
  }
  async function readBundle(fileList) {
    const files = []; let table = null;
    for (const f of fileList) {
      if (/\.zip$/i.test(f.name)) {
        await loadScript(ZIP_URL); const z = await JSZip.loadAsync(f);
        for (const e of Object.values(z.files)) { if (e.dir || /__MACOSX|\/\.|^\./.test(e.name)) continue; const b = await e.async('blob'); files.push({ name: e.name.split('/').pop(), folder: e.name.includes('/') ? e.name.split('/').slice(-2, -1)[0] : '', blob: b }); }
      } else files.push({ name: f.name, folder: '', blob: f });
    }
    const tbl = files.find(f => /\.(xlsx|xls|csv)$/i.test(f.name));
    if (tbl) { await loadScript(XLSX_URL); const wb = XLSX.read(await tbl.blob.arrayBuffer(), { type: 'array' }); table = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); }
    const media = files.filter(f => /\.(png|jpe?g|webp|glb|gltf)$/i.test(f.name)); const used = new Set(); const rows = [];
    for (const r of table || []) {
      const name = col(r, 'name'); if (!name) continue;
      const fn = col(r, 'file'), m = fn ? media.find(f => base(f.name) === base(fn)) : null; if (m) used.add(m);
      rows.push({ name, kind: kindOf(col(r, 'kind'), studioKind), desc: col(r, 'desc'), tags: col(r, 'tags').split(/[،,]/).map(s => s.trim()).filter(Boolean), colors: parseColors(col(r, 'colors')), web: /نعم|yes|1|✓/i.test(col(r, 'web')), file: m, missing: fn && !m ? fn : '' });
    }
    for (const m of media) {
      if (used.has(m)) continue; const nm = m.name.replace(/\.[^.]+$/, '');
      const parts = nm.split(/\s*[-–_]\s*/); let kind = kindOf(m.folder) || kindOf(parts[0]); let name = kind && parts.length > 1 && kindOf(parts[0]) ? parts.slice(1).join(' ') : nm.replace(/[_]+/g, ' ');
      rows.push({ name: name.trim() || nm, kind: kind || (BUILDABLE.has(studioKind) ? studioKind : 'char'), desc: '', tags: [], colors: [], web: false, file: m });
    }
    return { rows, hadTable: !!table };
  }
  function bulkImport() {
    let rows = [];
    pesSheet('استيراد مجموعة', `<div style="display:flex;flex-direction:column;gap:10px;max-height:78vh;overflow:auto">
      <div class="mut">اختر الصور كلها مع ملف الإكسل (أو ملف zip فيه كل شي). الصور اللي ما لها سطر في الإكسل تاخذ اسمها من اسم الملف.</div>
      <button class="btn" id="bkT">📄 نزّل قالب الإكسل</button>
      <label class="btn pri" style="text-align:center">📦 اختر الملفات<input type="file" id="bkF" multiple accept=".zip,.xlsx,.xls,.csv,image/*,.glb,.gltf" hidden></label>
      <div id="bkS"></div><div class="stx-tbl" id="bkL"></div>
      <div class="tg" id="bkAutoW" style="display:none;justify-content:space-between;align-items:center"><span>🪄 ابنِ المجسمات تلقائيًا بعد الرفع</span><input type="checkbox" id="bkAuto" checked style="width:22px;height:22px"></div>
      <div class="tg" id="bkProW" style="display:none;justify-content:space-between;align-items:center"><span>💎 بناء احترافي للشخصيات والأغراض والحيوانات<br><small class="mut">تقريبًا ريال للعنصر بدل ١٠ هللات</small></span><input type="checkbox" id="bkPro" style="width:22px;height:22px"></div>
      <div class="btns"><button class="btn pri" id="bkGo" disabled>استورد</button><button class="btn ghost" data-close>إلغاء</button></div></div>`, (w, close) => {
      const q1 = (s) => w.querySelector(s);
      q1('#bkT').onclick = () => templateFile().catch(e => toast(e.message, 'err'));
      q1('#bkF').onchange = async (e) => {
        q1('#bkS').innerHTML = '<span class="spin"></span> أقرأ الملفات…';
        try {
          const r = await readBundle([...e.target.files]); rows = r.rows;
          const by = {}; rows.forEach(x => by[x.kind] = (by[x.kind] || 0) + 1);
          const build = rows.filter(x => BUILDABLE.has(x.kind) && !(x.file && isGLB(x.file.name)));
          q1('#bkS').innerHTML = rows.length ? `<div class="banner ok">${rows.length} عنصر: ${Object.entries(by).map(([k, n]) => `${KAR[k]} ${n}`).join('، ')}${r.hadTable ? '' : ' (بدون إكسل: الأسماء من أسماء الملفات)'}<br>البناء التلقائي تقريبًا ${Math.max(1, Math.round(build.length * 0.12 * 10) / 10)} ريال</div>${rows.some(x => x.missing) ? `<div class="banner bad">صور مذكورة في الإكسل وما لقيتها: ${esc(rows.filter(x => x.missing).map(x => x.missing).join('، '))}</div>` : ''}` : '<div class="banner bad">ما لقيت شي أقدر أستورده</div>';
          q1('#bkL').innerHTML = rows.slice(0, 80).map(x => `<div>${x.file && isImg(x.file.name) ? `<img src="${URL.createObjectURL(x.file.blob)}">` : `<div style="width:44px;height:44px;display:grid;place-items:center">${x.file ? '📦' : x.web ? '🌐' : '✍️'}</div>`}<div class="grow"><b style="font-size:14px">${esc(x.name)}</b><div class="mut small">${esc((x.desc || '').slice(0, 60))}</div></div><span class="stx-pill">${esc(KAR[x.kind])}</span></div>`).join('') + (rows.length > 80 ? `<div class="mut small">و${rows.length - 80} غيرها…</div>` : '');
          q1('#bkAutoW').style.display = rows.length ? 'flex' : 'none'; q1('#bkProW').style.display = rows.some(x => PRO_KINDS.has(x.kind)) ? 'flex' : 'none'; q1('#bkGo').disabled = !rows.length;
        } catch (err) { q1('#bkS').innerHTML = `<div class="banner bad">${esc(err.message)}</div>`; }
      };
      q1('#bkGo').onclick = async () => {
        const b = q1('#bkGo'), auto = q1('#bkAuto').checked, proAll = q1('#bkPro').checked; b.disabled = true; const out = [];
        try {
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i]; b.innerHTML = `<span class="spin"></span> ${i + 1}/${rows.length}`;
            const x = { id: newId(r.name), kind: r.kind, name: r.name, desc: r.desc, tags: r.tags, colors: r.colors, files: [], status: 'new' };
            if (r.file) {
              const glb = isGLB(r.file.name), blob = glb ? r.file.blob : await shrink(r.file.blob), name = glb ? r.file.name.replace(/[^\w.\-]+/g, '_') : 'in1.jpg', path = `studio/${x.kind}/${x.id}/${name}`;
              await putRaw(path, await blobB64(blob), 'studio import: ' + r.name); x.files.push({ name, path, size: blob.size }); if (glb) x.status = 'ready';
            }
            if (auto && x.status !== 'ready' && BUILDABLE.has(x.kind) && (r.file || r.web || x.kind === 'char' || x.kind === 'outfit' || r.desc)) { x.status = 'queued'; if (!r.file && (r.web || x.kind !== 'char')) x.source_wanted = 'web'; if (proAll && PRO_KINDS.has(x.kind)) x.pro = true; }
            x.created = x.updated = new Date().toISOString(); out.push(x);
            if (out.length % 10 === 0) await addItems(out.slice(-10));   // save as we go, so a dropped connection keeps what was uploaded
          }
          if (out.length % 10) await addItems(out.slice(-(out.length % 10)));
          const queued = out.filter(x => x.status === 'queued').length;
          if (queued) await dispatch('studio_build', '', 'queued', `بناء ${queued} عنصر في الاستوديو`);
          close(); toast(`انضاف ${out.length} عنصر${queued ? `، و${queued} بيتبنى الحين` : ''}`, 'ok'); vStudio();
        } catch (e) { toast(e.message + (out.length ? ` (انحفظ ${out.length})` : ''), 'err'); if (out.length) addItems(out).catch(() => { }); b.disabled = false; b.textContent = 'كمّل'; rows = rows.slice(out.length); }
      };
    });
  }

  // ---------------- the editor (PES style) ----------------
  const TABS_CHAR = [['body', 'الجسم', '💪'], ['face', 'الوجه', '🙂'], ['hair', 'الشعر', '💇'], ['top', 'فوق', '👕'], ['bottom', 'تحت', '👖'], ['shoes', 'الجزمة', '👟'], ['head', 'الراس', '🧢'], ['acc', 'إكسسوار', '⌚'], ['ward', 'الخزانة', '🗄️'], ['move', 'الحركة', '🎬']];
  const TABS_OUTFIT = [['top', 'فوق', '👕'], ['bottom', 'تحت', '👖'], ['shoes', 'الجزمة', '👟'], ['head', 'الراس', '🧢'], ['acc', 'إكسسوار', '⌚'], ['move', 'الحركة', '🎬']];
  const POSES = [['idle', 'واقف'], ['walk', 'يمشي'], ['run', 'يركض'], ['wave', 'يأشر'], ['talk', 'يتكلم'], ['think', 'يفكر'], ['laugh', 'يضحك'], ['cheer', 'يحتفل'], ['dance', 'يرقص'], ['sit', 'جالس']];
  const get = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
  const set = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { a[k] = a[k] && typeof a[k] === 'object' ? a[k] : {}; a = a[k]; }); a[ks[ks.length - 1]] = v; };

  async function openEditor(item, mode = 'char') {
    if (document.getElementById('ped')) return;
    const L = await lib3d().catch(() => null);
    if (!L) return toast('ما قدرت أحمّل المحرّر. تأكد من النت', 'err');
    let spec;
    if (item && item.spec_path) { const s = await getJSON(item.spec_path, null, true).catch(() => null); spec = s; }
    const outfit = mode === 'outfit';
    const MANNEQUIN = { body: { height: 1.6 }, skin: '#C9A27E', hair: { style: 'short', color: '#2A221C' }, face: { brows: 'thin' } };
    spec = L.withDefaults(outfit ? { ...(spec || {}), ...MANNEQUIN } : (spec || {}));
    if (spec.extras.glasses === true) spec.extras.glasses = 'round'; if (spec.extras.glasses === false) spec.extras.glasses = 'none';
    let name = item ? item.name : (outfit ? 'طقم جديد' : 'شخصية جديدة');
    const hist = [JSON.stringify(spec)]; let hpos = 0;
    const el = document.createElement('div'); el.id = 'ped';
    const TABS = outfit ? TABS_OUTFIT : TABS_CHAR; let tab = TABS[0][0];
    el.innerHTML = `<div class="pbar"><button class="pib" id="pX" title="رجوع">✕</button><div class="pt"><small>${outfit ? 'تصميم الملابس' : 'تعديل الشخصية'}</small><input id="pName" value="${esc(name)}" maxlength="40"></div>
      ${outfit ? '' : '<button class="pib" id="pRnd" title="عشوائي">🎲</button>'}<button class="pib" id="pUndo" title="تراجع" disabled>↶</button><button class="pib" id="pRedo" title="إعادة" disabled>↷</button><button class="psave" id="pSave">💾 احفظ</button></div>
      <div class="pbody"><div class="pstage"><canvas id="pC"></canvas>
        <div class="pside"><button class="pib on" id="pSpin" title="دوران">🔄</button><button class="pib" id="pCam" title="الكاميرا">🎥</button><button class="pib" id="pBg" title="الخلفية">🖼️</button><button class="pib" id="pShot" title="صورة">📸</button></div>
        <div class="pstat" id="pStat"></div><div class="pstrip" id="pEx"></div><div class="pbusy" id="pBusy"></div></div>
        <div class="prightc"><div class="ptabs2" id="pTabs">${TABS.map(([k, t, i]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><i>${i}</i>${t}</button>`).join('')}</div><div class="ppanel" id="pP"></div></div></div>`;
    document.body.appendChild(el); document.body.style.overflow = 'hidden'; document.body.classList.add('ped-open');
    history.pushState({ ped: 1 }, '', location.href);
    const q = (s) => el.querySelector(s);
    const cs = getComputedStyle(document.body), cvar = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    L.BACKDROPS.app = { name: 'ألوان التطبيق', top: cvar('--s1', '#f4efe8'), bottom: cvar('--bg', '#e6ddd1'), floor: cvar('--s2', '#e6ddd1'), ring: cvar('--acc', '#c0703a'), spot: false };
    const cv = q('#pC'), stg = L.makeStage(cv, { backdrop: 'app', keep: true, fitFull: 1.2 });
    let ch = null, pose = 'idle', expr = 'neutral', spin = true, camMode = 'full', bgs = ['app', ...Object.keys(L.BACKDROPS).filter(k => k !== 'app')], bgi = 0, t0 = performance.now(), alive = true, dirty = false;
    const resize = () => { const r = q('.pstage').getBoundingClientRect(); stg.size(Math.max(10, r.width), Math.max(10, r.height)); if (ch) stg.frameChar(ch, camMode); };
    const rebuild = () => { const old = ch; ch = L.buildCharacter(spec, { faceRes: 1024 }); L.addInk(ch.root, 0.0045); stg.setSubject(ch.root); if (old) old.dispose(); stg.frameChar(ch, camMode); stat(); };
    let rbT = 0, rbPending = false;
    const soon = () => { if (rbPending) return; rbPending = true; const wait = Math.max(0, 90 - (performance.now() - rbT)); setTimeout(() => { rbPending = false; rbT = performance.now(); rebuild(); }, wait); };
    const stat = () => { const sp = (L.OPTIONS.species || []).find(o => o[0] === spec.species); q('#pStat').innerHTML = outfit ? `<div>طقم</div><b>${esc(L.OPTIONS.top.find(o => o[0] === spec.top.type)?.[1] || '')}</b>` : `<div>الطول</div><b>${Math.round(spec.body.height * 100)} سم</b><div style="font-size:11px">${sp && spec.species !== 'human' ? esc(sp[1]) + ' · ' : ''}${spec.body.height < 1.4 ? 'صغير' : spec.body.height < 1.65 ? 'شاب' : 'كبير'}</div>`; };
    const push = () => { const s = JSON.stringify(spec); if (s === hist[hpos]) return; hist.splice(hpos + 1); hist.push(s); if (hist.length > 80) hist.shift(); hpos = hist.length - 1; dirty = true; undoState(); };
    const undoState = () => { q('#pUndo').disabled = hpos <= 0; q('#pRedo').disabled = hpos >= hist.length - 1; };
    const change = (path, v, live) => { set(spec, path, v); if (path === 'top.type' && ['thobe', 'abaya', 'dress'].includes(v)) spec.bottom.type = 'none'; if (path === 'top.type' && !['thobe', 'abaya', 'dress'].includes(v) && spec.bottom.type === 'none') spec.bottom.type = 'joggers'; soon(); if (!live) { push(); panel(); } };
    // ---- controls ----
    const pal = (k) => L.PALETTE[k] || L.PALETTE.cloth;
    const chips = (title, path, opts) => `<div class="pgrp"><div class="phd">${title}</div><div class="pchips">${opts.map(([v, t]) => `<button data-c="${path}" data-v="${esc(v)}" class="${get(spec, path) === v ? 'on' : ''}"><span>${esc(t)}</span></button>`).join('')}</div></div>`;
    const sw = (title, path, palette = 'cloth', allowNone = false) => { const cur = String(get(spec, path) || '').toLowerCase(); return `<div class="pgrp"><div class="phd">${title}<em style="width:18px;height:18px;border-radius:50%;background:${esc(cur || 'transparent')};display:inline-block;border:1px solid #fff4"></em></div><div class="psw">${allowNone ? `<button data-s="${path}" data-v="" class="${!cur ? 'on' : ''}" style="background:repeating-linear-gradient(45deg,#fff3 0 4px,transparent 4px 8px)"></button>` : ''}${pal(palette).map(c => `<button data-s="${path}" data-v="${c}" class="${cur === c.toLowerCase() ? 'on' : ''}" style="background:${c}"></button>`).join('')}<label title="لون من عندك">＋<input type="color" data-s2="${path}" value="${esc(/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#888888')}"></label></div></div>`; };
    const sl = (title, path, min, max, step, fmt = (v) => v.toFixed(2)) => { const v = +get(spec, path); return `<div class="pgrp"><div class="phd">${title}<em data-o="${path}">${fmt(v)}</em></div><input type="range" data-r="${path}" min="${min}" max="${max}" step="${step}" value="${v}" style="--v:${((v - min) / (max - min) * 100).toFixed(1)}%" data-fmt="${fmt === pct ? 'p' : fmt === cm ? 'cm' : fmt === deg ? 'deg' : ''}"></div>`; };
    const tg = (title, path) => `<div class="ptg"><span>${title}</span><button data-g="${path}" class="${get(spec, path) ? 'on' : ''}"></button></div>`;
    const pct = (v) => Math.round(v * 100) + '٪', cm = (v) => Math.round(v * 100) + ' سم', deg = (v) => Math.round(v) + '°';
    let wardrobe = null;
    const panel = async () => {
      const O = L.OPTIONS, P = q('#pP'); let h = '';
      if (tab === 'body') h = chips('الستايل', 'style', [['toon', 'كرتون بخطوط'], ['vinyl', 'لعبة فينيل ناعمة']]) + chips('النوع', 'species', O.species) + (spec.species && spec.species !== 'human' ? sw('لون الخطم (حول الفم)', 'animal.muzzle', 'cloth') + sw('لون الخشم والأذن من داخل', 'animal.nose', 'cloth') + `<div class="pgrp">${tg('شوارب', 'animal.whiskers')}${tg('خطوط على الراس', 'animal.stripes')}</div>` + (spec.animal && spec.animal.stripes ? sw('لون الخطوط', 'animal.stripe', 'hair') : '') : '') + sl('الطول', 'body.height', 0.9, 1.95, 0.01, cm) + sl('حجم الراس', 'body.head', 0.85, 1.7, 0.01, pct) + sl('عرض الجسم', 'body.build', 0.8, 1.4, 0.01, pct) + sl('طول الرجول', 'body.legs', 0.6, 1.2, 0.01, pct) + sl('سماكة اليدين والرجول', 'body.limbs', 0.8, 1.6, 0.01, pct) + sl('طول اليدين', 'body.arms', 0.9, 1.1, 0.01, pct) + sl('فتحة اليدين عن الجسم', 'body.armsOut', 0, 40, 1, deg) + sl('الكرش', 'body.belly', 0, 1, 0.01, pct) + sw(spec.species && spec.species !== 'human' ? 'لون الفرو' : 'لون البشرة', 'skin', spec.species && spec.species !== 'human' ? 'hair' : 'skin') + sl('حجم الأذن', 'ears', 0.9, 2.1, 0.01, pct);
      if (tab === 'face') h = chips('العيون', 'face.eyes', O.eyes) + sw('لون العين', 'face.eye', 'eye') + chips('الحواجب', 'face.brows', O.brows) + chips('الخشم', 'face.nose', O.nose) + `<div class="pgrp">${tg('رموش', 'face.lashes')}${tg('خدود وردية', 'face.blush')}${tg('نمش', 'face.freckles')}</div>`;
      if (tab === 'hair') h = chips('التسريحة', 'hair.style', O.hair) + sw('لون الشعر', 'hair.color', 'hair') + `<div class="pgrp">${tg('تدريج على الجوانب', 'hair.fade')}</div>` + chips('اللحية', 'extras.beard', O.beard) + `<div class="pgrp">${tg('شنب', 'extras.mustache')}</div>`;
      if (tab === 'top') h = chips('النوع', 'top.type', O.top) + sw('اللون', 'top.color') + chips('الرسمة', 'top.print', O.print) + sw('لون الرسمة / الخطوط', 'top.color2') + chips('الأكمام', 'top.sleeves', O.sleeves);
      if (tab === 'bottom') h = chips('النوع', 'bottom.type', O.bottom) + sw('اللون', 'bottom.color') + `<div class="pgrp">${tg('أساور تحت (كفة)', 'bottom.cuffs')}</div>` + sw('الشراب', 'socks.color') + sw('خط الشراب', 'socks.stripe', 'cloth', true);
      if (tab === 'shoes') h = chips('النوع', 'shoes.type', O.shoes) + sw('اللون', 'shoes.color') + sw('الأطراف', 'shoes.trim') + sw('النعل', 'shoes.sole');
      if (tab === 'head') h = chips('على الراس', 'headwear.type', O.headwear) + sw('اللون (أبيض = غترة، أحمر = شماغ)', 'headwear.color') + sw('اللون الثاني (العقال، الحافة)', 'headwear.color2');
      if (tab === 'acc') h = ((spec.addons || []).length || (spec.faceMarks || []).length ? `<div class="pgrp"><div class="phd">💎 قطع خاصة من البناء الاحترافي<em>${(spec.addons || []).length}</em></div><div class="pnote">أشكال صممها له Claude فوق القطع الجاهزة${(spec.hide || []).length ? '، وشال: ' + esc(spec.hide.map(h => HIDE_AR[h] || h).join('، ')) : ''}.</div><div class="pchips"><button data-strip="1"><span>شيلها وارجع للقطع الجاهزة</span></button></div></div>` : '') + chips('النظارة', 'extras.glasses', O.glasses) + (spec.extras.glasses === 'sun' ? sw('لون إطار النظارة', 'extras.glassesColor', 'cloth') : '') + `<div class="pgrp">${tg('سلسال', 'extras.chain')}${tg('ساعة', 'extras.watch')}${tg('شنطة ظهر', 'extras.backpack')}${tg('حلق', 'extras.earring')}</div>`;
      if (tab === 'move') h = `<div class="pgrp"><div class="phd">الحركة</div><div class="pchips">${(L.MOVES || POSES).map(([k, t]) => `<button data-pose="${k}" class="${pose === k ? 'on' : ''}"><span>${t}</span></button>`).join('')}</div></div><div class="pgrp"><div class="phd">التعبير</div><div class="pchips">${L.EXPRESSIONS.map(([k, t]) => `<button data-ex="${k}" class="${expr === k ? 'on' : ''}"><span>${t}</span></button>`).join('')}</div></div><div class="pnote">المجسم ينحفظ بمفاصل مسمّاة (الكتف، الكوع، الركبة…) عشان يتحرك في الحلقات.</div>`;
      if (tab === 'ward') {
        h = '<div class="pnote">الأطقم اللي صممتها أو رفعتها في «ملابس». اضغط على طقم يلبسه.</div><div class="pward" id="pWard"><span class="spin"></span></div>';
      }
      P.innerHTML = h;
      P.querySelectorAll('[data-c]').forEach(b => b.onclick = () => change(b.dataset.c, b.dataset.v));
      P.querySelectorAll('[data-s]').forEach(b => b.onclick = () => change(b.dataset.s, b.dataset.v));
      P.querySelectorAll('[data-s2]').forEach(b => { b.oninput = () => change(b.dataset.s2, b.value, true); b.onchange = () => change(b.dataset.s2, b.value); });
      P.querySelectorAll('[data-g]').forEach(b => b.onclick = () => change(b.dataset.g, !get(spec, b.dataset.g)));
      P.querySelectorAll('[data-r]').forEach(r => { const f = r.dataset.fmt === 'p' ? pct : r.dataset.fmt === 'cm' ? cm : r.dataset.fmt === 'deg' ? deg : (v) => v.toFixed(2);
        r.oninput = () => { const v = +r.value; r.style.setProperty('--v', ((v - r.min) / (r.max - r.min) * 100).toFixed(1) + '%'); P.querySelector(`[data-o="${r.dataset.r}"]`).textContent = f(v); change(r.dataset.r, v, true); };
        r.onchange = () => { push(); }; });
      P.querySelectorAll('[data-strip]').forEach(b => b.onclick = () => { delete spec.addons; delete spec.hide; delete spec.faceMarks; if (spec.top.print === 'custom') spec.top.print = 'none'; soon(); push(); panel(); });
      P.querySelectorAll('[data-pose]').forEach(b => b.onclick = () => { pose = b.dataset.pose; panel(); });
      P.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { expr = b.dataset.ex; strip(); panel(); });
      if (tab === 'ward') {
        if (!wardrobe) { const lb = await getJSON(STUDIO, { items: [] }).catch(() => ({ items: [] })); wardrobe = (lb.items || []).filter(x => x.kind === 'outfit' && x.status === 'ready' && x.spec_path); }
        const W = q('#pWard'); if (!W) return;
        W.innerHTML = wardrobe.length ? wardrobe.map(x => `<button data-w="${esc(x.id)}">${thumbOf(x) ? `<img src="${esc(thumbOf(x))}">` : '<div style="aspect-ratio:4/5;display:grid;place-items:center;font-size:30px">👕</div>'}<div style="padding:4px">${esc(x.name)}</div></button>`).join('') : '<div class="pnote" style="grid-column:1/-1">ما فيه أطقم للحين. صمّم طقم من «👕 صمّم ملابس» أو ارفع صور ملابس.</div>';
        W.querySelectorAll('[data-w]').forEach(b => b.onclick = async () => { const x = wardrobe.find(z => z.id === b.dataset.w); const s = await getJSON(x.spec_path, null, true).catch(() => null); if (!s) return toast('ما قدرت أفتح الطقم', 'err');
          for (const k of ['top', 'bottom', 'socks', 'shoes', 'headwear']) if (s[k]) spec[k] = { ...spec[k], ...s[k] };
          if (s.extras) for (const k of ['chain', 'glasses', 'watch', 'backpack', 'earring']) if (k in s.extras) spec.extras[k] = s.extras[k];
          soon(); push(); toast('لبس «' + x.name + '»', 'ok'); });
      }
    };
    const strip = () => { q('#pEx').innerHTML = L.EXPRESSIONS.map(([k, t]) => `<button data-x="${k}" class="${k === expr ? 'on' : ''}"><span>${t}</span></button>`).join(''); q('#pEx').querySelectorAll('[data-x]').forEach(b => b.onclick = () => { expr = b.dataset.x; strip(); }); };
    // ---- stage interaction: drag to turn, pinch / wheel to zoom ----
    const pts = new Map(); let lastD = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); spin = false; q('#pSpin').classList.remove('on'); });
    cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId); const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { stg.yaw -= dx * 0.012; stg.pitch = Math.max(-0.2, Math.min(0.9, stg.pitch + dy * 0.006)); }
      else { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (lastD) stg.dist = Math.max(0.6, Math.min(8, stg.dist * lastD / d)); lastD = d; } });
    const up = (e) => { pts.delete(e.pointerId); lastD = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); stg.dist = Math.max(0.6, Math.min(8, stg.dist * (1 + e.deltaY * 0.001))); }, { passive: false });
    // ---- loop ----
    let blinkAt = 2, last = performance.now();
    const loop = (now) => { if (!alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = (now - t0) / 1000;
      if (ch) { if (spin) stg.yaw += dt * 0.5; ch.pose(pose, t); const blink = t > blinkAt && t < blinkAt + 0.12 ? 1 : 0; if (t > blinkAt + 0.12) blinkAt = t + 2 + Math.random() * 3;
        const mouth = pose === 'talk' ? Math.abs(Math.sin(t * 11)) * (0.5 + 0.5 * Math.sin(t * 3.1)) : 0; ch.setFace(pose === 'laugh' ? 'happy' : expr, mouth, blink); }
      stg.render(); requestAnimationFrame(loop); };
    // ---- buttons ----
    const close = (fromBack) => { if (!alive) return; alive = false; window.removeEventListener('popstate', onPop); window.removeEventListener('resize', resize); stg.renderer.dispose(); el.remove(); document.body.style.overflow = ''; document.body.classList.remove('ped-open'); if (!fromBack) history.back(); };
    const onPop = () => { if (dirty) { history.pushState({ ped: 1 }, '', location.href); ask('تطلع بدون ما تحفظ؟', 'اطلع', true).then(ok => { if (ok) { dirty = false; close(false); } }); } else close(true); };
    window.addEventListener('popstate', onPop); window.addEventListener('resize', resize);
    q('#pX').onclick = () => { if (dirty) ask('تطلع بدون ما تحفظ؟', 'اطلع', true).then(ok => ok && close(false)); else close(false); };
    q('#pName').oninput = (e) => { name = e.target.value; dirty = true; };
    if (q('#pRnd')) q('#pRnd').onclick = () => { const r = L.randomSpec(Date.now()); r.name = spec.name; spec = r; rebuild(); push(); panel(); };
    q('#pUndo').onclick = () => { if (hpos > 0) { spec = JSON.parse(hist[--hpos]); rebuild(); panel(); undoState(); } };
    q('#pRedo').onclick = () => { if (hpos < hist.length - 1) { spec = JSON.parse(hist[++hpos]); rebuild(); panel(); undoState(); } };
    q('#pSpin').onclick = () => { spin = !spin; q('#pSpin').classList.toggle('on', spin); };
    q('#pCam').onclick = () => { camMode = camMode === 'full' ? 'bust' : camMode === 'bust' ? 'face' : 'full'; if (ch) stg.frameChar(ch, camMode); toast(camMode === 'full' ? 'كامل' : camMode === 'bust' ? 'نص' : 'الوجه', 'ok', 900); };
    q('#pBg').onclick = () => { bgi = (bgi + 1) % bgs.length; stg.setBackdrop(bgs[bgi]); toast(L.BACKDROPS[bgs[bgi]].name, 'ok', 900); };
    q('#pShot').onclick = () => { stg.render(); const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = (name || 'character') + '.png'; a.click(); };
    q('#pTabs').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; q('#pTabs').querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); panel(); });
    q('#pSave').onclick = async () => {
      if (!can()) return toast('حسابك للمشاهدة بس', 'err');
      name = q('#pName').value.trim() || name; if (!name) return toast('اكتب اسم', 'err');
      if (/(?:^|\s)(?:ال)?(?:نبي|رسول|ملاك|ملك من الملائكة|جبريل|ميكائيل|صحابي|الصحابي)|عليه السلام|رضي الله/.test(name)) return toast('ما نرسم الأنبياء والرسل والصحابة والملائكة كأشخاص. في الحلقات يظهرون نور فقط', 'err');
      const busy = q('#pBusy'), msg = (t) => { busy.innerHTML = `<div><span class="spin"></span><br>${t}</div>`; }; busy.classList.add('on'); msg('أجهّز المجسم والشيت…');
      try {
        const kind = outfit ? 'outfit' : 'char', x = item ? JSON.parse(JSON.stringify(item)) : { id: newId(name), kind, tags: [], colors: [], files: [] };
        x.name = name; x.kind = kind;
        const saveSpec = outfit ? Object.fromEntries(['top', 'bottom', 'socks', 'shoes', 'headwear', 'extras'].map(k => [k, spec[k]])) : { ...spec, name };
        const pics = await L.characterPictures(spec, { thumbBackdrop: 'app' }), glb = await L.toGLB(pics.model.root);
        const folder = `studio/${kind}/${x.id}`, files = [['model.glb', await blobB64(new Blob([glb]))], ['sheet.jpg', dataB64(pics.sheet)], ['thumb.jpg', dataB64(pics.thumb)], ['spec.json', b64enc(JSON.stringify(saveSpec, null, 1))]];
        for (let i = 0; i < files.length; i++) { msg(`أرفع ${i + 1}/${files.length}`); await putRaw(`${folder}/${files[i][0]}`, files[i][1], 'studio editor: ' + name); }
        x.files = (x.files || []).filter(f => !files.some(([n]) => n === f.name)).concat(files.map(([n, b]) => ({ name: n, path: `${folder}/${n}`, size: Math.round(b.length * 0.75), auto: true })));
        x.status = 'ready'; x.error = ''; x.spec_path = `${folder}/spec.json`; x.thumb = `${folder}/thumb.jpg`; x.engine = 'editor';
        if (!x.colors || !x.colors.length) x.colors = (outfit ? [[spec.top.color, 'فوق'], [spec.bottom.color, 'تحت'], [spec.shoes.color, 'الجزمة']] : [[spec.skin, 'البشرة'], [spec.hair.color, 'الشعر'], [spec.top.color, 'فوق'], [spec.bottom.color, 'تحت'], [spec.shoes.color, 'الجزمة']]).map(([c, n]) => ({ c, n }));
        await saveItem(x); item = x; dirty = false;
        busy.classList.remove('on'); toast('انحفظ في الاستوديو ✨', 'ok'); studioKind = kind; close(false); setTimeout(() => vStudio(), 300);
      } catch (e) { busy.classList.remove('on'); toast(e.message || String(e), 'err'); }
    };
    resize(); rebuild(); strip(); panel(); requestAnimationFrame(loop);
    setTimeout(resize, 60);
  }
  window.openStudioEditor = openEditor;
})();
