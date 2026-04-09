const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { jwt: jwtCfg, corsOrigin } = require('../config');

let ioInstance = null;

function verifySocketToken(token) {
  return jwt.verify(token, jwtCfg.secret, {
    issuer: jwtCfg.issuer,
    audience: jwtCfg.audience
  });
}

function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin === '*' ? true : corsOrigin,
      credentials: true
    }
  });

  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1] ||
        socket.handshake.query?.token;

      if (!token) return next(new Error('Missing token'));
      const payload = verifySocketToken(token);
      if (!payload || payload.typ !== 'access' || !payload.sub || !payload.role) {
        return next(new Error('Invalid token'));
      }
      socket.user = { id: payload.sub, role: payload.role, email: payload.email || null };
      return next();
    } catch (err) {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('subscribe:route', async (data, ack) => {
      try {
        const routeId = data?.routeId;
        if (!routeId) throw new Error('routeId is required');
        await socket.join(`route:${routeId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: { message: err.message } });
      }
    });

    socket.on('unsubscribe:route', async (data, ack) => {
      try {
        const routeId = data?.routeId;
        if (!routeId) throw new Error('routeId is required');
        await socket.leave(`route:${routeId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: { message: err.message } });
      }
    });

    socket.on('subscribe:bus', async (data, ack) => {
      try {
        const busId = data?.busId;
        if (!busId) throw new Error('busId is required');
        await socket.join(`bus:${busId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: { message: err.message } });
      }
    });

    socket.on('unsubscribe:bus', async (data, ack) => {
      try {
        const busId = data?.busId;
        if (!busId) throw new Error('busId is required');
        await socket.leave(`bus:${busId}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: { message: err.message } });
      }
    });
  });

  ioInstance = io;
  return io;
}

function broadcastGpsUpdate(payload) {
  if (!ioInstance) return;
  const { busId, routeId } = payload;
  if (routeId) ioInstance.to(`route:${routeId}`).emit('gps:update', payload);
  if (busId) ioInstance.to(`bus:${busId}`).emit('gps:update', payload);
  ioInstance.emit('gps:update:all', payload);
}

module.exports = { initSocket, broadcastGpsUpdate };

