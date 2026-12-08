# Lotto Activo TV (Android TV / Google TV WebView Kiosco)

Aplicación nativa Android TV / Google TV en modo kiosco que muestra el sistema web de **Lotto Activo** desde tu servidor HTTPS a pantalla completa, con soporte de control remoto, reconexión automática y arranque al encender el televisor.

## Características incluidas

- **Pantalla completa inmersiva (16:9 horizontal)** sin barras del sistema y con `FLAG_KEEP_SCREEN_ON` para que el televisor nunca entre en suspensión ni protector de pantalla.
- **Compatible con Android TV, Google TV y TV Boxes** (`LEANBACK_LAUNCHER` + `LAUNCHER`, banner `320×180` e icono propios).
- **Inicio automático al encender el televisor** (`BootReceiver`, configurable desde el menú oculto).
- **Reconexión automática sin intervención**: si se cae el Wi-Fi o el servidor responde error, muestra una pantalla de espera y reintenta cada 10 segundos (y recarga al instante apenas vuelve Internet).
- **Cambio de URL sin recompilar el APK**: presiona el botón **Menú**, **Info**, **Ajustes** o **F2** en el control remoto para editar la URL HTTPS del servidor o forzar recarga.

## Controles con el control remoto (D-Pad)

| Botón del control | Acción |
| --- | --- |
| **OK / Enter** | Abre o selecciona en el menú de juegos |
| **Izquierda / Derecha** o **CH- / CH+** | Cambia directamente al juego anterior / siguiente |
| **Arriba / Abajo** | Navega el menú (si está abierto) o hace scroll en **Ganadores** |
| **Atrás** | Cierra el menú / animación / Monitor API; doble clic para salir del kiosco |
| **Menú / Info / Ajustes / F2** | Abre la ventana para cambiar la URL HTTPS del servidor y el arranque automático |

## Paso 1: Publicar el sistema web en HTTPS

Tienes dos opciones (ambas ya configuradas en el proyecto):

1. **Vercel (más rápido, HTTPS automático):** sube el repositorio a Vercel; `vercel.json` ya tiene el rewrite de `/lotto-api/*` → `https://lottoactivo.com/*`.
2. **VPS / Servidor propio con Nginx:** compila `npm run build`, sube `dist/` y usa `deploy/nginx.lotto-activo.conf` con Certbot SSL.

## Paso 2: Configurar tu URL y compilar el `.apk`

### Opción A — Con Android Studio (recomendado en Windows)
1. Abre la carpeta `android-tv/` en **Android Studio**.
2. Edita la URL por defecto en `android-tv/app/build.gradle.kts` (`configuredAppUrl`) o déjala y cámbiala luego desde el TV con el botón **Menú**.
3. En Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. El archivo quedará en `android-tv/app/build/outputs/apk/debug/app-debug.apk` (o `release` si lo firmas desde **Generate Signed APK**).

### Opción B — Por línea de comandos (con JDK 17 + Android SDK / plugin Android CLI)
```bash
cd android-tv
./gradlew assembleDebug -PAPP_URL=https://tu-dominio-lotto.com
```

## Paso 3: Instalar en Android TV / Google TV

- **Por pendrive USB:** copia el `.apk` a un USB, conéctalo al televisor e instálalo con un gestor de archivos (activando *"Instalar apps desconocidas"*).
- **Por red Wi-Fi con ADB** (activando *Depuración USB / inalámbrica* en el TV):
  ```bash
  adb connect IP_DEL_TV:5555
  adb install -r app/build/outputs/apk/debug/app-debug.apk
  ```
