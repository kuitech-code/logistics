import type { PoolClient } from "pg";

import { database } from "../../config/database.js";

export async function hasOrganizationRole(
  organizationId: string,
  userId: string,
  roles: readonly string[],
  client?: PoolClient,
): Promise<boolean> {
  const executor = client ?? database;
  const result = await executor.query(
    `SELECT 1
       FROM organization_members om
       JOIN organizations o
         ON o.id = om.organization_id
        AND o.deleted_at IS NULL
       JOIN organization_member_roles omr
         ON omr.organization_id = om.organization_id
        AND omr.user_id = om.user_id
       JOIN roles r ON r.id = omr.role_id
      WHERE om.organization_id = $1
        AND om.user_id = $2
        AND om.status = 'ACTIVE'
        AND r.name = ANY($3::text[])
      LIMIT 1`,
    [organizationId, userId, roles],
  );
  return result.rowCount !== 0;
}
