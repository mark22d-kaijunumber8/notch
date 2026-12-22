/* Notch — v2.js
 *
 * Five jobs, and nothing else:
 *   1. mark things as they arrive, so CSS can transition them in;
 *   2. report how far down the page you are, for the hairline under the bar;
 *   3. step the sticky sequence in section 02;
 *   4. count the one big number up;
 *   5. run the watch's rest screen in section 05.
 *
 * Everything it does is additive. The stylesheet already draws the finished page — every
 * registered custom property starts at its completed value — so no JS, reduced motion, a
 * short window and print all show the same thing, fully formed.
 */
(() => {
  'use strict';

  const still = matchMedia('(prefers-reduced-motion: reduce), (max-height: 520px)');
  const $ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------------------------------------------------------------- arrivals */

  const arriving = $('[data-rise], [data-stagger], [data-annot], [data-flow], .fan, .curve-fig, .card--duo');

  if ('IntersectionObserver' in window && arriving.length) {
    // Fires a little before the element reaches the fold, so the transition is already
    // under way by the time it is properly in view.
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
        const n = e.target.querySelector('[data-count]');
        if (n) countUp(n);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    arriving.forEach((el) => io.observe(el));
  } else {
    arriving.forEach((el) => el.classList.add('is-in'));
    $('[data-count]').forEach((n) => { n.textContent = n.dataset.count; });
  }

  /* ---------------------------------------------------------------- the one number */

  function countUp(el) {
    const to = Number(el.dataset.count);
    if (!Number.isFinite(to) || still.matches) { el.textContent = fmt(to); return; }
    const ms = 1100, t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      // Ease out hard: the number should land rather than drift.
      el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 4))));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const fmt = (n) => n.toLocaleString('en-AU');

  /* ---------------------------------------------------------------- the curve */

  // The dash length has to be the path's own length or the draw is the wrong speed.
  $('.curve-line').forEach((p) => {
    p.style.setProperty('--len', Math.ceil(p.getTotalLength()));
  });

  /* ---------------------------------------------------------------- the rest bar

     The hero's capsule, drawn over the capture it sits on, because it drains as a tide
     and a still cannot say so. A port of `Tide` in Overload/Features/Workout/
     FitnessPills.swift — the same swell table the watch uses, since both came off the
     same reference video, but with the phone's own two differences: its surface is the
     pill's 72pt HEIGHT with the liquid to its left, and the wave behind runs the other
     way (backDrift -0.78, not +0.78) so the two cross rather than beat. That is a
     legibility decision on a 72pt surface, written down as one where it lives.

     `surfaceGain` is the phone's, not the watch's: amplitudes here are points against
     that 72pt surface, so they are divided by 72 to become the share of the drawn bar's
     height that they are.

     One 2:00 rest on a loop, ticked at 15 Hz — the rate RestPillBar redraws at, and for
     its reason: the edge covers 310pt over a whole rest, so it moves well under a tenth
     of a point a frame and a per-frame loop would be indistinguishable.
  */
  const BAR_SWELL = [{ a: 3.20 * 1.8 / 72, k: Math.PI, d: -4.69, p: 0 },
                     { a: 0.51 * 1.8 / 72, k: 2 * Math.PI, d: -3.10, p: 1.1 }];
  const BAR_CLING = 0.80 / 72, BAR_ROWS = 25, BAR_BAND = 26 / 72, BAR_LAG = 0.8;

  $('[data-restbar]').forEach(restBar);

  function restBar(el, nth) {
    const TOTAL = 120;                                   // the Seated Cable Row rest
    // Where the loop opens, as the share of the rest already spent. Not zero: a capsule
    // that starts full has its surface against the right cap, where there is no room to
    // read it as a level, and the first seconds of a two-minute drain move it too little
    // to say the thing is draining at all. A quarter in, the surface is clear of the cap
    // and the tide is visibly travelling on the first frame anyone sees.
    const FROM = Math.min(0.95, Math.max(0, parseFloat(el.dataset.from) || 0));
    const START = TOTAL * (1 - FROM);
    const tag = (s) => (nth ? s + '-' + nth : s), u = (s) => 'url(#' + tag(s) + ')';
    const q = (s) => el.querySelector(s);
    q('.c-liquid').id = tag('rbLiquid'); q('.g-haze').id = tag('rbHaze');
    q('.rb-haze').style.fill = u('rbHaze');
    q('.rb-ink').style.clipPath = u('rbLiquid');
    const svg = { clip: q('.c-liquid path'), haze: q('.rb-haze'), back: q('.rb-back'),
                  body: q('.rb-body'), halo: q('.rb-halo'), grad: q('.g-haze') };
    const times = $('.rb-time', el);
    let t0 = 0, timer = 0, W = 0, H = 0, shown = '', shownLeft = START;

    // How far the surface sits from the flat edge at row `i`, as a share of the bar's
    // height — the phone's `Tide.offset`, whose points are over a 72pt surface.
    function off(i, secs, remaining, lagged, gain, lead, drift) {
      const uu = 2 * i / (BAR_ROWS - 1) - 1;
      const agitation = 1 + (1 - remaining) * 0.15;
      const amplitude = 1 - 0.25 * (1 - remaining);
      const tt = ((lagged ? secs - BAR_LAG : secs)) * agitation;
      let sum = 0, mean = 0;
      for (const w of BAR_SWELL) {
        const ph = w.d * 0.40 * drift * tt + w.p + lead;
        sum += w.a * Math.sin(w.k * uu + ph);
        // Subtracted exactly, not approximated: these frequencies are multiples of pi
        // where the term is zero, but the moment anyone moves them it starts doing real
        // work, and an uncorrected mean lets the whole surface sway against the clock.
        mean += w.a * Math.sin(w.k) * Math.sin(ph) / w.k;
      }
      return H * amplitude * (gain || 1) * (BAR_CLING * uu * uu - BAR_CLING / 3 + sum - mean);
    }

    // The liquid and its surface, cut from one curve. `wet` is the band on the DRY side:
    // the phone's water recedes, so this really is where the water has just been.
    function wave(kind, secs, remaining, lead, drift) {
      const last = BAR_ROWS - 1, fx = W * remaining;
      const sx = (i) => fx + off(i, secs, remaining, false, 1, lead, drift);
      const y = (i) => H * i / last;
      let d;
      if (kind === 'liquid') {
        d = 'M0,0';
        for (let i = 0; i <= last; i++) d += 'L' + sx(i).toFixed(2) + ',' + y(i).toFixed(2);
        d += 'L0,' + H.toFixed(2) + 'Z';
      } else if (kind === 'wet') {
        d = 'M' + sx(0).toFixed(2) + ',0';
        for (let i = 1; i <= last; i++) d += 'L' + sx(i).toFixed(2) + ',' + y(i).toFixed(2);
        for (let i = last; i >= 0; i--) {
          const hw = fx + off(i, secs, remaining, true, 1.5, lead, drift) + BAR_BAND * H;
          d += 'L' + hw.toFixed(2) + ',' + y(i).toFixed(2);
        }
        d += 'Z';
      } else {
        d = 'M' + sx(0).toFixed(2) + ',0';
        for (let i = 1; i <= last; i++) d += 'L' + sx(i).toFixed(2) + ',' + y(i).toFixed(2);
      }
      return d;
    }

    function measure() {
      W = el.clientWidth; H = el.clientHeight;
      if (!W || !H) return false;
      svg.halo.setAttribute('stroke-width', Math.max(0.6, H * 0.05).toFixed(2));
      return true;
    }

    function paint(left) {
      if (!W && !measure()) return;
      shownLeft = left;
      const remaining = Math.min(1, Math.max(0, left / TOTAL));
      const secs = Math.max(0, TOTAL - left);
      const liquid = wave('liquid', secs, remaining, 0, 1);
      svg.body.setAttribute('d', liquid);
      svg.clip.setAttribute('d', liquid);
      svg.back.setAttribute('d', wave('liquid', secs, remaining, 2.1, -0.78));
      svg.haze.setAttribute('d', wave('wet', secs, remaining, 0, 1));
      svg.halo.setAttribute('d', wave('surface', secs, remaining, 0, 1));
      const fx = W * remaining;
      svg.grad.setAttribute('x1', fx.toFixed(1));
      svg.grad.setAttribute('x2', (fx + BAR_BAND * H + 3).toFixed(1));
      const whole = Math.max(0, Math.ceil(left));
      const txt = Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
      if (txt !== shown) { shown = txt; times.forEach((n) => { n.textContent = txt; }); }
    }

    // The loop wraps back to START, not to a full capsule: a cycle that reset to full
    // would show the one frame the opening was chosen to avoid, once a minute, forever.
    const tick = () => {
      const left = START - (performance.now() - t0) / 1000;
      if (left <= -1.1) { t0 = performance.now(); paint(START); } else paint(left);
    };
    const run = () => { if (!timer) { t0 = performance.now(); paint(START); timer = setInterval(tick, 1000 / 15); } };
    const stop = () => { clearInterval(timer); timer = 0; };

    addEventListener('resize', () => { W = 0; paint(shownLeft); }, { passive: true });
    // Asked for no motion, or too old for an observer: the opening frame, which is
    // part-spent for the reason above and so says what the capsule is on its own.
    if (still.matches || !('IntersectionObserver' in window)) { paint(START); return; }
    paint(START);
    new IntersectionObserver((entries) => {
      for (const e of entries) e.isIntersecting ? run() : stop();
    }, { threshold: 0 }).observe(el);
  }

  /* ---------------------------------------------------------------- the rest screen

     The watch's rest screen, run on the page the way the watch runs it on the wrist.

     One 45-second rest on a loop. A lime tide rises from nothing to the full height of
     the screen as the clock is spent — it never drains; the screen is meant to be at its
     loudest in the seconds that mean go — and the content below its surface is drawn a
     second time in black. Over the last ten seconds the digits kick and settle on each
     one, exactly as the phone's bar does at the same point. At 0:00 the face hands over,
     which here means a dip and a fresh rest.

     `tide` below is a port of WatchTide in OverloadWatch/RestScreen.swift, figure for
     figure. Every amplitude there is a proportion of the surface's own length, so they
     carry straight over to a screen drawn at any size; the handful of values kept in
     POINTS on purpose — the haze's band, the glow's reach, the stroke widths — are
     scaled by `pt`, the drawn screen against a 40mm watch's 162pt of width.

     Ticked at 12 Hz, the rate the watch redraws a moving surface at. 4 Hz was right for
     the line this replaced, which travelled a fraction of a pixel a frame; for water one
     traverse of the wave takes 3.1 s, so at 4 Hz the surface jumps and the eye reads
     stepping rather than flowing. It runs only while it is on screen, and not at all
     under reduced motion — there the stylesheet's own still frame stands, straight-edged.
  */

  // Tide.swell over the 72pt surface it was measured against, and the four dials at the
  // values they settled on. 61% of the reference's energy is in a single cycle across the
  // whole surface, peak-to-peak is 8.9% of its length, and the pattern traverses once
  // every 1.34 s, taken here at 0.40x as on the phone and on the watch.
  const SWELL = [{ a: 3.20 / 72, k: Math.PI, d: -4.69, p: 0 },
                 { a: 0.51 / 72, k: 2 * Math.PI, d: -3.10, p: 1.1 }];
  const CLING = 0.80 / 72, TEMPO = 0.40, NS = 25;   // meniscus, tempo, samples
  const BAND = 26, LAG = 0.8, REACH = 9;            // points: haze width, haze memory, glow depth

  /* One tide. `lead` and `drift` are 0 and 1 for the front wave; the wave behind runs at
     2.1 out of step and 0.78 of the speed, so the two beat in and out of alignment rather
     than reading as one thick line. */
  function tide(secs, done, span, lead, drift) {
    const agitation = 1 + done * 0.15, amplitude = 1 - 0.25 * done;
    const crest = SWELL.reduce((s, w) => s + w.a, 0);
    // How far the surface can sit below its own level line: the swell at full stretch
    // plus the meniscus climbing the walls. sin(k) is 0 at both frequencies, so the mean
    // correction is identically zero and this is the whole of it.
    const reach = span * amplitude * (crest + 2 * CLING / 3);
    return { reach, agitation, amplitude,
      // NOT height * (1 - done). A screen is full when the WHOLE surface has cleared the
      // top edge, not when its average has — level alone leaves a trough short of it,
      // which is the dark wedge every rest used to end on. So the level is biased up by
      // the surface's own reach in proportion to how far through the rest it is.
      level: (h, pt) => h * (1 - done) - (reach + 1.5 * pt) * done,
      off(i, lagged, gain) {
        const u = 2 * i / (NS - 1) - 1;
        const t = ((lagged ? secs - LAG : secs)) * agitation;
        let sum = 0, mean = 0;
        for (const w of SWELL) {
          const ph = w.d * TEMPO * drift * t + w.p + lead;
          sum += w.a * Math.sin(w.k * u + ph);
          mean += w.a * Math.sin(w.k) * Math.sin(ph) / w.k;
        }
        return span * amplitude * (gain || 1) * (CLING * u * u - CLING / 3 + sum - mean);
      } };
  }

  // Two of them now: the hero's, which starts at half a rest, and section 05's, which
  // starts at a full one. `data-from` is the fraction already spent when a cycle begins.
  if (!still.matches && 'IntersectionObserver' in window) $('[data-rest]').forEach(restFace);

  function restFace(el, nth) {
    // Both faces carry the same ids, so the second one's gradients, mask and clip would
    // silently resolve to the first one's — one watch driving the other's water. Suffix
    // every id inside this face, then wire the references inline, where a per-instance
    // value can live and a stylesheet rule cannot.
    const tag = (s) => (nth ? s + '-' + nth : s), u = (s) => 'url(#' + tag(s) + ')';
    if (nth) $('[id]', el).forEach((node) => { node.id = tag(node.id); });
    el.querySelector('.t-haze').style.fill = u('wfHaze');
    el.querySelector('.t-body').style.fill = u('wfAccent');
    el.querySelector('.t-glow').style.fill = u('wfGlow');
    el.querySelector('.t-glow').setAttribute('clip-path', u('wfLiquid2'));
    el.querySelector('.t-lit').style.mask = u('wfClock');
    el.querySelector('.r-clock').setAttribute('fill', u('wfClockG'));
    el.querySelector('.wf-ink').style.clipPath = u('wfLiquid');

    const TOTAL = 45, HOT = 10, HOLD = 1.3, DIP = 0.34;   // seconds
    // How much of the rest a cycle actually plays. The hero's picks up a fifth of the
    // way in: a watch standing in a fan of still phones has one job, which is to be the
    // thing that moves, so it wants lime on the screen from the first frame and most of
    // the climb still ahead of it. `done` is still measured against the whole 45, so the
    // tide is at exactly the height the clock says — the start moves, the mapping never
    // does.
    const SPAN = TOTAL * (1 - (parseFloat(el.dataset.from) || 0));
    // An optional far end, as a share of the rest. Without it a face runs the clock out
    // and the tide floods it; the hero's watch plays an early slice instead and loops
    // there, so it stays a black screen with the water at the foot of it. The mapping is
    // untouched either way — the tide is still at exactly the height the clock says.
    const STOP = el.dataset.to ? TOTAL * (1 - parseFloat(el.dataset.to)) : null;
    // Both copies of the screen: the white-on-black one and the black-on-lime one under
    // the water. Three digit cells each, so the cell at i shows digit i % 3.
    const counts = $('.wf-count', el);
    const cells = $('.wf-d', el);
    const shown = cells.map(() => '');
    const svg = {
      liquid: $('.c-liquid path, .c-liquid2 path', el),
      haze: el.querySelector('.t-haze'), back: el.querySelector('.t-back'),
      body: el.querySelector('.t-body'), glow: el.querySelector('.t-glow'),
      halo: el.querySelector('.t-halo'), spec: el.querySelector('.t-spec'),
      rect: el.querySelector('.r-clock'),
      gAccent: el.querySelector('.g-accent'), gHaze: el.querySelector('.g-haze'),
      gGlow: el.querySelector('.g-glow'), gClock: el.querySelector('.g-clock'),
    };
    let t0 = 0, timer = 0, phase = 'run', second = -1, W = 0, H = 0, pt = 1;

    // The screen's own pixel size. Everything the watch keeps in points is scaled against
    // a 40mm's 162pt of width, so the edge treatment looks the same here as on a wrist.
    function measure() {
      W = el.clientWidth; H = el.clientHeight; pt = W / 162;
      if (!W || !H) return false;
      const fade = Math.min(0.9, 46 * pt / H);
      for (const g of [svg.gAccent, svg.gClock]) {
        g.setAttribute('y1', 0); g.setAttribute('y2', H);
        g.querySelector('.s-fade').setAttribute('offset', fade.toFixed(4));
      }
      svg.rect.setAttribute('width', W); svg.rect.setAttribute('height', H);
      svg.halo.setAttribute('stroke-width', (7 * pt).toFixed(2));
      svg.spec.setAttribute('stroke-width', (1.8 * pt).toFixed(2));
      svg.glow.setAttribute('width', W); svg.glow.setAttribute('height', H);
      return true;
    }

    // The liquid and its surface, cut from one curve so the fill and the light riding it
    // cannot disagree by a pixel.
    function wave(T, kind) {
      const last = NS - 1, lvl = T.level(H, pt);
      let d = 'M0,' + (lvl + T.off(0)).toFixed(2);
      for (let i = 1; i <= last; i++)
        d += 'L' + (W * i / last).toFixed(2) + ',' + (lvl + T.off(i)).toFixed(2);
      if (kind === 'liquid') d += 'L' + W + ',' + H + 'L0,' + H + 'Z';
      else if (kind === 'wet') {
        // The haze's outer boundary: a laggier, livelier version of the same curve a
        // band clear of it. Gain 1.5, as on the phone — this one is decoration rather
        // than a readout, so it can be ragged, and raggedness is most of what makes a
        // tide line read as one.
        for (let i = last; i >= 0; i--)
          d += 'L' + (W * i / last).toFixed(2) + ',' +
               (lvl + T.off(i, true, 1.5) - BAND * pt).toFixed(2);
        d += 'Z';
      }
      return d;
    }

    function paintTide(left) {
      if (!W && !measure()) return;
      const done = Math.min(1, Math.max(0, 1 - left / TOTAL));
      // This rest's own elapsed time, never a wall clock: agitation multiplies it, so
      // seconds since 2001 would turn a 15% speed-up into a phase jump of ~1e5 radians
      // a frame and the surface would be a fresh random shape every tick. Deliberately
      // not clamped at TOTAL either — the frames drawn around the hand-over should not
      // be of a surface that has stopped dead, at the one moment a screen means go.
      const secs = Math.max(0, TOTAL - left);
      const front = tide(secs, done, W, 0, 1);
      const liquid = wave(front, 'liquid'), lvl = front.level(H, pt);
      for (const c of svg.liquid) c.setAttribute('d', liquid);
      svg.body.setAttribute('d', liquid);
      svg.haze.setAttribute('d', wave(front, 'wet'));
      svg.back.setAttribute('d', wave(tide(secs, done, W, 2.1, 0.78), 'liquid'));
      svg.halo.setAttribute('d', wave(front, 'surface'));
      svg.spec.setAttribute('d', wave(front, 'surface'));
      svg.gHaze.setAttribute('y1', (lvl + 4 * pt).toFixed(2));
      svg.gHaze.setAttribute('y2', (lvl - (BAND + 3) * pt).toFixed(2));
      // Light gathered in the last `reach` points of liquid, the way a wave thickens
      // before it turns.
      const edge = Math.min(1, Math.max(0, (lvl - pt) / H));
      svg.gGlow.setAttribute('y1', 0); svg.gGlow.setAttribute('y2', H);
      svg.gGlow.querySelector('.s-edge').setAttribute('offset', edge.toFixed(4));
      svg.gGlow.querySelector('.s-deep')
        .setAttribute('offset', Math.max(edge, Math.min(1, (lvl + REACH * pt) / H)).toFixed(4));
    }

    // Restarting an animation means taking it off the element and putting it back; the
    // reflow in between is what makes the browser notice.
    const again = (node, cls) => {
      node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
    };

    function paint(left) {
      const whole = Math.max(0, Math.ceil(left));
      el.style.setProperty('--rest', (1 - Math.min(1, Math.max(0, left) / TOTAL)).toFixed(4));
      el.classList.toggle('closing', left > 0 && left <= HOT);

      paintTide(left);

      const digits = String(Math.floor(whole / 60)) + String(whole % 60).padStart(2, '0');
      cells.forEach((cell, i) => {
        const want = digits[i % 3];
        if (shown[i] === want) return;
        cell.querySelector('.was').textContent = shown[i];
        cell.querySelector('.now').textContent = want;
        shown[i] = want;
        again(cell, 'roll');
      });

      if (whole !== second) {
        second = whole;
        if (left > 0 && left <= HOT) counts.forEach((c) => again(c, 'kick'));
      }
    }

    function start() {
      phase = 'run'; t0 = performance.now(); second = -1;
      el.classList.remove('over');
      paint(SPAN);
    }

    function tick() {
      const left = SPAN - (performance.now() - t0) / 1000;
      if (phase === 'run') {
        paint(left);
        if (STOP !== null) { if (left <= STOP) start(); }
        else if (left <= -HOLD) { phase = 'dip'; el.classList.add('over'); }
      } else if (left <= -HOLD - DIP) {
        start();
      }
    }

    const run = () => { if (!timer) { start(); timer = setInterval(tick, 1000 / 12); } };
    const stop = () => { clearInterval(timer); timer = 0; };

    let seen = false;
    el.classList.add('live');   // the still frame steps aside; the tide takes over
    addEventListener('resize', () => { W = 0; paintTide(SPAN); }, { passive: true });
    paint(SPAN);   // the face a visitor arrives on, before the clock is running
    new IntersectionObserver((entries) => {
      for (const e of entries) seen = e.isIntersecting;
      seen && !document.hidden ? run() : stop();
    }, { threshold: 0.3 }).observe(el);
    addEventListener('visibilitychange', () => {
      document.hidden ? stop() : (seen && run());
    });
  }

  /* ---------------------------------------------------------------- scroll */

  const bar = document.querySelector('.bar');
  const steps = $('.step');
  const shots = $('[data-seq] .screen img');
  let queued = false;

  /* The theme only reaches the hero. Section 02 carried a second switch for a day;
     it is gone, and the sequence is Teal like everything else below the fold, so
     which screen is up is the scroll's answer alone. */
  let theme = 'teal';

  function paintShots(i) {
    let live = null;
    shots.forEach((s) => {
      const on = Number(s.dataset.i) === i;
      s.classList.toggle('is-on', on);
      if (on) live = s;
    });
    // One capture has the Dynamic Island live in it, so the frame's own drawn island
    // has to step aside while that one is up.
    const frame = (live || shots[0]).closest('.phone');
    if (frame) frame.classList.toggle('phone--own-island', !!live && live.hasAttribute('data-own-island'));
  }

  /* The hero's devices are <picture>, not a stack: one shot each, so the theme swaps
     the file rather than cross-fading between two that are both in the DOM. Every
     srcset on the page follows one pattern, so a stem is all that needs storing. */
  const heroShots = $('picture[data-shot]');
  function paintHero() {
    heroShots.forEach((pic) => {
      const stem = theme === 'volt' ? pic.dataset.volt : pic.dataset.teal;
      if (!stem) return;
      const avif = pic.querySelector('source[type="image/avif"]');
      const img  = pic.querySelector('img');
      if (avif) avif.srcset = `assets/img/${stem}-480.avif 480w, assets/img/${stem}-960.avif 960w`;
      if (img) {
        img.srcset = `assets/img/${stem}-480.webp 480w, assets/img/${stem}-960.webp 960w`;
        img.src    = `assets/img/${stem}-960.webp`;
      }
    });
  }

  /* One switch, in the hero. It swaps the four hero captures and repaints the rest
     bar and the watch face, which are drawn rather than captured and so follow this
     one class in CSS. Written as a list because there was briefly a second switch. */
  const themers = $('.themer');
  function setTheme(next) {
    if (next === theme) return;
    theme = next;
    document.documentElement.classList.toggle('is-volt', theme === 'volt');
    themers.forEach((g) => g.querySelectorAll('.themer-b').forEach((x) => {
      const on = x.dataset.pick === theme;
      x.classList.toggle('is-on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    }));
    paintHero();
  }
  themers.forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('.themer-b');
    if (b) setTheme(b.dataset.pick);
  }));

  /* The evidence card's two findings. A tab list: click, or arrow keys between the tabs. */
  $('.curve-switch').forEach((list) => {
    const tabs = $('[role="tab"]', list);
    const pick = (tab) => tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('is-on', on);
    });
    list.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) pick(t); });
    list.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      pick(next); next.focus(); e.preventDefault();
    });
  });

  function onScroll() {
    queued = false;
    const y = window.scrollY;

    if (bar) {
      bar.classList.toggle('is-stuck', y > 8);
      const span = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.setProperty('--read', span > 0 ? (y / span).toFixed(4) : 0);
    }

    // Whichever step sits nearest the reading line owns the screen. Cheaper and far more
    // robust than mapping the section's scroll range onto an index: the steps can be any
    // height and the answer is still the one you are looking at.
    if (steps.length && shots.length) {
      const line = window.innerHeight * 0.42;
      let best = 0, bestD = Infinity;
      steps.forEach((s, i) => {
        const r = s.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - line);
        if (d < bestD) { bestD = d; best = i; }
      });
      steps.forEach((s, i) => s.classList.toggle('is-on', i === best));
      paintShots(best);
    }
  }

  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  onScroll();
})();
