# Logistics Marketplace

A modular logistics marketplace for connecting cargo owners with transporters.

## Development

Requirements:

- Node.js 24
- npm 11
- Docker with Docker Compose, or a local PostgreSQL/PostGIS instance

Start PostgreSQL:

```bash
docker compose up -d postgres
```

Install dependencies and apply database migrations:

```bash
npm install
npm run migrate --workspace backend
```

Start the web and API development servers:

```bash
npm run dev
```

The API currently includes account registration/login, organization creation,
organization invitations, vehicle registration/listing, driver profile
registration, organization-scoped driver/vehicle assignment, multi-stop trip
creation and publishing, public trip search, and segment-based capacity
reservations under `/api/v1`. Authenticated requests use a bearer access token;
the refresh token is issued as an HTTP-only cookie.

Pending capacity reservations expire after 15 minutes by default. Configure
`CAPACITY_RESERVATION_TTL_SECONDS` to change this hold duration.

Database migrations are versioned in `backend/src/migrations/` and run in a
transaction with a PostgreSQL advisory lock.

## Repository layout

- `backend/`: Node.js, Express, and TypeScript API
- `apps/web/`: React and Vite customer and operations web application
- `apps/mobile/`: React Native and Expo applications (added in a later milestone)
- `apps/admin/`: Administration application (added in a later milestone)
- `packages/shared-types/`: Shared domain types and contracts
- `documentation/`: Architecture and API documentation
