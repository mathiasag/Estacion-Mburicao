# Estación Mburicaó

¿Cómo seguir midiendo cuando se corta la conexión? Para estudiar el nivel del arroyo Mburicaó en Asunción, diseñamos una estación que guarda cada lectura en una microSD, intenta enviarla por WiFi y recurre a un módem GPRS si el servidor no confirma la recepción.

**[Ver presentación interactiva](https://mathiasag.github.io/Estacion-Mburicao/) · [Manual técnico](docs/MANUAL.md) · [Resultados y pendientes](docs/ESTADO.md) · [Descargar datos](documentos/Evidencias_Pruebas/datos/lecturas_pagina_20nov_06dic.csv)**

| 98,0 % de recepción web | 16 h 10 min con UPS | 2,1 mm de dispersión |
| --- | --- | --- |
| 1.975 de 2.016 lecturas en siete días | 486 registros consecutivos en el intervalo observado | Desviación estándar de 449 lecturas ante un blanco fijo |

## Medición sobre el cauce

[![Radar sobre el arroyo con haces de velocidad y nivel](docs/figuras/montaje.png)](https://mathiasag.github.io/Estacion-Mburicao/#montaje)

*El brazo sostiene el radar sobre el cauce y permite mantener el gabinete junto al muro.*

El radar mide la **distancia entre el sensor y la superficie**. Para expresar el nivel respecto a una referencia fija hay que conocer la altura de instalación sobre esa referencia y restarle la distancia medida. El equipo también registra velocidad superficial e intensidad de señal.

### Estaciones en campo

| Estación SIL | Estación MASI |
| --- | --- |
| ![Gabinete sobre un poste junto al cercado del arroyo](assets/Sil.jpeg) | ![Gabinete sobre el soporte metálico junto al cauce](assets/Masi.jpeg) |

## Electrónica de la estación

Diseñamos la placa V3 en KiCad alrededor del ESP32-S3. Dos interfaces RS485 permiten comunicarse con el radar y el módem por separado. El reloj DS3231M mantiene la hora de cada registro aunque se pierda la conexión.

| Modelo 3D en KiCad | Placa fabricada y ensamblada |
| --- | --- |
| ![Vista frontal del modelo de la PCB](documentos/Reportes/P4_2doParcial/latex_informe_2P/figuras/pcb3d_front_fin.jpg) | ![Fotografía frontal de la placa V3 montada](documentos/Reportes/P4_2doParcial/Fotos/1_Banco_de_pruebas/01_PCB_V3_montada.jpeg) |

### Componentes y conexiones

![Ubicación de los componentes y conectores de la placa V3](Hardware/V3_Estacion_Nivel/imagenes/Partes.png)

## Diseño mecánico en SolidWorks

El gabinete reúne la electrónica y la alimentación de respaldo. En el extremo del brazo, el soporte orienta el radar hacia la superficie del agua.

![Ensamble del gabinete y el brazo que sostiene el radar](assets/solidworks-conjunto.webp)

| Interior del gabinete | Radar montado en el soporte |
| --- | --- |
| ![Gabinete con la placa y la alimentación de respaldo](assets/solidworks-gabinete.webp) | ![Vista inferior del radar en el extremo del brazo](assets/solidworks-radar-montado.webp) |

## Recorrido de una lectura

```text
Radar FM02B ── RS485 / Modbus RTU ──► ESP32-S3 + reloj DS3231M
                                        ├── microSD → datos.csv
                                        ├── WiFi → servidor PHP → base de datos
                                        │   └── sin confirmación → GPRS → cola local si falla
                                        ├── UDP → receptor Python
                                        └── HTTPS → GitHub Actions → datos.json → tablero
```

El servidor PHP recibe la hora y la distancia. La tarjeta, el receptor y el tablero reciben además el identificador, la velocidad, la señal y el estado. El respaldo GPRS cubre el envío al servidor PHP. El servidor y su base de datos son externos.

## Siete días de medición

Del 20 al 27 de noviembre de 2026, con una lectura cada cinco minutos, faltaron **41 registros** en la web y no hubo marcas de tiempo duplicadas. Para saber si esas lecturas se conservaron localmente falta contrastar el CSV con la microSD y la base de datos.

Podés reproducir el cálculo y regenerar el [gráfico diario](docs/figuras/recepcion.svg) desde la raíz con Python 3, sin instalar paquetes.

```bash
python3 herramientas/disponibilidad.py
```

**Límites del ensayo.** La dispersión en banco describe la repetibilidad. Queda pendiente validar la exactitud sobre agua, la velocidad y la recuperación ante cortes repetidos. El tiempo observado con UPS es un mínimo registrado. [Consultar el plan de ensayos](documentos/Reportes/P4_2doParcial/Plan_de_ensayos.md).

## Probar el tablero sin la estación

![Panel de monitoreo del arroyo Mburicaó](assets/visualizacion-mburicao.webp)

[Ver la presentación en GitHub Pages](https://mathiasag.github.io/Estacion-Mburicao/) · [Guía del tablero](docs/TABLERO.md)

1. Abrí [index.html](index.html) desde la carpeta descargada.
2. Elegí **Ensayo guardado** y seleccioná un intervalo.
3. Acercá el gráfico, inspeccioná las lecturas con el cursor y exportá el período a CSV.

El modo **En vivo** y el [monitor de la estación](web/index.html) consultan la fuente original del equipo. La estación se apagó en diciembre de 2026 según la bitácora. La falta de datos recientes puede reflejar ese estado.

## Compilar el firmware

Usá PlatformIO con ESP-IDF y la plataforma fijada en el proyecto. Desde la raíz, creá la configuración local una sola vez.

```bash
cd Software/Firmware_Final
cp -n components/wifi_envio/credenciales_ejemplo.h components/wifi_envio/credenciales.h
```

Completá las credenciales locales y ejecutá `pio run`. El archivo privado queda excluido de Git. Consultá la [guía de firmware](Software/GUIA.md) para cargar la placa o trabajar en modo banco.

## Mapa del proyecto

| Área | Recursos |
| --- | --- |
| Electrónica | [PCB V3, esquemas y modelos de KiCad](Hardware/V3_Estacion_Nivel/) · [Cableado del radar en PDF](documentos/Reportes/P4_2doParcial/Guia_conexion_radar_FM02B.pdf) |
| Sistemas embebidos | [Firmware en C](Software/Firmware_Final/) · [Pruebas](Software/Firmware_Pruebas/) · [Módem](Software/Moden/) |
| Datos | [Receptor UDP en Python](Software/receptor_pc/) · [Evidencias y registros](documentos/Evidencias_Pruebas/) |
| Interfaz | [Presentación y tablero](docs/TABLERO.md) · [Monitor original](web/) · [Automatización opcional](automatizacion/) |
| Ingeniería | [Diseño mecánico](documentos/Diseño%20Mecánico/) · [Informes](documentos/Reportes/) · [Decisiones de diseño](docs/DECISIONES.md) |

## Equipo

**Mathias Aguilar · Héctor Velázquez**

Ingeniería Mecatrónica · Facultad de Ingeniería de la Universidad Nacional de Asunción · 2026

[Licencia MIT](LICENSE) · Las bibliotecas y fuentes de terceros conservan sus licencias.
