const express = require('express');
const router = express.Router();
const pool = require('../db');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
const auditLogger = require('../middleware/auditLogger');

const err = (res, status, code, message, details = {}) =>
  res.status(status).json({ error: { code, message, details } });

// GET /api/trips
router.get('/', authenticate, async (req, res) => {
  try {
    const [trips] = await pool.query('SELECT * FROM trips ORDER BY created_at DESC');
    res.json({ data: trips });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

// POST /api/trips
router.post('/', authenticate, auditLogger('CREATE_TRIP', 'TRIP'), async (req, res) => {
  const { vehicle_id, driver_id, origin, destination, distance_km, cargo_type, cargo_weight_kg, checkpoints } = req.body;
  if (!vehicle_id || !driver_id || !origin || !destination)
    return err(res, 400, 'MISSING_FIELDS', 'vehicle_id, driver_id, origin, destination จำเป็น');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // ตรวจสอบว่ารถมี trip IN_PROGRESS อยู่ไหม
    const [active] = await conn.query(
      "SELECT id FROM trips WHERE vehicle_id = ? AND status = 'IN_PROGRESS'", [vehicle_id]
    );
    if (active.length > 0) {
      await conn.rollback();
      return err(res, 400, 'VEHICLE_BUSY', 'รถคันนี้กำลังมี trip IN_PROGRESS อยู่แล้ว');
    }

    const tripId = uuidv4();
    await conn.query(
      'INSERT INTO trips (id, vehicle_id, driver_id, status, origin, destination, distance_km, cargo_type, cargo_weight_kg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [tripId, vehicle_id, driver_id, 'SCHEDULED', origin, destination, distance_km, cargo_type, cargo_weight_kg]
    );

    // สร้าง checkpoints
    if (checkpoints?.length) {
      for (let i = 0; i < checkpoints.length; i++) {
        const cp = checkpoints[i];
        await conn.query(
          'INSERT INTO checkpoints (id, trip_id, sequence, location_name, latitude, longitude, purpose, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [uuidv4(), tripId, i + 1, cp.location_name, cp.latitude, cp.longitude, cp.purpose, cp.notes]
        );
      }
    }

    await conn.commit();
    const [rows] = await pool.query('SELECT * FROM trips WHERE id = ?', [tripId]);
    res.status(201).json({ data: rows[0] });
  } catch (e) {
    await conn.rollback();
    err(res, 500, 'SERVER_ERROR', e.message);
  } finally { conn.release(); }
});

// PATCH /api/trips/:id/complete
router.patch('/:id/complete', authenticate, auditLogger('COMPLETE_TRIP', 'TRIP'), async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [trips] = await conn.query('SELECT * FROM trips WHERE id = ?', [req.params.id]);
    if (!trips[0]) { await conn.rollback(); return err(res, 404, 'NOT_FOUND', 'ไม่พบ trip'); }

    const trip = trips[0];
    await conn.query(
      "UPDATE trips SET status = 'COMPLETED', ended_at = NOW() WHERE id = ?", [req.params.id]
    );

    // อัปเดตเลขไมล์รถ
    const [vehicles] = await conn.query('SELECT * FROM vehicles WHERE id = ?', [trip.vehicle_id]);
    const vehicle = vehicles[0];
    const newMileage = (vehicle.mileage_km || 0) + (trip.distance_km || 0);

    await conn.query('UPDATE vehicles SET mileage_km = ? WHERE id = ?', [newMileage, trip.vehicle_id]);

    // Auto-create maintenance ถ้าเลขไมล์ถึงกำหนด
    if (vehicle.next_service_km && newMileage >= vehicle.next_service_km) {
      await conn.query(
        "INSERT INTO maintenance (id, vehicle_id, type, scheduled_at, status, mileage_at_service) VALUES (?, ?, 'INSPECTION', NOW(), 'SCHEDULED', ?)",
        [uuidv4(), trip.vehicle_id, newMileage]
      );
      await conn.query("UPDATE vehicles SET status = 'MAINTENANCE' WHERE id = ?", [trip.vehicle_id]);
    }

    await conn.commit();
    res.json({ data: { message: 'Trip completed', new_mileage: newMileage } });
  } catch (e) {
    await conn.rollback();
    err(res, 500, 'SERVER_ERROR', e.message);
  } finally { conn.release(); }
});

// PATCH /api/checkpoints/:id/status
router.patch('/checkpoints/:id/status', authenticate, auditLogger('UPDATE_CHECKPOINT', 'CHECKPOINT'), async (req, res) => {
  const { status } = req.body;
  try {
    const [cps] = await pool.query('SELECT * FROM checkpoints WHERE id = ?', [req.params.id]);
    if (!cps[0]) return err(res, 404, 'NOT_FOUND', 'ไม่พบ checkpoint');

    const cp = cps[0];

    // ARRIVED ต้องก่อน DEPARTED
    if (status === 'DEPARTED' && cp.status !== 'ARRIVED')
      return err(res, 400, 'INVALID_SEQUENCE', 'ต้อง ARRIVED ก่อนจึงจะ DEPARTED ได้');

    // ตรวจสอบ sequence — checkpoint ก่อนหน้าต้องเสร็จก่อน
    if (cp.sequence > 1) {
      const [prev] = await pool.query(
        "SELECT * FROM checkpoints WHERE trip_id = ? AND sequence = ?", [cp.trip_id, cp.sequence - 1]
      );
      if (prev[0] && !['DEPARTED', 'SKIPPED'].includes(prev[0].status))
        return err(res, 400, 'SEQUENCE_ERROR',
          `Checkpoint ลำดับที่ ${cp.sequence - 1} (${prev[0].location_name}) ยังไม่เสร็จ`);
    }

    const now = new Date();
    await pool.query(
      'UPDATE checkpoints SET status = ?, arrived_at = IF(? = "ARRIVED", ?, arrived_at), departed_at = IF(? = "DEPARTED", ?, departed_at) WHERE id = ?',
      [status, status, now, status, now, req.params.id]
    );
    res.json({ data: { id: req.params.id, status } });
  } catch (e) { err(res, 500, 'SERVER_ERROR', e.message); }
});

module.exports = router;