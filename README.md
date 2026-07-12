# crm-sb

A multi-tenant CRM demo app. Spring Boot on the backend, React on the frontend.

## Design

The frontend is two separate single-page apps that share an origin and a JWT session:

- **User app** — `index.html`, served at `/`, `/login`, `/companies`, `/contacts`, `/forms`, and so on.
- **Admin app** — `admin.html`, served under `/admin`. Only users with the `Admin` role get there.

In production Spring Boot serves both from inside the jar. Unknown `/admin*` URLs fall back to `admin.html`, everything else to `index.html`, and `/api/*` still 404s cleanly: [`WebMvcConfig`](backend/src/main/java/com/crm/config/WebMvcConfig.java).

## Stack

- **Backend**: Spring Boot 4, Java 17, Spring Security (JWT), JPA/Hibernate, Flyway, Postgres. Bucket4j rate-limits the auth endpoints, errors come back as RFC 7807 problem details, and springdoc serves Swagger in dev.
- **Frontend**: React 19, TypeScript, Vite (multi-page), Bootstrap 5, TanStack Query, React Router, react-hook-form + zod. Tests run on Vitest with MSW for HTTP mocking.

## Requirements

- Java 17
- Node 22+
- PostgreSQL 14+ on 5432

Maven comes from the bundled `./mvnw`. The first `bin/run.sh` or `bin/test.sh` creates the `crm` and `crm_test` databases.

## Development

```bash
bin/run.sh
```

Backend on `http://localhost:8080`, Vite on `http://localhost:5173` with hot reload.

Open `/` for the user app or `/admin` for the admin app.

The `dev` profile seeds a tenant with two logins (password `changeme` for both):

| Email               | Role  |
| ------------------- | ----- |
| `fred@aol.com`      | user  |
| `admin@example.com` | admin |

It also generates a pile of fake companies, contacts, deals, and leads so the app isn't empty. It's all deterministic (Datafaker seed 42) and idempotent, so a DB reset always looks the same. Set `SPRING_PROFILES_ACTIVE=prod` to turn the seeder off.

## Tests

```bash
bin/test.sh
```

Runs both sides with coverage: backend on Maven + JaCoCo against a `crm_test` database, frontend on ESLint, a type-check, and Vitest. The goal is 100% coverage on both sides. [`bin/coverage-summary.sh`](bin/coverage-summary.sh) prints a per-class breakdown.

Run one side at a time:

```bash
cd backend && ./mvnw verify
cd frontend && npm test
```

## API docs

With the backend running in dev:

- Swagger UI: `http://localhost:8080/swagger-ui.html`
- OpenAPI JSON: `http://localhost:8080/v3/api-docs`

Grab a token to authorize requests:

```bash
curl -s -X POST http://localhost:8080/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"changeme"}' | jq -r .token
```

Both paths are disabled under the `prod` profile.

## Build

```bash
bin/build.sh
```

Builds the frontend, copies it into the backend's static folder, and packages the jar at `backend/target/crm-0.0.1-SNAPSHOT.jar`. The jar has everything, so running it is just:

```bash
java -jar backend/target/crm-0.0.1-SNAPSHOT.jar
```

Keep using `bin/run.sh` for day-to-day dev. `bin/build.sh` is only for producing a release.

## Deploy

`bin/deploy.sh` builds the jar, ships it to a Linux host over ssh, and restarts a systemd user service. No root needed once the host is set up. Configure the target in a local `.env` (copy `.env.example`):

```bash
cp .env.example .env   # set DEPLOY_SSH=you@host
bin/deploy.sh
```

On the server the app runs as a systemd user unit behind nginx, which terminates TLS and proxies to it. The one-time server setup (the unit file, Postgres role, nginx vhost, certbot) is standard and only the vhost and cert need root.

## Configuration

Everything reads from environment variables, so you never edit [`application.yml`](backend/src/main/resources/application.yml) to deploy:

| Variable                           | Default                                |
| ---------------------------------- | -------------------------------------- |
| `SPRING_PROFILES_ACTIVE`           | `dev` (seeder runs)                    |
| `DATABASE_URL`                     | `jdbc:postgresql://localhost:5432/crm` |
| `DATABASE_USERNAME`                | current OS user                        |
| `DATABASE_PASSWORD`                | empty                                  |
| `JWT_SECRET`                       | dev fallback, **set this in prod**     |
| `JWT_TTL_SECONDS`                  | `259200`                               |
| `SERVER_PORT`                      | `8080`                                 |
| `CRM_RATELIMIT_AUTH_CAPACITY`      | `10`                                   |
| `CRM_RATELIMIT_AUTH_REFILLSECONDS` | `60`                                   |

Behind a reverse proxy, set `SERVER_FORWARD_HEADERS_STRATEGY=framework` so redirects and rate limiting see the real scheme and client IP.

## Handy commands

```bash
bin/reset-db.sh                     # drop, recreate, reseed the dev database
lsof -ti :8080 | xargs kill       # free a stuck port

# new migration:
# backend/src/main/resources/db/migration/V<N>__<name>.sql
```
