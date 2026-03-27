const express = require('express');
const router = express.Router();
const pool = require('../db');
const { v4: uuidv4 } = require('uuid');
const { authenticate, canDeleteVehicle } = require('../middleware/auth');
const auditLogger = require('../middleware/auditLogger');

const err = (res, status, code, message, details = {}) =>
  res.status(status).json({ error: { code, message, details } });

// GET /api/vehicles
router.get('/', authenticate, async (req, res) => {
  try {
    const [vehicles] = await pool.query('SELECT * FROM vehicles ORDER BY created_at DESC');
    res.json({ data: vehicles });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

// GET /api/vehicles/:id
router.get('/:id', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM vehicles WHERE id = ?', [req.params.id]);
    if (!rows[0]) return err(res, 404, 'NOT_FOUND', 'ไม่พบ vehicle');
    res.json({ data: rows[0] });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

// POST /api/vehicles
router.post('/', authenticate, auditLogger('CREATE_VEHICLE', 'VEHICLE'), async (req, res) => {
  const { license_plate, type, brand, model, year, fuel_type, mileage_km, last_service_km, next_service_km, driver_id } = req.body;
  if (!license_plate || !type) return err(res, 400, 'MISSING_FIELDS', 'license_plate และ type จำเป็น');
  const validTypes = ['TRUCK', 'VAN', 'MOTORCYCLE', 'PICKUP'];
  if (!validTypes.includes(type)) return err(res, 400, 'INVALID_TYPE', 'type ไม่ถูกต้อง', { valid: validTypes });

  try {
    const id = uuidv4();
    await pool.query(
      'INSERT INTO vehicles (id, license_plate, type, brand, model, year, fuel_type, mileage_km, last_service_km, next_service_km, driver_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, license_plate, type, brand, model, year, fuel_type, mileage_km || 0, last_service_km, next_service_km, driver_id || null]
    );
    const [rows] = await pool.query('SELECT * FROM vehicles WHERE id = ?', [id]);
    res.status(201).json({ data: rows[0] });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return err(res, 409, 'DUPLICATE', 'ทะเบียนรถนี้มีอยู่แล้ว');
    err(res, 500, 'SERVER_ERROR', e.message);
  }
});

// PATCH /api/vehicles/:id/status — vehicle status transition
const VALID_TRANSITIONS = {
  IDLE: ['ACTIVE'],
  ACTIVE: ['IDLE', 'MAINTENANCE'],
  MAINTENANCE: ['IDLE'],
  RETIRED: []
};

router.patch('/:id/status', authenticate, auditLogger('UPDATE_VEHICLE_STATUS', 'VEHICLE'), async (req, res) => {
  const { status } = req.body;
  try {
    const [rows] = await pool.query('SELECT * FROM vehicles WHERE id = ?', [req.params.id]);
    if (!rows[0]) return err(res, 404, 'NOT_FOUND', 'ไม่พบ vehicle');

    const current = rows[0].status;
    const allowed = VALID_TRANSITIONS[current] || [];
    if (!allowed.includes(status))
      return err(res, 400, 'INVALID_TRANSITION',
        `ไม่สามารถเปลี่ยนจาก ${current} → ${status} ได้`,
        { current, allowed });

    await pool.query('UPDATE vehicles SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ data: { id: req.params.id, status } });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

// DELETE /api/vehicles/:id — ADMIN only
router.delete('/:id', authenticate, canDeleteVehicle, auditLogger('DELETE_VEHICLE', 'VEHICLE'), async (req, res) => {
  try {
    const [trips] = await pool.query(
      "SELECT id FROM trips WHERE vehicle_id = ? AND status = 'IN_PROGRESS'", [req.params.id]
    );
    if (trips.length > 0)
      return err(res, 400, 'VEHICLE_IN_USE', 'ไม่สามารถลบรถที่กำลังมี trip IN_PROGRESS อยู่');

    await pool.query('DELETE FROM vehicles WHERE id = ?', [req.params.id]);
    res.json({ data: { message: 'ลบ vehicle สำเร็จ' } });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

// GET /api/vehicles/:id/history
router.get('/:id/history', authenticate, async (req, res) => {
  try {
    const [trips] = await pool.query(
      "SELECT id, 'trip' as type, status, started_at as date, origin, destination FROM trips WHERE vehicle_id = ? ORDER BY started_at DESC",
      [req.params.id]
    );
    const [maintenance] = await pool.query(
      "SELECT id, 'maintenance' as type, status, scheduled_at as date, type as maintenance_type FROM maintenance WHERE vehicle_id = ? ORDER BY scheduled_at DESC",
      [req.params.id]
    );
    const history = [...trips, ...maintenance].sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json({ data: history });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

module.exports = router;