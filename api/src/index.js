const http = require('node:http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { port, corsOrigin, nodeEnv } = require('./config');
const { initSocket } = require('./socket');

const authRoutes = require('./routes/auth');
const busRoutes = require('./routes/bus');
const routesRoutes = require('./routes/routes');
const driverRoutes = require('./routes/driver');
const adminRoutes = require('./routes/admin');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({
    origin: corsOrigin === '*' ? true : corsOrigin,
    credentials: true
  })
);
app.use(express.json({ limit: '256kb' }));
app.use(morgan(nodeEnv === 'production' ? 'combined' : 'dev'));

app.get('/health', (req, res) => res.json({ ok: true, data: { status: 'up' } }));

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/bus', busRoutes);
app.use('/api/v1/routes', routesRoutes);
app.use('/api/v1/driver', driverRoutes);
app.use('/api/v1/admin', adminRoutes);

app.use((req, res) => res.status(404).json({ ok: false, error: { message: 'Not found' } }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // eslint-disable-next-line no-console
  console.error(err);
  res.status(500).json({ ok: false, error: { message: 'Internal server error' } });
});

const server = http.createServer(app);
initSocket(server);

server.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}`);
});

