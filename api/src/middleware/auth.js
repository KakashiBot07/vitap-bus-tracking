const jwt = require('jsonwebtoken');
const { jwt: jwtCfg } = require('../config');

function getBearerToken(req) {
  const h = req.headers.authorization || '';
  const [type, token] = h.split(' ');
  if (type !== 'Bearer' || !token) return null;
  return token;
}

function verifyJwt(token) {
  return jwt.verify(token, jwtCfg.secret, {
    issuer: jwtCfg.issuer,
    audience: jwtCfg.audience
  });
}

function authRequired(req, res, next) {
  try {
    const token = getBearerToken(req);
    if (!token) return res.status(401).json({ ok: false, error: { message: 'Missing Bearer token' } });
    const payload = verifyJwt(token);
    if (!payload || !payload.sub || !payload.role) {
      return res.status(401).json({ ok: false, error: { message: 'Invalid token payload' } });
    }
    if (payload.typ && payload.typ !== 'access') {
      return res.status(401).json({ ok: false, error: { message: 'Invalid token type' } });
    }
    req.user = {
      id: payload.sub,
      email: payload.email || null,
      role: payload.role
    };
    return next();
  } catch (err) {
    return res.status(401).json({ ok: false, error: { message: 'Unauthorized', details: err.message } });
  }
}

function requireRole(...roles) {
  const allowed = new Set(roles);
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ ok: false, error: { message: 'Unauthorized' } });
    if (!allowed.has(req.user.role)) {
      return res.status(403).json({ ok: false, error: { message: 'Forbidden' } });
    }
    return next();
  };
}

module.exports = { authRequired, requireRole, verifyJwt };

