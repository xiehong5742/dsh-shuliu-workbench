# 数流工坊 (Shuliu Workbench) — Editor local de flujos de trabajo de datos

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

数流工坊 es un editor local de flujos de trabajo de datos de código abierto, y también un complemento Cordis de DeepSeek Harness. Las fuentes de datos, la limpieza, la agregación y los gráficos se representan mediante nodos en un lienzo. Los usuarios pueden arrastrar, conectar y configurar los pasos primero, y luego ejecutar el flujo completo o un nodo específico.

## Inicio local

Requiere Node.js 22.12+. Ejecute los siguientes comandos después de acceder al directorio raíz del código fuente.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Abra [数流工坊](http://127.0.0.1:4317). El primer inicio muestra un ejemplo que va desde los pedidos de venta hasta un gráfico de comparación regional. Puede hacer clic en «Nuevo» en la parte superior para guardar un lienzo en blanco.

El workbench solo escucha en `127.0.0.1`. Use `npm.cmd start -- --port 4320 --data C:\Data\shuliu` para especificar el puerto y el directorio de datos. Cada instancia en ejecución debe utilizar un directorio de datos independiente.

En modo independiente, puede configurar `DEEPSEEK_API_KEY` mediante variables de entorno o el archivo `.env` en la raíz del proyecto. `DEEPSEEK_MODEL` usa `deepseek-v4-flash` por defecto. Las llamadas al modelo solo envían el objetivo, los requisitos de los pasos, los nombres de campo y los parámetros de operación previos necesarios. Las filas de datos de los archivos permanecen en local.

## Instalación en DeepSeek Harness

La instalación utiliza el formato nativo de paquete combinado `dsh`. Ejecute los siguientes comandos en el directorio que contiene el paquete de lanzamiento. Puede reemplazar `web` por el nombre del perfil compatible que utilice.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Si el `dsh.cmd` incluido con la versión de escritorio de Windows no está en PATH, puede invocarlo directamente. Por ejemplo, ejecute los siguientes comandos en PowerShell.

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Seleccione «数流工坊» en la barra lateral de Harness. Si la barra lateral no tiene suficiente espacio, puede acceder a través de «Más». El comando local `/shuliu` también devuelve la dirección del workbench. Puede abrir directamente el [workbench iniciado por Harness](http://127.0.0.1:4318). La herramienta del modelo se denomina `shuliu_workbench`; al pasar `goal`, genera un enlace a un borrador que puede revisarse.

El complemento utiliza las credenciales de modelo configuradas a través del servicio LLM de Harness. El adaptador predeterminado es `deepseek-official` y el modelo es `deepseek-v4-flash`. Antes del inicio, puede configurar `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT` o `SHULIU_DATA_DIR`. En modo Harness, el directorio de datos predeterminado es `DSH_HOME/shuliu-workbench`.

Use `dsh --profile web --dump-config` para inspeccionar la capa del complemento `shuliu-workbench`. Referencia del framework: [Documentación de empaquetado de complementos de DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## Paquetes de lanzamiento y documentación

Descargue el paquete de instalación desde [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2):

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **Versión recomendada**. Incluye la interfaz precompilada y todas las dependencias de producción con versiones fijas; no requiere compilar la interfaz ni un mercado de complementos adicional.
- `dsh-shuliu-workbench-0.1.2.tgz` — Versión estándar.

Consulte [INSTALL.md](INSTALL.md) para los pasos detallados de instalación, el método de verificación SHA-256 y las notas de compatibilidad. Los términos de licencia están en [LICENSE](LICENSE) y el historial de cambios de versiones en [CHANGELOG.md](CHANGELOG.md).

## Forma de uso

1. Haga clic en «Añadir fuente de datos» en la biblioteca de nodos y seleccione un archivo local UTF-8 CSV, TSV, JSON o XLSX, o introduzca una URL pública de datos HTTPS. En XLSX puede elegir la hoja de cálculo; por defecto se lee la primera. JSON admite matrices de objetos, así como matrices de objetos envueltas en `rows` o `data`. El límite por entrada es de 10 MB, 50,000 filas y 200 columnas.
2. Arrastre los nodos en el lienzo. Arrastre el punto de salida derecho hasta el punto de entrada izquierdo de otro nodo. Cada puerto de entrada acepta una conexión; los nodos de asociación con doble entrada usan dos puertos para conectar las tablas izquierda y derecha, respectivamente. Haga clic en una conexión para desconectarla.
3. Añada pasos de negocio desde la biblioteca de nodos. Puede escribir primero el requisito y guardarlo, y después conectar los datos y configurar el código. También puede introducir el objetivo final, seleccionar «Descomponer objetivo con IA» y, tras revisar el borrador, «Aplicar al lienzo». La orquestación completa genera una nueva versión del flujo de trabajo. Los nodos no referenciados por el borrador pueden consultarse en la versión original.
4. Haga clic en un nodo para ver su descripción de negocio, el requisito original, el código de implementación y la versión. El panel de código muestra un programa JSON ejecutable. El motor de ejecución interpreta las operaciones y parámetros validados. Los nodos de negocio con código vacío pueden conservarse como borrador; durante la ejecución se indicará que están pendientes de configuración.
5. Use «Ejecutar este nodo» para ejecutar el paso seleccionado y sus nodos previos, o «Ejecutar flujo de trabajo» para ejecutar el lienzo completo. Cada nodo ejecutado correctamente permite previsualizar una tabla o un gráfico y exportar el CSV completo. La vista previa de tabla muestra las primeras 200 filas; los gráficos trazan un máximo de 50 registros válidos.

## Versiones y trazabilidad de datos

- **Versión del flujo de trabajo** registra el objetivo, la posición de los nodos, las referencias a versiones de pasos y las conexiones. A través de «Historial de versiones» puede previsualizar lienzos históricos y sus ejecuciones correspondientes; una restauración genera una nueva versión del flujo de trabajo. Las versiones que solo cambian la disposición y no afectan la ejecución permiten consultar la ejecución original; el área de resultados conserva el número de versión original del flujo de trabajo.
- **Versión de paso** conserva el requisito original del nodo y cada modificación guardada. Cada versión incluye el requisito, la descripción de negocio, el programa de implementación, el origen, la versión de la aplicación y la marca de tiempo. Puede restaurarse individualmente como una nueva versión de paso. El workbench no guarda en disco las conversaciones con el modelo ni los borradores no aplicados.
- **Registro de ejecución** vincula la versión del flujo de trabajo, la versión del paso, la versión del motor de ejecución y SHA-256. Cada nodo registra la implementación, las entradas previas y el valor de verificación del resultado. Al importar una fuente de datos se guarda una instantánea inmutable; una reimportación o sustitución genera una nueva versión del nodo. Los resultados de ejecuciones originales pueden consultarse por versión histórica o por número de ejecución.
- **Publicación de la aplicación** se marca mediante `package.json`, `CHANGELOG.md` y la etiqueta Git `vX.Y.Z`. El nombre del archivo del paquete de instalación incluye la misma versión. Tras la aceptación, actualice la versión con `npm version patch|minor|major` y cree la etiqueta de lanzamiento. El repositorio de código fuente puede volver al lanzamiento inicial con `git switch --detach v0.1.0`; usar el `.tgz` archivado correspondiente permite revertir el complemento de Harness. Antes de revertir, haga una copia de seguridad del directorio de datos y compruebe `release.format`. Los datos de instantánea de versión no incluyen binarios históricos de la aplicación. Durante la ejecución se utiliza la versión instalada actual.

El directorio de datos local contiene `project.json`, `data/` y `results/`. Tras detener el workbench, puede copiarlo por completo para hacer una copia de seguridad. La versión actual utiliza un único proyecto y un modelo que se ejecuta localmente. Las fuentes de datos deben importarse como instantáneas tabulares. Las bases de datos y los conectores de actualización continua pueden añadirse mediante la capa de fuentes de datos.

## Desarrollo y publicación

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

Para el desarrollo, ejecute primero `npm.cmd start` y luego use `npm.cmd run dev` para iniciar el servicio Vite con un proxy de API local. Los puntos de entrada de la implementación son `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs` y `plugin.mjs`.

El diseño del modelo de flujo de trabajo, los nodos de operación y el editor se basó respectivamente en [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base) y [KNIME workbench](https://github.com/knime-oss/knime-workbench). La implementación se escribió de forma independiente y se publica bajo la licencia Apache-2.0.
