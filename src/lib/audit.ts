import { prisma } from '@/lib/prisma';

interface AuditLogParams {
  organizationId: string;
  userId: string;
  userEmail: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export async function auditLog(params: AuditLogParams): Promise<void> {
  await prisma.auditLog.create({ data: params }).catch(() => {
    console.error('[auditLog] Failed to write audit log');
  });
}
