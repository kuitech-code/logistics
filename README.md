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

Install dependencies:

```bash
npm install
```

Start the web and API development servers:

```bash
npm run dev
```

## Repository layout

- `backend/`: Node.js, Express, and TypeScript API
- `apps/web/`: React and Vite customer and operations web application
- `apps/mobile/`: React Native and Expo applications (added in a later milestone)
- `apps/admin/`: Administration application (added in a later milestone)
- `packages/shared-types/`: Shared domain types and contracts
- `documentation/`: Architecture and API documentation
