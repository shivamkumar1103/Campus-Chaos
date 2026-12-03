const express = require('express');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const {
  getPulse,
  reportSpotStatus,
  deleteSpotReport,
  createSpot,
  getQuietStudyRooms,
} = require('../controllers/pulseController');

const router = express.Router();

// Live crowd pulse & quiet study rooms
router.get('/', optionalAuth, getPulse);
router.get('/quiet-rooms', optionalAuth, getQuietStudyRooms);

// 1-second status tap & delete own report (any authenticated student/CR/teacher/admin)
router.post('/:spotId/report', protect, reportSpotStatus);
router.delete('/:spotId/report', protect, deleteSpotReport);

// Admin spot management
router.post('/spots', protect, authorize('admin'), createSpot);

module.exports = router;
