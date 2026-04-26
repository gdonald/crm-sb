# crm-sb

A multi-tenant Customer Relationship Management SaaS — Spring Boot backend, React frontend.

See [ROADMAP.md](ROADMAP.md) for product direction and stack rationale.

## Repository layout

```
.
├── backend/              # Spring Boot 4 + Java 25 + Flyway + Postgres
├── frontend/             # React 19 + TypeScript 6 + Vite 8 + Bootstrap 5
├── run.sh                # Start backend + frontend together
├── test.sh               # Run all tests with coverage
└── .github/workflows/    # CI: builds + tests both sides on every PR
```

## Prerequisites

| Tool             | Version  | Notes                                                          |
| ---------------- | -------- | -------------------------------------------------------------- |
| Java             | 25       | `java -version` should report 25.x                             |
| Node.js          | 22+      | `node --version`                                               |
| PostgreSQL       | 14+      | Local install (e.g. Homebrew). Must accept connections on 5432 |
| Maven            | —        | Use the bundled `./mvnw` wrapper                               |

## First-time setup

`run.sh` and `test.sh` create the `crm` and `crm_test` databases automatically against your local Postgres on first run, so there's nothing to set up by hand. The Maven wrapper downloads its own toolchain on first use.

## Running the app

Open two terminals.

**Terminal 1 — backend** (serves `http://localhost:8080`):

```bash
cd backend
./mvnw spring-boot:run
```

The `dev` profile is active by default (via `spring.profiles.default: dev` in `application.yml`) and seeds a demo tenant on first run so you can log in immediately:

| Field         | Value             |
| ------------- | ----------------- |
| Tenant Name   | `Acme`            |
| Email         | `fred@aol.com`    |
| Password      | `changeme`        |

The seeder is idempotent — it skips if the `acme` tenant already exists. In production, set `SPRING_PROFILES_ACTIVE=prod` (or anything not equal to `dev`) to disable seeding.

**Terminal 2 — frontend** (serves `http://localhost:5173`, proxies `/api` and `/actuator` to the backend):

```bash
cd frontend
npm run dev
```

Then open http://localhost:5173.

### Verify it's alive

```bash
curl http://localhost:8080/actuator/health
# {"status":"UP"}
```

## Running the tests

**Backend** (uses your local Postgres — `test.sh` creates a `crm_test` database on first run if missing):

```bash
cd backend
./mvnw verify
```

**Frontend** (Vitest):

```bash
cd frontend
npm test           # one-shot
npm run test:watch # watch mode
```

**Both** (what CI runs): see [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Building for production

```bash
# Backend — produces backend/target/crm-0.0.1-SNAPSHOT.jar
cd backend && ./mvnw package

# Frontend — produces frontend/dist/
cd frontend && npm run build
```

Run the backend jar directly: `java -jar backend/target/crm-0.0.1-SNAPSHOT.jar`.

## Configuration

Backend configuration lives in [`backend/src/main/resources/application.yml`](backend/src/main/resources/application.yml). All datasource settings honor environment variables, so you can override locally without editing the file:

| Variable            | Default                                  |
| ------------------- | ---------------------------------------- |
| `DATABASE_URL`      | `jdbc:postgresql://localhost:5432/crm`   |
| `DATABASE_USERNAME` | current OS user (`$USER`)                |
| `DATABASE_PASSWORD` | empty                                    |

Frontend dev-server proxy targets are in [`frontend/vite.config.ts`](frontend/vite.config.ts).

## Common tasks

```bash
# Reset the local development database
dropdb crm && createdb crm

# Tail backend logs while running via Maven
cd backend && ./mvnw spring-boot:run | tee /tmp/crm.log

# Add a new Flyway migration
# Create backend/src/main/resources/db/migration/V<N>__<name>.sql
```
