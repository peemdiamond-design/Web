// scrollfx.js — เลื่อนหน้าแบบนุ่ม + ไม้บรรทัดด้านขวา + หัวข้อที่ตัวอักษรบินเข้าที่ (เฉพาะจอใหญ่ที่ใช้เมาส์/ทัชแพด)
(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const fine = matchMedia('(pointer: fine)');
    const wide = matchMedia('(min-width: 1100px)');
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const navH = () => document.getElementById('topbar')?.offsetHeight || 64;
    const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const activeMain = () => document.querySelector('main.section.active');

    // ---------- 1. เลื่อนแบบนุ่ม (ล้อเมาส์/ทัชแพด) ----------
    const S = { y: scrollY, target: scrollY, running: false, last: 0 };
    const smoothOn = () => fine.matches && !reduce.matches;
    function inScrollableOrFixed(node, dy) {
        for (let el = node; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
            const cs = getComputedStyle(el);
            if (cs.position === 'fixed') return true;
            if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
                if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
            }
        }
        return false;
    }
    function step(now) {
        const dt = Math.min(64, now - (S.last || now)); S.last = now;
        const k = 1 - Math.pow(1 - 0.13, dt / 16.67);
        S.y += (S.target - S.y) * k;
        if (Math.abs(S.target - S.y) < 0.4) S.y = S.target;
        window.scrollTo({ top: S.y, behavior: 'instant' });
        if (S.y !== S.target) requestAnimationFrame(step); else { S.running = false; S.last = 0; }
    }
    function scrollToY(y) {
        S.target = clamp(y, 0, maxScroll());
        if (!smoothOn()) { window.scrollTo({ top: S.target, behavior: reduce.matches ? 'instant' : 'smooth' }); return; }
        if (!S.running) { S.y = scrollY; S.running = true; requestAnimationFrame(step); }
    }
    addEventListener('wheel', e => {
        if (!smoothOn() || e.ctrlKey || e.metaKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        if (document.body.style.overflow === 'hidden' || inScrollableOrFixed(e.target, e.deltaY)) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
        if (!S.running) S.target = scrollY;
        scrollToY(S.target + e.deltaY * unit);
    }, { passive: false });
    addEventListener('scroll', () => {
        // มีอย่างอื่นสั่งเลื่อน (เปลี่ยนแท็บ, กดลิงก์, คีย์บอร์ด) → หยุดของเราแล้วตามตำแหน่งจริง
        if (S.running && Math.abs(scrollY - S.y) > 2) { S.running = false; S.last = 0; }
        if (!S.running) S.y = S.target = scrollY;
        schedule();
    }, { passive: true });

    // ---------- 2. ไม้บรรทัดด้านขวา ----------
    const ruler = document.createElement('div');
    ruler.id = 'sfx-ruler'; ruler.setAttribute('aria-hidden', 'true');
    // ตัวเลข % แบบล้อหมุน (odometer) 3 หลัก
    const reel = '<span class="sfx-reel"><span>' + [...'0123456789'].map(d => `<i>${d}</i>`).join('') + '</span></span>';
    ruler.innerHTML = `<div class="sfx-tape"></div><div class="sfx-pointer"><span class="sfx-pct">${reel}${reel}${reel}<b>%</b></span></div>`;
    const tape = ruler.querySelector('.sfx-tape'), pointer = ruler.querySelector('.sfx-pointer');
    const reels = [...ruler.querySelectorAll('.sfx-reel > span')];
    const TICK = 80, PAD = 14;  // ระยะเว้นบน/ล่างของตัวชี้ในแถบ
    let lastPct = -1;
    let tapeKey = '';
    function buildTape(marks) {
        const h = document.documentElement.scrollHeight;
        const key = h + '|' + marks.map(m => Math.round(m.y)).join(',');
        if (key === tapeKey) return; tapeKey = key;
        const frag = document.createDocumentFragment();
        for (let i = 0, y = 0; y <= h; i++, y += TICK) {
            const t = document.createElement('span'); t.className = 'sfx-tick' + (i % 5 ? '' : ' major'); t.style.top = y + 'px';
            if (!(i % 5)) t.dataset.n = i;
            frag.appendChild(t);
        }
        marks.forEach(m => { const t = document.createElement('span'); t.className = 'sfx-mark'; t.style.top = m.y + 'px'; frag.appendChild(t); });
        tape.replaceChildren(frag); tape.style.height = h + 'px';
    }
    // แถบนี้ทำหน้าที่แทนแถบเลื่อน: กด = กระโดดไปตำแหน่งนั้น (นุ่ม), ลาก = เลื่อนตามนิ้วทันที
    let drag = null;
    const yToScroll = y => { const r = ruler.getBoundingClientRect(); return clamp((y - r.top - PAD) / (r.height - PAD * 2)) * maxScroll(); };
    ruler.addEventListener('pointerdown', e => { drag = { y: e.clientY, moved: false }; ruler.setPointerCapture(e.pointerId); ruler.classList.add('drag'); });
    ruler.addEventListener('pointermove', e => {
        if (!drag) return;
        if (Math.abs(e.clientY - drag.y) > 3) drag.moved = true;
        if (drag.moved) { S.running = false; window.scrollTo({ top: yToScroll(e.clientY), behavior: 'instant' }); }
    });
    const endDrag = e => {
        if (!drag) return;
        if (!drag.moved) scrollToY(yToScroll(e.clientY));
        drag = null; ruler.classList.remove('drag');
    };
    ruler.addEventListener('pointerup', endDrag); ruler.addEventListener('pointercancel', () => { drag = null; ruler.classList.remove('drag'); });

    // ---------- 3. หัวข้อที่ตัวอักษรบินจากรายการขวาล่าง → หัวข้อใหญ่ขวาบน ----------
    const layer = document.createElement('div');
    layer.id = 'sfx-titles'; layer.setAttribute('aria-hidden', 'true');
    const B = 26, LIST = 0.54, PREV = 0.5;  // ขนาดตัวอักษร (px) และสเกลของแต่ละตำแหน่ง
    const ctx = document.createElement('canvas').getContext('2d');
    const seg = 'Segmenter' in Intl ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
    const graphemes = s => seg ? [...seg.segment(s)].map(x => x.segment) : [...s];
    let groups = [], groupKey = '';
    function markers() {
        const main = activeMain(); if (!main) return [];
        const out = [];
        const head = main.querySelector('.page-title');
        out.push({ el: main, src: main.id === 'home' ? null : head, label: main.id === 'home' ? 'HOME' : (head ? titleText(head) : main.id) });
        main.querySelectorAll('section .block-title').forEach(t => {
            const sec = t.closest('section');
            if (sec && sec.offsetParent !== null) out.push({ el: sec, src: t, label: titleText(t) });
        });
        return out.map(m => ({ ...m, label: m.label.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 22) })).filter(m => m.label);
    }
    function buildGroups(ms) {
        const font = getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace';
        ctx.font = `700 ${B}px ${font}`;
        layer.replaceChildren();
        groups = ms.map((m, i) => {
            const chars = graphemes(m.label);
            const ws = chars.map(c => ctx.measureText(c).width);
            const total = ws.reduce((a, b) => a + b, 0);
            let cum = 0;
            const letters = chars.map((c, k) => {
                const s = document.createElement('span'); s.className = 'sfx-ch'; s.textContent = c; s.style.fontSize = B + 'px';
                layer.appendChild(s);
                const off = cum + ws[k] / 2; cum += ws[k];
                return { s, off };
            });
            const hit = document.createElement('button');
            hit.type = 'button'; hit.className = 'sfx-hit'; hit.tabIndex = -1;
            hit.addEventListener('click', () => scrollToY(i === 0 ? 0 : m.el.getBoundingClientRect().top + scrollY - navH() - 12));
            layer.appendChild(hit);
            return { m, letters, total, hit };
        });
    }
    function slotPos(g, k, slot, W, H, i, n) {
        const right = W - 54;
        const sc = slot === 'list' ? LIST : slot === 'prev' ? PREV : 1;
        const y = slot === 'list' ? H - 92 - (n - 1 - i) * 18 : slot === 'prev' ? navH() + 34 + 18 : navH() + 34 + 44;
        return { x: right - g.total * sc + g.letters[k].off * sc, y, sc };
    }
    // ตำแหน่งกลางของตัวอักษรแต่ละตัวในหัวข้อจริงบนหน้า (วัดทีละตัวด้วย Range)
    // อ่านชื่อจากหัวข้อ: <br> นับเป็นเว้นวรรค (เช่น LET'S WORK<br>TOGETHER)
    function titleText(el) {
        let t = '';
        el.childNodes.forEach(n => { t += n.nodeType === 3 ? n.textContent : n.nodeName === 'BR' ? ' ' : n.textContent; });
        return t;
    }
    // ตำแหน่งกลางของตัวอักษรแต่ละตัวในหัวข้อจริงบนหน้า (วัดทีละตัวด้วย Range ข้ามทุก text node/บรรทัด)
    function glyphRects(el, L) {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), chars = [];
        for (let n = w.nextNode(); n; n = w.nextNode()) {
            if (n.nodeName === 'BR') { chars.push({ g: ' ' }); continue; }
            if (n.nodeType !== 3) continue;
            const txt = n.textContent; let i = 0;
            for (const g of graphemes(txt)) { chars.push({ n, i, j: i + g.length, g }); i += g.length; }
        }
        const r = document.createRange(), out = [];
        let prevSpace = true;
        for (const c of chars) {
            const sp = /^\s+$/.test(c.g);
            if (sp) { if (!prevSpace && out.length) out.push(null); prevSpace = true; continue; }   // เว้นวรรค/ขึ้นบรรทัด = 1 ช่อง
            prevSpace = false;
            r.setStart(c.n, c.i); r.setEnd(c.n, c.j);
            const b = r.getBoundingClientRect();
            out.push({ x: b.left + b.width / 2, y: b.top + b.height / 2 });
            if (out.length >= L) break;
        }
        // ช่องว่างใช้ตำแหน่งกึ่งกลางระหว่างตัวหน้า-ตัวหลัง
        out.forEach((p, k) => { if (!p) { const a = out[k - 1], b = out[k + 1] || a; out[k] = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; } });
        return out.length === L ? out : null;
    }
    function setSrcHidden(el, hide) {
        if (!el) return;
        const v = hide ? '0' : '';
        if (el.style.opacity !== v) el.style.opacity = v;
    }
    function restoreSources() { groups.forEach(g => setSrcHidden(g.m.src, false)); }
    const bez = (a, c, b, p) => { const u = 1 - p; return u * u * a + 2 * u * p * c + p * p * b; };
    // เส้นทางของชื่อหัวข้อ: สารบัญขวาล่าง → บินไปแทรกเป็นหัวข้อใหญ่ในหน้า → พอเลื่อนผ่านก็หลุดไปเกาะมุมขวาบน → ถอยเป็นหัวข้อก่อนหน้า
    // เลื่อนกลับขึ้นก็ย้อนเส้นทางเดิมทุกขั้น
    function renderTitles(W, H) {
        const n = groups.length, editing = document.body.classList.contains('edit-mode');
        if (editing) restoreSources();
        const line = (document.getElementById('topbar')?.getBoundingClientRect().bottom || navH()) + 34;
        const info = groups.map((g, i) => {
            const src = !editing && g.m.src && g.m.src.offsetParent !== null ? g.m.src : null;
            if (!src) return { land: 1, out: i === 0 ? 1 : clamp((H * 0.82 - g.m.el.getBoundingClientRect().top) / (H * 0.5)), src: null };
            const top = src.getBoundingClientRect().top;
            return {
                src,
                land: i === 0 ? 1 : clamp((H - 40 - top) / (H * 0.38)),                         // บินเข้ามาแทรกตอนหัวข้อโผล่จากขอบล่าง
                out: clamp(((i === 0 ? line + 20 : line + 140) - top) / (i === 0 ? 160 : 200)), // หลุดออกตอนหัวข้อเลื่อนขึ้นไปใกล้เมนู
            };
        });
        const edge = W - 34;
        groups.forEach((g, i) => {
            const { src, land, out } = info[i];
            const tNext = info[i + 1]?.out || 0, tGone = info[i + 2]?.out || 0;
            const L = g.letters.length, spread = Math.min(0.2, 0.016 * L);
            const moving = src && (land < 1 || out > 0) && out < 1;
            const glyphs = moving ? glyphRects(src, L) : null;
            const srcSc = src ? parseFloat(getComputedStyle(src).fontSize) / B : 1;
            const resting = src && land >= 1 && out <= 0;   // อยู่นิ่งเป็นหัวข้อในหน้า → โชว์หัวข้อจริง ซ่อนตัวบิน
            setSrcHidden(src, !resting && (!!glyphs || out >= 1));
            g.letters.forEach((l, k) => {
                let x, y, sc, rot = 0, op, on = false;
                const b = slotPos(g, k, 'active', W, H, i, n);
                if (src && glyphs && land < 1) {          // สารบัญ → หัวข้อในหน้า (ตัวแรกนำขบวนไปทางซ้าย)
                    const d = spread * (L > 1 ? k / (L - 1) : 0);
                    const p = ease(clamp((land - d) / (1 - spread)));
                    const a = slotPos(g, k, 'list', W, H, i, n), c = glyphs[k];
                    x = bez(a.x, lerp(a.x, c.x, 0.35), c.x, p);
                    y = bez(a.y, Math.min(a.y, c.y) - 60, c.y, p);
                    sc = lerp(a.sc, srcSc, p); rot = 14 * Math.sin(Math.PI * p);
                    op = lerp(0.55, 1, p); on = p > 0.5;
                } else if (resting) {
                    x = b.x; y = b.y; sc = 1; op = 0;
                } else if (src && glyphs && out < 1) {    // หัวข้อในหน้า → มุมขวาบน (ตัวท้ายนำขบวนไปทางขวา)
                    const d = spread * (L > 1 ? 1 - k / (L - 1) : 0);
                    const p = ease(clamp((out - d) / (1 - spread)));
                    const a = glyphs[k];
                    x = bez(a.x, lerp(a.x, b.x, 0.6), b.x, p);
                    y = bez(a.y, Math.min(a.y, b.y) - 40, b.y, p);
                    sc = lerp(srcSc, 1, p); rot = -18 * Math.sin(Math.PI * p);
                    op = 1; on = true;
                } else if (out < 1) {                     // ไม่มีหัวข้อในหน้า: บินจากสารบัญเลียบขอบขวาแบบเดิม
                    const delay = spread * (1 - (L > 1 ? k / (L - 1) : 1));
                    const p = ease(clamp((out - delay) / (1 - spread)));
                    const a = slotPos(g, k, 'list', W, H, i, n), u = 1 - p;
                    x = u * u * u * a.x + 3 * u * u * p * edge + 3 * u * p * p * edge + p * p * p * b.x;
                    y = u * u * u * a.y + 3 * u * u * p * a.y + 3 * u * p * p * b.y + p * p * p * b.y;
                    sc = lerp(a.sc, b.sc, p); rot = -90 * clamp(Math.sin(Math.PI * p) * 1.7);
                    op = lerp(0.55, 1, p);
                } else {                                  // มุมขวาบน → ตำแหน่งหัวข้อก่อนหน้า
                    const p = ease(tNext);
                    const pv = slotPos(g, k, 'prev', W, H, i, n);
                    x = lerp(b.x, pv.x, p); y = lerp(b.y, pv.y, p) - 14 * tGone; sc = lerp(b.sc, pv.sc, p);
                    op = lerp(1, 0.5, p) * (1 - tGone); on = tNext < 0.5;
                }
                l.s.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
                l.s.style.opacity = op.toFixed(3);
                l.s.classList.toggle('on', on || (out >= 1 && tNext < 0.5));
            });
            const settled = (src ? land <= 0 : out <= 0) ? 'list' : (out >= 1 && tNext >= 1 && tGone < 0.5) ? 'prev' : null;
            if (settled) {
                const sc = settled === 'list' ? LIST : PREV, p0 = slotPos(g, 0, settled, W, H, i, n);
                const w = g.total * sc, h = B * sc + 6;
                Object.assign(g.hit.style, { display: 'block', left: (W - 54 - w - 4) + 'px', top: (p0.y - h / 2) + 'px', width: (w + 8) + 'px', height: h + 'px' });
            } else g.hit.style.display = 'none';
        });
    }

    // ---------- 4. แถบหัวข้อติดใต้เมนู (ทุกขนาดจอ) ----------
    const bar = document.createElement('div');
    bar.id = 'sec-bar';
    bar.innerHTML = '<span class="sb-idx"></span><span class="sb-title"></span><span class="sb-sub"></span><button type="button" class="sb-top" aria-label="กลับขึ้นบนสุด">TOP ↑</button>';
    const sbIdx = bar.querySelector('.sb-idx'), sbTitle = bar.querySelector('.sb-title'), sbSub = bar.querySelector('.sb-sub');
    bar.querySelector('.sb-top').addEventListener('click', () => scrollToY(0));
    let barKey = '', lastTop = '';
    function renderBar() {
        const top = document.getElementById('topbar')?.getBoundingClientRect().bottom || navH();
        const tv = Math.max(0, Math.round(top)) + 'px';
        if (tv !== lastTop) { lastTop = tv; document.documentElement.style.setProperty('--sec-top', tv); }
        const line = top + 34 + 8;
        let cur = null;
        activeMain()?.querySelectorAll('section').forEach(sec => {
            const head = sec.querySelector(':scope > .block-head'); if (!head || sec.offsetParent === null) return;
            const r = sec.getBoundingClientRect();
            if (r.top <= line && r.bottom > line + 40) cur = { head, sec };
        });
        bar.classList.toggle('show', !!cur);
        if (!cur) return;
        const t = s => (cur.head.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim();
        const idx = t('.block-idx'), title = t('.block-title'), sub = t('.block-sub');
        const key = idx + '|' + title + '|' + sub;
        if (key === barKey) return; barKey = key;
        sbIdx.textContent = idx ? `${idx} /` : ''; sbTitle.textContent = title; sbSub.textContent = sub;
    }

    // ---------- วาดทุกเฟรมที่มีการเลื่อน ----------
    let queued = false;
    function schedule() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
    function frame() {
        queued = false;
        renderBar();
        const on = fine.matches && wide.matches;
        document.documentElement.classList.toggle('sfx-on', on);
        if (!on) { restoreSources(); return; }
        const W = document.documentElement.clientWidth, H = innerHeight;
        const ms = markers();
        const key = ms.map(m => m.label).join('|') + '|' + (activeMain()?.id || '');
        const titlesOn = !reduce.matches && ms.length >= 2;
        layer.hidden = !titlesOn;
        if (titlesOn) { if (key !== groupKey) { restoreSources(); groupKey = key; buildGroups(ms); } renderTitles(W, H); } else restoreSources();
        buildTape(ms.slice(1).map(m => m.el.getBoundingClientRect().top + scrollY - navH() - 12));
        // ตัวชี้เลื่อนลงตามความคืบหน้า (เหมือน thumb ของแถบเลื่อน) ส่วนไม้บรรทัดเลื่อนผ่านตัวชี้ 1:1
        const mx = maxScroll(), f = mx ? clamp(scrollY / mx) : 0;
        const py = PAD + f * (ruler.clientHeight - PAD * 2);
        pointer.style.transform = `translate3d(0, ${py.toFixed(1)}px, 0)`;
        tape.style.transform = `translate3d(0, ${(py - scrollY).toFixed(1)}px, 0)`;
        const n = Math.round(f * 100);
        if (n !== lastPct) {
            lastPct = n;
            String(n).padStart(3, '0').split('').forEach((d, i) => { reels[i].style.transform = `translateY(${-d}em)`; });
        }
    }

    function init() {
        document.body.append(ruler, layer, bar);
        addEventListener('resize', () => { groupKey = ''; tapeKey = ''; schedule(); });
        new ResizeObserver(schedule).observe(document.body);
        // หัวข้อแก้ได้จาก Firestore/แอดมิน → ตรวจซ้ำเมื่อข้อความเปลี่ยน
        new MutationObserver(recs => { if (recs.some(r => !layer.contains(r.target) && !ruler.contains(r.target) && !bar.contains(r.target))) schedule(); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ['class', 'style'] });
        [reduce, fine, wide].forEach(q => q.addEventListener?.('change', () => { groupKey = ''; schedule(); }));
        if (document.fonts) document.fonts.ready.then(() => { groupKey = ''; schedule(); });
        schedule();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
