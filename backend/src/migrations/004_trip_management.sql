ALTER TABLE capacity_reservations
  ADD COLUMN customer_user_id uuid REFERENCES users(id);

UPDATE capacity_reservations cr
   SET customer_user_id = b.customer_id
  FROM bookings b
 WHERE cr.booking_id = b.id
   AND cr.customer_user_id IS NULL;

CREATE INDEX capacity_reservations_customer_idx
  ON capacity_reservations(customer_user_id, status, expires_at);

CREATE TABLE trip_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid NOT NULL REFERENCES users(id),
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX trip_status_history_trip_changed_idx
  ON trip_status_history(trip_id, changed_at DESC);
