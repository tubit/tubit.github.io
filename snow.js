(() => {
  const image = document.querySelector('.schall');
  const footer = document.querySelector('.bottom');
  if (!image) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const BIN = 6;
  const MAX_PILE = 22;
  const MAX_FLAKES = 1400;
  const flakes = [];
  let roof = [], ground = [], roofWidth = 0;
  let width = 0, height = 0, scale = 0;
  let frame = null, last = null, clock = 0, spawn = 0;

  function density(w, h) {
    return clamp(Math.round(w * h / 1800), 180, 680);
  }

  function flake(x, y, released = false) {
    const radius = random(1.2, 3.4);
    return {
      x, y, radius, alpha: random(0.65, 1),
      vx: random(-12, 12), vy: random(32, 80),
      phase: random(0, Math.PI * 2), released, delay: 0
    };
  }

  function bounds() {
    const rect = image.getBoundingClientRect();
    // Account for object-fit: contain if the displayed box is constrained.
    const ratio = image.naturalWidth / image.naturalHeight;
    if (!Number.isFinite(ratio) || ratio <= 0 || !rect.width || !rect.height) return null;
    const w = Math.min(rect.width, rect.height * ratio);
    const h = Math.min(rect.height, rect.width / ratio);
    return { left: rect.left + (rect.width - w) / 2,
      top: rect.top + (rect.height - h) / 2, width: w };
  }

  function bins(w) {
    return Array.from({ length: Math.max(1, Math.ceil(w / BIN)) }, () => []);
  }

  function syncRoof(rect) {
    // Drop stale geometry on orientation/size changes rather than emitting
    // extra particles. Small Safari viewport adjustments preserve the pile.
    if (!rect || Math.abs(rect.width - roofWidth) > BIN) {
      roofWidth = rect?.width || 0;
      roof = rect ? bins(roofWidth) : [];
    }
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h || (w === width && h === height && dpr === scale)) return;
    if (w !== width) ground = bins(w);
    width = w;
    height = h;
    scale = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!flakes.length) {
      const count = density(w, h);
      for (let i = 0; i < count; i++) {
        flakes.push(flake(random(0, w), random(-h * 0.1, h)));
      }
    }
  }

  function pileHeight(bin) {
    return bin.length ? bin[bin.length - 1].depth : 0;
  }

  function deposit(pile, left, surface, p, oldY) {
    if (!pile.length || p.x < left || p.x >= left + pile.length * BIN) return false;
    const index = clamp(Math.floor((p.x - left) / BIN), 0, pile.length - 1);
    const bin = pile[index];
    const depth = pileHeight(bin);
    const top = surface - depth;
    if (oldY + p.radius > top || p.y + p.radius < top) return false;
    if (depth < MAX_PILE) {
      bin.push({ x: p.x - left, depth: depth + p.radius * 1.15,
        radius: p.radius, alpha: p.alpha });
    }
    return true;
  }

  function releaseRoof() {
    const rect = bounds();
    if (rect && !reduced.matches && !document.hidden) {
      for (const bin of roof) {
        for (const snow of bin) {
          if (flakes.length >= MAX_FLAKES) break;
          const p = flake(rect.left + snow.x, rect.top - snow.depth, true);
          p.radius = snow.radius;
          p.alpha = snow.alpha;
          p.vx = random(-30, 30);
          p.vy = random(5, 24);
          p.delay = random(0, 0.32);
          flakes.push(p);
        }
      }
    }
    roof = [];
    roofWidth = 0;
  }

  image.addEventListener('gallery:beforechange', releaseRoof);

  function circle(x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawPile(pile, left, surface) {
    for (const bin of pile) {
      for (const snow of bin) {
        circle(left + snow.x, surface - snow.depth, snow.radius, 0.96);
      }
    }
  }

  function tick(now) {
    frame = null;
    if (document.hidden || reduced.matches) return;
    resize();
    const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    if (!width || !height) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const rect = bounds();
    syncRoof(rect);
    const floor = clamp(footer?.getBoundingClientRect().top ?? height, 0, height);
    const target = density(width, height);
    // Keep density bounded even when the viewport changes or a pile is released.
    spawn = Math.min(24, spawn + target * 0.24 * dt);
    while (spawn >= 1 && flakes.length < target) {
      flakes.push(flake(random(0, width), random(-18, -3)));
      spawn--;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(116, 145, 169, 0.48)';
    ctx.lineWidth = 0.65;

    for (let i = flakes.length - 1; i >= 0; i--) {
      const p = flakes[i];
      if (p.delay > 0) {
        p.delay -= dt;
      } else {
        const oldY = p.y;
        if (p.released) p.vy = Math.min(165, p.vy + 125 * dt);
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(clock * 1.4 + p.phase) * 13 + 5) * dt;
        if (p.x < -5) p.x = width + 5;
        if (p.x > width + 5) p.x = -5;

        const onRoof = !p.released && rect && p.x >= rect.left &&
          p.x <= rect.left + rect.width && deposit(roof, rect.left, rect.top, p, oldY);
        if (onRoof || deposit(ground, 0, floor, p, oldY) || p.y > floor + 8) {
          flakes.splice(i, 1);
          continue;
        }
      }
      circle(p.x, p.y, p.radius, p.alpha);
    }
    if (rect) drawPile(roof, rect.left, rect.top);
    drawPile(ground, 0, floor);
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    if (document.hidden || reduced.matches) {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      last = null;
      if (reduced.matches) {
        flakes.length = 0;
        roof = [];
        roofWidth = 0;
        ground = bins(width);
        ctx.clearRect(0, 0, width, height);
        // Force resize/initial seeding when motion is enabled again.
        scale = 0;
      }
    } else if (frame === null) {
      last = null;
      frame = requestAnimationFrame(tick);
    }
  }

  document.addEventListener('visibilitychange', syncMotion);
  reduced.addEventListener('change', syncMotion);
  syncMotion();
})();
