# Automatización opcional

Los dos flujos originales se conservan inactivos para mantener la presentación de la raíz.

- Para recibir lecturas propias, revisá `lectura.yml` y copialo a `.github/workflows/`. Usá una rama `datos` dedicada. El flujo reescribe su historial con cada envío. Configurá el repositorio y el token solo en el archivo privado del firmware y actualizá la fuente de datos en `monitoreo.js` y `web/index.html`.
- Activá `pagina.yml` únicamente si querés publicar el monitor de `web/` en lugar de la presentación de la raíz en GitHub Pages.
