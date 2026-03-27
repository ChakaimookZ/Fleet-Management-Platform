const jwt = require('jsonwebtoken');

const errorResponse = (res, status, code, message) =>
  res.status(status).json({ error: { code, message } });

// ตรวจสอบ JWT Token
const authenticate = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer '))
    return errorResponse(res, 401, 'NO_TOKEN', 'กรุณา login ก่อน');

  try {
    req.user = jwt.verify(auth.split(' ')[1], process.env.JWT_SECRET);
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      return errorResponse(res, 401, 'TOKEN_EXPIRED', 'Token หมดอายุ กรุณา refresh token');
    errorResponse(res, 401, 'INVALID_TOKEN', 'Token ไม่ถูกต้อง');
  }
};

// ตรวจสอบ Role
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role))
    return errorResponse(res, 403, 'FORBIDDEN', `ต้องการสิทธิ์: ${roles.join(' หรือ ')}`);
  next();
};

// DISPATCHER จัดการ trips/checkpoints ได้ แต่ลบ vehicle ไม่ได้
const canDeleteVehicle = (req, res, next) => {
  if (req.user.role !== 'ADMIN')
    return errorResponse(res, 403, 'FORBIDDEN', 'เฉพาะ ADMIN เท่านั้นที่ลบ vehicle ได้');
  next();
};

module.exports = { authenticate, authorize, canDeleteVehicle };