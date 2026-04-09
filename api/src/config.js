require('dotenv').config();

function mustEnv(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === null || v === '') {
    throw new Error(`Missing env var: ${name}`);
  }
  return v;
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databaseUrl: mustEnv('DATABASE_URL'),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  jwt: {
    secret: mustEnv('JWT_SECRET'),
    issuer: process.env.JWT_ISSUER || 'vitap-bus-tracking',
    audience: process.env.JWT_AUDIENCE || 'vitap-bus-tracking-clients',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h'
  }
};

