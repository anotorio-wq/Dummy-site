import { PrismaClient } from '@prisma/client';

// For production with Prisma Accelerate, install @prisma/extension-accelerate and add:
// import { withAccelerate } from '@prisma/extension-accelerate';
// Then: return new PrismaClient({...}).$extends(withAccelerate());

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  return new PrismaClient({
    log: process.env['NODE_ENV'] === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();
if (process.env['NODE_ENV'] !== 'production') globalForPrisma.prisma = prisma;
