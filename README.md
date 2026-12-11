**English** | [Español](README.es.md)

# Medical Web

[![CI](https://github.com/pablobonillaq/medical-web/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/pablobonillaq/medical-web/actions/workflows/ci.yml)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=pablobonillaq_medical-web&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=pablobonillaq_medical-web)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=pablobonillaq_medical-web&metric=coverage)](https://sonarcloud.io/summary/new_code?id=pablobonillaq_medical-web)

Web client for [Medical API](https://github.com/pablobonillaq/medical-api): appointment booking, medical records, files and chat with the clinic's front desk, for patients, doctors, front desk staff and admins. Accessible, in Spanish and English, with light and dark themes.

> **Status:** in development. Phases 1 to 13 completed (base setup, design system, languages and app shell, data layer, authentication, public pages, patient area, front desk, doctor area, medical records, chat with the front desk, administration, deployment preparation). Ready to deploy on the platform of choice (see [Deployment](#deployment)).
> Portfolio project. All test data is **fictitious**.

## Features

- [x] Light, dark or system theme, with no flash on load
- [x] Component library with typed variants, documented in Storybook
- [x] Spanish and English (`/es`, `/en`), with the language chosen from the browser or the last visit
- [x] Sign in, patient sign-up and sign-out; routes protected by role on the server; a warning before the session ends
- [x] Public pages: home, services and doctors, read from the API and cached for every visitor
- [x] Patients: book, cancel, reschedule and confirm appointments; see who opened their record
- [x] Front desk: patient search, walk-in patients, booking for a patient, daily agenda
- [x] Doctors: agenda, weekly schedule and time off, attendance
- [x] Medical records: history, SOAP notes with amendments, files
- [x] Real-time chat between patients and the front desk, with what is unread in the header
- [ ] Admin: users, services, doctors and audit log
- [ ] Accessibility: WCAG 2.2 AA as the target (see [Accessibility](#accessibility))

## Tech stack

- **Framework:** Next.js 16 (App Router, Cache Components), React 19, TypeScript
- **Styles:** Tailwind CSS 4, with design tokens in CSS variables
- **Languages:** Next.js internationalized routing (`app/[lang]`, `next/root-params`, Proxy) and typed dictionaries, with no i18n library
- **State:** Redux Toolkit (store per page load, typed hooks, thunks) and redux-saga for long-running flows
- **Real time:** Socket.IO (socket.io-client), through the app's own origin, with the session cookie
- **Validation:** Zod
- **Testing:** Vitest, Testing Library, MSW (fake API), redux-saga-test-plan and V8 coverage; Playwright with axe in Chromium, Firefox, WebKit and a mobile viewport; Lighthouse CI
- **Code quality:** ESLint and Prettier
- **CI:** GitHub Actions and SonarQube Cloud
- **Component library:** class-variance-authority and tailwind-merge, documented in Storybook with accessibility checks (axe)

## Requirements

- Node.js 22 or later
- npm
- [Medical API](https://github.com/pablobonillaq/medical-api) running locally (port 3000)

## Getting started

```bash
git clone <repository-url>
cd medical-web
npm install
cp .env.example .env   # API_URL points to the API on port 3000
npm run dev
```

Open `http://localhost:3001`: it redirects to `/es` or `/en` (see [Languages](#languages)). The API keeps port 3000, so both run at the same time.

The browser never calls the API directly: requests to `/api/...` are forwarded by the Next.js server to `API_URL` (for example, `/api/health` → `http://localhost:3000/health`). Web and API share one origin, so CORS is not needed and the API's httpOnly session cookie works as is.

## Environment variables

| Variable   | Description                                                                                             | Example                 |
| ---------- | ------------------------------------------------------------------------------------------------------- | ----------------------- |
| `API_URL`  | Where the Express API runs. Only the Next.js server uses it (`/api/*`)                                  | `http://localhost:3000` |
| `SITE_URL` | Where visitors open the app: the address of the sitemap, `robots.txt` and the metadata's absolute links | `http://localhost:3001` |

Variables are validated with Zod when the app starts (`src/config/env.ts`): a wrong value stops it with a clear message.

## Scripts

| Command                   | Description                                                                     |
| ------------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`             | Starts the development server on port 3001                                      |
| `npm run build`           | Builds the app for production                                                   |
| `npm start`               | Serves the production build on port 3001                                        |
| `npm run typecheck`       | Generates the route types and type-checks the code                              |
| `npm run lint`            | Lints the code with ESLint                                                      |
| `npm run format`          | Formats the code with Prettier (and sorts Tailwind classes)                     |
| `npm run check`           | Runs typecheck, lint, the format check and the tests                            |
| `npm test`                | Runs the tests                                                                  |
| `npm run test:watch`      | Runs the tests in watch mode                                                    |
| `npm run test:coverage`   | Runs the tests and generates the coverage report (`coverage/`)                  |
| `npm run test:e2e`        | Builds the app and runs the end-to-end tests with Playwright                    |
| `npm run test:e2e:ui`     | Opens the Playwright UI to run and debug end-to-end tests                       |
| `npm run lighthouse`      | Runs Lighthouse CI on the production build (`npm run build` first)              |
| `npm run fake-api`        | Starts a stand-in for the API on port 3000 (health, sign-up, sign-in, sign-out) |
| `npm run storybook`       | Opens Storybook on port 6006                                                    |
| `npm run build-storybook` | Builds the static Storybook site (`storybook-static/`)                          |

## Deployment

The app and the API are two services, but visitors only ever open the app: it serves the pages and forwards `/api/*`, the chat's Socket.IO included, to the API. The API can stay on a private network, and it needs no CORS. Any platform that runs Node.js 24 works (a PaaS, containers or a server of your own); the API's side is in [its README](https://github.com/pablobonillaq/medical-api#running-in-production).

```bash
npm ci
npm run build   # with API_URL and SITE_URL already set: see below
npm start       # port 3001; where the platform picks the port: npx next start --port $PORT
```

- **Variables at build time:** the `/api` rewrites, the sitemap, `robots.txt` and `metadataBase` are generated by `npm run build`, so `API_URL` and `SITE_URL` must be set before building, not only when starting. Changing either one means building again.
- **`API_URL`:** the API's private address when the platform has one (faster, and the API is not exposed); otherwise its public https address.
- **`SITE_URL`:** the public https address visitors use, e.g. `https://clinica.example`.
- **HTTPS:** the platform terminates it in front of the app. The API, with `NODE_ENV=production`, marks the session cookie `Secure`, so the app must be served over https.
- **The visitor's IP in the API:** the app forwards the `X-Forwarded-For` header that the platform's proxy writes, without adding to it. With one proxy in front of the app, set `TRUST_PROXY=1` in the API, so the rate limits and the audit log see each visitor's IP; with `0`, they would all share the app's.
- **Live chat:** Socket.IO goes through the same rewrite. If the platform does not pass WebSockets, it falls back to long polling and still works.
- **Checks after deploying:** `/api/health` (the API and its database through the app), `/robots.txt`, `/sitemap.xml`, signing in, and a message in the chat.

## Testing

Tests use **Vitest** with **Testing Library** and live next to the code they test (`*.test.ts(x)`). Components are queried by role and accessible name, the way a screen reader finds them. Requests to the API are answered by **MSW** (`mocks/`), which intercepts `fetch` with answers shaped like the real API; a request with no answer fails the test, so no test reaches a real server.

Coverage is kept at **100%** of lines, branches, functions and statements, and `npm run test:coverage` fails if any of them drops. Async Server Components are awaited and their result rendered, with `next/root-params` and `next/navigation` mocked. They stay thin (they load data and pass props), and the logic lives in functions and components that can be unit tested (see [ADR 0004](docs/adr/0004-testing-strategy.md)).

### End-to-end and accessibility tests

What jsdom cannot check runs in real browsers with **Playwright** (`e2e/`), against the production build: the Proxy redirects, the 404 status, real keyboard focus, the theme before the first paint and the layout at 320 px wide. Every page is also checked with **axe** for the WCAG 2.2 A and AA rules, in both themes and both languages. They run in Chromium, Firefox, WebKit (Safari's engine) and a mobile viewport.

```bash
npx playwright install   # once: downloads the browsers
npm run test:e2e         # builds the app, starts it on port 3001 and runs the tests
```

Playwright also starts a stand-in for the Express API on port 3000 (`scripts/fake-api.mjs`), so the tests need no database. It is always this stand-in, with its fictitious account, so port 3000 must be free (stop the real API first). If `npm run dev` is already running on port 3001, the tests use it instead of building. The HTML report stays in `playwright-report/` (`npx playwright show-report`).

**Known issue:** the Firefox that Playwright installs crashes ("Page crashed") while axe checks pages with a session: first the booking page, then My appointments, the change of date or time and the profile, a different one from run to run. It happened however the page was reached and with any set of axe rules, and could not be narrowed down further without a local Firefox and its crash dump. Until then, `expectNoAccessibilityViolations` (`e2e/helpers.ts`) skips axe in Firefox on pages with a session; pages without one are checked in Firefox too, and Chromium, WebKit and the mobile viewport check every page. `src/app/globals.test.ts` checks the contrast of every color pair.

### Lighthouse

**Lighthouse CI** measures `/es`, `/en`, `/es/services` and `/es/doctors` on the production build, three times each, and fails if a score drops below the minimum (`lighthouserc.json`): accessibility **100**, best practices 95, SEO 90 and performance 90 (the median run, on a throttled mobile profile). The 404 page is left out on purpose: Lighthouse lowers the SEO score of any page that answers 404.

```bash
npm run build
npm run fake-api     # in another terminal, unless the real API is running
npm run lighthouse   # reports in .lighthouseci/reports/
```

### Continuous integration

On every push to `master` and every pull request, [GitHub Actions](.github/workflows/ci.yml) runs the type check, ESLint, the Prettier check, the tests with coverage and the production build. Two more jobs run in parallel: the end-to-end tests, which upload the Playwright report, and Lighthouse CI, which prints a link to each report. The coverage report is then sent to **SonarQube Cloud**, which checks the Quality Gate.

## Component library

The components live in `src/components/ui/`. Each one has typed variants and its stories in Storybook, with a light and dark theme switch in the toolbar and an Accessibility panel that runs axe on every story.

**Storybook:** https://pablobonillaq.github.io/medical-web/ (published on every push to `master`).

```bash
npm run storybook   # http://localhost:6006
```

## Languages

Every page lives under `/es` or `/en`, so each language has its own URL that can be shared and indexed. A URL without a language (`/`, `/citas`) is redirected by the Proxy (`src/proxy.ts`), keeping the rest of the path and the query:

1. to the language used last time, saved in the `locale` cookie;
2. otherwise, to the browser's language (`Accept-Language`);
3. otherwise, to Spanish.

The texts live in typed dictionaries (`src/i18n/dictionaries/`). Spanish is the reference and English must have the same keys, which TypeScript and a test check. They are read on the server, so they don't add JavaScript to the browser; client components get their texts as props. `<html lang>` follows the URL, and the language switcher marks each language name with its own `lang`, so screen readers pronounce it correctly.

## Accessibility

The goal is **WCAG 2.2 level AA**. The color tokens are tested: every text color has at least 4.5:1 contrast and every border and focus ring 3:1, in both themes (`src/app/globals.test.ts`). Every feature is done only when:

- it can be used with the keyboard alone, with a visible focus;
- it uses semantic HTML (landmarks, headings, labels; every page has a header, a `main` region and a footer) and announces changes with `aria-live` where needed;
- its contrast passes in both themes, and it respects `prefers-reduced-motion`;
- its automated accessibility checks (axe) pass, in Storybook and in the end-to-end tests.

## Project structure

```
.github/
└── workflows/
    ├── ci.yml             # CI: types, lint, format, tests, build, Storybook, SonarQube, e2e, Lighthouse
    └── storybook.yml      # publishes Storybook to GitHub Pages
.storybook/                # Storybook: Vite with Tailwind, theme toolbar, accessibility checks
docs/
└── adr/                   # architecture decision records
e2e/                       # end-to-end and axe tests with Playwright
mocks/                     # fake API for the tests (MSW)
scripts/
└── fake-api.mjs           # stand-in for the API in the e2e tests and Lighthouse CI (health, auth, services, doctors, patient profile, availability, booking, confirming, cancelling, rescheduling, the access log, and the front desk's patient search, files, registration booking for a patient and the day's agenda; a doctor's agenda, weekly schedule and time off; the medical history, the clinical notes and the files of the record; and the chat with the front desk, also live with Socket.IO; and the accounts, the services, the doctors and the audit log for the administration, which records every access to a record)
src/
├── admin/
│   ├── audit-filters.ts   # the audit log's filters from the URL, and the clinic's days as the API asks for them
│   ├── audit.ts           # getAuditLog(): one page of who opened or changed each record, on the server
│   ├── doctor-rules.ts    # the API's rules for a doctor's profile, and for a new doctor's account, checked before sending
│   ├── doctors.ts         # getAllDoctors(): every doctor, with their account and services, also those turned off, on the server
│   ├── service-rules.ts   # the API's rules for a service, checked before sending
│   ├── services.ts        # getAllServices(): every service, also those no longer offered, on the server
│   ├── types.ts           # AdminUser, AdminService, AdminDoctor, AuditLogEntry and the roles the administration gives from the users page
│   ├── user-rules.ts      # the API's rules for a staff account, checked before sending
│   └── users.ts           # getUsers(): the clinic's accounts, all of them or those of one role, on the server
├── api/
│   ├── client.ts          # fetch for /api: JSON in and out, errors as ApiError
│   └── server.ts          # fetch for Server Components, with the visitor's session (never cached)
├── appointments/
│   ├── format.ts          # an appointment's date and time at the clinic, and calendar dates, per language
│   ├── rules.ts           # what a patient, the front desk or a doctor may do with an appointment now
│   ├── server.ts          # getAvailability(), getAppointment(), getMyAppointments(), getPatientAppointments(), getMyPatientAppointments() and getAgenda(), on the server
│   └── types.ts           # Appointment, Slot and Availability
├── auth/
│   ├── constants.ts       # the name of the session cookie
│   ├── guard.ts           # requireSession(): signed out → sign in, other role → 403
│   ├── login-schema.ts    # the sign-in rules of the API, checked before sending
│   ├── register-schema.ts # the sign-up rules of the API, checked before sending
│   ├── redirect.ts        # where to go after signing in, never outside the site
│   ├── protected-paths.ts # the pages that need a session, for the Proxy
│   ├── session.ts         # getSession(): who is signed in, asked to the API on the server
│   ├── token.ts           # when the session token expires
│   └── types.ts           # roles, SessionUser and Session
├── catalog/
│   ├── actions.ts         # refreshCatalog(): Server Action that renews the cached catalog after an administration change
│   └── catalog.ts         # the clinic's services and doctors, read from the API and cached for every visitor
├── chat/
│   ├── format.ts          # the date and time of a message, at the clinic and in each language
│   ├── server.ts          # getMyConversation(), getConversations(), getConversation() and getLatestMessages(): the patient's conversation, the front desk inbox, one conversation and its latest messages, on the server
│   ├── socket.ts          # createChatSocket(): the live connection with the API, through /api/socket.io, and its typed events
│   └── types.ts           # Conversation, ConversationPage, ChatMessage and MessagePage, and the API's limits
├── doctors/
│   ├── schedule.ts        # getMyDoctorId() and getSchedule(): the signed-in doctor's profile and week, on the server
│   ├── schedule-rules.ts  # the API's rules for a week: times in steps of 5 minutes, the end after the start, no overlap
│   ├── time-off.ts        # getTimeOff(): a doctor's upcoming time off, on the server
│   ├── time-off-rules.ts  # the dates of a time off, as whole days at the clinic, and how to say them
│   └── types.ts           # ScheduleBlock and TimeOff
├── app/                   # routes (App Router)
│   ├── globals.css        # Tailwind and design tokens (light-dark() colors)
│   ├── globals.test.ts    # checks the WCAG contrast of every color pair, in both themes
│   ├── robots.ts          # /robots.txt: search engines stay out of the API and the private areas
│   ├── sitemap.ts         # /sitemap.xml: the public pages in both languages, with hreflang
│   └── [lang]/            # every page, under /es or /en
│       ├── [...rest]/     # any address that matches no page: a 404
│       ├── admin/         # the administration: the clinic's accounts (users/) and its services (services/), its doctors (doctors/) and the access log (audit/), administrators only
│       ├── appointments/  # my appointments, booking (new/), one appointment ([id]/) and a new time for it ([id]/reschedule/), patients only
│       ├── account/       # my account (protected)
│       ├── doctor/        # the doctor area: their agenda (agenda/), weekly schedule (schedule/), time off (time-off/) and their patients' records (patients/[id]/), doctors only
│       ├── front-desk/    # the front desk area: the day's agenda (agenda/), patient search (patients/), files (patients/[id]/), booking for a patient (patients/[id]/book/), registration (patients/new/), the patients' messages (messages/) and one conversation (messages/[id]/), front desk only
│       ├── forbidden.tsx  # 403 page, for a role that may not see a page
│       ├── layout.tsx     # root layout: <html lang>, header, main region, footer, toasts
│       ├── login/         # sign-in page
│       ├── messages/      # the patient's chat with the front desk, patients only
│       ├── profile/       # the patient's profile, their medical history (medical-history/), their files (files/) and who opened their record (access-log/), patients only
│       ├── register/      # patient sign-up page
│       ├── doctors/       # the clinic's doctors, filtered by service (public)
│       ├── services/      # the clinic's services (public)
│       ├── not-found.tsx  # 404 page, inside the layout and in the language of the URL
│       └── page.tsx       # home page
├── components/
│   ├── access-log.tsx     # who of the staff opened the patient's record, page by page
│   ├── admin-doctor-list.tsx # every doctor for the administration, with their account, services and buttons, and the form to add more, behind requireSession
│   ├── admin-service-list.tsx # every service for the administration, with its buttons and the form to add more, behind requireSession
│   ├── audit-log-list.tsx # who opened or changed each medical record, filtered in the URL and page by page, behind requireSession
│   ├── agenda-actions.tsx # confirm an appointment, or record the attendance, from the agenda
│   ├── agenda-day.tsx     # the appointments of a day, in the URL: every doctor's or one's for the front desk, a doctor's own
│   ├── account-details.tsx # email and role of who is signed in, behind requireSession
│   ├── account-area.tsx   # the header's account: who is signed in, streamed behind <Suspense>
│   ├── account-menu.tsx   # email, role, links to the account and the area of each role, and the sign-out button
│   ├── appointment-actions.tsx # confirm, move or cancel an appointment, with a dialog before cancelling
│   ├── appointment-list.tsx # appointments as cards: date and time, service, doctor, status
│   ├── appointment-details.tsx # one appointment of the patient, in the clinic's time
│   ├── appointment-status-badge.tsx # an appointment's status, in words and color
│   ├── attachment-list.tsx # the files of a record: download, review, and void after a dialog
│   ├── attachment-upload-form.tsx # uploads a PDF or an image to a record, with its type
│   ├── book-for-patient.tsx # the front desk books for a patient, with the same steps
│   ├── booking-steps.tsx  # booking step by step: service, doctor and date, time; for patients and the front desk
│   ├── chat-connection.tsx # opens the chat's live connection for a patient or the front desk, and closes it on leaving
│   ├── chat-thread.tsx    # a conversation: the messages as a log (role="log"), those that arrive live, older ones on request and the form to write
│   ├── chat-updates-refresher.tsx # reads the page again when something in the chat changes live (the front desk inbox)
│   ├── clinical-note-list.tsx # the clinical notes, their corrections and earlier versions; their author corrects them in a dialog
│   ├── conversation-inbox.tsx # the front desk inbox: the open, closed or all conversations, with what they have unread, page by page
│   ├── conversation-status-action.tsx # closes or reopens a conversation
│   ├── inline-script.tsx  # script that runs before the first paint, without React's warning
│   ├── language-switcher.tsx # links to the same page in each language
│   ├── main-nav.tsx       # the public sections of the site, marking the current one
│   ├── medical-history-details.tsx # the medical history to read, and when and by whom it changed
│   ├── medical-history-form.tsx # the treating doctor changes the medical history
│   ├── my-chat.tsx        # the patient's own conversation with the front desk, behind requireSession
│   ├── my-files.tsx       # the patient's own files, to upload and download, behind requireSession
│   ├── my-medical-history.tsx # the patient's own medical history, behind requireSession
│   ├── my-appointments.tsx # upcoming and past appointments, the history page by page
│   ├── new-patient-form.tsx # registers a patient without an account, then opens their file
│   ├── new-patient.tsx    # the registration form, behind requireSession
│   ├── pagination.tsx     # links to the page before and after, in the URL
│   ├── patient-file.tsx   # a patient's file for the front desk: details, appointments and the files it uploads
│   ├── new-note-form.tsx  # a new clinical note, for one of the doctor's appointments with the patient or for none
│   ├── patient-record.tsx # a patient's medical record for the doctor who treats them: history, clinical notes and files
│   ├── patient-search.tsx # the front desk's patient search: by name or phone, in the URL
│   ├── profile-details.tsx # the patient's profile, read on the server behind requireSession
│   ├── profile-form.tsx   # changes the profile and the reminder preferences
│   ├── login-form.tsx     # sign-in form: errors next to each field, announced failures
│   ├── register-form.tsx  # patient sign-up form, signs in right after creating the account
│   ├── reschedule-form.tsx # the other free times and the change itself
│   ├── reschedule-steps.tsx # a new date and time for an appointment, same doctor and service
│   ├── schedule-editor.tsx # the week a day at a time: hours to change, add or remove, saved at once
│   ├── doctor-actions.tsx # a doctor's profile and services, each in a dialog
│   ├── doctor-directory.tsx # the doctors as cards, with a filter by service in the URL
│   ├── doctor-form.tsx    # a doctor's profile, new with their account or to change it
│   ├── doctor-schedule.tsx # the signed-in doctor's week, behind requireSession
│   ├── doctor-services-form.tsx # the services a doctor offers, as checkboxes, saved at once
│   ├── doctor-time-off.tsx # the signed-in doctor's time off and the form to add more, behind requireSession
│   ├── front-desk-chat.tsx # a patient's conversation for the front desk: its status and the messages to answer, behind requireSession
│   ├── api-status.tsx     # whether the service is available, in the footer
│   ├── site-footer.tsx    # footer of every page
│   ├── session-expiry-dialog.tsx # warns before the session ends, and says when it ended
│   ├── session-watcher.tsx # hands the end of the session to the store
│   ├── service-actions.tsx # edits a service in a dialog, and stops offering it or offers it again
│   ├── service-form.tsx   # a service's name, duration and description, new or to change it
│   ├── slot-picker-form.tsx # the free times, the notes and the booking
│   ├── staff-user-form.tsx # creates a front desk or administration account, with its first password
│   ├── service-list.tsx   # the services as cards, or a warning if the API is down
│   ├── sign-in-link.tsx   # link to sign in that comes back to the current page
│   ├── soap-fields.tsx    # the four parts of a note in SOAP order, for a new note and a correction
│   ├── site-header.tsx    # banner of every page: link home, account, theme and language
│   ├── theme-switcher.tsx # light, dark or system, as native radio buttons
│   ├── time-off-form.tsx  # adds whole days off, with an optional reason
│   ├── time-off-list.tsx  # the upcoming time off, each removed after a confirmation dialog
│   ├── time-options.tsx   # the free times as radio buttons, to book and to reschedule
│   ├── user-actions.tsx   # changes the role of a staff account, and turns it off (after a dialog) or on; a doctor's account also refreshes the public directory
│   ├── user-directory.tsx # the accounts for the administration: by role in the URL, page by page, with their buttons and the form, behind requireSession
│   └── ui/                # component library
│       ├── alert.tsx      # info, success, warning and error messages, announced when needed
│       ├── badge.tsx      # short labels such as an appointment status
│       ├── button.tsx     # variants, sizes and an accessible loading state
│       ├── card.tsx       # card with a title whose heading level fits the page
│       ├── checkbox.tsx   # checkbox whose text is also part of the target
│       ├── dialog.tsx     # native modal <dialog>: traps the focus, Escape, returns the focus
│       ├── field.tsx      # label, hint and error tied to each control (ids, aria-describedby)
│       ├── input.tsx      # text field
│       ├── select.tsx     # native list of options
│       ├── skeleton.tsx   # placeholder while content loads
│       ├── table.tsx      # data table named by its caption, scrollable with the keyboard
│       ├── tabs.tsx       # WAI-ARIA tabs: arrow keys, Home and End
│       ├── textarea.tsx   # text of several lines
│       ├── toast.tsx      # short messages announced by live regions; errors stay until closed
│       ├── skip-link.tsx  # "skip to main content", the first stop of the keyboard
│       └── visually-hidden.tsx # text only for screen readers
├── config/
│   ├── clinic.ts          # the clinic's time zone and booking window, its date today and when a day starts there
│   ├── env.ts             # environment variables validated with Zod
│   └── rewrites.ts        # forwards /api/* to the Express API, and /api/socket.io to its Socket.IO
├── i18n/
│   ├── config.ts          # supported languages, default language and cookie name
│   ├── dictionaries/      # texts per language (es is the reference)
│   ├── dictionaries.ts    # language and texts of the current page, on the server
│   └── negotiate.ts       # picks a language from the cookie and Accept-Language
├── lib/
│   ├── cn.ts              # joins classes and resolves Tailwind conflicts
│   ├── use-focus-first-invalid.ts # moves the focus to the first field with an error
│   └── use-hydrated.ts    # whether React has hydrated the page yet
├── medical-records/
│   ├── attachment-rules.ts # the API's rules for a file, checked before sending, and the files in words
│   ├── attachments.ts     # getAttachments(): a patient's files, page by page, read on the server
│   ├── clinical-notes.ts  # getClinicalNotes(): a patient's clinical notes, page by page, read on the server
│   ├── medical-history.ts # getMedicalHistory(): a patient's medical history, read on the server
│   ├── note-rules.ts      # the parts a note (and its correction) can't go without, checked before sending
│   └── types.ts           # MedicalHistory and its fields, the clinical notes in SOAP format with their corrections, and the files
├── patients/
│   ├── access-log.ts      # getMyAccessLog(): who opened the patient's record, read on the server
│   ├── profile.ts         # getMyProfile(): the patient's own profile, read on the server
│   ├── profile-schema.ts  # the API's rules for a profile change, checked before sending
│   ├── patient.ts         # getPatient(): one patient for the front desk, read on the server
│   ├── search.ts          # searchPatients(): the front desk's search, read on the server
│   └── types.ts           # Patient, PatientPage and the access log
├── store/
│   ├── api-health-saga.ts # checks the API every minute, backs off on failures, pauses in hidden tabs
│   ├── admin-doctors-slice.ts # adding doctors and changing their profile and services, with the createDoctor, updateDoctor and setDoctorServices thunks
│   ├── admin-services-slice.ts # adding and changing services, with the createService and updateService thunks
│   ├── agenda-slice.ts    # changes from the agenda, with the setAppointmentStatus thunk
│   ├── attachments-slice.ts # uploading, reviewing and voiding files, with the uploadAttachment, reviewAttachment and voidAttachment thunks
│   ├── api-status-slice.ts # whether the API answers, with the checkApiHealth thunk
│   ├── appointment-changes-slice.ts # confirming and cancelling, with their thunks
│   ├── booking-slice.ts   # booking an appointment, with the bookAppointment thunk
│   ├── chat-realtime-saga.ts # the chat's live connection: new messages and what is unread, while the session is on the page
│   ├── chat-slice.ts      # sending messages, loading older ones and marking as read, closing or reopening a conversation and what arrives live, with the sendChatMessage, loadOlderMessages, markConversationRead and setConversationStatus thunks
│   ├── hooks.ts           # typed useAppDispatch, useAppSelector and useAppStore
│   ├── patient-registration-slice.ts # registering a patient, with the registerPatient thunk
│   ├── clinical-notes-slice.ts # writing and correcting clinical notes, with the createNote and amendNote thunks
│   ├── medical-history-slice.ts # saving a medical history, with the saveMedicalHistory thunk
│   ├── profile-slice.ts   # saving the profile, with the saveProfile thunk
│   ├── reschedule-slice.ts # moving an appointment, with the rescheduleAppointment thunk
│   ├── schedule-slice.ts  # saving a doctor's weekly schedule, with the saveSchedule thunk
│   ├── time-off-slice.ts  # adding and removing a doctor's time off, with the addTimeOff and removeTimeOff thunks
│   ├── users-slice.ts     # creating staff accounts and changing them, with the createStaffUser and updateUser thunks
│   ├── session-expiry-saga.ts # counts down to the end of the session: warning, then end
│   ├── session-expiry-slice.ts # when the session ends and whether the warning is open
│   ├── session-slice.ts   # who signed in, with the signIn, signUp and signOut thunks
│   ├── store-provider.tsx # creates the store once per page load and starts the sagas
│   └── store.ts           # makeStore (thunks and sagas) and the RootState and AppDispatch types
└── theme/
    ├── theme.ts           # read, save and apply the theme, and the script that runs before paint
    └── use-theme.ts       # React hook, kept in sync across tabs
src/proxy.ts               # adds the language to the URL; protected pages without a session go to sign in
next.config.ts             # Next.js configuration (Cache Components, rewrites)
lighthouserc.json          # pages and minimum scores for Lighthouse CI
playwright.config.ts       # browsers and the server for the end-to-end tests
vitest.config.mts          # unit tests and the 100% coverage threshold
```

## Architecture decisions

| ADR                                                          | Decision                                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [0001](docs/adr/0001-nextjs-app-router.md)                   | Next.js App Router with Cache Components, same origin as the API                    |
| [0002](docs/adr/0002-tailwind-component-library.md)          | Component library with Tailwind and typed variants instead of styled-components     |
| [0003](docs/adr/0003-redux-thunks-and-sagas.md)              | Redux Toolkit: thunks for requests, sagas for long-running flows                    |
| [0004](docs/adr/0004-testing-strategy.md)                    | Testing strategy and 100% coverage                                                  |
| [0005](docs/adr/0005-i18n-without-a-library.md)              | Spanish and English with Next.js routing and typed dictionaries, no library         |
| [0006](docs/adr/0006-session-from-the-api-cookie.md)         | Session: the API's httpOnly cookie, read on the server through a Data Access Layer  |
| [0007](docs/adr/0007-public-catalog-cached-on-the-server.md) | Public catalog: read from the API on the server and cached with `use cache`         |
| [0008](docs/adr/0008-private-data-on-the-server.md)          | Private data: read on the server with the visitor's session, changed through thunks |

## Roadmap

1. ~~Base setup: Next.js, Prettier, Vitest with 100% coverage, CI and SonarQube, connection to the API~~ ✅
2. ~~Design system: tokens, light and dark themes, component library, Storybook~~ ✅
3. ~~Languages and app shell: Spanish and English, layout, Playwright with axe, Lighthouse CI~~ ✅
4. ~~Data layer: Redux Toolkit store, API client, thunks, sagas and MSW~~ ✅
5. ~~Authentication: sign in, sign-up, sign-out, protected routes by role, session expiry~~ ✅ (the navigation by role grows with each area)
6. ~~Public pages: home, services and doctors~~ ✅
7. ~~Patient area: profile, booking, my appointments, access log~~ ✅
8. ~~Front desk: patient search, walk-in patients, booking for a patient, daily agenda~~ ✅
9. ~~Doctor area: agenda, schedule and time off, attendance~~ ✅
10. ~~Medical records: history, clinical notes, files~~ ✅
11. ~~Real-time chat: the patients' chat, the front desk inbox and Socket.IO~~ ✅
12. ~~Admin: users, services, doctors and audit log~~ ✅
13. ~~Deployment: sitemap and `robots.txt`, the API's production build and a guide for any platform~~ ✅ (the platform is chosen later)
