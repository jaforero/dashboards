**Español** · [English](README.en.md)

# Inflación en América Latina, 2007–2025

Pieza de divulgación con datos públicos reales: [dashboards.javierforero.co/inflacion-latam/](https://dashboards.javierforero.co/inflacion-latam/).

La pregunta que responde: **¿en qué países de América Latina la inflación te obliga a revisar tus precios, y cada cuánto?** Muestra la inflación anual (índice de precios al consumidor) de 18 países, en cinco pestañas con enlace directo:

| Pestaña | Qué responde |
|---|---|
| `#panorama` | Dónde está cada país en el año que elijas: mapa, orden y mediana regional |
| `#historia` | Los 19 años de los 18 países en una tabla de calor |
| `#pais` | La historia de un país frente a la región o frente a otro (`?pais=COL`) |
| `#decidir` | Nivel y dirección, cada cuánto revisar un precio fijo y cuánto vale hoy un precio de hace años |
| `#fuentes` | De dónde sale cada país y qué límites tiene la comparación |

## Datos
**Única fuente:** el dataset de Javier Forero en Kaggle, [*19 Years of Inflation (IPC) in Latino America*](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam), versión 18. Son 342 filas (18 países por 19 años; Argentina 2015 y 2016 van vacías porque no hay variación anual oficial) tomadas de la institución oficial de cada país, con institución y enlace por fila, y licencia CC BY-SA 4.0.

El tablero muestra esos valores **sin modificarlos** y no los completa ni los mezcla con otras fuentes. Si una cifra debe cambiar, cambia primero en el dataset. `tools/build_data.py` comprueba que la salida sea idéntica al CSV y se detiene si algo difiere.

## Archivos
| Archivo | Papel |
|---|---|
| `index.html` | Estructura y estilos |
| `app.js` | Lógica y gráficos en SVG propio, sin dependencias externas |
| `inflation-data.js` | Datos para el navegador. **Se genera**, no se edita |
| `i18n-en.js` | Diccionario ES→EN (el español es la clave) |
| `latam-map.js` | Geometría de [Natural Earth](https://www.naturalearthdata.com/) (dominio público), la misma de `/poblacion-latam/` |
| `data/Inflation.csv` | El archivo de Kaggle, idéntico byte a byte (SHA-256 `60989ece…f00170`) |
| `tools/build_data.py` | Convierte el CSV en `inflation-data.js` y comprueba que sean idénticos |

## Cómo se actualiza
1. Publica la versión nueva en Kaggle y reemplaza el CSV de `data/`.
2. Cambia `ROWS` y `YEARS` en `tools/build_data.py` y corre `python3 inflacion-latam/tools/build_data.py`.
3. Revisa los textos que nombran un año (`grep -n 2025 index.html app.js i18n-en.js`) y sube el `?v=` de los `<script>` en `index.html`.

## Cómo se calcula
- **Mediana y mitad central:** cuartiles con interpolación lineal sobre los países con dato en ese año.
- **Meses para perder un porcentaje *p*:** `12 · ln(1/(1−p)) / ln(1+inflación)`. Supone el mismo ritmo todos los meses. No es un pronóstico.
- **Valor actualizado:** producto de `1 + inflación` de cada año intermedio. Si falta un año, no se calcula.

Javier Forero · [javierforero.co](https://javierforero.co)
