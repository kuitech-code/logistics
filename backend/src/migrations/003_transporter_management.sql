CREATE UNIQUE INDEX driver_assignments_one_active_driver
  ON driver_assignments(driver_id)
  WHERE ended_at IS NULL;

CREATE UNIQUE INDEX driver_assignments_one_active_vehicle
  ON driver_assignments(vehicle_id)
  WHERE ended_at IS NULL;

CREATE INDEX vehicles_org_active_idx
  ON vehicles(organization_id, active)
  WHERE deleted_at IS NULL;

CREATE INDEX drivers_verification_idx
  ON drivers(verification_status, licence_expires_at);

CREATE INDEX organization_member_roles_role_idx
  ON organization_member_roles(organization_id, role_id, user_id);
