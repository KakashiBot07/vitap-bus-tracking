const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { pool } = require('../config/db');
const { jwt: jwtCfg } = require('../config');
const { verifyJwt } = require('../middleware/auth');

const router = express.Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(20)
});

function signAccessToken(user) {
  return jwt.sign(
    {
      typ: 'access',
      role: user.role,
      email: user.email
    },
    jwtCfg.secret,
    {
      subject: user.id,
      issuer: jwtCfg.issuer,
      audience: jwtCfg.audience,
      expiresIn: jwtCfg.expiresIn
    }
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    {
      typ: 'refresh',
      role: user.role,
      email: user.email
    },
    jwtCfg.secret,
    {
      subject: user.id,
      issuer: jwtCfg.issuer,
      audience: jwtCfg.audience,
      expiresIn: '7d'
    }
  );
}

router.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: { message: 'Invalid request', details: parsed.error.flatten() } });
  }

  const { email, password } = parsed.data;

  const q = await pool.query(
    `SELECT id, email, password_hash, role, is_active
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email.toLowerCase()]
  );

  const user = q.rows[0];
  if (!user || !user.is_active) {
    return res.status(401).json({ ok: false, error: { message: 'Invalid credentials' } });
  }

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    return res.status(401).json({ ok: false, error: { message: 'Invalid credentials' } });
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  return res.json({
    ok: true,
    data: {
      user: { id: user.id, email: user.email, role: user.role },
      accessToken,
      refreshToken
    }
  });
});

router.post('/refresh', async (req, res) => {
  const parsed = RefreshSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false, error: { message: 'Invalid request', details: parsed.error.flatten() } });
  }

  try {
    const payload = verifyJwt(parsed.data.refreshToken);
    if (!payload || payload.typ !== 'refresh' || !payload.sub) {
      return res.status(401).json({ ok: false, error: { message: 'Invalid refresh token' } });
    }

    const q = await pool.query(
      `SELECT id, email, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [payload.sub]
    );
    const user = q.rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ ok: false, error: { message: 'Invalid refresh token' } });
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);
    return res.json({
      ok: true,
      data: {
        user: { id: user.id, email: user.email, role: user.role },
        accessToken,
        refreshToken
      }
    });
  } catch (err) {
    return res.status(401).json({ ok: false, error: { message: 'Invalid refresh token', details: err.message } });
  }
});

module.exports = router;

