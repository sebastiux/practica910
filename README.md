# Prácticas 9 y 10 · Algoritmos genéticos

Universidad Iberoamericana · DEII · IMSC

Versión web interactiva de las dos prácticas de laboratorio, planteadas originalmente para MATLAB.
Corre por completo en el navegador (HTML5 Canvas + JavaScript, sin dependencias) y se publica con GitHub Pages.

| Práctica | Página | Reporte |
|---|---|---|
| 9 · Algoritmo genético para el agente viajero (TSP) | [`tsp/`](https://sebastiux.github.io/practica910/tsp/) | [`reports/tsp/practica9_tsp.pdf`](reports/tsp/practica9_tsp.pdf) |
| 10 · Rutas de un robot con AG y distancia Manhattan | [`robot/`](https://sebastiux.github.io/practica910/robot/) | [`reports/robot/practica10_robot.pdf`](reports/robot/practica10_robot.pdf) |

## Estructura

```
index.html               Portada (tema metal; botón para cambiar a tema claro)
assets/mt19937.js        Mersenne Twister idéntico al rand() de MATLAB (rng(7) da los mismos puntos)
assets/chart.js          Gráficas de convergencia sobre <canvas>
assets/theme.js          Tema "metal" / "claro" (?tema=claro en la URL)
tsp/ga-tsp.js            Núcleo del AG del TSP (ruleta, ruleta escalada, torneo, OX, inversión, elitismo)
tsp/app.js               Interfaz de la práctica 9 y experimentos de las fases 2 a 4
robot/ga-robot.js        Mapas, BFS, decodificarRuta, aptitud y AG del robot
robot/app.js             Editor de mapas, interfaz de la práctica 10 y experimentos
scripts/capture-figures.js  Ejecuta la web en Chromium y regenera las figuras y tablas de los reportes
reports/                 Fuentes LaTeX, figuras y PDFs de los reportes
```

## Ejecutar localmente

```bash
python3 -m http.server 8000
```

Abrir <http://localhost:8000>. Para regenerar las figuras de los reportes: `node scripts/capture-figures.js`
(requiere Playwright con Chromium).

## Publicar en GitHub Pages

*Settings → Pages → Build and deployment → Deploy from a branch*, elegir esta rama y la carpeta `/ (root)`.

Desarrollado con apoyo de Claude (Anthropic).
