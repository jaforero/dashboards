# Inflation.csv · actualización anual

Agrega a `Inflation.csv` la inflación anual oficial de los 18 países a medida que cada autoridad la publica. Parte del
CSV de [Kaggle](https://www.kaggle.com/datasets/jaforero/inflation-ipc-in-latam) y conserva intactos su formato y su
histórico. No publica en Kaggle, no toca los tableros y GitHub Pages no sirve esta carpeta.

El dato es la variación del IPC general nacional de diciembre contra diciembre, tal como la publica la autoridad. Si
diciembre no ha salido, el país queda pendiente y no aparece en el CSV.

## Cómo funciona

El workflow [`inflacion-ipc.yml`](../workflows/inflacion-ipc.yml) corre a diario (18:37 en Bogotá) y a mano desde
**Actions → Inflación LatAm · Inflation.csv → Run workflow**.

1. Antes del 1 de enero del año siguiente, o con los 18 países completos, termina sin consultar nada.
2. Descarga el CSV de Kaggle. Lo que Kaggle ya tiene manda; lo validado aquí que Kaggle aún no tiene se conserva.
3. Consulta solo los países que faltan. Si uno falla, los demás siguen.
4. Contrasta cada cifra con otra de la misma autoridad (acumulada enero-diciembre o cociente de los índices de
   diciembre). Si no concuerdan, la rechaza. Guatemala publica una sola cifra y no tiene contraste.
5. Inserta la fila nueva y guarda la evidencia en `evidencias/<año>/<país>.json`: cifra, cita, dirección y SHA-256 de los
   documentos. El registro completo y los documentos quedan como artefacto de la ejecución.

GitHub avisa por correo como máximo una vez por semana, los lunes: si una fuente falla o si desde febrero queda alguien
pendiente. Lo segundo importa porque en varios países el documento de diciembre se busca por su nombre; si la autoridad
lo cambia, el país parece pendiente cuando ya publicó.

## Uso

```bash
pip install -r requirements.txt
python3 actualizar.py                 # lo que hace el workflow
python3 actualizar.py --retro 2025    # compara las fuentes con el CSV, sin escribir en él
python3 -m pytest tests
```

**Otro año:** cambia `anio` en `config.json`. El año anterior debe tener los 18 países en el CSV.

**Publicar en Kaggle:** crea una versión nueva con `Inflation.csv` de esta carpeta. El dataset también contiene
`Inflacion.xlsx`, que este proceso no actualiza; consérvalo o retíralo, pero quedará atrasado.

## Paraguay

El portal del Banco Central del Paraguay rechaza clientes automáticos (HTTP 403), también al pedir el Excel directamente,
y el proceso no intenta eludirlo. Lo consulta cada día por si cambia. Mientras tanto hay dos caminos:

- Descargar de la [página del IPC](https://www.bcp.gov.py/web/institucional/indice-precios-al-consumidor-ipc) el Excel
  «IPC desde 1950, empalmada» y subirlo como `entrada/<año>/Paraguay.xlsx`. La siguiente ejecución toma la variación
  interanual de diciembre y la contrasta con la acumulada y con los índices. El lector sigue las columnas del Excel
  de diciembre de 2026, pero solo se ha probado con una réplica.
- Agregar la fila directamente en Kaggle, con el mismo formato.

El BCP mide el Área Metropolitana de Asunción y publica sus variaciones con un decimal, igual que en los años anteriores
del CSV. El 2.90% de 2026 se registró con la validación manual del Excel oficial
([evidencia](evidencias/2026/Paraguay.json)).

## Fuentes

Son las mismas autoridades de las filas de 2025. El código solo puede conectarse a sus dominios, incluso al seguir una
redirección, así que ningún agregador puede entrar.

| País | Autoridad | Documento |
|---|---|---|
| Argentina | INDEC | `serie_ipc_divisiones.csv` |
| Bolivia | Banco Central | Indicadores de inflación |
| Brasil | IBGE, en el Banco Central | SGS 13522, contraste con SGS 433 |
| Chile | INE | Boletín del IPC (PDF) |
| Colombia | DANE | Anexo del IPC (XLSX) |
| Costa Rica | INEC | Boletín del IPC (PDF) |
| Ecuador | INEC | Series históricas (ZIP) |
| El Salvador | Banco Central de Reserva | Consulta pública de la serie |
| Guatemala | Banco de Guatemala | Ritmo inflacionario |
| Honduras | Banco Central | Informe del IPC (PDF) |
| México | INEGI, en el portal del Banco de México | INPC general |
| Nicaragua | INIDE | Cuadros estadísticos (XLS) |
| Panamá | INEC | Anexo 4 (XLSX) |
| Paraguay | Banco Central | IPC desde 1950, serie empalmada (XLSX) |
| Perú | INEI | IPC nacional (XLSX) |
| Rep. Dominicana | Banco Central | Serie del IPC (XLS) |
| Uruguay | INE | Comunicado del IPC |
| Venezuela | Banco Central | INPC (XLS), publicado con un decimal |

## Prueba retrospectiva

Con los documentos oficiales de diciembre de 2025, 17 de los 18 valores coinciden con el CSV
([detalle](evidencias/retrospectiva-2025.json)). El de Paraguay (3.10%) no se pudo leer
automáticamente; coincide con el 3.1 que muestra el Excel del BCP en una captura aportada por el responsable del dataset.

En una revisión adicional de 2023 apareció una diferencia, que no se corrigió: Venezuela tiene 189.78% en el CSV y el BCV
publica 189,8%. El CSV parece calculado con los índices y no copiado de la variación publicada.
