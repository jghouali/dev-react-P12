const jwt = require('jsonwebtoken');
const { getPropertyOwnerId } = require('../services/propertiesService');

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-prod';

function authenticate(req, res, next) {
  const auth = req.headers['authorization'] || '';
  const [scheme, token] = auth.split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      req.user = { id: payload.id, role: payload.role, firstname: payload.firstname, lastname: payload.lastname, email: payload.email };
    } catch (e) {
      // invalid token -> ignore for authenticate(), but requireAuth will block
    }
  }
  next();
}

function requireAuth(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user) return res.status(401).json({ error: 'authentication required' });
    next();
  });
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'admin required' });
    next();
  });
}

function requireRole(roles = []) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  return function (req, res, next) {
    requireAuth(req, res, () => {
      if (!allowed.includes(req.user.role)) {
        return res.status(403).json({ error: 'insufficient role' });
      }
      next();
    });
  };
}

function requireSelfOrAdmin(param = 'id') {
  return function (req, res, next) {
    requireAuth(req, res, () => {
      const requestedId = String(req.params && req.params[param]);
      if (req.user.role === 'admin' || String(req.user.id) === requestedId) return next();
      return res.status(403).json({ error: 'forbidden' });
    });
  };
}

/** On verifie qu'on soit le propriétaire avant de modifier ou supprimer */
function requirePropertyOwner(req, res, next) {
  requireAuth(req, res, async () => {
    if (req.user.role === 'admin') return next();
    let ownerId;
    try {
      ownerId = await getPropertyOwnerId(req.app.locals.db, req.params.id);
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
    if (ownerId === null) return res.status(404).json({ error: 'Property not found' });
    if (ownerId !== req.user.id) return res.status(403).json({ error: 'forbidden' });
    next();
  });
}

module.exports = { authenticate, requireAuth, requireAdmin, requireRole, requireSelfOrAdmin, requirePropertyOwner };
