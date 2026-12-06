const express = require('express');
const { protect } = require('../middleware/auth');
const {
  getAttendance,
  syncAttendance,
  verifySyncChallenge,
  unlinkCredentials,
} = require('../controllers/attendanceController');

const router = express.Router();

router.use(protect);

router.get('/', getAttendance);
router.post('/sync', syncAttendance);
router.post('/sync/verify', verifySyncChallenge);
router.delete('/credentials', unlinkCredentials);

module.exports = router;

