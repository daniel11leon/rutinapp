# RutinApp 💪

App de fitness para llevar el control de tus ejercicios. Es una **PWA** (HTML + CSS + JavaScript puro, sin dependencias): funciona en el navegador del PC y del celular, se puede **instalar** como app y trabaja **sin conexión**.

## Qué incluye

- **Rutina semanal por días** (Lunes Push, Martes Pull, Miércoles Piernas, Jueves Push, Viernes Pull + core; **sábado y domingo de descanso**), pensada para entrenar en casa con barra, mancuernas, banco plano/inclinable y elíptica-bici.
- **Pesas con progresión**: cada ejercicio guarda su peso actual, series y rango de repeticiones. Anotas peso y repeticiones por serie y, cuando completas todas las series en el tope del rango, la app te avisa **“Sube a X kg”** (doble progresión).
- **Cardio**: elíptica-bici a ritmo constante o por intervalos (lunes 15 min de intervalos, miércoles y viernes 20 min suaves), con minutos y calorías estimadas.
- **Rachas que respetan el descanso**: los días sin ejercicios programados (sábado y domingo) no cortan la racha.
- **Perfil**: nivel (principiante / medio / experto), sexo, edad, peso, estatura e **IMC** con categoría, rango de peso saludable y gasto basal. El nivel ajusta el cardio, los ejercicios de peso corporal, el descanso, las repeticiones en reserva y las metas de logros (con IMC ≥ 30 baja la carga de los ejercicios de impacto).
- **Ejercicios**: agrega, edita (peso, series, días, equipo), activa/desactiva y elimina; los predeterminados se pueden restaurar.
- **Logros** diarios, semanales, mensuales, rachas y totales (incluye “sube el peso” y “cardio al día”), con barras de progreso, avisos y confeti.
- **Progreso**: calorías de 7 días, avance de fuerza (kg), calendario del mes, gráfica de peso corporal e IMC.
- **Sincronización** con Google Sheets (`DataRutinapp`) mediante Google Apps Script.

## Estructura

```
index.html              Pantalla principal
css/style.css           Estilos (modo claro/oscuro automático)
js/logic.js             Lógica pura: niveles, IMC, logros, rachas
js/app.js               Interfaz y sincronización
sw.js                   Service worker (modo sin conexión)
manifest.webmanifest    Datos de instalación
icons/                  Iconos de la app
apps-script/Code.gs     Código para pegar en Google Apps Script
```

## Probar en local

Los service workers necesitan http (no `file://`). Desde esta carpeta:

```
python -m http.server 8080
```

y abre http://localhost:8080

## Publicar en GitHub Pages

1. Crea un repositorio nuevo (por ejemplo `rutinapp`) y sube **el contenido de esta carpeta**.
2. En GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En un par de minutos queda en `https://TU-USUARIO.github.io/rutinapp/`.
4. En el celular ábrela con Chrome y elige **Instalar app / Añadir a pantalla de inicio**.

> Al publicar cambios, sube también el número de `CACHE` en `sw.js` (`rutinapp-v2`, …) si quieres forzar la actualización.

## Sincronizar con Google Sheets (DataRutinapp)

1. Crea una hoja de cálculo de Google llamada **DataRutinapp**.
2. Dentro de ella: **Extensiones → Apps Script**. Borra el código y pega el contenido de `apps-script/Code.gs`.
3. Cambia `TOKEN` por una frase larga y secreta (la misma irá en la app).
4. Ejecuta la función `setup` una vez (botón ▶) y acepta los permisos. Se crean las pestañas `Perfil`, `Ejercicios`, `Registros` y `Peso` (en `Ejercicios`, la columna `dias` usa 0 = lunes … 6 = domingo).
5. **Implementar → Nueva implementación → tipo Aplicación web**: *Ejecutar como: Yo* y *Quién tiene acceso: Cualquier persona*. Copia la URL que termina en `/exec`.
6. En la app: **Perfil → Sincronizar con Google Sheets**, pega la URL y el token, y pulsa **Sincronizar ahora**.

Si ya habías ejecutado una versión anterior del script, las pestañas se reinician con las columnas nuevas y la app vuelve a enviar todo en la siguiente sincronización.

Después de cambiar el código del script debes crear una **nueva versión** de la implementación (Implementar → Administrar implementaciones → editar → Nueva versión).

La URL y el token se guardan solo en el navegador de cada dispositivo (no están en el repositorio). Al cambiar algo, la app sincroniza sola unos segundos después; si hay conflicto gana la edición más reciente.


## Imágenes guía de ejercicios
Cada ejercicio tiene un pictograma propio (`img/ejercicios/*.svg`: posición 1 → 2, músculo en naranja) y 3 consejos de técnica, visibles al abrir el ejercicio. Los ejercicios personalizados muestran un icono genérico según el equipo. Los dibujos son originales y se regeneran con `python tools/generar_imagenes.py img/ejercicios`.
