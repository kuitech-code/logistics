CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  phone text,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  account_status text NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (account_status IN (
      'PENDING_VERIFICATION',
      'ACTIVE',
      'SUSPENDED',
      'DEACTIVATED'
    )),
  email_verified_at timestamptz,
  phone_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_phone_unique UNIQUE (phone)
);

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid REFERENCES users(id),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id),
  name text NOT NULL,
  registration_number text,
  tax_number text,
  verification_status text NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT organizations_registration_number_unique UNIQUE (registration_number)
);

CREATE TABLE organization_members (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'INVITED'
    CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED')),
  invited_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  PRIMARY KEY (organization_id, user_id)
);

CREATE TABLE organization_member_roles (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (organization_id, user_id, role_id),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES organization_members(organization_id, user_id)
    ON DELETE CASCADE
);

CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id),
  owner_user_id uuid NOT NULL REFERENCES users(id),
  registration_number text NOT NULL UNIQUE,
  vehicle_type text NOT NULL,
  make text,
  model text,
  model_year integer,
  max_load_kg integer NOT NULL CHECK (max_load_kg > 0),
  max_volume_m3 numeric(10, 3) CHECK (max_volume_m3 > 0),
  verification_status text NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE vehicle_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  document_type text NOT NULL,
  object_key text NOT NULL,
  expires_at timestamptz,
  verification_status text NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  licence_number text NOT NULL UNIQUE,
  licence_class text,
  licence_expires_at timestamptz,
  verification_status text NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE driver_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES drivers(id),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT driver_assignments_active_unique UNIQUE NULLS NOT DISTINCT
    (driver_id, vehicle_id, ended_at)
);

CREATE TABLE trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id),
  transporter_user_id uuid NOT NULL REFERENCES users(id),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  driver_id uuid REFERENCES drivers(id),
  origin_location geography(Point, 4326),
  origin_text text NOT NULL,
  destination_location geography(Point, 4326),
  destination_text text NOT NULL,
  departure_at timestamptz NOT NULL,
  estimated_arrival_at timestamptz,
  available_capacity_kg integer NOT NULL CHECK (available_capacity_kg > 0),
  booking_deadline_at timestamptz,
  status text NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN (
      'DRAFT',
      'PUBLISHED',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
      'SUSPENDED'
    )),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE trip_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  stop_order integer NOT NULL CHECK (stop_order >= 1),
  name text NOT NULL,
  location geography(Point, 4326),
  planned_arrival_at timestamptz,
  planned_departure_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trip_stops_trip_order_unique UNIQUE (trip_id, stop_order)
);

CREATE TABLE cargo_categories (
  id smallserial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id),
  customer_id uuid NOT NULL REFERENCES users(id),
  pickup_stop_id uuid NOT NULL REFERENCES trip_stops(id),
  delivery_stop_id uuid NOT NULL REFERENCES trip_stops(id),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN (
      'PENDING',
      'QUOTED',
      'ACCEPTED',
      'CONFIRMED',
      'COLLECTED',
      'IN_TRANSIT',
      'DELIVERED',
      'COMPLETED',
      'REJECTED',
      'CANCELLED',
      'EXPIRED',
      'DISPUTED'
    )),
  pickup_instructions text,
  delivery_instructions text,
  quoted_amount_minor bigint,
  currency text NOT NULL DEFAULT 'KES',
  expires_at timestamptz,
  confirmed_at timestamptz,
  collected_at timestamptz,
  delivered_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT bookings_stop_order_check CHECK (
    pickup_stop_id != delivery_stop_id
  ),
  CONSTRAINT bookings_amount_minor_check CHECK (
    quoted_amount_minor IS NULL OR quoted_amount_minor >= 0
  )
);

CREATE TABLE booking_cargo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  category_id smallint NOT NULL REFERENCES cargo_categories(id),
  description text NOT NULL,
  weight_kg integer NOT NULL CHECK (weight_kg > 0),
  length_mm integer CHECK (length_mm > 0),
  width_mm integer CHECK (width_mm > 0),
  height_mm integer CHECK (height_mm > 0),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  handling_requirements text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE capacity_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id),
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  pickup_stop_id uuid NOT NULL REFERENCES trip_stops(id),
  delivery_stop_id uuid NOT NULL REFERENCES trip_stops(id),
  reserved_weight_kg integer NOT NULL CHECK (reserved_weight_kg > 0),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  CONSTRAINT capacity_reservations_stops_check CHECK (
    pickup_stop_id != delivery_stop_id
  )
);

CREATE TABLE quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  transporter_user_id uuid NOT NULL REFERENCES users(id),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL DEFAULT 'KES',
  valid_until timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'WITHDRAWN')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES bookings(id),
  subscription_id uuid,
  payer_user_id uuid NOT NULL REFERENCES users(id),
  provider text NOT NULL,
  provider_reference text,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL DEFAULT 'KES',
  status text NOT NULL DEFAULT 'INITIATED'
    CHECK (status IN (
      'INITIATED',
      'PENDING',
      'SUCCEEDED',
      'FAILED',
      'REFUND_PENDING',
      'REFUNDED',
      'CANCELLED'
    )),
  commission_minor bigint NOT NULL DEFAULT 0 CHECK (commission_minor >= 0),
  provider_payload jsonb,
  initiated_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_subject_check CHECK (
    (booking_id IS NOT NULL AND subscription_id IS NULL)
    OR (booking_id IS NULL AND subscription_id IS NOT NULL)
  ),
  CONSTRAINT payments_provider_reference_unique UNIQUE (provider, provider_reference)
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id),
  transporter_user_id uuid REFERENCES users(id),
  plan_code text NOT NULL,
  billing_period text NOT NULL CHECK (billing_period IN ('MONTHLY', 'ANNUAL')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL DEFAULT 'KES',
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
  starts_at timestamptz,
  ends_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscriptions_subject_check CHECK (
    (organization_id IS NOT NULL AND transporter_user_id IS NULL)
    OR (organization_id IS NULL AND transporter_user_id IS NOT NULL)
  )
);

ALTER TABLE payments
  ADD CONSTRAINT payments_subscription_fk
  FOREIGN KEY (subscription_id) REFERENCES subscriptions(id);

CREATE TABLE location_updates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES trips(id),
  driver_id uuid NOT NULL REFERENCES drivers(id),
  location geography(Point, 4326) NOT NULL,
  heading_degrees numeric(5, 2) CHECK (heading_degrees BETWEEN 0 AND 360),
  speed_kph numeric(6, 2) CHECK (speed_kph >= 0),
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  channel text NOT NULL
    CHECK (channel IN ('IN_APP', 'PUSH', 'SMS', 'EMAIL')),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'SENT', 'DELIVERED', 'FAILED', 'READ')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  reviewer_id uuid NOT NULL REFERENCES users(id),
  reviewed_user_id uuid NOT NULL REFERENCES users(id),
  driver_id uuid REFERENCES drivers(id),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id),
  opened_by uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED')),
  resolution text,
  resolved_by uuid REFERENCES users(id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES users(id),
  organization_id uuid REFERENCES organizations(id),
  entity_type text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  changes jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX users_phone_idx ON users(phone);
CREATE INDEX organization_members_user_idx ON organization_members(user_id);
CREATE INDEX vehicles_owner_idx ON vehicles(owner_user_id);
CREATE INDEX vehicles_organization_idx ON vehicles(organization_id);
CREATE INDEX trips_vehicle_departure_idx ON trips(vehicle_id, departure_at);
CREATE INDEX trips_status_departure_idx ON trips(status, departure_at);
CREATE INDEX trip_stops_trip_order_idx ON trip_stops(trip_id, stop_order);
CREATE INDEX bookings_trip_status_idx ON bookings(trip_id, status);
CREATE INDEX bookings_customer_created_idx ON bookings(customer_id, created_at DESC);
CREATE INDEX capacity_reservations_trip_status_idx
  ON capacity_reservations(trip_id, status);
CREATE INDEX payments_booking_idx ON payments(booking_id);
CREATE INDEX payments_status_created_idx ON payments(status, created_at);
CREATE INDEX location_updates_trip_recorded_idx
  ON location_updates(trip_id, recorded_at DESC);
CREATE INDEX notifications_user_status_idx
  ON notifications(user_id, status, created_at DESC);
CREATE INDEX audit_logs_actor_created_idx
  ON audit_logs(actor_user_id, created_at DESC);
CREATE INDEX audit_logs_entity_idx
  ON audit_logs(entity_type, entity_id);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER organizations_set_updated_at
BEFORE UPDATE ON organizations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER vehicles_set_updated_at
BEFORE UPDATE ON vehicles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER drivers_set_updated_at
BEFORE UPDATE ON drivers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trips_set_updated_at
BEFORE UPDATE ON trips
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER bookings_set_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER payments_set_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER subscriptions_set_updated_at
BEFORE UPDATE ON subscriptions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO roles (name, description) VALUES
  ('CUSTOMER', 'Can search, quote, book, pay for, and review transport'),
  ('INDIVIDUAL_TRANSPORTER', 'Can manage vehicles, trips, bookings, and earnings'),
  ('TRANSPORT_COMPANY_OWNER', 'Can manage an organization and its users'),
  ('DISPATCHER', 'Can manage assigned vehicles and bookings'),
  ('DRIVER', 'Can view assigned trips and report trip progress'),
  ('PLATFORM_ADMINISTRATOR', 'Can manage and moderate the platform');

INSERT INTO cargo_categories (code, name) VALUES
  ('FURNITURE', 'Furniture'),
  ('HOUSEHOLD_GOODS', 'Household goods'),
  ('AGRICULTURAL_PRODUCE', 'Agricultural produce'),
  ('CONSTRUCTION_MATERIALS', 'Construction materials'),
  ('COMMERCIAL_MERCHANDISE', 'Commercial merchandise'),
  ('MACHINERY', 'Machinery'),
  ('PARCELS', 'Parcels'),
  ('OTHER', 'Other permitted cargo');
