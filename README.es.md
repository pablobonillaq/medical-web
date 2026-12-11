[English](README.md) | **Español**

# Medical Web

[![CI](https://github.com/pablobonillaq/medical-web/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/pablobonillaq/medical-web/actions/workflows/ci.yml)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=pablobonillaq_medical-web&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=pablobonillaq_medical-web)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=pablobonillaq_medical-web&metric=coverage)](https://sonarcloud.io/summary/new_code?id=pablobonillaq_medical-web)

Cliente web de [Medical API](https://github.com/pablobonillaq/medical-api): agenda de citas, expediente clínico, archivos y chat con la recepción de la clínica, para pacientes, médicos, recepción y administradores. Accesible, en español e inglés, con tema claro y oscuro.

> **Estado:** en desarrollo. Fases 1 a 13 completadas (configuración base, sistema de diseño, idiomas y estructura, capa de datos, autenticación, páginas públicas, área del paciente, recepción, área del médico, expediente clínico, chat con recepción, administración, preparación del despliegue). Lista para desplegarse en la plataforma que se elija (ver [Despliegue](#despliegue)).
> Proyecto de portfolio. Todos los datos de prueba son **ficticios**.

## Funcionalidades

- [x] Tema claro, oscuro o el del sistema, sin parpadeo al cargar
- [x] Librería de componentes con variantes tipadas, documentada en Storybook
- [x] Español e inglés (`/es`, `/en`), con el idioma elegido según el navegador o la última visita
- [x] Inicio de sesión, registro de pacientes y cierre de sesión; rutas protegidas por rol desde el servidor; aviso antes de que venza la sesión
- [x] Páginas públicas: inicio, servicios y médicos, leídos de la API y en caché para todos
- [x] Pacientes: reservar, cancelar, reprogramar y confirmar citas; ver quién abrió su expediente
- [x] Recepción: búsqueda de pacientes, pacientes sin cuenta, reservas para un paciente, agenda del día
- [x] Médicos: agenda, horario semanal y días libres, asistencia
- [x] Expediente clínico: antecedentes, notas SOAP con correcciones, archivos
- [x] Chat en tiempo real entre pacientes y recepción, con lo que hay sin leer en el encabezado
- [ ] Administración: usuarios, servicios, médicos y registro de auditoría
- [ ] Accesibilidad: con WCAG 2.2 AA como meta (ver [Accesibilidad](#accesibilidad))

## Tecnologías

- **Framework:** Next.js 16 (App Router, Cache Components), React 19, TypeScript
- **Estilos:** Tailwind CSS 4, con tokens de diseño en variables CSS
- **Idiomas:** rutas internacionalizadas de Next.js (`app/[lang]`, `next/root-params`, Proxy) y diccionarios tipados, sin librería de i18n
- **Estado:** Redux Toolkit (un store por carga de página, hooks tipados, thunks) y redux-saga para los flujos de larga duración
- **Tiempo real:** Socket.IO (socket.io-client), por el mismo origen que la app, con la cookie de sesión
- **Validación:** Zod
- **Pruebas:** Vitest, Testing Library, MSW (API simulada), redux-saga-test-plan y cobertura con V8; Playwright con axe en Chromium, Firefox, WebKit y una vista de celular; Lighthouse CI
- **Calidad de código:** ESLint y Prettier
- **CI:** GitHub Actions y SonarQube Cloud
- **Librería de componentes:** class-variance-authority y tailwind-merge, documentada en Storybook con revisiones de accesibilidad (axe)

## Requisitos

- Node.js 22 o posterior
- npm
- [Medical API](https://github.com/pablobonillaq/medical-api) corriendo en local (puerto 3000)

## Instalación

```bash
git clone <url-del-repositorio>
cd medical-web
npm install
cp .env.example .env   # API_URL apunta a la API en el puerto 3000
npm run dev
```

Abre `http://localhost:3001`: redirige a `/es` o `/en` (ver [Idiomas](#idiomas)). La API se queda en el puerto 3000, así que las dos corren al mismo tiempo.

El navegador nunca llama a la API directamente: el servidor de Next.js reenvía las peticiones a `/api/...` hacia `API_URL` (por ejemplo, `/api/health` → `http://localhost:3000/health`). Web y API comparten un solo origen, así que no hace falta CORS y la cookie httpOnly de sesión de la API funciona tal cual.

## Variables de entorno

| Variable   | Descripción                                                                                                              | Ejemplo                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| `API_URL`  | Dónde corre la API de Express. Solo la usa el servidor de Next.js (`/api/*`)                                             | `http://localhost:3000` |
| `SITE_URL` | Dónde abren la app los visitantes: la dirección del sitemap, de `robots.txt` y de los enlaces absolutos de los metadatos | `http://localhost:3001` |

Las variables se validan con Zod al iniciar la app (`src/config/env.ts`): un valor incorrecto la detiene con un mensaje claro.

## Scripts

| Comando                   | Descripción                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `npm run dev`             | Inicia el servidor de desarrollo en el puerto 3001                                           |
| `npm run build`           | Genera el build de producción                                                                |
| `npm start`               | Sirve el build de producción en el puerto 3001                                               |
| `npm run typecheck`       | Genera los tipos de las rutas y revisa los tipos                                             |
| `npm run lint`            | Revisa el código con ESLint                                                                  |
| `npm run format`          | Formatea el código con Prettier (y ordena las clases de Tailwind)                            |
| `npm run check`           | Ejecuta typecheck, lint, la revisión de formato y las pruebas                                |
| `npm test`                | Ejecuta las pruebas                                                                          |
| `npm run test:watch`      | Ejecuta las pruebas en modo watch                                                            |
| `npm run test:coverage`   | Ejecuta las pruebas y genera el reporte de cobertura (`coverage/`)                           |
| `npm run test:e2e`        | Genera el build y ejecuta las pruebas end-to-end con Playwright                              |
| `npm run test:e2e:ui`     | Abre la interfaz de Playwright para correr y depurar pruebas e2e                             |
| `npm run lighthouse`      | Corre Lighthouse CI sobre el build de producción (antes `npm run build`)                     |
| `npm run fake-api`        | Inicia un sustituto de la API en el puerto 3000 (salud, registro, inicio y cierre de sesión) |
| `npm run storybook`       | Abre Storybook en el puerto 6006                                                             |
| `npm run build-storybook` | Genera el sitio estático de Storybook (`storybook-static/`)                                  |

## Despliegue

La app y la API son dos servicios, pero los visitantes solo abren la app: sirve las páginas y reenvía `/api/*` a la API, incluido el Socket.IO del chat. La API puede quedarse en una red privada y no necesita CORS. Sirve cualquier plataforma que corra Node.js 24 (un PaaS, contenedores o un servidor propio); la parte de la API está en [su README](https://github.com/pablobonillaq/medical-api/blob/master/README.es.md#producción).

```bash
npm ci
npm run build   # con API_URL y SITE_URL ya definidas: ver abajo
npm start       # puerto 3001; donde la plataforma elige el puerto: npx next start --port $PORT
```

- **Variables en el build:** los rewrites de `/api`, el sitemap, `robots.txt` y `metadataBase` se generan en `npm run build`, así que `API_URL` y `SITE_URL` deben estar definidas antes del build, no solo al iniciar. Cambiar cualquiera de las dos implica volver a generar el build.
- **`API_URL`:** la dirección privada de la API cuando la plataforma tiene una (más rápida, y la API no queda expuesta); si no, su dirección pública https.
- **`SITE_URL`:** la dirección pública https que usan los visitantes, por ejemplo `https://clinica.example`.
- **HTTPS:** la plataforma lo termina delante de la app. La API, con `NODE_ENV=production`, marca la cookie de sesión como `Secure`, así que la app debe servirse por https.
- **La IP del visitante en la API:** la app reenvía el encabezado `X-Forwarded-For` que escribe el proxy de la plataforma, sin agregarle nada. Con un proxy delante de la app, define `TRUST_PROXY=1` en la API, para que los límites de peticiones y el registro de accesos vean la IP de cada visitante; con `0`, todos compartirían la de la app.
- **Chat en vivo:** Socket.IO pasa por el mismo rewrite. Si la plataforma no deja pasar WebSockets, usa long polling y sigue funcionando.
- **Revisiones después de desplegar:** `/api/health` (la API y su base de datos a través de la app), `/robots.txt`, `/sitemap.xml`, iniciar sesión y un mensaje en el chat.

## Pruebas

Las pruebas usan **Vitest** con **Testing Library** y están junto al código que prueban (`*.test.ts(x)`). Los componentes se buscan por su rol y su nombre accesible, igual que los encuentra un lector de pantalla. Las peticiones a la API las responde **MSW** (`mocks/`), que intercepta `fetch` con respuestas con la misma forma que la API real; una petición sin respuesta hace fallar la prueba, así ninguna prueba llega a un servidor real.

La cobertura se mantiene en **100 %** de líneas, ramas, funciones y sentencias, y `npm run test:coverage` falla si alguna baja. Los Server Components `async` se esperan con `await` y se renderiza su resultado, con `next/root-params` y `next/navigation` simulados. Se mantienen delgados (cargan datos y pasan props), y la lógica vive en funciones y componentes que sí se pueden probar (ver [ADR 0004](docs/adr/0004-testing-strategy.md)).

### Pruebas end-to-end y de accesibilidad

Lo que jsdom no puede revisar corre en navegadores reales con **Playwright** (`e2e/`), contra el build de producción: las redirecciones del Proxy, el estado 404, el foco real del teclado, el tema antes del primer pintado y el diseño a 320 px de ancho. Además, **axe** revisa cada página con las reglas A y AA de WCAG 2.2, en los dos temas y los dos idiomas. Corren en Chromium, Firefox, WebKit (el motor de Safari) y una vista de celular.

```bash
npx playwright install   # una vez: descarga los navegadores
npm run test:e2e         # genera el build, lo inicia en el puerto 3001 y corre las pruebas
```

Playwright también inicia un sustituto de la API de Express en el puerto 3000 (`scripts/fake-api.mjs`), así las pruebas no necesitan base de datos. Siempre es este sustituto, con su cuenta ficticia, así que el puerto 3000 debe estar libre (detén antes la API real). Si `npm run dev` ya está corriendo en el puerto 3001, las pruebas lo usan en lugar de generar el build. El reporte HTML queda en `playwright-report/` (`npx playwright show-report`).

**Problema conocido:** el Firefox que instala Playwright se cae ("Page crashed") mientras axe revisa páginas con sesión: primero la de agendar, luego Mis citas, la de cambiar fecha u hora y el perfil, una distinta en cada corrida. Ocurrió sin importar cómo se llegara a la página ni qué reglas de axe se usaran, y no se pudo acotar más sin un Firefox local y su volcado de error. Mientras tanto, `expectNoAccessibilityViolations` (`e2e/helpers.ts`) omite axe en Firefox en las páginas con sesión; las páginas sin sesión sí se revisan en Firefox, y Chromium, WebKit y la vista móvil revisan todas. `src/app/globals.test.ts` comprueba el contraste de cada par de colores.

### Lighthouse

**Lighthouse CI** mide `/es`, `/en`, `/es/services` y `/es/doctors` sobre el build de producción, tres veces cada una, y falla si una puntuación baja del mínimo (`lighthouserc.json`): accesibilidad **100**, buenas prácticas 95, SEO 90 y rendimiento 90 (la ejecución mediana, con un perfil de celular con red y CPU limitadas). La página 404 queda fuera a propósito: Lighthouse baja el SEO de cualquier página que responde 404.

```bash
npm run build
npm run fake-api     # en otra terminal, si la API real no está corriendo
npm run lighthouse   # reportes en .lighthouseci/reports/
```

### Integración continua

En cada push a `master` y en cada pull request, [GitHub Actions](.github/workflows/ci.yml) ejecuta la revisión de tipos, ESLint, la revisión de Prettier, las pruebas con cobertura y el build de producción. Otros dos jobs corren en paralelo: las pruebas end-to-end, que suben el reporte de Playwright, y Lighthouse CI, que imprime un enlace a cada reporte. Después envía el reporte de cobertura a **SonarQube Cloud**, que evalúa el Quality Gate.

## Librería de componentes

Los componentes están en `src/components/ui/`. Cada uno tiene variantes tipadas y sus historias en Storybook, con un selector de tema claro y oscuro en la barra y un panel de accesibilidad que ejecuta axe en cada historia.

**Storybook:** https://pablobonillaq.github.io/medical-web/ (se publica en cada push a `master`).

```bash
npm run storybook   # http://localhost:6006
```

## Idiomas

Cada página vive bajo `/es` o `/en`, así que cada idioma tiene su propia URL, que se puede compartir e indexar. Una URL sin idioma (`/`, `/citas`) la redirige el Proxy (`src/proxy.ts`), conservando el resto de la ruta y la query:

1. al idioma usado la última vez, guardado en la cookie `locale`;
2. si no hay, al idioma del navegador (`Accept-Language`);
3. si no coincide ninguno, a español.

Los textos están en diccionarios tipados (`src/i18n/dictionaries/`). El español es la referencia y el inglés debe tener las mismas claves, lo que revisan TypeScript y una prueba. Se leen en el servidor, así que no agregan JavaScript al navegador; los client components reciben sus textos como props. `<html lang>` sigue a la URL, y el selector de idioma marca el nombre de cada idioma con su propio `lang`, para que los lectores de pantalla lo pronuncien bien.

## Accesibilidad

La meta es **WCAG 2.2 nivel AA**. Los tokens de color tienen pruebas: cada color de texto tiene al menos 4.5:1 de contraste y cada borde y anillo de foco 3:1, en los dos temas (`src/app/globals.test.ts`). Cada funcionalidad se considera terminada solo cuando:

- se puede usar solo con el teclado, con el foco visible;
- usa HTML semántico (regiones, encabezados, etiquetas; cada página tiene encabezado, región `main` y pie) y anuncia los cambios con `aria-live` donde hace falta;
- su contraste pasa en los dos temas y respeta `prefers-reduced-motion`;
- pasan sus revisiones automáticas de accesibilidad (axe), en Storybook y en las pruebas end-to-end.

## Estructura del proyecto

```
.github/
└── workflows/
    ├── ci.yml             # CI: tipos, lint, formato, pruebas, build, Storybook, SonarQube, e2e, Lighthouse
    └── storybook.yml      # publica Storybook en GitHub Pages
.storybook/                # Storybook: Vite con Tailwind, selector de tema, revisiones de accesibilidad
docs/
└── adr/                   # registros de decisiones de arquitectura
e2e/                       # pruebas end-to-end y de axe con Playwright
mocks/                     # API simulada para las pruebas (MSW)
scripts/
└── fake-api.mjs           # sustituto de la API en las pruebas e2e y Lighthouse CI (salud, autenticación, servicios, médicos, perfil del paciente, horarios, citas, confirmar, cancelar, cambiar de horario, registro de accesos, y búsqueda, fichas y registro de pacientes de recepción, agendar por un paciente y la agenda del día; la agenda, el horario semanal y los días libres de un médico; los antecedentes médicos, las notas clínicas y los archivos del expediente; y el chat con recepción, también en vivo con Socket.IO; y las cuentas, los servicios, los médicos y el registro de accesos para la administración, que anota cada acceso a un expediente)
src/
├── admin/
│   ├── audit-filters.ts   # los filtros del registro de accesos desde la URL, y los días de la clínica como los pide la API
│   ├── audit.ts           # getAuditLog(): una página de quién abrió o cambió cada expediente, en el servidor
│   ├── doctor-rules.ts    # las reglas de la API para el perfil de un médico, y para la cuenta de uno nuevo, revisadas antes de enviar
│   ├── doctors.ts         # getAllDoctors(): todos los médicos, con su cuenta y sus servicios, también los desactivados, en el servidor
│   ├── service-rules.ts   # las reglas de la API para un servicio, revisadas antes de enviar
│   ├── services.ts        # getAllServices(): todos los servicios, también los que ya no se ofrecen, en el servidor
│   ├── types.ts           # AdminUser, AdminService, AdminDoctor, AuditLogEntry y los roles que la administración da desde la página de usuarios
│   ├── user-rules.ts      # las reglas de la API para una cuenta del personal, revisadas antes de enviar
│   └── users.ts           # getUsers(): las cuentas de la clínica, todas o las de un rol, en el servidor
├── api/
│   ├── client.ts          # fetch para /api: JSON de ida y vuelta, errores como ApiError
│   └── server.ts          # fetch para Server Components, con la sesión del visitante (sin caché)
├── appointments/
│   ├── format.ts          # la fecha y hora de una cita en la clínica, y fechas de calendario, en cada idioma
│   ├── rules.ts           # lo que un paciente, recepción o un médico puede hacer con una cita en este momento
│   ├── server.ts          # getAvailability(), getAppointment(), getMyAppointments(), getPatientAppointments(), getMyPatientAppointments() y getAgenda(), en el servidor
│   └── types.ts           # Appointment, Slot y Availability
├── auth/
│   ├── constants.ts       # el nombre de la cookie de sesión
│   ├── guard.ts           # requireSession(): sin sesión → iniciar sesión, otro rol → 403
│   ├── login-schema.ts    # las reglas de inicio de sesión de la API, revisadas antes de enviar
│   ├── register-schema.ts # las reglas de registro de la API, revisadas antes de enviar
│   ├── redirect.ts        # a dónde ir después de iniciar sesión, nunca fuera del sitio
│   ├── protected-paths.ts # las páginas que necesitan sesión, para el Proxy
│   ├── session.ts         # getSession(): quién inició sesión, preguntado a la API en el servidor
│   ├── token.ts           # cuándo vence el token de la sesión
│   └── types.ts           # roles, SessionUser y Session
├── catalog/
│   ├── actions.ts         # refreshCatalog(): Server Action que renueva el catálogo en caché tras un cambio de la administración
│   └── catalog.ts         # los servicios y médicos de la clínica, leídos de la API y en caché para todos
├── chat/
│   ├── format.ts          # la fecha y hora de un mensaje, en la clínica y en cada idioma
│   ├── server.ts          # getMyConversation(), getConversations(), getConversation() y getLatestMessages(): la conversación del paciente, la bandeja de recepción, una conversación y sus últimos mensajes, en el servidor
│   ├── socket.ts          # createChatSocket(): la conexión en vivo con la API, por /api/socket.io, y sus eventos tipados
│   └── types.ts           # Conversation, ConversationPage, ChatMessage y MessagePage, y los límites de la API
├── doctors/
│   ├── schedule.ts        # getMyDoctorId() y getSchedule(): el perfil y la semana del médico con sesión, en el servidor
│   ├── schedule-rules.ts  # las reglas de la API para una semana: horas en pasos de 5 minutos, el fin después del inicio, sin traslapes
│   ├── time-off.ts        # getTimeOff(): los próximos días libres de un médico, en el servidor
│   ├── time-off-rules.ts  # las fechas de unos días libres, como días completos en la clínica, y cómo decirlas
│   └── types.ts           # ScheduleBlock y TimeOff
├── app/                   # rutas (App Router)
│   ├── globals.css        # Tailwind y tokens de diseño (colores con light-dark())
│   ├── globals.test.ts    # revisa el contraste WCAG de cada par de colores, en los dos temas
│   ├── robots.ts          # /robots.txt: los buscadores no entran a la API ni a las áreas privadas
│   ├── sitemap.ts         # /sitemap.xml: las páginas públicas en los dos idiomas, con hreflang
│   └── [lang]/            # todas las páginas, bajo /es o /en
│       ├── admin/         # la administración: las cuentas de la clínica (users/), sus servicios (services/), sus médicos (doctors/) y el registro de accesos (audit/), solo administración
│       ├── appointments/  # mis citas, agendar (new/), una cita ([id]/) y un nuevo horario para ella ([id]/reschedule/), solo pacientes
│       ├── [...rest]/     # cualquier dirección que no sea una página: un 404
│       ├── account/       # mi cuenta (protegida)
│       ├── doctor/        # el área del médico: su agenda (agenda/), su horario semanal (schedule/), sus días libres (time-off/) y el expediente de sus pacientes (patients/[id]/), solo médicos
│       ├── front-desk/    # el área de recepción: la agenda del día (agenda/), búsqueda de pacientes (patients/), fichas (patients/[id]/), agendar por un paciente (patients/[id]/book/), registro (patients/new/), los mensajes de los pacientes (messages/) y una conversación (messages/[id]/), solo recepción
│       ├── forbidden.tsx  # página 403, para un rol que no puede ver una página
│       ├── layout.tsx     # layout raíz: <html lang>, encabezado, región principal, pie, avisos
│       ├── login/         # página de inicio de sesión
│       ├── messages/      # el chat del paciente con recepción, solo pacientes
│       ├── profile/       # el perfil del paciente, sus antecedentes médicos (medical-history/), sus archivos (files/) y quién abrió su expediente (access-log/), solo pacientes
│       ├── register/      # página de registro de pacientes
│       ├── doctors/       # los médicos de la clínica, con filtro por servicio (pública)
│       ├── services/      # los servicios de la clínica (pública)
│       ├── not-found.tsx  # página 404, dentro del layout y en el idioma de la URL
│       └── page.tsx       # página de inicio
├── components/
│   ├── access-log.tsx     # quién del personal abrió el expediente del paciente, por páginas
│   ├── admin-doctor-list.tsx # todos los médicos para la administración, con su cuenta, sus servicios y sus botones, y el formulario para agregar, detrás de requireSession
│   ├── admin-service-list.tsx # todos los servicios para la administración, con sus botones y el formulario para agregar, detrás de requireSession
│   ├── audit-log-list.tsx # quién abrió o cambió cada expediente médico, con filtros en la URL y por páginas, detrás de requireSession
│   ├── agenda-actions.tsx # confirmar una cita, o registrar la asistencia, desde la agenda
│   ├── agenda-day.tsx     # las citas de un día, en la URL: de todos los médicos o de uno para recepción, las suyas para un médico
│   ├── account-details.tsx # correo y rol de quien inició sesión, detrás de requireSession
│   ├── account-area.tsx   # la cuenta en el encabezado: quién inició sesión, detrás de <Suspense>
│   ├── account-menu.tsx   # correo, rol, enlaces a la cuenta y al área de cada rol, y el botón para cerrar sesión
│   ├── appointment-actions.tsx # confirmar, mover o cancelar una cita, con un diálogo antes de cancelar
│   ├── appointment-list.tsx # citas como tarjetas: fecha y hora, servicio, médico, estado
│   ├── appointment-details.tsx # una cita del paciente, en la hora de la clínica
│   ├── appointment-status-badge.tsx # el estado de una cita, en palabras y color
│   ├── attachment-list.tsx # los archivos de un expediente: descargar, revisar y anular tras un diálogo
│   ├── attachment-upload-form.tsx # sube un PDF o una imagen a un expediente, con su tipo
│   ├── book-for-patient.tsx # recepción agenda por un paciente, con los mismos pasos
│   ├── booking-steps.tsx  # agendar paso a paso: servicio, médico y fecha, horario; para pacientes y recepción
│   ├── chat-connection.tsx # abre la conexión en vivo del chat para un paciente o recepción, y la cierra al salir
│   ├── chat-thread.tsx    # una conversación: los mensajes como registro (role="log"), los que llegan en vivo, los anteriores a pedido y el formulario para escribir
│   ├── chat-updates-refresher.tsx # vuelve a leer la página cuando algo del chat cambia en vivo (la bandeja de recepción)
│   ├── clinical-note-list.tsx # las notas clínicas, sus correcciones y versiones anteriores; quien las escribió las corrige en un diálogo
│   ├── conversation-inbox.tsx # la bandeja de recepción: las conversaciones abiertas, cerradas o todas, con lo que tienen sin leer, por páginas
│   ├── conversation-status-action.tsx # cierra o reabre una conversación
│   ├── inline-script.tsx  # script que corre antes del primer pintado, sin el aviso de React
│   ├── language-switcher.tsx # enlaces a la misma página en cada idioma
│   ├── main-nav.tsx       # las secciones públicas del sitio, marcando la actual
│   ├── medical-history-details.tsx # los antecedentes médicos para leer, y cuándo y quién los cambió
│   ├── medical-history-form.tsx # el médico tratante cambia los antecedentes médicos
│   ├── my-chat.tsx        # la conversación del propio paciente con recepción, detrás de requireSession
│   ├── my-files.tsx       # los archivos del propio paciente, para subir y descargar, detrás de requireSession
│   ├── my-medical-history.tsx # los antecedentes médicos del propio paciente, detrás de requireSession
│   ├── my-appointments.tsx # citas próximas y anteriores, el historial por páginas
│   ├── new-patient-form.tsx # registra a un paciente sin cuenta y abre su ficha
│   ├── new-patient.tsx    # el formulario de registro, detrás de requireSession
│   ├── pagination.tsx     # enlaces a la página anterior y la siguiente, en la URL
│   ├── patient-file.tsx   # la ficha de un paciente para recepción: datos, citas y los archivos que sube
│   ├── new-note-form.tsx  # una nota clínica nueva, para una de las citas del médico con el paciente o para ninguna
│   ├── patient-record.tsx # el expediente de un paciente para el médico que lo atiende: antecedentes, notas clínicas y archivos
│   ├── patient-search.tsx # la búsqueda de pacientes de recepción: por nombre o teléfono, en la URL
│   ├── profile-details.tsx # el perfil del paciente, leído en el servidor detrás de requireSession
│   ├── profile-form.tsx   # cambia el perfil y las preferencias de recordatorios
│   ├── login-form.tsx     # formulario de inicio de sesión: errores junto a cada campo, fallas anunciadas
│   ├── register-form.tsx  # formulario de registro de pacientes, inicia sesión al crear la cuenta
│   ├── reschedule-form.tsx # los otros horarios libres y el cambio en sí
│   ├── reschedule-steps.tsx # nueva fecha y hora para una cita, con el mismo médico y servicio
│   ├── schedule-editor.tsx # la semana día por día: horarios para cambiar, agregar o quitar, guardados de una vez
│   ├── doctor-actions.tsx # el perfil y los servicios de un médico, cada uno en un diálogo
│   ├── doctor-directory.tsx # los médicos en tarjetas, con un filtro por servicio en la URL
│   ├── doctor-form.tsx    # el perfil de un médico, nuevo con su cuenta o para cambiarlo
│   ├── doctor-schedule.tsx # la semana del médico con sesión, detrás de requireSession
│   ├── doctor-services-form.tsx # los servicios que ofrece un médico, como casillas, guardados de una vez
│   ├── doctor-time-off.tsx # los días libres del médico con sesión y el formulario para agregar más, detrás de requireSession
│   ├── front-desk-chat.tsx # la conversación de un paciente para recepción: su estado y los mensajes para responder, detrás de requireSession
│   ├── api-status.tsx     # si el servicio está disponible, en el pie
│   ├── site-footer.tsx    # pie de cada página
│   ├── session-expiry-dialog.tsx # avisa antes de que venza la sesión, y cuando venció
│   ├── session-watcher.tsx # le pasa al store cuándo vence la sesión
│   ├── service-actions.tsx # edita un servicio en un diálogo, y deja de ofrecerlo o lo ofrece de nuevo
│   ├── service-form.tsx   # nombre, duración y descripción de un servicio, nuevo o para cambiarlo
│   ├── slot-picker-form.tsx # los horarios libres, las notas y la reserva
│   ├── staff-user-form.tsx # crea una cuenta de recepción o administración, con su contraseña inicial
│   ├── service-list.tsx   # los servicios en tarjetas, o un aviso si la API no responde
│   ├── sign-in-link.tsx   # enlace para iniciar sesión que regresa a la página actual
│   ├── soap-fields.tsx    # los cuatro apartados de una nota en orden SOAP, para una nota nueva y una corrección
│   ├── site-header.tsx    # encabezado de cada página: enlace al inicio, cuenta, tema e idioma
│   ├── theme-switcher.tsx # claro, oscuro o sistema, con botones de radio nativos
│   ├── time-off-form.tsx  # agrega días libres completos, con un motivo opcional
│   ├── time-off-list.tsx  # los próximos días libres, cada uno se quita tras un diálogo de confirmación
│   ├── time-options.tsx   # los horarios libres como botones de radio, para agendar y para mover
│   ├── user-actions.tsx   # cambia el rol de una cuenta del personal, y la desactiva (tras un diálogo) o la activa; la cuenta de un médico también renueva el directorio público
│   ├── user-directory.tsx # las cuentas para la administración: por rol en la URL, por páginas, con sus botones y el formulario, detrás de requireSession
│   └── ui/                # librería de componentes
│       ├── alert.tsx      # mensajes de información, éxito, aviso y error, anunciados cuando hace falta
│       ├── badge.tsx      # etiquetas cortas, como el estado de una cita
│       ├── button.tsx     # variantes, tamaños y un estado de carga accesible
│       ├── card.tsx       # tarjeta con un título cuyo nivel de encabezado se ajusta a la página
│       ├── checkbox.tsx   # casilla cuyo texto también forma parte del área de clic
│       ├── dialog.tsx     # <dialog> modal nativo: encierra el foco, Escape, devuelve el foco
│       ├── field.tsx      # etiqueta, ayuda y error ligados a cada control (ids, aria-describedby)
│       ├── input.tsx      # campo de texto
│       ├── select.tsx     # lista de opciones nativa
│       ├── skeleton.tsx   # marcador mientras carga el contenido
│       ├── table.tsx      # tabla de datos nombrada por su título, desplazable con el teclado
│       ├── tabs.tsx       # pestañas WAI-ARIA: flechas, Inicio y Fin
│       ├── textarea.tsx   # texto de varias líneas
│       ├── toast.tsx      # avisos breves anunciados por regiones en vivo; los errores esperan a que se cierren
│       ├── skip-link.tsx  # "saltar al contenido principal", la primera parada del teclado
│       └── visually-hidden.tsx # texto solo para lectores de pantalla
├── config/
│   ├── clinic.ts          # la zona horaria de la clínica, el plazo para agendar, su fecha de hoy y cuándo empieza un día ahí
│   ├── env.ts             # variables de entorno validadas con Zod
│   └── rewrites.ts        # reenvía /api/* a la API de Express, y /api/socket.io a su Socket.IO
├── i18n/
│   ├── config.ts          # idiomas disponibles, idioma por defecto y nombre de la cookie
│   ├── dictionaries/      # textos por idioma (es es la referencia)
│   ├── dictionaries.ts    # idioma y textos de la página actual, en el servidor
│   └── negotiate.ts       # elige el idioma con la cookie y Accept-Language
├── lib/
│   ├── cn.ts              # une clases y resuelve los choques de Tailwind
│   ├── use-focus-first-invalid.ts # mueve el foco al primer campo con error
│   └── use-hydrated.ts    # si React ya hidrató la página
├── medical-records/
│   ├── attachment-rules.ts # las reglas de la API para un archivo, revisadas antes de enviar, y los archivos en palabras
│   ├── attachments.ts     # getAttachments(): los archivos de un paciente, por páginas, leídos en el servidor
│   ├── clinical-notes.ts  # getClinicalNotes(): las notas clínicas de un paciente, por páginas, leídas en el servidor
│   ├── medical-history.ts # getMedicalHistory(): los antecedentes médicos de un paciente, leídos en el servidor
│   ├── note-rules.ts      # los apartados sin los que no puede ir una nota (ni su corrección), revisados antes de enviar
│   └── types.ts           # MedicalHistory y sus campos, las notas clínicas en formato SOAP con sus correcciones, y los archivos
├── patients/
│   ├── access-log.ts      # getMyAccessLog(): quién abrió el expediente del paciente, leído en el servidor
│   ├── profile.ts         # getMyProfile(): el perfil del paciente, leído en el servidor
│   ├── profile-schema.ts  # las reglas de la API para cambiar el perfil, revisadas antes de enviar
│   ├── patient.ts         # getPatient(): un paciente para recepción, leído en el servidor
│   ├── search.ts          # searchPatients(): la búsqueda de recepción, leída en el servidor
│   └── types.ts           # Patient, PatientPage y el registro de accesos
├── store/
│   ├── api-health-saga.ts # revisa la API cada minuto, espera más tras fallas, se pausa en pestañas ocultas
│   ├── admin-doctors-slice.ts # agregar médicos y cambiar su perfil y sus servicios, con los thunks createDoctor, updateDoctor y setDoctorServices
│   ├── admin-services-slice.ts # agregar y cambiar servicios, con los thunks createService y updateService
│   ├── agenda-slice.ts    # los cambios desde la agenda, con el thunk setAppointmentStatus
│   ├── attachments-slice.ts # subir, revisar y anular archivos, con los thunks uploadAttachment, reviewAttachment y voidAttachment
│   ├── api-status-slice.ts # si la API responde, con el thunk checkApiHealth
│   ├── appointment-changes-slice.ts # confirmar y cancelar, con sus thunks
│   ├── booking-slice.ts   # agendar una cita, con el thunk bookAppointment
│   ├── chat-realtime-saga.ts # la conexión en vivo del chat: los mensajes nuevos y lo que hay sin leer, mientras la sesión está en la página
│   ├── chat-slice.ts      # enviar mensajes, cargar los anteriores y marcar como leída, cerrar o reabrir una conversación y lo que llega en vivo, con los thunks sendChatMessage, loadOlderMessages, markConversationRead y setConversationStatus
│   ├── hooks.ts           # useAppDispatch, useAppSelector y useAppStore tipados
│   ├── patient-registration-slice.ts # registrar a un paciente, con el thunk registerPatient
│   ├── clinical-notes-slice.ts # escribir y corregir notas clínicas, con los thunks createNote y amendNote
│   ├── medical-history-slice.ts # guardar los antecedentes médicos, con el thunk saveMedicalHistory
│   ├── profile-slice.ts   # guardar el perfil, con el thunk saveProfile
│   ├── reschedule-slice.ts # mover una cita, con el thunk rescheduleAppointment
│   ├── schedule-slice.ts  # guardar el horario semanal de un médico, con el thunk saveSchedule
│   ├── time-off-slice.ts  # agregar y quitar días libres de un médico, con los thunks addTimeOff y removeTimeOff
│   ├── users-slice.ts     # crear cuentas del personal y cambiarlas, con los thunks createStaffUser y updateUser
│   ├── session-expiry-saga.ts # cuenta regresiva al vencimiento: primero el aviso, luego el fin
│   ├── session-expiry-slice.ts # cuándo vence la sesión y si el aviso está abierto
│   ├── session-slice.ts   # quién inició sesión, con los thunks signIn, signUp y signOut
│   ├── store-provider.tsx # crea el store una vez por carga de página e inicia las sagas
│   └── store.ts           # makeStore (thunks y sagas) y los tipos RootState y AppDispatch
└── theme/
    ├── theme.ts           # leer, guardar y aplicar el tema, y el script que corre antes de pintar
    └── use-theme.ts       # hook de React, sincronizado entre pestañas
src/proxy.ts               # agrega el idioma a la URL; las páginas protegidas sin sesión van a iniciar sesión
next.config.ts             # configuración de Next.js (Cache Components, rewrites)
lighthouserc.json          # páginas y puntuaciones mínimas de Lighthouse CI
playwright.config.ts       # navegadores y servidor de las pruebas end-to-end
vitest.config.mts          # pruebas unitarias y el umbral de 100 % de cobertura
```

## Decisiones de arquitectura

Están escritas en inglés, como el código.

| ADR                                                          | Decisión                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| [0001](docs/adr/0001-nextjs-app-router.md)                   | Next.js App Router con Cache Components, en el mismo origen que la API                    |
| [0002](docs/adr/0002-tailwind-component-library.md)          | Librería de componentes con Tailwind y variantes tipadas, sin styled-components           |
| [0003](docs/adr/0003-redux-thunks-and-sagas.md)              | Redux Toolkit: thunks para peticiones, sagas para flujos largos                           |
| [0004](docs/adr/0004-testing-strategy.md)                    | Estrategia de pruebas y 100 % de cobertura                                                |
| [0005](docs/adr/0005-i18n-without-a-library.md)              | Español e inglés con las rutas de Next.js y diccionarios tipados, sin librería            |
| [0006](docs/adr/0006-session-from-the-api-cookie.md)         | Sesión: la cookie httpOnly de la API, leída en el servidor con una capa de acceso a datos |
| [0007](docs/adr/0007-public-catalog-cached-on-the-server.md) | Catálogo público: leído de la API en el servidor y guardado en caché con `use cache`      |
| [0008](docs/adr/0008-private-data-on-the-server.md)          | Datos privados: leídos en el servidor con la sesión del visitante, cambiados con thunks   |

## Roadmap

1. ~~Configuración base: Next.js, Prettier, Vitest con 100 % de cobertura, CI y SonarQube, conexión con la API~~ ✅
2. ~~Sistema de diseño: tokens, temas claro y oscuro, librería de componentes, Storybook~~ ✅
3. ~~Idiomas y estructura: español e inglés, layout, Playwright con axe, Lighthouse CI~~ ✅
4. ~~Capa de datos: store de Redux Toolkit, cliente de la API, thunks, sagas y MSW~~ ✅
5. ~~Autenticación: inicio de sesión, registro, cierre de sesión, rutas protegidas por rol, vencimiento de sesión~~ ✅ (la navegación por rol crece con cada área)
6. ~~Páginas públicas: inicio, servicios y médicos~~ ✅
7. ~~Área del paciente: perfil, reservas, mis citas, registro de accesos~~ ✅
8. ~~Recepción: búsqueda de pacientes, pacientes sin cuenta, reservas para un paciente, agenda del día~~ ✅
9. ~~Área del médico: agenda, horario y días libres, asistencia~~ ✅
10. ~~Expediente clínico: antecedentes, notas clínicas, archivos~~ ✅
11. ~~Chat en tiempo real: el de los pacientes, la bandeja de recepción y Socket.IO~~ ✅
12. ~~Administración: usuarios, servicios, médicos y registro de auditoría~~ ✅
13. ~~Despliegue: sitemap y `robots.txt`, el build de producción de la API y una guía para cualquier plataforma~~ ✅ (la plataforma se elige después)
