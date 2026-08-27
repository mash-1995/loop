const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');

const prisma = require('../lib/prisma');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function signToken(user) {
  return jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function sanitizeUser(user, workspaceName) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    workspaceId: user.workspaceId,
    workspaceName,
  };
}

const signupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  workspaceName: z.string().min(1),
});

// POST /api/auth/signup - creates a brand new Workspace + the first User as ADMIN
router.post('/signup', async (req, res, next) => {
  try {
    const { name, email, password, workspaceName } = signupSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      const e = new Error('Email in use');
      e.status = 409;
      e.publicMessage = 'An account with that email already exists.';
      throw e;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Create workspace + admin user together so a failure never leaves an
    // orphaned workspace with no owner.
    const { workspace, user } = await prisma.$transaction(async (tx) => {
      const workspace = await tx.workspace.create({ data: { name: workspaceName } });
      const user = await tx.user.create({
        data: { name, email, passwordHash, role: 'ADMIN', workspaceId: workspace.id },
      });
      return { workspace, user };
    });

    const token = signToken(user);
    res.status(201).json({ token, user: sanitizeUser(user, workspace.name) });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please check your signup details.';
    }
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const e = new Error('Invalid credentials');
      e.status = 401;
      e.publicMessage = 'Invalid email or password.';
      throw e;
    }
    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      const e = new Error('Invalid credentials');
      e.status = 401;
      e.publicMessage = 'Invalid email or password.';
      throw e;
    }
    const workspace = await prisma.workspace.findUnique({ where: { id: user.workspaceId } });
    const token = signToken(user);
    res.json({ token, user: sanitizeUser(user, workspace ? workspace.name : '') });
  } catch (err) {
    if (err.name === 'ZodError') {
      err.status = 400;
      err.publicMessage = 'Please check your login details.';
    }
    next(err);
  }
});

// GET /api/auth/me - returns the current session's user, used to restore session on refresh
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const workspace = await prisma.workspace.findUnique({ where: { id: req.user.workspaceId } });
    res.json({ user: { ...req.user, workspaceName: workspace ? workspace.name : '' } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
