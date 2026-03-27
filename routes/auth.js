const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const pool = require('../db');

const errorResponse = (res, status, code, message, details = {}) =>
  res.status(status).json({ error: { code, message, details } });

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return errorResponse(res, 400, 'MISSING_FIELDS', 'Username and password are required');

  try {
    const [users] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    const user = users[0];
    const valid = user && (await bcrypt.compare(password, user.password_hash));

    // แก้ตรงนี้ - INSERT audit_logs เฉพาะตอนเจอ user เท่านั้น
    if (user) {
      await pool.query(
        'INSERT INTO audit_logs (id, user_id, action, resource_type, result, detail) VALUES (?, ?, ?, ?, ?, ?)',
        [uuidv4(), user.id, 'LOGIN', 'USER', valid ? 'SUCCESS' : 'FAIL',
          JSON.stringify({ username })]
      );
    }

    if (!valid)
      return errorResponse(res, 401, 'INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');

    const accessToken = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    const refreshToken = jwt.sign(
      { id: user.id },
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      data: { accessToken, refreshToken, user: { id: user.id, username: user.username, role: user.role } }
    });
  } catch (err) {
    console.error(err);
    errorResponse(res, 500, 'SERVER_ERROR', 'Internal Server Error');
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken)
    return errorResponse(res, 401, 'MISSING_TOKEN', 'Refresh token required');

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
    const [users] = await pool.query('SELECT * FROM users WHERE id = ?', [decoded.id]);
    if (!users[0]) return errorResponse(res, 401, 'USER_NOT_FOUND', 'User not found');

    const accessToken = jwt.sign(
      { id: users[0].id, role: users[0].role },
      process.env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    res.json({ data: { accessToken } });
  } catch (err) {
    errorResponse(res, 401, 'INVALID_REFRESH_TOKEN', 'Refresh token หมดอายุหรือไม่ถูกต้อง กรุณา login ใหม่');
  }
});

module.exports = router;