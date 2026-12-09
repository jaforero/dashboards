# Pipeline multipaís: cuánto es real y dónde se gana

[English](README.en.md) · [Demo en vivo](https://dashboards.javierforero.co/claude/desempeno-comercial/multipais/) · [Tablero original](../)

Esta variante del tablero [Desempeño Comercial B2B](../) usa otro conjunto de datos: **1.150 oportunidades en 8 países** (enero de 2025 a noviembre de 2026), con segmento B2B/B2C, sector, tipo de venta, canal y motivo de pérdida. El tablero original no cambia.

> **Datos de demostración.** Las oportunidades son simuladas y no corresponden a clientes reales.

## Qué responde
1. **¿Cuánto del pipeline abierto se puede creer?** El CRM pondera $1,84M (probabilidad media 54 %), pero la tasa histórica de cierre es 27,6 %. Hay **33 oportunidades estancadas** ($495K nominales, $367K ponderados, 32 en Negociación): llevan abiertas más tiempo que cualquier venta cerrada de su tipo. Sin ellas, el rango honesto va de **$799K a $1,48M** (3,7 a 6,9 meses de venta).
2. **¿Dónde rinde el esfuerzo comercial?** Solo el canal separa lo que se gana de lo que se pierde: **Referido 52,9 %** (IC 95 %: 45,1–60,7) frente a 23,0 % del resto. Las diferencias por país (p = 0,84), vendedor (p = 0,98) y sector (p = 0,62) caben dentro del azar.

## Lo que este archivo no permite
No hay metas ni etapa de pérdida, así que no se calculan cumplimiento, embudo por etapa ni calibración de las probabilidades del CRM. El tablero original sí tiene esos datos.

## Método
- Fecha de corte: la última fecha del archivo (30-nov-2026), no la fecha de hoy.
- Win rate = ganadas ÷ cerradas, con intervalo de Wilson al 95 %. Diferencias entre grupos: χ² de independencia sin corrección de Yates.
- Estancada: abierta con más días que la oportunidad cerrada más larga de su tipo de venta (70, 117 y 180 días).
- Todo se calcula en el navegador (`calc.js`). Cifras verificadas contra pandas/scipy.

## Archivos
- `index.html`, `app.js` (pantallas), `calc.js` (cálculo), `i18n.js` (textos ES/EN)
- `data/pipeline_comercial_demo.csv`, `data/diccionario_pipeline_comercial.csv`; `data/demo.js` es una copia del CSV para usar sin servidor.

**Usa tus datos:** en «Datos y método», carga un CSV con las mismas 16 columnas. Se procesa solo en tu navegador y la analítica se apaga antes de leerlo.
