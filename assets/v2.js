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

  /* ---------------------------------------------------------------- the rest screen

     The watch's rest screen, run on the page the way the watch runs it on the wrist.

     One 45-second rest on a loop. The lime field rises from nothing to the full height of
     the screen as the clock is spent — it never drains; the screen is meant to be at its
     loudest in the seconds that mean go — and a full-strength line rides its top edge.
     Over the last ten seconds the digits turn lime and take a kick and a settle on each
     one, exactly as the phone's bar does at the same point. At 0:00 the face hands over,
     which here means a dip and a fresh rest.

     Ticked at 4 Hz, the rate the watch itself redraws at: the line travels a fraction of
     a pixel per frame, so a per-frame loop would look identical and cost more. It runs
     only while it is on screen, and not at all under reduced motion — there the
     stylesheet's own frame stands, which is the capture this screen replaced.
  */

  const face = document.querySelector('[data-rest]');
  if (face && !still.matches && 'IntersectionObserver' in window) restFace(face);

  function restFace(el) {
    const TOTAL = 45, HOT = 10, HOLD = 1.3, DIP = 0.34;   // seconds
    const count = el.querySelector('.wf-count');
    const cells = $('.wf-d', el);
    const shown = cells.map(() => '');
    let t0 = 0, timer = 0, phase = 'run', second = -1;

    // Restarting an animation means taking it off the element and putting it back; the
    // reflow in between is what makes the browser notice.
    const again = (node, cls) => {
      node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
    };

    function paint(left) {
      const whole = Math.max(0, Math.ceil(left));
      el.style.setProperty('--rest', (1 - Math.min(1, Math.max(0, left) / TOTAL)).toFixed(4));
      el.classList.toggle('closing', left > 0 && left <= HOT);

      const digits = String(Math.floor(whole / 60)) + String(whole % 60).padStart(2, '0');
      cells.forEach((cell, i) => {
        if (shown[i] === digits[i]) return;
        cell.querySelector('.was').textContent = shown[i];
        cell.querySelector('.now').textContent = digits[i];
        shown[i] = digits[i];
        again(cell, 'roll');
      });

      if (whole !== second) {
        second = whole;
        if (left > 0 && left <= HOT) again(count, 'kick');
      }
    }

    function start() {
      phase = 'run'; t0 = performance.now(); second = -1;
      el.classList.remove('over');
      paint(TOTAL);
    }

    function tick() {
      const left = TOTAL - (performance.now() - t0) / 1000;
      if (phase === 'run') {
        paint(left);
        if (left <= -HOLD) { phase = 'dip'; el.classList.add('over'); }
      } else if (left <= -HOLD - DIP) {
        start();
      }
    }

    const run = () => { if (!timer) { start(); timer = setInterval(tick, 250); } };
    const stop = () => { clearInterval(timer); timer = 0; };

    let seen = false;
    paint(TOTAL);   // the face a visitor scrolls into: a rest that has just begun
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
      shots.forEach((s, i) => s.classList.toggle('is-on', i === best));
      // One screenshot was captured with the Dynamic Island live, so the frame's own
      // island has to step aside while that one is up.
      const frame = shots[best].closest('.phone');
      if (frame) frame.classList.toggle('phone--own-island', shots[best].hasAttribute('data-own-island'));
    }
  }

  addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  onScroll();
})();
