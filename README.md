# Logistics Marketplace

A modular logistics marketplace for connecting cargo owners with transporters.

## Development

Requirements:

- Node.js 24
- npm 11

Install dependencies and run the web app:

```bash
npm install
npm run dev --workspace web
```

Open the Vite URL shown in the terminal:

http://localhost:5173/logistics/

The web app includes route search and a guided shipment workflow. TypeScript
does not need a separate development command: Vite compiles the React `.tsx`
files and reloads the page as you edit. Run `npm run typecheck` to check
TypeScript types.

To run both the web app and API:

```bash
npm run dev
```

The root command starts Vite on port 5173 and the API on port 4000. To use
database-backed API features, also start PostgreSQL with PostGIS and apply
migrations:

```bash
docker compose up -d postgres
npm run migrate --workspace backend
```

Configure `.env` with a `DATABASE_URL` for your PostgreSQL/PostGIS database if
it does not use the example connection in `.env.example`.

When both services and the database are running, the application includes
transporter trip publishing, route search, booking management, and driver tools.
Vite proxies its API
requests to `VITE_API_URL` from the root `.env` file (default:
`http://localhost:4000`), including when Vite selects another port because
5173 is already in use.
Owners can create an account or sign in, set up an organization and truck,
register themselves as a driver, assign the driver to the truck, and publish a
trip with its route, departure, and available capacity. For another driver,
create their account in the driver portal first, invite their email from the
owner setup, then have them sign in, accept the invitation, and register their
licence details. The owner can then refresh the driver list and assign them to
a truck. Drivers sign out and back in after registering their profile so their
account receives the driver role. Customers can create an account or sign in
before submitting a request. Owners who drive can use the same driver portal.
Transporters can review new requests in their booking inbox and send a KSH
quote; customers can accept the quote from their request list.
After signing in, customers can track booking and trip status, then confirm
delivery after the driver marks the cargo delivered. They can cancel pending,
quoted, or confirmed requests before pickup. Drivers can accept or reject
requests, start a published trip, and record pickup and delivery from their
booking inbox. Transporters can review their trips, start or complete them,
and see an error if completion is blocked by undelivered bookings.
Access tokens are kept in memory and cleared when the page reloads.

The API currently includes account registration/login, organization creation,
organization invitations, vehicle registration/listing, driver profile
registration and self-profile lookup, organization-scoped driver listing and driver/vehicle
assignment, multi-stop trip creation and publishing, paginated public trip
search by route, departure window, and minimum offered capacity, and
segment-based capacity reservations under `/api/v1`. Authorized transporters and assigned drivers can
start published trips and complete in-progress trips; each transition is
recorded in trip status history. Cargo owners can create booking requests with
cargo details and view their bookings. The assigned driver can accept a
request, which confirms its capacity hold, or reject it, which releases the
hold. Transporters can also review organization booking requests and issue
quotes; customers can accept quotes. Drivers can record pickup and delivery,
and customers can confirm receipt. Trips cannot be completed while confirmed
cargo is still awaiting delivery.
Authenticated requests use a bearer access token; the refresh token is issued
as an HTTP-only cookie.

The website brings transporter, customer, and driver tasks into one shipment
journey: publish a trip, request cargo space, review a quote, collect and
deliver cargo, and confirm receipt. Public trip search includes ordered stop
IDs and names for booking pickup and delivery selection.

Booking and trip lifecycle endpoints:

- `POST /api/v1/trips/:tripId/bookings` creates a request and temporary
  segment-capacity hold.
- `GET /api/v1/bookings` lists the authenticated customer's requests and quotes.
- `GET /api/v1/drivers/me/bookings` lists active bookings for trips assigned to
  the authenticated driver.
- `GET /api/v1/drivers/me` returns the authenticated user's driver profile, if
  one exists.
- `POST /api/v1/organizations/:organizationId/invitations` invites an existing
  account to join as a driver or dispatcher.
- `POST /api/v1/organizations/:organizationId/invitations/accept` accepts the
  authenticated user's pending organization invitation.
- `GET /api/v1/organizations/:organizationId/drivers` lists eligible drivers
  and their active vehicle assignments for an authorized transporter.
- `POST /api/v1/bookings/:bookingId/accept` accepts a booking request as its
  assigned driver and confirms the capacity hold.
- `POST /api/v1/bookings/:bookingId/reject` rejects a booking request as its
  assigned driver and releases the capacity hold.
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
