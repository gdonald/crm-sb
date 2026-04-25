# crm-sb

A multi-tenant Customer Relationship Management SaaS — Spring Boot backend, React frontend.

See [ROADMAP.md](ROADMAP.md) for product direction and stack rationale.

## Repository layout

```
.
├── backend/              # Spring Boot 4 + Java 25 + Flyway + Postgres
├── frontend/             # React 19 + TypeScript 6 + Vite 8 + Bootstrap 5
├── docker-compose.yml    # Local Postgres for development
└── .github/workflows/    # CI: builds + tests both sides on every PR
```

## Prerequisites

| Tool             | Version | Notes                                       |
| ---------------- | ------- | ------------------------------------------- |
| Java             | 25      | `java -version` should report 25.x          |
| Node.js          | 22+     | `node --version`                            |
| Docker           | running | Required for local Postgres + backend tests |
| Maven            | —       | Use the bundled `./mvnw` wrapper            |

## First-time setup

```bash
# 1. Start the local Postgres (host port 5433 to avoid clashing with a
#    Homebrew/system Postgres on 5432)
docker compose up -d

# 2. Install frontend dependencies
cd frontend && npm install && cd ..
```

That's it — the Maven wrapper downloads its own toolchain on first use.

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
| Tenant Name   | `demo-co`         |
| Email         | `demo@demo.test`  |
| Password      | `demo1234`        |

The seeder is idempotent — it skips if the `demo-co` tenant already exists. In production, set `SPRING_PROFILES_ACTIVE=prod` (or anything not equal to `dev`) to disable seeding.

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

**Backend** (Testcontainers boots a real Postgres in Docker — daemon must be running):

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
| `DATABASE_URL`      | `jdbc:postgresql://localhost:5433/crm`   |
| `DATABASE_USERNAME` | `crm`                                    |
| `DATABASE_PASSWORD` | `crm`                                    |

Frontend dev-server proxy targets are in [`frontend/vite.config.ts`](frontend/vite.config.ts).

## Common tasks

```bash
# Reset the local database (drops the volume)
docker compose down -v && docker compose up -d

# Tail backend logs while running via Maven
cd backend && ./mvnw spring-boot:run | tee /tmp/crm.log

# Add a new Flyway migration
# Create backend/src/main/resources/db/migration/V<N>__<name>.sql
```
