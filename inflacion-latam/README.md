**Español** · [English](README.en.md)

# Inflación en América Latina, 2007–2025

Pieza de divulgación con datos públicos reales: [dashboards.javierforero.co/inflacion-latam/](https://dashboards.javierforero.co/inflacion-latam/).

La pregunta que responde: **¿en qué países de América Latina la inflación te obliga a revisar tus precios, y cada cuánto?** Muestra la variación anual del índice de precios al consumidor a diciembre en 18 países, en cinco pestañas con enlace directo:

| Pestaña | Qué responde |
|---|---|
| `#panorama` | Dónde está cada país en el año que elijas: mapa, orden y mediana regional |
| `#historia` | Los 19 años de los 18 países en una tabla de calor |
| `#pais` | La historia de un país frente a la región o frente a otro (`?pais=COL`) |
| `#decidir` | Nivel y dirección, cada cuánto revisar un precio fijo y cuánto vale hoy un precio de hace años |
| `#fuentes` | Qué se corrigió, de dónde sale cada país y qué límites tiene la comparación |

## Datos
El punto de partida es el dataset de Javier Forero en Kaggle, [*19 Years of Inflation (IPC) in Latino America*](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam), versión 16: 338 filas con institución y enlace por fila, licencia CC BY-SA 4.0.

Antes de publicar se comparó con la serie de fin de período del FMI (`PCPIEPCH`), **solo para detectar diferencias**. Donde había una, decidió la publicación de la institución nacional. El resultado está en `data/correcciones.csv`, con el valor original, el publicado, la fuente y el motivo:

| Tipo | Celdas | Qué significa |
|---|---|---|
| `corregido` | 12 | El valor no coincidía con la cifra oficial. Incluye México 2007–2010, que repetía los valores de Panamá |
| `unificado` | 15 | Se usa la misma medida en toda la serie: diciembre contra diciembre en Panamá, Lima Metropolitana en Perú |
| `retirado` | 2 | Argentina 2015 y 2016: el INDEC no publicó el dato |
| `promedio` | 3 | Panamá 2014, 2017 y 2019: se conserva el promedio anual, marcado, porque no se encontró la variación a diciembre |

Nicaragua y República Dominicana no tienen 2007 ni 2008 en el dataset. El [Consejo Monetario Centroamericano](https://www.secmca.org/wp-content/uploads/2019/02/MacroAnual2009.pdf) (cuadro 3.1) sí los publica: 16,9 y 13,8 para Nicaragua; 8,9 y 4,5 para República Dominicana. No se agregaron porque no son del dataset.

## Archivos
| Archivo | Papel |
|---|---|
| `index.html` | Estructura y estilos |
| `app.js` | Lógica y gráficos en SVG propio, sin dependencias externas |
| `inflation-data.js` | Datos para el navegador. **Se genera**, no se edita |
| `i18n-en.js` | Diccionario ES→EN (el español es la clave) |
| `latam-map.js` | Geometría de [Natural Earth](https://www.naturalearthdata.com/) (dominio público), la misma de `/poblacion-latam/` |
| `data/fuente_kaggle_v16.csv` | Las 338 filas originales. Kaggle recorta en su vista previa los enlaces y textos largos, y aquí terminan en «...» |
| `data/correcciones.csv` | Cada celda que cambia y por qué |
| `data/inflacion_latam.csv` | La serie que muestra el tablero, con estado, institución y enlace por celda |
| `tools/build_data.py` | Une las dos entradas y genera las dos salidas |

## Cómo se actualiza
1. Agrega las filas del año nuevo a la fuente y, si hace falta, a `correcciones.csv`.
2. Cambia `YEARS` y el número esperado de filas en `tools/build_data.py` y corre `python3 inflacion-latam/tools/build_data.py`. El script se detiene si un valor original declarado no coincide con el del dataset.
3. Revisa los textos que nombran un año (`grep -n 2025 index.html app.js i18n-en.js`) y sube el `?v=` de los `<script>` en `index.html`.

## Cómo se calcula
- **Mediana y mitad central:** cuartiles con interpolación lineal sobre los países con dato en ese año.
- **Meses para perder un porcentaje *p*:** `12 · ln(1/(1−p)) / ln(1+inflación)`. Supone el mismo ritmo todos los meses. No es un pronóstico.
- **Valor actualizado:** producto de `1 + inflación` de cada año intermedio. Si falta un año, no se calcula.

Javier Forero · [javierforero.co](https://javierforero.co)
