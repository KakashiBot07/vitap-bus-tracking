function ok(res, data) {
  return res.json({ ok: true, data });
}

function fail(res, status, message, details) {
  return res.status(status).json({ ok: false, error: { message, details } });
}

module.exports = { ok, fail };

