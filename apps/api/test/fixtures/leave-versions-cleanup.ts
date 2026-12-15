import { PrismaClient } from '@prisma/client';

// Cleanup for suites whose companies have leave types: a leave type version in force never changes or goes
// (leave_type_versions_guard, YX_VERSION_IN_FORCE), so deleting the company cascaded into the guard and the company
// stayed behind. As the database owner, in one transaction, the guard is off only for these companies' rows: the
// ALTER is transactional and holds the table's lock, so no other session ever sees the guard off.
export async function dropLeaveTypeVersions(orgIds: string[]): Promise<void> {
  const owner = new PrismaClient({ datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } } });
  try {
    await owner.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT set_config('app.is_super_admin', 'on', true)`);
      await tx.$executeRawUnsafe('ALTER TABLE leave_type_versions DISABLE TRIGGER leave_type_versions_guard');
      await tx.$executeRaw`DELETE FROM leave_type_versions WHERE organization_id = ANY(${orgIds}::uuid[])`;
      await tx.$executeRawUnsafe('ALTER TABLE leave_type_versions ENABLE TRIGGER leave_type_versions_guard');
    });
  } finally {
    await owner.$disconnect();
  }
}
