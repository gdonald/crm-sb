# Roadmap

A living document describing the direction of this CRM SaaS. Items are organized into **Now / Next / Later** under capability pillars. Dates are intentionally absent — sequence and intent matter more than calendar commitments.

## Vision

A multi-tenant Customer Relationship Management platform that helps small and mid-sized teams track the companies they sell to, the people they talk to, and the work in between. Optimized for clarity over feature surface area: every pillar should feel finished before the next one starts.

## Stack

Versions reflect the current latest stable as of **2026-04-25**. The dependency policy below keeps them moving forward — treat the numbers here as a starting floor, not a pin.

### Backend
- **Java 25** (LTS).
- **Spring Boot 4.0.5** — pulls in Spring Framework 7.0.6, Spring Security 7.0.0, Hibernate 7.1.8.
- **Spring Data JPA** (via Spring Boot BOM).
- **Spring Security 7.0.0** with method-level security (`@PreAuthorize` / `@PostAuthorize`).
- **Hibernate Validator** (JSR 380, via Spring Boot BOM) for request DTO validation.
- **Flyway 12.4.0** for SQL migrations.
- **PostgreSQL 18.3**.
- Backend integration tests connect to a local PostgreSQL instance using a dedicated `crm_test` database; real Flyway migrations apply on every test JVM, no Docker, no mocked DB.

### Frontend
- **React 19.2.5** + **TypeScript 6.0.3**.
- **Vite 8.0.x** (Rolldown-based bundler).
- **React Router 7.14.2**.
- **TanStack Query 5.99.x**.
- **Bootstrap 5.3.8** with **react-bootstrap 2.10.10** for component bindings.

### Cross-cutting
- **API:** Versioned REST at `/api/v1`, JSON request/response, JWT-based auth.
- **Layout:** Monorepo — `backend/` (Spring Boot) and `frontend/` (React).
- **Dependency policy:** Track the latest stable release of every dependency. Renovate or Dependabot keeps `pom.xml` / `package.json` current; patch and minor bumps auto-merge on green CI; major-version bumps land as their own PRs with a brief upgrade note.

## Multi-tenancy

Shared-database, shared-schema isolation using a `tenant_id` discriminator on every tenant-scoped table. Defense in depth:

1. **Hibernate filter** auto-applied to every tenant-scoped entity, so repository queries cannot accidentally read across tenants.
2. **Method-level security** (`@PreAuthorize` / `@PostAuthorize`) on service-layer methods that touch tenant-owned data, so even a misrouted controller call is rejected before hitting the DB.
3. **Bean validation** (Hibernate Validator / JSR 380) on all request DTOs, so malformed or hostile payloads are rejected at the API edge before any tenant-scoped logic runs.

The active tenant is resolved from the authenticated user's claims on each request and exposed to the security context.

> **Why shared-DB:** simplest to operate, cheapest to scale to the first hundreds of tenants. Schema-per-tenant or DB-per-tenant remain options if a customer's compliance requirements demand it later.

## Data model (v1 core)

- **Tenant** — the top-level isolation boundary. Owns Users, Companies, Contacts.
- **Company** — `belongs_to Tenant`, `has_many Contacts`. Fields: name, domain, industry, size, notes, timestamps.
- **Contact** — `belongs_to Tenant`, `belongs_to Company`. Fields: first/last name, email, phone, title, notes, timestamps.
- **User** — `belongs_to Tenant`. Authenticates and acts within a single tenant.

Every tenant-scoped table has `tenant_id` as a non-null FK, indexed alongside the primary lookup columns.

---

## Now — Foundations

The minimum that makes this a usable product for one tenant.

### Platform
- [ ] Monorepo scaffold: `backend/` (Spring Boot 3.x, Java 21) and `frontend/` (Vite + React + TS).
- [ ] PostgreSQL via Docker Compose for local dev.
- [ ] Flyway baseline migration: `tenants`, `users`, `companies`, `contacts`.
- [ ] Health check endpoint and CI (build + test on PR).

### Auth & tenancy
- [ ] Tenant signup flow: creates Tenant + first User (owner role).
- [ ] Email/password login, JWT issuance, refresh token rotation.
- [ ] Tenant-scoping filter applied automatically to all repository queries.

### Companies
- [ ] CRUD API: list (paginated), get, create, update, delete.
- [ ] React views: list with search, detail page, create/edit form.

### Contacts
- [ ] CRUD API scoped to a Company (`/companies/{id}/contacts`) and a tenant-wide list.
- [ ] React views: contacts tab on Company detail, tenant-wide contacts list, create/edit form.

### Quality bar
- [ ] Repository + service tests against a real local Postgres (`crm_test` database), no mocked DB.
- [ ] Cross-tenant access tests: every tenant-scoped endpoint has a test proving a user from Tenant A cannot read or mutate Tenant B's data.
- [ ] Validation tests: invalid payloads (missing required fields, bad email, oversized strings) return 400 with field-level errors, never 500.
- [ ] Frontend component tests for list/detail/form flows.

---

## Next — Make it real

What turns the foundation into something a team would actually pay for.

### Users & permissions
- [ ] Invite teammates by email; pending invitations table.
- [ ] Role model: Owner / Admin / Member with route- and field-level enforcement.
- [ ] Per-user activity audit log (who changed what, when).

### Pipeline
- [ ] **Deal** entity: `belongs_to Tenant`, optional `Company` and `Contact`, stage, value, close date.
- [ ] Configurable pipeline stages per tenant.
- [ ] Kanban board UI with drag-to-stage.

### Activity
- [ ] **Note**, **Task**, and **Call/Meeting** entities attachable to Company / Contact / Deal.
- [ ] Unified timeline on each detail page.
- [ ] Task due-date reminders (in-app first, email later).

### Import/export
- [ ] CSV import for Companies and Contacts with column mapping and dry-run preview.
- [ ] CSV export of any list view.

---

## Later — Differentiation & scale

Bets that depend on traction, not on foundations.

### Integrations
- [ ] Email sync (Gmail / Microsoft 365) — log threads against Contacts.
- [ ] Calendar sync — auto-create Meeting activities.
- [ ] Public webhooks for tenant events (contact.created, deal.stage_changed, etc.).
- [ ] Public REST API + per-tenant API keys.

### Reporting
- [ ] Saved views and filters.
- [ ] Dashboard widgets: pipeline value by stage, activity volume, win rate.
- [ ] Scheduled email digests.

### Admin & ops
- [ ] Per-tenant usage metering (for future billing).
- [ ] Stripe-based subscription billing.
- [ ] SSO (SAML / OIDC) for enterprise tenants.
- [ ] Tenant data export (GDPR/portability).

### Scale & isolation
- [ ] Read replicas for heavy reporting queries.
- [ ] Optional schema-per-tenant migration path for compliance-sensitive customers.
- [ ] Background job infrastructure (queue + workers) for imports, syncs, digests.

---

## Explicit non-goals (for now)

Saying no early prevents drift.

- **Marketing automation** (drip campaigns, email blasts) — different product shape.
- **Helpdesk / ticketing** — overlaps with dedicated tools.
- **Mobile native apps** — responsive web first; native is a Later-Later decision.
- **AI-everywhere features** — revisit once the data model has earned the right.

---

## How this document evolves

- Items move **Later → Next → Now** as scope sharpens; they don't get added directly to Now.
- Anything in Now should fit on a single page; if it grows, something is missing from a higher tier.
- Shipped items are removed, not crossed out — git history is the changelog.
