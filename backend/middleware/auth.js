const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

// Verifies the JWT, loads the user, and attaches { id, role, workspaceId } to req.user.
// Every downstream route MUST use req.user.workspaceId to scope Prisma queries -
// never trust a workspaceId passed in the request body or query string.
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
      const e = new Error('Not authenticated');
      e.status = 401;
      e.publicMessage = 'Not authenticated.';
      throw e;
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      const e = new Error('User not found');
      e.status = 401;
      e.publicMessage = 'Not authenticated.';
      throw e;
    }
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      workspaceId: user.workspaceId,
    };
    next();
  } catch (err) {
    if (!err.status) {
      err.status = 401;
      err.publicMessage = 'Not authenticated.';
    }
    next(err);
  }
}

// requireRole('ADMIN', 'ANALYST') -> 403 if the caller's role isn't in the list
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      const e = new Error('Forbidden');
      e.status = 403;
      e.publicMessage = 'You do not have permission to do this.';
      return next(e);
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
