# Panel de Vida: puesta en marcha

Lo haces una vez y tardas unos 30–40 minutos. Todo es gratis. Si quieres, hazlo conmigo en el chat: yo ejecuto los comandos y tú solo pegas claves y haces clic donde haga falta.

Cómo funciona:

```
Redmi Watch → Mi Fitness ─┐
Hevy ──────────────────────┴→ Health Connect → HC Webhook (Android) ─┐
Strava (API gratis, cada hora) ──────────────────────────────────────┤
Banco imagin → Enable Banking (gratis, uso personal, cada 6 h) ──────┤
                                                                  ▼
  App (Mac + Android, GitHub Pages)  ⇄  Supabase (base de datos en tiempo real + funciones)
                                                                  │
                                         Gemini (gratis): comidas y resumen mensual
                                         pg_cron: avisos cada 5 min, Strava cada hora, resumen el día 1
```

---

## 1. Supabase (base de datos)

1. Crea una cuenta en <https://supabase.com> y un proyecto nuevo (**New project**), región *West EU* o *Central EU*. Guarda la contraseña de la base de datos.
2. **SQL Editor → New query**: pega el contenido de [supabase/schema.sql](supabase/schema.sql) y pulsa **Run**.
3. **Project Settings → API**: copia la **Project URL** y la clave **anon / publishable**, y pégalas en [docs/config.js](docs/config.js).

## 2. Tu cuenta en la app

1. Abre la app (paso 6, o en local) y pulsa **Crear cuenta** con tu email y una contraseña.
2. Si Supabase te pide confirmar el email, confírmalo y entra.
3. En Supabase, **Authentication → Users**: copia tu **User UID**. Es tu `OWNER_USER_ID`.
4. **Authentication → Sign In / Providers → Email**: desactiva **Allow new users to sign up** para que nadie más pueda registrarse.

## 3. Claves

| Clave | De dónde sale |
|---|---|
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey> → *Create API key* (plan gratuito, sin tarjeta). |
| `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` | Comando `npx web-push generate-vapid-keys`. La pública también va en `docs/config.js`. |
| `INGEST_KEY` y `CRON_SECRET` | Dos contraseñas aleatorias: comando `openssl rand -hex 24`, una vez para cada una. |
| `STRAVA_CLIENT_ID` y `STRAVA_CLIENT_SECRET` | <https://www.strava.com/settings/api> → crea una app (nombre: Panel de Vida; web y *Authorization Callback Domain*: `TU_USUARIO.github.io`). El Client ID también va en `docs/config.js`. |
| `EB_APP_ID` y `EB_PRIVATE_KEY` | Paso 9 (Enable Banking). |
| `BANK_NAME` | `imagin`. Si no lo encuentra, el error de la app te dice los nombres exactos disponibles. |
| `TZ_NAME` | Tu zona horaria: `Europe/Madrid`, o `Atlantic/Canary` si vives en Canarias. |

La clave privada VAPID, la de Gemini, `INGEST_KEY` y `CRON_SECRET` **no van nunca en `docs/`** (esa carpeta se publica). Solo se guardan como secretos de Supabase.

## 4. Funciones en la nube

Lo primero es entrar en Supabase desde la terminal. Se abre el navegador para que inicies sesión:

```bash
npx supabase login
```

Después subes las tres funciones. Sustituye `TU_PROYECTO` por el ID de tu proyecto, que es lo que va antes de `.supabase.co` en la URL:

```bash
npx supabase functions deploy health-ingest ai reminders strava bank --project-ref TU_PROYECTO --no-verify-jwt --use-api
```

Por último guardas los secretos, con tus valores del paso 3:

```bash
npx supabase secrets set --project-ref TU_PROYECTO OWNER_USER_ID=... INGEST_KEY=... CRON_SECRET=... GEMINI_API_KEY=... VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... STRAVA_CLIENT_ID=... STRAVA_CLIENT_SECRET=... EB_APP_ID=... EB_PRIVATE_KEY="$(cat clave-enable-banking.pem)" BANK_NAME=imagin TZ_NAME=Europe/Madrid
```

`--no-verify-jwt` es correcto aquí: cada función comprueba su propia clave (la sesión de la app, `INGEST_KEY` o `CRON_SECRET`).

## 5. Tareas automáticas (avisos y resumen mensual)

1. **Database → Extensions**: activa `pg_cron` y `pg_net`.
2. **SQL Editor**: pega [supabase/cron.sql](supabase/cron.sql), cambia `TU_PROYECTO` y `TU_CRON_SECRET`, y pulsa **Run**.

## 6. Publicar la app (GitHub Pages)

1. En GitHub crea un repositorio **público** llamado `panel-de-vida`. GitHub Pages gratis exige que sea público; tus datos no se ven, porque viven en Supabase protegidos por tu login.
2. Sube esta carpeta al repositorio.
3. En el repositorio, **Settings → Pages → Branch: `main`, carpeta `/docs`** → **Save**.
4. Al minuto tendrás la app en `https://TU_USUARIO.github.io/panel-de-vida/`.

## 7. Instalarla como app

- **Mac (Chrome)**: abre la URL, pulsa el icono de instalar en la barra de direcciones y luego **Instalar**. Queda en el Dock y en Launchpad.
- **Mac (Safari)**: menú **Archivo → Añadir al Dock**.
- **Android (Chrome)**: abre la URL y ve a **⋮ → Añadir a pantalla de inicio → Instalar**.
- En **cada** dispositivo, entra en **Tareas** y pulsa **🔔 Activar notificaciones en este dispositivo**.

## 8. Datos del reloj, Hevy y Strava automáticos

1. **Mi Fitness** (Android): **Perfil → Añadir cuentas de terceros → Health Connect**, y permite todo (pasos, sueño, frecuencia cardiaca, ejercicio).
   **Hevy**: **Perfil → ⚙ → Integraciones → Health Connect**, y permite escribir entrenamientos.
   **Carreras y paseos del reloj**: Mi Fitness no los pasa a Health Connect. Truco gratis: en **Mi Fitness → Perfil → Añadir cuentas de terceros → Strava** (cuenta gratuita), y en la app de **Strava → Tú → ⚙ → Gestionar apps y dispositivos → Health Connect**, permite todo. Strava los manda a Health Connect con tiempo y distancia (solo actividades con GPS).
2. Instala **HC Webhook**: gratis desde GitHub (https://github.com/mcnaveen/health-connect-webhook/releases, archivo `app-foss-release.apk`; en Google Play es de pago) y dale permiso de lectura de *Pasos, Sueño, Frecuencia cardiaca en reposo y Ejercicio*.
3. Añade un webhook:
   - En la pestaña **Webhooks**, pega en **New Webhook URL**: `https://TU_PROYECTO.supabase.co/functions/v1/health-ingest?key=TU_INGEST_KEY` y pulsa **Add Webhook**.
   - En **Home**: modo **Interval**, 60 min, y **Save configuration**.
4. **Ajustes de Android → Apps → HC Webhook → Batería → Sin restricciones**, y lo mismo para Mi Fitness. Xiaomi cierra las apps en segundo plano si no lo haces.
5. Pulsa **Sync now** en HC Webhook y comprueba que aparecen tus pasos y tu sueño en **Hoy**.

6. **Strava (opcional, solo con suscripción de Strava):** desde junio de 2026 Strava exige suscripción para crear una app de su API. Sin ella no hace falta: las carreras grabadas con el reloj ya llegan por Health Connect. Si la tienes: crea la app, pon el Client ID en `config.js` y el secreto en Supabase, y en la app pulsa **Salud → Conectar Strava**. Desde entonces se sincroniza cada hora, y también con el botón **↻ Strava**.

Hábitos automáticos: **Caminar 6.000 pasos** se marca solo con los pasos del reloj, y **Moverme 30 min** con 30 min de entreno en el día.

Una carrera que llega dos veces (por el reloj y por Strava) se une en una sola, porque empiezan a la misma hora. Distancia y tiempo salen del reloj, que es más preciso, y el nombre sale de Strava. Si corriges un entreno con ✎, la sincronización ya no lo cambia.

---

## 9. Banco automático (Enable Banking, gratis para uso personal)

1. Crea una cuenta en <https://enablebanking.com>. En el **Control Panel**, entra en **Applications → Register new application**:
   - Environment: **Production**.
   - Redirect URL: `https://TU_USUARIO.github.io/panel-de-vida/`
   - Marca la opción de generar la clave en el navegador y **descarga el `.pem`**. Si el archivo empieza por `BEGIN RSA PRIVATE KEY`, conviértelo con `openssl pkcs8 -topk8 -nocrypt -in clave.pem -out clave-enable-banking.pem`.
   - Copia el **Application ID** (`EB_APP_ID`).
2. En la aplicación, pulsa **Activate by linking accounts** y vincula tu cuenta de imagin. Esto la deja en **modo restringido gratuito**: solo puede leer tus propias cuentas.
3. Guarda los secretos del paso 4 (`EB_APP_ID`, `EB_PRIVATE_KEY`, `BANK_NAME`) y despliega la función `bank`.
4. En la app, ve a **Finanzas → 🏦 Conectar banco**. Te lleva a imagin para autorizar y vuelve con tus movimientos.
5. Los movimientos se actualizan cada 6 horas. Cada uno se categoriza solo (supermercado, restaurantes…) y puedes cambiar la categoría con el desplegable.

Por normativa europea el permiso del banco caduca (normalmente a los 90–180 días). 5 días antes te llega un recordatorio. Para renovarlo pulsas **Renovar** en Finanzas.

## 10. Carátulas de películas (opcional, gratis)

Las series encuentran su carátula solas (TVmaze, sin clave). Para las **películas** hace falta una clave gratuita de TMDB:

1. Crea una cuenta en <https://www.themoviedb.org>. En **Ajustes → API**, pide una clave de tipo "Developer" (uso personal).
2. Copia la **API Key (v3)** en `docs/config.js`: `TMDB_API_KEY = '...'`.

Sin la clave, puedes pegar la URL de la carátula al añadir la película, y si no pones nada aparece un dibujo neón.

## 11. Una copia para otra persona (por ejemplo, tu hermana)

Cada persona tiene **su propia app y su propia nube**: nadie ve los datos del otro y todo lo automático (reloj, banco, Strava, resumen) funciona con sus cosas.

1. Ella crea una cuenta en GitHub, entra en tu repositorio `panel-de-vida` y pulsa **Fork**. Así tiene una copia en `https://SU_USUARIO.github.io/panel-de-vida/`.
2. En su copia activa **Settings → Pages** igual que en el paso 6.
3. Sigue esta guía desde el paso 1 con **sus propias cuentas y claves**: su proyecto de Supabase, su clave de Gemini, su Strava y su banco.
4. En su `docs/config.js` pone **sus** valores de Supabase (y de Strava/TMDB si los usa), sustituyendo los tuyos.
5. Dentro de la app, en **⚙ Ajustes**, elige su color, sus metas de lectura y pasos, y sus categorías del calendario.

Si más adelante mejoras tu app, ella puede traer los cambios con el botón **Sync fork** de GitHub. Eso no toca sus datos.

## Probar en local

Con `docs/config.js` vacío, la app arranca en **modo demo**, con datos de ejemplo guardados en tu navegador. Para ejecutar los tests:

```bash
node --test test/
```
