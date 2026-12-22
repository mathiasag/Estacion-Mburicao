"use strict";

(() => {
  const page = document.querySelector("#registro");
  const body = page.querySelector("#registro-filas");
  const flow = page.querySelector("#flujo-registro");
  const message = page.querySelector("#registro-mensaje");
  const networks = [...page.querySelectorAll("[data-red]")];
  const offline = new Set();
  const energy = page.querySelector("#registro-energia");
  const energyAction = page.querySelector("#accion-energia");
  const energyState = page.querySelector("#estado-energia");
  const backup = page.querySelector("#registro-respaldo");
  const measure = page.querySelector("#medir");
  const flood = page.querySelector("#simular-crecida");
  const backupDuration = 180;
  const minutesPerSecond = 5;
  let cutAt = null, backupTimer;
  const remainingPower = () => cutAt === null ? backupDuration
    : Math.max(0, backupDuration - Math.floor((Date.now() - cutAt) / 1000) * minutesPerSecond);
  const powered = () => remainingPower() > 0;
  const wifi = () => cutAt === null && !offline.has("wifi");
  const mobile = () => powered() && !wifi() && !offline.has("movil");
  const isOnline = () => wifi() || mobile();
  const sensor = page.querySelector("#cambiar-sensor");
  const sensorState = page.querySelector("#estado-sensor");
  const pendingCount = page.querySelector("#pendientes");
  const savedCount = page.querySelector("#guardadas");
  const sensorAction = page.querySelector("#accion-sensor");
  const interval = 5 * 60 * 1000;
  const firstSample = Date.UTC(2026, 10, 20, 4, 20);
  const values = [
    0.868, 0.873, 0.889, 0.929, 1.012, 1.151, 1.328, 1.522, 1.688, 1.746,
    1.719, 1.648, 1.542, 1.424, 1.303, 1.197, 1.105, 1.029, 0.969, 0.926,
    0.897, 0.879, 0.871, 0.868
  ];
  const pending = [];
  const localRecords = [];
  let healthy, nextMeasurement, nextId, lastInsertion;

  function timestampCell(row, instant) {
    const iso = new Date(instant).toISOString();
    const time = document.createElement("time");
    time.dateTime = iso.slice(0, 19);
    const [date, hour] = time.dateTime.split("T");
    const timePart = document.createElement("span");
    timePart.textContent = hour;
    time.append(date, " ", timePart);
    row.insertCell().append(time);
  }

  function showReading(record, arrival) {
    const {id, timestamp, level, createdAt, status} = record;
    const colors = {OK: "ok", FALLA_SENSOR: "falla", RECUPERADO: "recuperado"};
    const row = body.insertRow(0);
    row.className = "server-row";
    row.dataset.status = status;
    row.style.setProperty("--arrival", arrival + "ms");
    row.insertCell().textContent = id;
    timestampCell(row, timestamp);
    row.insertCell().textContent = level.toFixed(3);
    timestampCell(row, createdAt);
    const label = document.createElement("span");
    label.className = "status-code status-" + colors[status];
    label.textContent = status;
    row.insertCell().append(label);
  }

  function insertMeasurement(reading, createdAt, arrival = 0) {
    const lag = createdAt - reading.timestamp;
    const status = reading.level < 0 ? "FALLA_SENSOR" : lag > 120_000 ? "RECUPERADO" : "OK";
    const record = {...reading, id: nextId++, createdAt, status};
    showReading(record, arrival);
    lastInsertion = createdAt;
    return status;
  }

  function update() {
    const mains = cutAt === null;
    const minutes = remainingPower();
    flow.dataset.mains = String(mains);
    flow.dataset.backup = String(powered());
    flow.dataset.wifi = String(wifi());
    flow.dataset.mobile = String(mobile());
    const devices = {router: wifi(), placa: powered(), modem: mobile(), ups: powered(), radar: powered() && healthy};
    for (const indicator of flow.querySelectorAll("[data-device]")) {
      indicator.dataset.operating = String(devices[indicator.dataset.device]);
    }
    energy.setAttribute("aria-pressed", String(!mains));
    energyAction.textContent = mains ? "Cortar alimentación" : "Restaurar alimentación";
    energyState.textContent = mains ? "Activa" : "Sin energía";
    energyState.dataset.active = String(mains);
    backup.textContent = mains ? ""
      : minutes ? "UPS en respaldo: " + minutes + " min restantes · 1 s = 5 min simulados"
        : "UPS agotada · Estación apagada";
    measure.disabled = flood.disabled = !powered();
    pendingCount.textContent = pending.length;
    savedCount.textContent = localRecords.length;
    for (const network of networks) {
      const key = network.dataset.red;
      const disconnected = offline.has(key);
      const hasPower = key === "wifi" ? mains : powered();
      const state = network.querySelector(".switch-state");
      const active = key === "wifi" ? wifi() : mobile();
      state.textContent = !hasPower ? "Sin energía" : active ? (key === "movil" ? "Activa" : "Activo") : "Sin red";
      state.dataset.active = String(active);
      network.disabled = !hasPower;
      network.querySelector(".network-action").textContent = disconnected ? "Restaurar conexión" : "Cortar conexión";
      network.setAttribute("aria-pressed", String(disconnected));
    }
    sensorState.textContent = healthy ? "Operativo" : "En falla";
    sensorState.dataset.active = String(healthy);
    sensorAction.textContent = healthy ? "Simular falla" : "Restaurar sensor";
    sensor.setAttribute("aria-pressed", String(!healthy));
  }

  function takeReading(arrival = 0) {
    const slot = (nextMeasurement - firstSample) / interval;
    const reading = {timestamp: nextMeasurement, level: healthy ? values[slot % values.length] : -1};
    nextMeasurement += interval;
    localRecords.push(reading);
    if (!isOnline()) {
      pending.push(reading);
      return;
    }
    return insertMeasurement(reading, Math.max(reading.timestamp + 2000, lastInsertion + 1), arrival);
  }

  measure.addEventListener("click", () => {
    if (!powered()) return;
    const status = takeReading();
    if (!isOnline()) {
      message.textContent = "Guardada en microSD. La fila aparecerá cuando se restablezca alguna de las dos conexiones.";
    } else {
      message.textContent = status === "OK"
        ? "Guardada en microSD y registrada como OK en el servidor."
        : "Falla guardada en microSD y registrada como FALLA_SENSOR en el servidor.";
    }
    update();
  });

  flood.addEventListener("click", () => {
    if (!powered()) return;
    const slot = (nextMeasurement - firstSample) / interval;
    const remaining = values.length - (slot % values.length);
    for (let i = 0; i < remaining; i++) takeReading(Math.min(5, i) * 70);
    message.textContent = isOnline()
      ? remaining + " lecturas generadas cada 5 min y publicadas en el servidor simulado."
      : remaining + " lecturas guardadas en microSD. Restaurá la red móvil o el WiFi para publicarlas.";
    update();
  });

  function reconnect(onlineMessage) {
    if (!isOnline() || pending.length === 0) {
      message.textContent = isOnline()
        ? onlineMessage
        : "La red móvil y el WiFi están sin conexión. Las lecturas nuevas quedan pendientes en microSD.";
    } else {
      const batch = pending.splice(0);
      const availability = Math.max(batch.at(-1).timestamp + 180_000, lastInsertion + 1000);
      let recovered = 0;
      batch.forEach((reading, i) => {
        const status = insertMeasurement(reading, availability + i * 1000, 100 + Math.min(i, 5) * 95);
        if (status === "RECUPERADO") recovered++;
      });
      message.textContent = "Lecturas pendientes enviadas: " + batch.length
        + ". RECUPERADO: " + recovered + (recovered < batch.length ? ". FALLA_SENSOR: " + (batch.length - recovered) : "") + ".";
    }
    update();
  }

  for (const network of networks) network.addEventListener("click", () => {
    const key = network.dataset.red;
    if (!offline.delete(key)) offline.add(key);
    reconnect("Conexión disponible. La cola está vacía.");
  });

  energy.addEventListener("click", () => {
    if (cutAt !== null) {
      cutAt = null;
      clearInterval(backupTimer);
      reconnect("Energía restablecida.");
      return;
    }
    cutAt = Date.now();
    message.textContent = "Router apagado. La UPS alimenta la placa, el módem y el radar.";
    backupTimer = setInterval(() => {
      if (!powered()) {
        clearInterval(backupTimer);
        message.textContent = "Respaldo agotado. Restablecé la energía para tomar lecturas.";
      }
      update();
    }, 1000);
    update();
  });

  sensor.addEventListener("click", () => {
    healthy = !healthy;
    message.textContent = healthy
      ? "Sensor operativo. La siguiente lectura tendrá un valor válido."
      : "Sensor en falla. Toma una lectura para ver cómo se registra.";
    update();
  });

  function reset() {
    clearInterval(backupTimer);
    cutAt = null;
    offline.clear();
    healthy = true;
    nextMeasurement = firstSample + interval;
    nextId = 11400;
    lastInsertion = 0;
    pending.length = 0;
    body.replaceChildren();
    const sample = {timestamp: firstSample, level: values[0]};
    localRecords.splice(0, localRecords.length, sample);
    insertMeasurement(sample, firstSample + 2000);
    body.closest(".server-table").scrollTop = 0;
    message.textContent = "";
    update();
  }

  page.querySelector("#reiniciar").addEventListener("click", reset);
  reset();
})();
