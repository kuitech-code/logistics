import type { PoolClient } from "pg";

import { hasOrganizationRole } from "../organizations/organization.access.js";

export type OperableTrip = {
  organization_id: string | null;
  transporter_user_id: string;
  vehicle_id: string;
  driver_id: string | null;
};

export async function canOperateTrip(
  client: PoolClient,
  trip: OperableTrip,
  userId: string,
): Promise<boolean> {
  if (
    trip.organization_id &&
    (await hasOrganizationRole(
      trip.organization_id,
      userId,
      ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      client,
    ))
  ) {
    return true;
  }

  if (!trip.organization_id && trip.transporter_user_id === userId) {
    return true;
  }

  if (!trip.driver_id) return false;

  const assignedDriverResult = await client.query(
    `SELECT 1
       FROM drivers d
       JOIN driver_assignments da
         ON da.driver_id = d.id
        AND da.vehicle_id = $2
        AND da.ended_at IS NULL
       LEFT JOIN organization_members om
         ON om.user_id = d.user_id
        AND om.organization_id = $3
        AND om.status = 'ACTIVE'
      WHERE d.id = $1
        AND d.user_id = $4
        AND ($3::uuid IS NULL OR om.user_id IS NOT NULL)
      LIMIT 1`,
    [trip.driver_id, trip.vehicle_id, trip.organization_id, userId],
  );
  return (assignedDriverResult.rowCount ?? 0) > 0;
}
