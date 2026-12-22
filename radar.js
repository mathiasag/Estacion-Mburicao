"use strict";

(() => {
  const scene = document.querySelector(".radar-scene");
  const dialog = document.querySelector("#foto");
  const canvas = scene.querySelector("canvas");
  const dialogContext = dialog.querySelector("canvas").getContext("2d");
  const context = canvas.getContext("2d");
  if (!context || !dialogContext) return;

  // Coordinates are in half-resolution pixels of the installation illustration.
  const sceneWidth = 768;
  const sceneHeight = 512;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const levelAntenna = { x: 600, y: 248 };
  const speedAntenna = { x: 582, y: 227 };
  const shoreline = [
    [64, 579], [200, 502], [245, 480], [280, 468], [315, 445],
    [330, 428], [370, 409], [385, 402], [415, 391], [425, 384],
    [440, 382], [465, 381], [490, 382], [520, 382], [550, 381],
    [610, 377], [670, 372], [700, 365], [730, 360], [768, 351]
  ];
  const currentRows = [
    { offset: 22, start: 0, speed: 37, length: 40 },
    { offset: 58, start: 51, speed: 32, length: 30 },
    { offset: 98, start: 21, speed: 26, length: 46 }
  ];
  const speedBeamRunPerRise = 1 / Math.tan(55 * Math.PI / 180);
  const levelColor = "#0957c8";
  const speedColor = "#a44b08";
  const floodColor = context.createLinearGradient(265, 0, 525, 0);
  floodColor.addColorStop(0, "#07d9f0");
  floodColor.addColorStop(1, "#1be7f6");
  let frame;
  let elapsed = 0;
  let previousTime;
  let inView = false;

  function shoreHeight(x) {
    const next = shoreline.findIndex(([shoreX]) => shoreX >= x);
    if (next < 0) return shoreline.at(-1)[1];
    if (next === 0) return shoreline[0][1];
    const [left, height] = shoreline[next - 1];
    const [right, nextHeight] = shoreline[next];
    return height + (nextHeight - height) * (x - left) / (right - left);
  }

  function traceShore(rise) {
    const path = new Path2D();
    path.moveTo(shoreline[0][0], shoreline[0][1] - rise);
    for (const [x, y] of shoreline.slice(1)) path.lineTo(x, y - rise);
    return path;
  }

  function drawCurrent(rise, seconds) {
    const shore = traceShore(rise);
    // Leave the original water and its reflections visible below the moving shoreline.
    if (rise > 0) {
      const flood = new Path2D(shore);
      for (let i = shoreline.length - 1; i >= 0; i--) {
        const [x, y] = shoreline[i];
        flood.lineTo(x, y + 5);
      }
      flood.closePath();
      context.save();
      context.globalAlpha = Math.min(1, rise / 4);
      context.fillStyle = floodColor;
      context.fill(flood);
      context.strokeStyle = "#167cb6";
      context.lineWidth = 2.2;
      context.lineJoin = "round";
      context.stroke(shore);
      context.restore();
    }

    const water = new Path2D(shore);
    water.lineTo(sceneWidth, 461);
    water.bezierCurveTo(744, 467, 735, 473, 719, 481);
    water.bezierCurveTo(702, 488, 677, 499, 641, sceneHeight);
    water.lineTo(64, sceneHeight);
    water.closePath();

    context.save();
    context.clip(water);
    context.lineCap = "round";
    context.strokeStyle = "#e3fdff";
    context.lineWidth = 3;
    const spacing = 103;
    for (const row of currentRows) {
      const shift = (row.start + seconds * row.speed) % spacing;
      context.beginPath();
      for (let x = shift - spacing; x < sceneWidth; x += spacing) {
        const end = Math.min(sceneWidth, x + row.length);
        context.moveTo(x, shoreHeight(x) - rise + row.offset);
        context.lineTo(end, shoreHeight(end) - rise + row.offset);
      }
      context.stroke();
    }
    context.restore();
  }

  function drawBeam(antenna, surface, color, spread, phase) {
    const dx = surface.x - antenna.x;
    const dy = surface.y - antenna.y;
    const length = Math.hypot(dx, dy);
    const width = length * spread;
    context.save();
    context.translate(antenna.x, antenna.y);
    context.rotate(Math.atan2(dy, dx));

    context.fillStyle = color + "24";
    context.beginPath();
    context.moveTo(0, -3);
    context.lineTo(length, -width);
    context.quadraticCurveTo(length + 12, 0, length, width);
    context.lineTo(0, 3);
    context.closePath();
    context.fill();

    context.strokeStyle = color;
    context.lineWidth = 2.5;
    context.setLineDash([5, 5]);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(length, 0);
    context.stroke();
    context.setLineDash([]);

    context.lineWidth = 3.6;
    for (let wave = 0; wave < 3; wave++) {
      const position = ((phase + wave / 3) % 1) * .9 + .04;
      const distance = length * position;
      const radius = 4 + width * position;
      context.beginPath();
      context.moveTo(distance, -radius);
      context.quadraticCurveTo(distance + 9, 0, distance, radius);
      context.stroke();
    }
    context.restore();
  }

  function draw(time) {
    const seconds = time / 1000;
    const rise = 27 * (1 - Math.cos(2 * Math.PI * seconds / 9));
    const levelY = shoreHeight(levelAntenna.x) - rise;
    const speedDrop = shoreHeight(speedAntenna.x) - rise - speedAntenna.y;
    // The inclined antenna looks upstream along the channel, 55° below horizontal.
    const speedX = speedAntenna.x - speedDrop * speedBeamRunPerRise;
    const speedY = shoreHeight(speedX) - rise;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.scale(canvas.width / sceneWidth, canvas.height / sceneHeight);
    drawCurrent(rise, seconds);
    drawBeam(levelAntenna, { x: levelAntenna.x, y: levelY }, levelColor, .13, seconds * 1.3);
    drawBeam(speedAntenna, { x: speedX, y: speedY }, speedColor, .10, seconds * 1.3 + .18);

    context.font = "700 22px system-ui, sans-serif";
    context.textBaseline = "middle";
    context.fillStyle = levelColor;
    context.fillText("Nivel", levelAntenna.x + 23, (levelAntenna.y + levelY) / 2);
    context.fillStyle = speedColor;
    context.textAlign = "right";
    context.fillText("Velocidad", (speedAntenna.x + speedX) / 2 - 20, (speedAntenna.y + speedY) / 2);
    context.restore();

    if (radarDialogOpen()) {
      dialogContext.clearRect(0, 0, canvas.width, canvas.height);
      dialogContext.drawImage(canvas, 0, 0);
    }
  }

  function advance(now) {
    if (previousTime !== undefined) elapsed += now - previousTime;
    previousTime = now;
    draw(elapsed);
    frame = requestAnimationFrame(advance);
  }

  function radarDialogOpen() {
    return dialog.open && dialog.classList.contains("radar-zoom");
  }

  function updatePlayback() {
    const paused = reducedMotion.matches || document.body.classList.contains("motion-paused");
    const visible = !document.hidden && (dialog.open ? radarDialogOpen() : inView);
    if (visible && !paused) {
      if (frame === undefined) {
        previousTime = undefined;
        frame = requestAnimationFrame(advance);
      }
    } else if (frame !== undefined) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .45;
    updatePlayback();
  }, { threshold: .45 });
  const dialogObserver = new MutationObserver(() => {
    if (radarDialogOpen()) draw(elapsed);
    updatePlayback();
  });
  dialogObserver.observe(dialog, { attributes: true, attributeFilter: ["class", "open"] });
  const keyboardPauseObserver = new MutationObserver(updatePlayback);
  keyboardPauseObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", updatePlayback);
  reducedMotion.addEventListener("change", updatePlayback);
  draw(0);
  observer.observe(scene);
  updatePlayback();
})();
