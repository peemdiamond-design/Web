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
    ruler.innerHTML = '<div class="sfx-tape"></div><div class="sfx-pointer"><span class="sfx-pct">000%</span></div>';
    const tape = ruler.querySelector('.sfx-tape'), pct = ruler.querySelector('.sfx-pct');
    const TICK = 80, POINTER = 28;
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
    let drag = null;
    ruler.addEventListener('pointerdown', e => { drag = { y: e.clientY, s: scrollY, moved: false }; ruler.setPointerCapture(e.pointerId); ruler.classList.add('drag'); });
    ruler.addEventListener('pointermove', e => {
        if (!drag) return;
        const dy = e.clientY - drag.y; if (Math.abs(dy) > 3) drag.moved = true;
        if (drag.moved) { S.running = false; window.scrollTo({ top: clamp(drag.s - dy * 3, 0, maxScroll()), behavior: 'instant' }); }
    });
    const endDrag = e => {
        if (!drag) return;
        if (!drag.moved) scrollToY(scrollY + (e.clientY - ruler.getBoundingClientRect().top - POINTER));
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
        out.push({ el: main, label: main.id === 'home' ? 'HOME' : (head ? head.textContent : main.id) });
        main.querySelectorAll('section .block-title').forEach(t => {
            const sec = t.closest('section');
            if (sec && sec.offsetParent !== null) out.push({ el: sec, label: t.textContent });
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
        const y = slot === 'list' ? H - 92 - (n - 1 - i) * 18 : slot === 'prev' ? navH() + 18 : navH() + 44;
        return { x: right - g.total * sc + g.letters[k].off * sc, y, sc };
    }
    function renderTitles(W, H) {
        const n = groups.length;
        const tops = groups.map(g => g.m.el.getBoundingClientRect().top);
        const t = tops.map((top, i) => i === 0 ? 1 : clamp((H * 0.82 - top) / (H * 0.5)));
        const edge = W - 34;
        groups.forEach((g, i) => {
            const tIn = t[i], tNext = t[i + 1] || 0, tGone = t[i + 2] || 0;
            const L = g.letters.length, spread = Math.min(0.22, 0.018 * L);
            g.letters.forEach((l, k) => {
                let x, y, sc, rot = 0, op;
                if (tIn < 1) {
                    const delay = spread * (1 - (L > 1 ? k / (L - 1) : 1));
                    const p = ease(clamp((tIn - delay) / (1 - spread)));
                    const a = slotPos(g, k, 'list', W, H, i, n), b = slotPos(g, k, 'active', W, H, i, n);
                    const u = 1 - p;  // cubic bezier ผ่านขอบขวา → ตัวอักษรเรียงตั้งตามขอบจอระหว่างทาง
                    x = u * u * u * a.x + 3 * u * u * p * edge + 3 * u * p * p * edge + p * p * p * b.x;
                    y = u * u * u * a.y + 3 * u * u * p * a.y + 3 * u * p * p * b.y + p * p * p * b.y;
                    sc = lerp(a.sc, b.sc, p); rot = -90 * clamp(Math.sin(Math.PI * p) * 1.7);
                    op = lerp(0.55, 1, p);
                } else {
                    const p = ease(tNext);
                    const a = slotPos(g, k, 'active', W, H, i, n), b = slotPos(g, k, 'prev', W, H, i, n);
                    x = lerp(a.x, b.x, p); y = lerp(a.y, b.y, p) - 14 * tGone; sc = lerp(a.sc, b.sc, p);
                    op = lerp(1, 0.5, p) * (1 - tGone);
                }
                l.s.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
                l.s.style.opacity = op.toFixed(3);
                l.s.classList.toggle('on', tIn >= 1 && tNext < 0.5);
            });
            // พื้นที่กด: ใช้ได้เมื่อหัวข้ออยู่นิ่งในรายการหรือตำแหน่งก่อนหน้า
            const settled = tIn <= 0 ? 'list' : (tIn >= 1 && tNext >= 1 && tGone < 0.5) ? 'prev' : null;
            if (settled) {
                const sc = settled === 'list' ? LIST : PREV, p0 = slotPos(g, 0, settled, W, H, i, n);
                const w = g.total * sc, h = B * sc + 6;
                Object.assign(g.hit.style, { display: 'block', left: (W - 54 - w - 4) + 'px', top: (p0.y - h / 2) + 'px', width: (w + 8) + 'px', height: h + 'px' });
            } else g.hit.style.display = 'none';
        });
    }

    // ---------- วาดทุกเฟรมที่มีการเลื่อน ----------
    let queued = false;
    function schedule() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
    function frame() {
        queued = false;
        const on = fine.matches && wide.matches;
        document.documentElement.classList.toggle('sfx-on', on);
        if (!on) return;
        const W = document.documentElement.clientWidth, H = innerHeight;
        const ms = markers();
        const key = ms.map(m => m.label).join('|') + '|' + (activeMain()?.id || '');
        const titlesOn = !reduce.matches && ms.length >= 2;
        layer.hidden = !titlesOn;
        if (titlesOn) { if (key !== groupKey) { groupKey = key; buildGroups(ms); } renderTitles(W, H); }
        buildTape(ms.slice(1).map(m => m.el.getBoundingClientRect().top + scrollY - navH() - 12));
        tape.style.transform = `translate3d(0, ${(POINTER - scrollY).toFixed(1)}px, 0)`;
        const mx = maxScroll();
        pct.textContent = String(Math.round(mx ? scrollY / mx * 100 : 0)).padStart(3, '0') + '%';
    }

    function init() {
        document.body.append(ruler, layer);
        addEventListener('resize', () => { groupKey = ''; tapeKey = ''; schedule(); });
        new ResizeObserver(schedule).observe(document.body);
        // หัวข้อแก้ได้จาก Firestore/แอดมิน → ตรวจซ้ำเมื่อข้อความเปลี่ยน
        new MutationObserver(recs => { if (recs.some(r => !layer.contains(r.target) && !ruler.contains(r.target))) schedule(); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ['class', 'style'] });
        [reduce, fine, wide].forEach(q => q.addEventListener?.('change', () => { groupKey = ''; schedule(); }));
        if (document.fonts) document.fonts.ready.then(() => { groupKey = ''; schedule(); });
        schedule();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
