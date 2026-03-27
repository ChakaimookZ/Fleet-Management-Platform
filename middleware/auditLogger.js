const { v4: uuidv4 } = require('uuid');
const pool = require('../db');

const auditLogger = (action, resourceType) => async (req, res, next) => {
  const originalSend = res.send.bind(res);
  res.send = function (data) {
    if (res.statusCode >= 200 && res.statusCode < 300 && req.user) {
      pool.query(
        'INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, ip_address, result, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [uuidv4(), req.user.id, action, resourceType,
          req.params.id || null,
          req.ip,
          'SUCCESS',
          JSON.stringify({ body: req.body })]
      ).catch(err => console.error('Audit Log Error:', err));
    }
    return originalSend(data);
  };
  next();
};

module.exports = auditLogger;