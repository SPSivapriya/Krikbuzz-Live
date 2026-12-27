// Opening sequence. No dependency on the score API or match simulator.
(() => {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "kb:intro-seen";
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    if (
      motion.matches ||
      localStorage.getItem("kb-pitch-motion") === "off" ||
      document.hidden
    )
      return;
  } catch {
    return;
  } // Keep the app usable when storage is restricted.
  const stage = document.createElement("dialog");
  if (!stage.showModal) return;
  stage.id = "kb-intro";
  stage.setAttribute("aria-label", "Krikbuzz Live opening animation");
  stage.innerHTML = `
    <canvas class="arena" aria-hidden="true"></canvas>
    <canvas class="play" aria-hidden="true"></canvas>
    <div class="identity">
      <div class="wordmark"><img src="/ball.svg" alt="">krikbuzz<span class="tag">LIVE</span></div>
      <p>Every Ball. Every Moment.</p>
      <div class="line" aria-hidden="true"></div>
    </div>
    <button type="button">Skip intro &nbsp; ›</button>`;
  const [arena, play] = stage.querySelectorAll("canvas");
  const bg = arena.getContext("2d"),
    c = play.getContext("2d");
  if (!bg || !c) return;
  let w, h, scale, frame;
  const events = new AbortController();
  const on = (el, type, fn) =>
    el.addEventListener(type, fn, { signal: events.signal });
  function dismiss() {
    events.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    if (stage.open) stage.close();
    stage.remove();
  }
  const timeout = setTimeout(dismiss, 4800);
  on(stage.querySelector("button"), "click", dismiss);
  on(stage, "cancel", dismiss);
  on(window, "pagehide", dismiss);
  on(document, "visibilitychange", () => {
    if (document.hidden) dismiss();
  });
  on(motion, "change", dismiss);
  const tau = Math.PI * 2;
  function ellipse(ctx, x, y, rx, ry, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, tau);
    ctx.fill();
  }
  function glow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    ellipse(ctx, x, y, r, r, g);
  }
  // Paint the crowd and pitch only on initial layout and resize.
  function resize() {
    w = stage.clientWidth;
    h = stage.clientHeight;
    if (!w || !h) return dismiss();
    const d = Math.min(devicePixelRatio || 1, 2, 2000 / Math.max(w, h));
    for (const canvas of [arena, play]) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
      canvas.getContext("2d").setTransform(d, 0, 0, d, 0, 0);
    }
    scale = Math.min(w / 420, h / 585, 1.6);
    let seed = 42;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 230; i++)
      ellipse(
        bg,
        rand() * w,
        rand() * h * 0.6,
        rand() + 0.15,
        0.6,
        "#dcfbff85",
      );
    for (const sign of [-1, 1]) {
      bg.save();
      bg.translate(w * (0.5 + 0.32 * sign), h * 0.245);
      const size = Math.min(w / 920, h / 630, 1.4);
      bg.scale(size, size);
      bg.rotate(-sign * 0.094);
      bg.fillStyle = "#143977";
      bg.fillRect(-6, 0, 12, h / size);
      bg.fillStyle = "#5585cf";
      bg.fillRect(-5, 0, 3, h / size);
      bg.beginPath();
      bg.moveTo(-52, 0);
      bg.lineTo(52, 0);
      bg.lineTo(330 - sign * 145, (h * 0.48) / size);
      bg.lineTo(-330 - sign * 145, (h * 0.48) / size);
      const beam = bg.createLinearGradient(0, 0, 0, (h * 0.44) / size);
      beam.addColorStop(0, "#bcfaff70");
      beam.addColorStop(1, "#8fd9ff00");
      bg.fillStyle = beam;
      bg.fill();
      glow(bg, 0, 0, 235, "#63cbff");
      glow(bg, 0, 0, 118, "#e3ffff");
      bg.shadowBlur = 8;
      bg.shadowColor = "#cffdff";
      bg.fillStyle = "#faffff";
      for (let i = -5; i <= 5; i++)
        for (let j = -2; j <= 2; j++) bg.fillRect(i * 11 - 4, j * 10 - 4, 8, 7);
      bg.restore();
    }
    const curve = (x) => h * (0.577 - 0.113 * ((x / w - 0.5) * 2) ** 2);
    for (let i = 0; i < 3; i++) {
      const band = i * h * 0.052;
      for (let x = 0; x < w; x++) {
        const y = curve(x) + band;
        bg.fillStyle = ["#0b2457", "#103b84", "#082867"][i];
        bg.fillRect(x, y, 1.1, h * 0.054);
        bg.fillStyle = "#7fbcff";
        bg.fillRect(x, y, 1.1, 1.7);
        for (let n = 0; n < 3; n++) {
          bg.fillStyle = ["#5c94ef", "#abdfff", "#3373cf", "#e3fcff"][
            Math.floor(rand() * 4)
          ];
          bg.fillRect(x, y + 4 + rand() * h * 0.043, 1 + rand(), 1.3);
        }
      }
    }
    const field = bg.createLinearGradient(0, h * 0.68, 0, h);
    field.addColorStop(0, "#0c89ae");
    field.addColorStop(1, "#031939");
    bg.fillStyle = field;
    bg.fillRect(0, h * 0.717, w, h);
    ellipse(bg, w / 2, h * 0.72, w * 0.64, h * 0.13, "#96f3ff");
    ellipse(bg, w / 2, h * 0.725, w * 0.64, h * 0.13, field);
    bg.save();
    bg.translate(w / 2, h * 0.71);
    bg.scale(scale, scale);
    bg.fillStyle = "#9fcefe40";
    bg.beginPath();
    bg.moveTo(-81, -30);
    bg.lineTo(81, -30);
    bg.lineTo(81 + h / scale, h / scale);
    bg.lineTo(-81 - h / scale, h / scale);
    bg.fill();
    bg.fillStyle = "#dffaffca";
    bg.fillRect(-117, 0, 234, 2);
    bg.fillRect(-166, 56, 332, 3);
    for (const sign of [-1, 1]) {
      bg.save();
      bg.translate(sign * 96, 0);
      bg.transform(1, 0, sign * 0.76, 1, 0, 0);
      bg.fillRect(-1, -9, 2, 98);
      bg.restore();
    }
    bg.restore();
  }
  function bail(x, y, a) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = "#ffc577";
    c.fillRect(-17, -2, 34, 4);
    c.fillStyle = "#fff5dc";
    c.fillRect(-9, -3.5, 18, 7);
    c.restore();
  }
  function ball(x, y, r, angle) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    const leather = c.createRadialGradient(-0.35, -0.45, 0.1, 0, 0, 1);
    leather.addColorStop(0, "white");
    leather.addColorStop(0.68, "#e7f6ff");
    leather.addColorStop(1, "#7fa3de");
    ellipse(c, 0, 0, 1, 1, leather);
    c.rotate(angle);
    c.strokeStyle = "#1753b8";
    for (const n of [-1, 0, 1]) {
      c.lineWidth = n ? 0.037 : 0.07;
      c.setLineDash(n ? [0.1, 0.065] : []);
      c.beginPath();
      c.moveTo(0.18 + n * 0.13, -0.94);
      c.quadraticCurveTo(-0.6 + n * 0.13, 0, 0.18 + n * 0.13, 0.94);
      c.stroke();
    }
    c.restore();
  }
  function delivery(t) {
    const u = (t - 1000) / 1000;
    if (u > 0) return [420 * u, -100 - 185 * u + 720 * u * u, 16 + 20 * u];
    // Bounce on the crease, then rise into the middle stump.
    const p = (t - 420) / 580;
    const v = (p - 0.55) / 0.45;
    return [
      -326 * (1 - p),
      v < 0 ? 48 + 303 * v + 98 * v * v : 48 - 209 * v + 61 * v * v,
      16 + 30 * (1 - p),
    ];
  }
  function draw(t) {
    c.clearRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h * 0.71);
    c.scale(scale, scale);
    const flight = Math.max(0, (t - 1000) / 1000);
    ellipse(c, 0, 3, 86, 6, "#00133990");
    const wood = c.createLinearGradient(-6, 0, 6, 0);
    wood.addColorStop(0, "#719fdb");
    wood.addColorStop(0.36, "white");
    wood.addColorStop(1, "#86c5fa");
    for (const i of [-1, 1, 0]) {
      c.save();
      c.translate(32 * i, 0);
      if (!i) c.rotate(-Math.min(1.55, flight * 5));
      c.fillStyle = wood;
      c.fillRect(-6, -199, 12, 199);
      c.fillStyle = "#1263e3";
      c.fillRect(-6, -159, 12, 84);
      c.fillRect(-6, -170, 12, 5);
      c.rotate(-Math.PI / 2);
      c.fillStyle = "white";
      c.font = "italic 900 11px Arial";
      c.fillText("krikbuzz", 94, 4);
      c.restore();
    }
    for (const i of [-1, 1])
      bail(
        i * (16 + flight * 320),
        -200 - (i === 1 ? 440 : 330) * flight + 760 * flight * flight,
        i * 18 * flight,
      );
    if (t >= 420) {
      const [x, y, r] = delivery(t);
      ellipse(
        c,
        x,
        4 + Math.max(0, (1000 - t) * 0.116),
        r * 1.3,
        4,
        "#04132b60",
      );
      for (let i = 10; i > 0; i--) {
        const [a, b, d] = delivery(t - i * 8);
        ellipse(c, a, b, d * 0.85, d * 0.85, "#60daff20");
      }
      ball(x, y, r, t * 0.018);
    }
    if (flight) {
      glow(
        c,
        0,
        -100,
        145,
        "rgba(165,239,255," + Math.max(0, 1 - flight * 6) + ")",
      );
      c.globalAlpha = Math.max(0, 1 - flight * 2);
      for (let i = 0; i < 62; i++) {
        const a = i * 2.4,
          v = 240 + (i % 9) * 86;
        const x = Math.cos(a) * v * flight,
          y = -136 + Math.sin(a) * v * flight + 365 * flight * flight;
        c.fillStyle = i % 3 ? "#69eaff" : "#fff";
        c.fillRect(x, y, 2 + (i % 4), 3 + (i % 5));
      }
    }
    c.restore();
    if (t < 1580)
      frame = requestAnimationFrame((now) => draw((now - start) / 1.8));
  }
  const start = performance.now();
  try {
    document.body.append(stage);
    stage.showModal();
    resize();
    on(window, "resize", resize);
    draw(0);
  } catch {
    dismiss();
  }
})();
