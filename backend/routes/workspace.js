const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function omitPassword(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

// GET /api/workspace/members - any role can view the team list
router.get('/members', async (req, res, next) => {
  try {
    const members = await prisma.user.findMany({
      where: { workspaceId: req.user.workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ members: members.map(omitPassword) });
  } catch (err) {
    next(err);
  }
});

const inviteSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']),
});

// POST /api/workspace/members - ADMIN only: add a teammate directly to this workspace
router.post('/members', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { name, email, password, role } = inviteSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      const e = new Error('Email in use');
      e.status = 409;
      e.publicMessage = 'That email is already registered.';
      throw e;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, passwordHash, role, workspaceId: req.user.workspaceId },
    });
    res.status(201).json({ member: omitPassword(user) });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please check the member details.';
    }
    next(err);
  }
});

const roleSchema = z.object({ role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']) });

// PATCH /api/workspace/members/:id/role - ADMIN only
router.patch('/members/:id/role', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { role } = roleSchema.parse(req.body);

    // updateMany is used (not update) so we can scope by workspaceId in the
    // WHERE clause itself - an admin can never touch another workspace's user
    // even by guessing an id, and we get a clean "not found" if count is 0.
    const result = await prisma.user.updateMany({
      where: { id: req.params.id, workspaceId: req.user.workspaceId },
      data: { role },
    });
    if (result.count === 0) {
      const e = new Error('Not found');
      e.status = 404;
      e.publicMessage = 'Member not found.';
      throw e;
    }
    const member = await prisma.user.findUnique({ where: { id: req.params.id } });
    res.json({ member: omitPassword(member) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
