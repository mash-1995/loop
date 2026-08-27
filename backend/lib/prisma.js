const { PrismaClient } = require('@prisma/client');

// Reuse a single PrismaClient across hot-reloads/route imports instead of
// opening a new connection pool per require().
const prisma = global.__loopPrisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') global.__loopPrisma = prisma;

module.exports = prisma;
