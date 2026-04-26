# crm-sb

A multi-tenant Customer Relationship Management SaaS — Spring Boot backend, two separate React frontends (user app + admin app) bundled into one fat jar.

See [ROADMAP.md](ROADMAP.md) for product direction and stack rationale.

## Architecture

The frontend is split into **two independent SPAs** that share the same origin and JWT session:

| App        | Entry HTML    | Bootstrap           | Root component       | Routes                                                 | Stylesheet     |
| ---------- | ------------- | ------------------- | -------------------- | ------------------------------------------------------ | -------------- |
| User app   | `index.html`  | `src/main.tsx`      | `src/App.tsx`        | `/`, `/login`, `/signup`, `/companies/*`, `/contacts/*`, `/forms/*` | `user.scss`    |
| Admin app  | `admin.html`  | `src/admin-main.tsx`| `src/Admin.tsx`      | `/admin`, `/admin/tenants`                             | `admin.scss`   |

Both share `src/styles/_shared.scss` (SCSS tokens + globals). `localStorage["crm.session"]` is shared across both apps because they live on the same origin, so an Admin-role user can navigate from `/companies` → "Admin" dropdown → `/admin` (full page nav, since they're separate Vite entries).

In production, Spring Boot serves both apps from `classpath:/static/`. A custom `SpaResourceResolver` ([`WebMvcConfig`](backend/src/main/java/com/crm/config/WebMvcConfig.java)) falls back to `admin.html` for unknown `/admin*` paths and `index.html` for everything else; `/api/*` and `/actuator/*` 404 cleanly through the resolver.

## Repository layout

```
.
├── backend/                  # Spring Boot 4 + Java 25 + Flyway + Postgres
│   └── src/main/resources/static/   # populated by build.sh; gitignored except .gitkeep
├── frontend/
│   ├── index.html            # user-app HTML entry
│   ├── admin.html            # admin-app HTML entry
│   ├── src/
│   │   ├── App.tsx           # user-app root component
│   │   ├── Admin.tsx         # admin-app root component
│   │   ├── main.tsx          # user-app bootstrap
│   │   ├── admin-main.tsx    # admin-app bootstrap (auth gate before render)
│   │   ├── admin/            # admin-only code (AdminLayout, AdminIndexPage, tenants/)
│   │   ├── auth/, companies/, contacts/, forms/, components/, api/
│   │   └── styles/           # _shared.scss, user.scss, admin.scss
│   └── test/                 # Vitest tests, mirrors src/ folder structure
├── run.sh                    # dev: start backend + Vite together
├── test.sh                   # CI/all: backend + frontend tests with coverage
├── build.sh                  # prod: build frontend → copy into static → package fat jar
├── reset-db.sh               # drop + recreate the dev database
└── .github/workflows/        # CI: builds + tests both sides on every PR
```

## Tech stack

- **Backend**: Spring Boot 4.0.6, Java 25, Spring Security with OAuth2 Resource Server (JWT), Spring Data JPA / Hibernate 7, Flyway migrations, Postgres, [Datafaker](https://www.datafaker.net/) for `dev`-profile seed data, JaCoCo coverage.
- **Frontend**: React 19, TypeScript 6, Vite 8 (multi-page mode), Bootstrap 5, Bootstrap Icons, [Poppins](https://fonts.google.com/specimen/Poppins) (self-hosted via `@fontsource/poppins`, no CDN), SCSS via `sass-embedded`, TanStack Query, React Router, Vitest + Testing Library, V8 coverage.

## Prerequisites

| Tool         | Version | Notes                                                          |
| ------------ | ------- | -------------------------------------------------------------- |
| Java         | 25      | `java -version` should report 25.x                             |
| Node.js      | 22+     | `node --version`                                               |
| PostgreSQL   | 14+     | Local install (e.g. Homebrew). Must accept connections on 5432 |
| Maven        | —       | Use the bundled `./mvnw` wrapper                               |

## First-time setup

`run.sh` and `test.sh` create the `crm` and `crm_test` databases automatically against your local Postgres on first run, so there's nothing to set up by hand. The Maven wrapper downloads its own toolchain on first use.

## Running the app (development)

```bash
./run.sh
```

This starts both processes in one terminal with prefixed logs:

- **Backend** at `http://localhost:8080` (Spring Boot, embedded Tomcat, JWT API at `/api/v1/*`).
- **Frontend** at `http://localhost:5173` (Vite dev server with hot reload; proxies `/api` and `/actuator` to the backend).

Visit `http://localhost:5173/` for the user app or `http://localhost:5173/admin` for the admin app — Vite has a small middleware that routes `/admin*` URLs to `admin.html` so both entries work in dev.

### Default credentials

The `dev` profile is active by default (set via `spring.profiles.default: dev` in `application.yml`). [`DevDataSeeder`](backend/src/main/java/com/crm/dev/DevDataSeeder.java) seeds:

| Role         | Email                  | Password   | Notes                                                |
| ------------ | ---------------------- | ---------- | ---------------------------------------------------- |
| User         | `fred@aol.com`         | `changeme` | Acme tenant, no admin role                           |
| Admin        | `gd@darkclear.net`     | `changeme` | Acme tenant, has `Admin` role → can reach `/admin`   |

Plus 50 fake additional tenants and 50 companies / ~258 contacts inside Acme, all generated deterministically by Datafaker (seed = 42) so the dev DB looks the same after every reset. The seeder is idempotent — it skips if Acme already exists.

In production set `SPRING_PROFILES_ACTIVE=prod` (or anything other than `dev`) to disable the seeder.

## Running the tests

```bash
./test.sh
```

Runs the full suite end-to-end with coverage:

- Backend (Maven + JaCoCo) — uses a separate `crm_test` Postgres database, created on first run.
- Frontend type-check + Vite build (catches TS errors).
- Frontend (Vitest + V8 coverage) — tests live in `frontend/test/`, mirroring the `src/` tree.

The project targets **100% test coverage** on both sides (frontend stmts/branch/fn/lines; backend instr/branch). [`coverage-summary.sh`](coverage-summary.sh) prints a per-class summary after a test run.

To run sides individually:

```bash
cd backend && ./mvnw verify
cd frontend && npm test            # one-shot
cd frontend && npm run test:watch  # watch mode
cd frontend && npm run test:coverage
```

## Building for production

```bash
./build.sh
```

This (1) `npm run build`s the frontend (both entries), (2) wipes `backend/src/main/resources/static/` and copies `frontend/dist/.` into it, (3) packages the Spring Boot fat jar via `mvn package -DskipTests`. The jar at `backend/target/crm-0.0.1-SNAPSHOT.jar` contains both the embedded Tomcat and both frontend bundles.

Run it locally:

```bash
java -jar backend/target/crm-0.0.1-SNAPSHOT.jar
```

> **Note**: `build.sh` is **only for production builds**. Keep using `./run.sh` for local dev — it gives you Vite hot reload, source maps, and fast feedback. The `static/` folder stays empty in dev (just `.gitkeep`), and its contents are gitignored when populated by a build.

### Deploying on AWS

Easiest path: **Elastic Beanstalk** with the Java SE / Corretto 25 platform.

1. `./build.sh` to produce the jar.
2. Provision an RDS Postgres instance.
3. `pip install awsebcli`, then in `backend/`: `eb init` → `eb create crm-prod --instance-types t4g.small --single`.
4. Set runtime env vars:
   ```sh
   eb setenv SPRING_PROFILES_ACTIVE=prod \
             DATABASE_URL=jdbc:postgresql://<rds-endpoint>:5432/crm \
             DATABASE_USERNAME=<user> \
             DATABASE_PASSWORD=<pw> \
             JWT_SECRET=<32+ random bytes>
   ```
5. `eb deploy` — live in ~2 min at the URL EB printed.

A leaner alternative is a small EC2 (t4g.small, ~$15/mo) running the jar under a `systemd` unit. Either way, the embedded Tomcat means no separate app-server install.

## Configuration

Backend configuration lives in [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml). All datasource and JWT settings honor environment variables, so you can override locally or in deployment without editing the file:

| Variable              | Default                                  |
| --------------------- | ---------------------------------------- |
| `DATABASE_URL`        | `jdbc:postgresql://localhost:5432/crm`   |
| `DATABASE_USERNAME`   | current OS user (`$USER`)                |
| `DATABASE_PASSWORD`   | empty                                    |
| `JWT_SECRET`          | dev-only fallback — **set in prod**      |
| `JWT_TTL_SECONDS`     | `3600`                                   |
| `SPRING_PROFILES_ACTIVE` | unset → `dev` (seeder runs)           |

Frontend dev-server proxy + multi-entry build config + `/admin*` rewrite middleware live in [`frontend/vite.config.ts`](frontend/vite.config.ts).

## Common tasks

```bash
# Reset the local development database (drop + recreate + reseed on next run)
./reset-db.sh

# Run on a different backend port (e.g. if 8080 is busy)
java -jar backend/target/crm-0.0.1-SNAPSHOT.jar --server.port=8081

# Free a stuck port
lsof -ti :8080 | xargs kill

# Add a new Flyway migration
# Create backend/src/main/resources/db/migration/V<N>__<name>.sql
```
