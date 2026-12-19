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
reservations under `/api/v1`. Authorized transporters and assigned drivers can
start published trips and complete in-progress trips; each transition is
recorded in trip status history. Cargo owners can create booking requests with
cargo details, view their bookings, and accept transporter quotes. Transporters
can review organization booking requests, issue quotes, and cancel bookings.
Booking creation temporarily holds route capacity; accepting a quote confirms
the hold. Drivers can record pickup and delivery, and customers can confirm
receipt. Trips cannot be completed while confirmed cargo is still awaiting
delivery. Payments are not yet integrated. Authenticated requests use a bearer
access token; the refresh token is issued as an HTTP-only cookie.

The cargo-owner search on the partner-preview page is interactive but uses
sample data only; it does not send requests to the API.

Booking and trip lifecycle endpoints:

- `POST /api/v1/trips/:tripId/bookings` creates a request and temporary
  segment-capacity hold.
- `GET /api/v1/bookings` lists the authenticated customer's requests and quotes.
- `GET /api/v1/organizations/:organizationId/bookings` lists requests for an
  authorized transporter organization.
- `POST /api/v1/bookings/:bookingId/quotes` submits a quote as the trip's
  transporter.
- `POST /api/v1/bookings/:bookingId/accept-quote` accepts a quote and confirms
  the capacity hold.
- `POST /api/v1/bookings/:bookingId/collect` records cargo pickup.
- `POST /api/v1/bookings/:bookingId/deliver` records cargo delivery.
- `POST /api/v1/bookings/:bookingId/confirm-delivery` confirms receipt as the
  cargo owner.
- `DELETE /api/v1/bookings/:bookingId` cancels a request and releases its hold.
- `POST /api/v1/trips/:tripId/start` starts a published trip.
- `POST /api/v1/trips/:tripId/complete` completes an in-progress trip.

Pending capacity reservations and booking requests expire after 15 minutes by
default. Configure `CAPACITY_RESERVATION_TTL_SECONDS` to change this hold
duration.

Database migrations are versioned in `backend/src/migrations/` and run in a
transaction with a PostgreSQL advisory lock.

## Repository layout

- `backend/`: Node.js, Express, and TypeScript API
- `apps/web/`: React and Vite customer and operations web application
- `apps/mobile/`: React Native and Expo applications (added in a later milestone)
- `apps/admin/`: Administration application (added in a later milestone)
- `packages/shared-types/`: Shared domain types and contracts
- `documentation/`: Architecture and API documentation
