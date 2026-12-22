"use strict";

(() => {
  const panel = document.getElementById("en-vivo");
  const byId = id => panel.querySelector("#" + id);
  const views = panel.querySelectorAll("[data-vista]");
  const ranges = panel.querySelectorAll("[data-hours]");
  const radarStates = ["OK", "Sin respuesta", "Respuesta inválida", "Fuera de rango"];
  let saved = new URLSearchParams(location.search).get("fuente") === "ensayo";
  let request;
  let timer;
  const source = "https://raw.githubusercontent.com/HecVelaz/Sistema-de-adquisicion-y-monitoreo-de-nivel-P4/datos/datos.json";
  const charts = new Map();
  const dateFormat = options => new Intl.DateTimeFormat("es-PY", { timeZone: "America/Asuncion", ...options });
  const clock = dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const day = dateFormat({ day: "2-digit", month: "2-digit" });
  const fullDay = dateFormat({ day: "numeric", month: "short", year: "numeric" });
  const stamp = time => day.format(time) + " " + clock.format(time);
  const decimal = value => Number.isFinite(value) ? value.toFixed(3).replace(".", ",") : "—";
  const isValid = row => row[5] === 0 && Number.isFinite(row[2]) && row[2] >= 0;
  let readings = [];
  let selected = [];
  let hours = 24;
  let start, end;

  function setStatus(message, online = false) {
    byId("status").textContent = message;
    byId("status").classList.toggle("saved", saved);
    byId("status").classList.toggle("online", online);
  }

  function updateSummary() {
    const last = readings.at(-1);
    end = last[0] * 1000;
    const recent = Date.now() - end <= 900000;
    if (saved) setStatus("Ensayo guardado");
    else if (!isValid(last)) setStatus("Falla del radar");
    else setStatus(recent ? "Datos recientes" : "Sin datos recientes", recent);
    byId("last").textContent = fullDay.format(end) + ", " + clock.format(end);
    byId("distance").textContent = isValid(last) ? decimal(last[2]) : "—";
    byId("speed").textContent = isValid(last) ? decimal(last[3]) : "—";
    byId("signal").textContent = last[4] ?? "—";
  }

  // Ambos gráficos comparten la ventana temporal. El resumen y el CSV conservan su alcance.
  const plots = panel.querySelector(".plots");
  const minSpan = 10 * 60000;
  const maxGap = 15 * 60000;
  let from, to;
  let frame;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  function setWindow(left, span) {
    span = clamp(span, minSpan, end - start);
    from = clamp(left, start, end - span);
    to = from + span;
    if (!frame) frame = requestAnimationFrame(drawWindow);
  }

  function zoom(factor, anchor = to === end ? 1 : 0.5) {
    const width = to - from;
    const span = clamp(Math.round(width * factor), minSpan, end - start);
    setWindow(from + (width - span) * anchor, span);
  }

  function inspect(time) {
    for (const chart of charts.values()) {
      const points = chart.data.datasets[0].data;
      let low = 0, high = points.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (points[mid].x < time) low = mid + 1;
        else high = mid;
      }
      const i = low > 0 && (low === points.length ||
        time - points[low - 1].x < points[low].x - time) ? low - 1 : low;
      const point = points[i];
      // En un mes completo, varias lecturas pueden ocupar un solo píxel.
      const tolerance = Math.max(maxGap / 2, 6 * (to - from) / chart.chartArea.width);
      const active = time != null && point?.y != null && Math.abs(time - point.x) <= tolerance;
      const items = active ? [{ datasetIndex: 0, index: i }] : [];
      chart.setActiveElements(items);
      chart.tooltip.setActiveElements(items, { x: chart.scales.x.getPixelForValue(time), y: 0 });
      chart.draw();
    }
  }

  function attachControls(chart) {
    const canvas = chart.canvas;
    const header = canvas.closest(".plot").querySelector(".pair");
    header.append(byId("zoom-controls").content.cloneNode(true));
    header.querySelector("[data-zoom=in]").onclick = () => zoom(0.5);
    header.querySelector("[data-zoom=out]").onclick = () => zoom(2);
    const reset = () => setWindow(start, end - start);
    header.querySelector("[data-zoom=reset]").onclick = reset;
    const fraction = x => clamp((x - canvas.getBoundingClientRect().left - chart.chartArea.left) /
      chart.chartArea.width, 0, 1);

    canvas.addEventListener("wheel", event => {
      if (event.ctrlKey || event.metaKey || !event.deltaY) return;
      const factor = event.deltaY > 0 ? 1.35 : 1 / 1.35;
      if (factor > 1 && to - from >= end - start) return;
      event.preventDefault();
      zoom(factor, fraction(event.clientX));
    }, { passive: false });
    canvas.addEventListener("dblclick", reset);
    const pointers = new Map();
    let gesture;
    function beginGesture() {
      const [x, y = x] = pointers.values();
      gesture = { center: (x + y) / 2, gap: Math.abs(x - y), left: from, span: to - from };
    }
    canvas.addEventListener("pointerdown", event => {
      if (event.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, event.clientX);
      beginGesture();
    });
    canvas.addEventListener("pointermove", event => {
      if (!pointers.has(event.pointerId)) {
        if (!pointers.size) inspect(from + fraction(event.clientX) * (to - from));
        return;
      }
      pointers.set(event.pointerId, event.clientX);
      const [x, y = x] = pointers.values();
      const center = (x + y) / 2;
      if (pointers.size === 1 && (gesture.span === end - start || Math.abs(x - gesture.center) < 3)) {
        inspect(from + fraction(x) * (to - from));
        return;
      }
      const span = pointers.size === 2
        ? clamp(gesture.span * gesture.gap / Math.max(1, Math.abs(x - y)), minSpan, end - start)
        : gesture.span;
      const anchor = gesture.left + fraction(gesture.center) * gesture.span;
      setWindow(anchor - fraction(center) * span, span);
    });
    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      if (pointers.size) beginGesture();
      else if (event.type === "pointerup" && Math.abs(event.clientX - gesture.center) < 3)
        inspect(from + fraction(event.clientX) * (to - from));
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("lostpointercapture", release);
    canvas.addEventListener("pointerleave", event => {
      if (!pointers.size && event.pointerType === "mouse") inspect(null);
    });
  }

  const guides = {
    id: "guides",
    beforeDatasetsDraw({ctx, chartArea: area, scales, data}) {
      const points = data.datasets[0].data;
      ctx.save();
      ctx.font = '12px "DM Sans", sans-serif';
      ctx.textAlign = "center";
      function shadeGap(a, b) {
        if (b - a <= maxGap && (a !== scales.x.min || b !== scales.x.max)) return;
        const left = scales.x.getPixelForValue(a);
        const width = scales.x.getPixelForValue(b) - left;
        if (width < 78) return;
        ctx.fillStyle = "#edf3fa";
        ctx.fillRect(left, area.top, width, area.height);
        ctx.fillStyle = "#526880";
        ctx.fillText("Sin datos", left + width / 2, area.top + area.height / 2);
      }
      let previous;
      for (const point of points) {
        if (point.y == null) continue;
        if (previous == null || point.x - previous > maxGap) shadeGap(previous ?? scales.x.min, point.x);
        previous = point.x;
      }
      shadeGap(previous ?? scales.x.min, scales.x.max);
      ctx.restore();
    },
    afterDatasetsDraw(chart) {
      const active = chart.getActiveElements()[0];
      if (!active) return;
      const {ctx, chartArea, data} = chart;
      ctx.save();
      ctx.strokeStyle = data.datasets[0].borderColor;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(active.element.x, chartArea.top);
      ctx.lineTo(active.element.x, chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    }
  };

  function createChart(name, unit, color) {
    const chart = new Chart(byId(name + "Chart"), {
      type: "line", plugins: [guides],
      data: { datasets: [{ data: [], borderColor: color, borderWidth: 2.3,
        backgroundColor: ({chart}) => {
          if (!chart.chartArea) return color + "20";
          const {top, bottom} = chart.chartArea;
          const fill = chart.ctx.createLinearGradient(0, top, 0, bottom);
          fill.addColorStop(0, color + "48");
          fill.addColorStop(1, color + "04");
          return fill;
        },
        fill: "start", clip: 7, pointBackgroundColor: color, pointBorderColor: "white",
        pointBorderWidth: 1.3, pointHoverRadius: 5, pointHoverBorderWidth: 2, spanGaps: false }] },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false, parsing: false,
        events: [], layout: { padding: { top: 6, right: 5 } },
        plugins: {
          legend: { display: false },
          tooltip: { displayColors: false, padding: 10, backgroundColor: "#132942",
            bodyFont: { size: 14, weight: "bold" },
            callbacks: {
              title: items => stamp(items[0].parsed.x),
              label: item => decimal(item.parsed.y) + " " + unit
            }
          }
        },
        scales: {
          x: { type: "linear", grid: { display: false }, border: { display: false },
            afterBuildTicks(axis) {
              const n = axis.chart.width < 360 ? 3 : 4;
              axis.ticks = Array.from({ length: n + 1 }, (_, i) =>
                ({ value: axis.min + (axis.max - axis.min) * i / n }));
            },
            ticks: { autoSkip: false, maxRotation: 0, padding: 7, color: "#50647c",
              callback: time => to - from <= 86400000 ? clock.format(time) :
                to - from < 345600000 ? [day.format(time), clock.format(time)] : day.format(time) } },
          y: { border: { display: false }, grid: { color: "#dce6f0" },
            ticks: { maxTicksLimit: 5, precision: 3, color: "#50647c",
              callback: value => value.toLocaleString("es-PY", { maximumFractionDigits: 3 }) } }
        }
      }
    });
    charts.set(name, chart);
    attachControls(chart);
    return chart;
  }

  function drawChart(name, column, unit, color, rows) {
    const points = [];
    const values = [];
    let previous;
    for (const row of rows) {
      const time = row[0] * 1000;
      if (time - previous > maxGap) points.push({ x: (time + previous) / 2, y: null });
      const value = isValid(row) && Number.isFinite(row[column]) ? row[column] : null;
      if (value !== null) values.push(value);
      points.push({ x: time, y: value });
      previous = time;
    }
    const summary = byId(name + "Stats");
    summary.replaceChildren();
    const min = Math.min(...values), max = Math.max(...values);
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    for (const [label, value] of [["Mínima", min], ["Promedio", average], ["Máxima", max]]) {
      const stat = document.createElement("div");
      const number = document.createElement("b");
      number.textContent = values.length ? decimal(value) + " " + unit : "—";
      stat.append(label, number);
      summary.append(stat);
    }
    const chart = charts.get(name) || createChart(name, unit, color);
    chart.setActiveElements([]);
    chart.tooltip.setActiveElements([], { x: 0, y: 0 });
    const dataset = chart.data.datasets[0];
    dataset.data = points;
    dataset.pointRadius = points.map((point, i) => {
      if (i === points.length - 1) return 4.5;
      if (points[i-1]?.y == null && points[i+1]?.y == null) return 3;
      return points.length <= 50 ? 2.8 : 0;
    });
    const {x, y} = chart.options.scales;
    x.min = from;
    x.max = to;
    const pad = Math.max(0.002, (max - min) * 0.1);
    y.suggestedMin = values.length ? min - pad : 0;
    y.suggestedMax = values.length ? max + pad : 1;
    y.ticks.display = !!values.length;
    chart.update("none");
  }

  function drawWindow() {
    frame = undefined;
    if (panel.hidden || !selected.length) return;
    const width = to - from;
    const zoomed = width < end - start;
    plots.classList.toggle("exploring", zoomed);
    byId("dates").textContent = (zoomed ? "Zoom · " : "") + stamp(from) + " – " + stamp(to) + " · Hora de Asunción";
    const rows = selected.filter(row => row[0] * 1000 >= from && row[0] * 1000 <= to);
    drawChart("depth", 2, "m", "#1262dd", rows);
    drawChart("flow", 3, "m/s", "#008a81", rows);
    for (const button of plots.querySelectorAll("[data-zoom]")) {
      button.disabled = button.dataset.zoom === "in" ? width <= minSpan : !zoomed;
    }
  }

  function renderIntervals() {
    const count = hours === 1 ? 12 : hours <= 24 ? hours : hours / 24;
    const interval = (end - start) / count;
    byId("period").textContent = hours === 1 ? "Registros cada 5 minutos" : hours <= 24 ? "Registros por hora" : "Registros por día";
    const buckets = Array.from({ length: count }, () => []);
    for (const row of selected) {
      const index = Math.min(count - 1, Math.floor((row[0] * 1000 - start) / interval));
      buckets[index].push(row);
    }
    byId("strip").replaceChildren(...buckets.map((rows, i) => {
      const block = document.createElement("span");
      const failures = rows.filter(row => !isValid(row)).length;
      block.className = !rows.length ? "empty" : failures ? "error" : "good";
      const time = start + i * interval;
      block.title = stamp(time) + " – " + stamp(time + interval) + " · " + rows.length + " registros, " + failures + " con fallas";
      return block;
    }));
    byId("ticks").replaceChildren(...[0, 1, 2, 3, 4].map(i => {
      const tick = document.createElement("span");
      const time = start + (end - start) * i / 4;
      tick.textContent = hours <= 24 ? clock.format(time) : day.format(time);
      return tick;
    }));
  }

  function render(reset = false) {
    if (!readings.length || panel.hidden) return;
    byId("measurements").hidden = false;
    const span = reset || from == null ? hours * 3600000 : to - from;
    const follow = reset || to == null || to === start + hours * 3600000;
    start = end - hours * 3600000;
    selected = readings.filter(row => row[0] * 1000 >= start);
    const valid = selected.filter(isValid).length;
    const percent = 100 * valid / selected.length;
    byId("total").textContent = selected.length;
    byId("valid").textContent = valid;
    byId("faults").textContent = selected.length - valid;
    byId("ratio").textContent = percent.toFixed(1).replace(".", ",") + " %";
    panel.querySelector(".ring").style.background = "conic-gradient(#18a69c " + percent + "%, #f3a340 0)";
    byId("rows").replaceChildren();
    for (const row of selected.slice(-6).reverse()) {
      const tr = byId("rows").insertRow();
      tr.insertCell().textContent = stamp(row[0] * 1000);
      tr.insertCell().textContent = isValid(row) ? decimal(row[2]) + " m" : "—";
      tr.insertCell().textContent = isValid(row) && Number.isFinite(row[3]) ? decimal(row[3]) + " m/s" : "—";
      tr.insertCell().textContent = Number.isFinite(row[4]) ? row[4] + " dB" : "—";
      const radar = tr.insertCell();
      radar.className = "desktop";
      radar.textContent = radarStates[row[5]] ?? "Desconocido";
    }
    byId("csv").disabled = false;
    renderIntervals();
    setWindow(follow ? end - span : from, span);
  }

  ranges.forEach(button => {
    button.addEventListener("click", () => {
      hours = Number(button.dataset.hours);
      for (const item of ranges) {
        item.setAttribute("aria-pressed", String(item === button));
      }
      render(true);
    });
  });

  byId("csv").addEventListener("click", () => {
    const header = "epoch,id,distancia_m,velocidad_ms,senal_db,estado";
    const csv = [header, ...selected.map(row => row.join(","))].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = (saved ? "ensayo-" : "mburicao-") + hours + "h.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  async function refresh() {
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(source, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("GitHub " + response.status);
      const data = await response.json();
      if (request !== controller) return;
      const rows = data.lecturas.filter(row => Array.isArray(row) && row.length === 6 &&
        Number.isFinite(row[0]) && row.every(value => value === null || Number.isFinite(value)));
      if (!rows.length) {
        setStatus(readings.length ? "Sin actualización" : "Sin lecturas");
        return;
      }
      readings = rows.sort((a, b) => a[0] - b[0]);
    } catch {
      if (request === controller) {
        setStatus(readings.length ? "Sin actualización" : "No se pudo consultar GitHub");
      }
      return;
    } finally {
      clearTimeout(timeout);
      if (request === controller) request = undefined;
    }
    updateSummary();
    render();
  }

  function syncDashboard() {
    clearInterval(timer);
    request?.abort();
    request = undefined;
    if (panel.hidden) return;

    if (saved) readings = lecturas;
    if (readings.length) {
      updateSummary();
      render();
    }
    if (!saved) {
      refresh();
      timer = setInterval(refresh, 120000);
    }
  }

  function selectSource(useSaved) {
    saved = useSaved;
    hours = saved ? 24 : 1;
    from = to = undefined;
    readings = [];
    selected = [];
    byId("measurements").hidden = true;
    byId("csv").disabled = true;
    byId("sensor-label").textContent = saved ? "Radar FM02B · Ensayo de banco" : "Radar FM02B · SIL";
    byId("sensor-location").hidden = saved;
    byId("last").textContent = "";
    for (const id of ["distance", "speed", "signal"]) byId(id).textContent = "—";
    setStatus(saved ? "Ensayo guardado" : "Consultando GitHub…");
    for (const button of views) {
      button.setAttribute("aria-pressed", String((button.dataset.vista === "local") === saved));
    }
    for (const button of ranges) {
      const duration = Number(button.dataset.hours);
      button.hidden = saved && duration > 24;
      button.setAttribute("aria-pressed", String(duration === hours));
    }
    syncDashboard();
  }

  for (const button of views) {
    button.addEventListener("click", () => {
      const useSaved = button.dataset.vista === "local";
      if (useSaved !== saved) selectSource(useSaved);
    });
  }

  Chart.defaults.font.family = '"DM Sans", sans-serif';
  window.addEventListener("hashchange", syncDashboard);
  selectSource(saved);
})();
