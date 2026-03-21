# Glosario — ETL Financiero

> De cero absoluto a experto: cada término explicado con ejemplos simples.

---

## 1. Términos Financieros

### Activo financiero
**Para un niño:** Imagina que tienes una figurita de fútbol. Esa figurita tiene un precio que cambia: a veces vale más, a veces menos. Un activo financiero es igual — es algo que puedes comprar o vender y cuyo valor cambia con el tiempo.

**Técnico:** Instrumento que representa un derecho económico: puede ser una acción, un bono, un ETF, una divisa o un derivado.

---

### Acción
**Para un niño:** Piensa en una pizza enorme (la empresa). Si la empresa tiene 100 pedazos y tú compras 1, eres dueño del 1% de la empresa. Ese pedazo se llama **acción**.

**Técnico:** Título de renta variable que representa una fracción del capital social de una empresa. El precio fluctúa según oferta y demanda en el mercado.

**Ejemplo en BVC:**  
- `ECOPETROL` → acción de Ecopetrol S.A.  
- `ISA` → acción de Interconexión Eléctrica S.A. (ISA)  
- `GEB` → acción del Grupo de Energía de Bogotá

---

### Nemotécnico
**Para un niño:** Es el apodo corto de una empresa en la bolsa. Como las personas tienen apodos: "Ecopetrol" tiene el apodo `ECOPETROL`. 

**Técnico:** Código alfanumérico único que identifica un activo dentro de un sistema bursátil. Equivalente al "ticker" en mercados anglosajones.

---

### OHLCV (Open, High, Low, Close, Volume)
**Para un niño:** Cada día que la bolsa abre, una acción tiene un viaje:  
- Empieza en un precio al abrir (Open)  
- Sube hasta un punto máximo (High)  
- Baja hasta un punto mínimo (Low)  
- Termina en un precio al cerrar (Close)  
- Y se intercambia una cantidad de veces (Volume)

**Técnico:** Conjunto de 5 métricas estándar que describen el comportamiento de precio de un activo en un período determinado (generalmente un día de negociación).

| Campo | Nombre en español | Descripción |
|---|---|---|
| `open` | Precio de apertura | Primer precio del día |
| `high` | Precio máximo | Mayor precio del día |
| `low` | Precio mínimo | Menor precio del día |
| `close` | Precio de cierre | Último precio del día |
| `volume` | Volumen | Total de acciones negociadas |

---

### Serie de tiempo financiera
**Para un niño:** Es como llevar un diario de cuánto pesaste cada día durante 5 años. La serie de tiempo financiera es ese diario, pero en lugar del peso, anotamos el precio de una acción cada día.

**Técnico:** Secuencia ordenada cronológicamente de observaciones de precios o retornos de un activo $\{P_t\}_{t=1}^{T}$.

---

### Retorno (o rendimiento)
**Para un niño:** Si compraste una acción por $100 y hoy vale $110, ganaste $10 — eso es el 10% de retorno. Es cuánto ganaste (o perdiste) en porcentaje.

**Técnico:** Variación porcentual del precio entre dos períodos:

$$r_t = \frac{P_t - P_{t-1}}{P_{t-1}} \times 100$$

O el retorno logarítmico (más usado en finanzas cuantitativas):

$$r_t = \ln\left(\frac{P_t}{P_{t-1}}\right)$$

---

### Volatilidad
**Para un niño:** Imagina dos personas: una camina derecho (poco volátil) y otra salta de un lado a otro (muy volátil). La volatilidad mide qué tan "saltarín" es el precio de una acción.

**Técnico:** Desviación estándar de los retornos de un activo en un período. Mide el riesgo o dispersión del precio:

$$\sigma = \sqrt{\frac{1}{N} \sum_{t=1}^{N}(r_t - \bar{r})^2}$$

---

### Índice bursátil
**Para un niño:** En vez de ver el precio de una sola acción, un índice mide cómo le va a todo un grupo de empresas al mismo tiempo. Es como el promedio de notas del salón de clases.

**Técnico:** Indicador estadístico compuesto que refleja el comportamiento de un conjunto de activos seleccionados según criterios de capitalización, liquidez u otro.

**Índices de la BVC:**
| Índice | Descripción |
|---|---|
| `MSCI COLCAP` | Las 20 acciones más líquidas de Colombia |
| `COLSC` | Small Caps colombianas |
| `COLIR` | Índice de renta variable total |
| `COLEQTY` | Índice de equidad |
| `COLTES` | Índice de bonos del gobierno TES |
| `COLIBR` | Índice del mercado monetario (IBR) |

---

### ETF (Exchange-Traded Fund)
**Para un niño:** Un ETF es como una canasta de frutas. En vez de comprar manzana, naranja y pera por separado, compras la canasta entera con un solo precio. La canasta sube o baja según todas las frutas que tiene adentro.

**Técnico:** Fondo de inversión cotizado en bolsa que replica el comportamiento de un índice subyacente. Se negocia en tiempo real como una acción.

**ETFs globales relevantes para este proyecto:**
| Símbolo | Nombre | Replica |
|---|---|---|
| `VOO` | Vanguard S&P 500 ETF | S&P 500 (500 mayores empresas EE.UU.) |
| `SPY` | SPDR S&P 500 ETF Trust | S&P 500 |
| `QQQ` | Invesco QQQ Trust | NASDAQ-100 (tecnología) |
| `CSPX` | iShares Core S&P 500 UCITS ETF | S&P 500 (mercado europeo) |
| `IVV` | iShares Core S&P 500 ETF | S&P 500 |

---

### Mercado bursátil / Bolsa de valores
**Para un niño:** Es como un mercado de frutas gigante, pero en vez de frutas se compran y venden acciones de empresas. La BVC es el mercado más importante de Colombia.

**Técnico:** Sistema organizado donde se negocian instrumentos financieros bajo reglas establecidas por el regulador (en Colombia: Superintendencia Financiera).

---

### Día bursátil (Trading day)
**Para un niño:** La bolsa no abre todos los días. Los domingos y festivos está cerrada. Un día bursátil es cuando la bolsa está abierta y se pueden hacer negocios.

**Técnico:** Día hábil en el que el mercado de valores está operativo. En Colombia: lunes a viernes, excepto festivos. En EE.UU.: lunes a viernes, excepto festivos americanos.

**Problema clave:** Los festivos colombianos y americanos son diferentes, por eso las series de tiempo pueden tener fechas distintas y hay que alinearlas.

---

### TES (Títulos de Tesorería)
**Para un niño:** Es como prestarle dinero al gobierno de Colombia. El gobierno te da un papel que dice "te devo X dinero en X años con X% de interés".

**Técnico:** Bonos de deuda pública emitidos por el Gobierno Nacional colombiano a través del Ministerio de Hacienda. Son el instrumento de renta fija más líquido del mercado colombiano.

---

### TRM (Tasa Representativa del Mercado)
**Para un niño:** Es el precio oficial del dólar en Colombia. Si la TRM es $4.000, significa que 1 dólar cuesta $4.000 pesos colombianos.

**Técnico:** Tasa de cambio oficial COP/USD calculada y publicada diariamente por la Superintendencia Financiera de Colombia, basada en las operaciones de contado del mercado cambiario.

---

### Calendario bursátil y desalineación temporal
**Para un niño:** Colombia y Estados Unidos tienen días festivos diferentes. Cuando Colombia está de vacaciones, EE.UU. sigue trabajando (y viceversa). Esto crea "huecos" en los datos cuando comparas las dos bolsas.

**Técnico:** Problema de alineación temporal entre series de activos de diferentes mercados. Se manifiesta como valores `NULL` o filas faltantes en fechas donde uno de los mercados estaba cerrado. Estrategias de manejo:
- **Forward fill:** usar el último valor conocido
- **Interpolación:** calcular un valor intermedio
- **Eliminación:** descartar fechas con datos incompletos

---

## 2. Términos del ETL

### ETL (Extract, Transform, Load)
**Para un niño:** Imagina que tienes un cuaderno (la web) con información escrita en desorden. Primero la copias (Extract), luego la organizas y corriges errores (Transform), y finalmente la guardas en una carpeta ordenada (Load).

**Técnico:** Pipeline de ingeniería de datos con tres fases:

```mermaid
flowchart LR
    subgraph E["📥 EXTRACT"]
        E1["Descargar datos\nde la fuente"]
    end
    subgraph T["🔧 TRANSFORM"]
        T1["Limpiar datos\nnulos/erróneos"]
        T2["Normalizar\nformatos"]
        T3["Alinear\ncalendarios"]
    end
    subgraph L["💾 LOAD"]
        L1["Insertar en\nPostgreSQL"]
    end
    E --> T
    T --> L
```

---

### Scraping (Web Scraping)
**Para un niño:** Es como si una robot leyera una página web por ti, copiara todos los números de una tabla, y te los entregara en una hoja de cálculo. La robot que usamos se llama Playwright.

**Técnico:** Técnica de extracción automatizada de datos desde páginas web mediante el control de un navegador (Playwright/Chromium) que navega, espera a que cargue el contenido dinámico y extrae el DOM.

---

### Playwright
**Para un niño:** Es un programa que puede controlar un navegador de internet automáticamente, como si alguien invisible estuviera usando la computadora.

**Técnico:** Biblioteca de automatización de navegadores (Chromium, Firefox, WebKit) para Node.js, desarrollada por Microsoft. Permite interacción programática con páginas web incluyendo JavaScript dinámico.

---

### Headless
**Para un niño:** Es como que el navegador trabaje "sin pantalla". Hace todo lo mismo, pero sin que aparezca la ventana del navegador. Ahorra recursos.

**Técnico:** Modo de ejecución del navegador sin interfaz gráfica (GUI). Reduce el uso de memoria y CPU. Se usa `headless: true` en producción.

---

### Pool de conexiones
**Para un niño:** Imagina que tienes 10 cajas de correo compartidas. En vez de ir a abrir y cerrar el buzón cada vez que mandas una carta, tienes 10 buzones siempre abiertos listos para usar. El pool es eso — conexiones a la base de datos listas para reutilizar.

**Técnico:** Conjunto de conexiones de base de datos pre-establecidas y reutilizables. Evita el costo de abrir/cerrar conexiones TCP en cada consulta. Configurado en `src/db/connection.js` usando `pg.Pool`.

---

### ON CONFLICT DO NOTHING
**Para un niño:** Si ya tienes guardado el precio de ECOPETROL del día 20/03/2026 y tratas de guardarlo de nuevo, simplemente lo ignora. No da error, no duplica.

**Técnico:** Cláusula SQL de PostgreSQL que ignora una inserción cuando viola una restricción `UNIQUE`. Garantiza idempotencia en el pipeline.

```sql
INSERT INTO stock_data (symbol, date, open, close, high, low, volume)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (symbol, date) DO NOTHING
```

---

### Cron / node-cron
**Para un niño:** Es como un despertador que, en vez de despertarte, ejecuta el programa automáticamente a la hora que le dices. Por ejemplo: "ejecuta el ETL todos los días a las 7 pm".

**Técnico:** Utilidad de programación de tareas basada en expresiones cron. `node-cron` implementa el estándar POSIX cron en Node.js.

**Formato de expresión cron:**
```
┌──────────── minuto (0-59)
│ ┌────────── hora (0-23)  
│ │ ┌──────── día del mes (1-31)
│ │ │ ┌────── mes (1-12)
│ │ │ │ ┌──── día de la semana (0-7)
│ │ │ │ │
* * * * *
```

**Ejemplo:** `0 19 * * 1-5` = todos los días de semana a las 7:00 PM (después del cierre del mercado colombiano a las 4:00 PM).

---

### Valores faltantes (NaN / NULL)
**Para un niño:** Imagina tu diario de precios y un día olvidaste anotar el precio. Hay un espacio vacío. Eso es un valor faltante. ¿Qué haces con él? Puedes dejarlo vacío, inventar un número parecido al anterior, o simplemente borrar ese día.

**Técnico:** Observaciones ausentes en una serie de tiempo. En JavaScript se representa como `NaN` (Not a Number); en SQL como `NULL`. Estrategias de tratamiento:
- **Eliminación:** `filter(r => !isNaN(r.open))` — simple pero pierde datos
- **Forward fill:** reemplazar con el último valor válido
- **Interpolación lineal:** $P_t = P_{t-1} + \frac{P_{t+1} - P_{t-1}}{2}$
- **Interpolación spline:** interpolación más suave para series largas

---

### Complejidad algorítmica (Notación Big O)
**Para un niño:** Imagina que tienes que buscar un nombre en una lista. Si la lista tiene 10 nombres tardas 10 segundos. Si tiene 1.000 nombres ¿cuánto tardas? Eso depende del algoritmo que uses.

**Técnico:** Medida del crecimiento del tiempo de ejecución o uso de memoria de un algoritmo en función del tamaño de la entrada $n$.

| Notación | Nombre | Ejemplo |
|---|---|---|
| $O(1)$ | Constante | Acceder a un elemento de un array por índice |
| $O(\log n)$ | Logarítmico | Búsqueda binaria |
| $O(n)$ | Lineal | Recorrer todos los elementos |
| $O(n \log n)$ | Lineal-logarítmico | Merge sort |
| $O(n^2)$ | Cuadrático | Comparar cada elemento con todos los demás |

**Relevancia en el ETL:** Al insertar $n$ filas con $m$ símbolos, la complejidad de la fase de carga es $O(n \cdot m)$. La limpieza con interpolación para series de $T$ períodos es $O(T)$ por símbolo.

---

## 3. Términos de la BVC (Bolsa de Valores de Colombia)

### Mercado local en línea
URL: `https://www.bvc.com.co/mercado-local-en-linea`

Secciones disponibles:
| Pestaña | Sub-pestañas | Datos disponibles |
|---|---|---|
| **Índices** | Accionarios, Renta fija, Mercado monetario | Valor hoy, Valor ayer, Variación |
| **Renta variable** | Mercado local, Mercado Global Colombiano | OHLCV completo por nemotécnico |
| **Renta fija** | Deuda pública segmento público/privado, Deuda corporativa | Volúmenes, cantidades, vencimientos |
| **Derivados** | Futuros, Opciones | Precios, contratos, Open Interest |
| **Divisas** | — | TRM y otras divisas |

### Contado
**Para un niño:** Cuando compras una acción "de contado" es como pagar en efectivo ahora mismo. Recibes la acción hoy (o al día siguiente).

**Técnico:** Tipo de operación bursátil donde la liquidación ocurre en T+2 (2 días hábiles después de la transacción). Es el tipo más común en renta variable.

### Repo
**Para un niño:** Es como empeñar algo. Vendes tu acción prometiendo recomprarla mañana a un precio un poquito más alto.

**Técnico:** Acuerdo de recompra (Repurchase Agreement). Operación simultánea donde se vende un título con el compromiso de recomprarlo a un precio predeterminado en una fecha futura. Instrumento de liquidez a corto plazo.

### TTV (Transferencia Temporal de Valores)
**Técnico:** Operación donde se transfiere temporalmente la propiedad de un título a cambio de una garantía, sin ser una venta definitiva.

### COLCAP
**Para un niño:** Es el "termómetro" de las bolsa colombiana. Si COLCAP sube, significa que en general las acciones colombianas están subiendo. Es como el promedio de los mejores estudiantes del salón.

**Técnico:** Índice de capitalización de la BVC que refleja las variaciones de los precios de las 20 acciones más liquidas cotizadas en la BVC. Base: 1,000 puntos en enero 2008.

### MSCI COLCAP (vs COLCAP)
**Técnico:** Versión del COLCAP calculada bajo la metodología MSCI (Morgan Stanley Capital International), se diferencia en los criterios de selección y ponderación de las acciones. Sirve como referencia para inversionistas internacionales.
