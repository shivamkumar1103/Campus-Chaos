const pulseService = require('../services/pulseService');
const catchAsync = require('../utils/catchAsync');

// GET /api/pulse - Live campus spot statuses (TTL-filtered)
const getPulse = catchAsync(async (req, res) => {
  const data = await pulseService.getCampusPulse(req.user);
  res.json(data);
});

// POST /api/pulse/:spotId/report - 1-second tap status update (empty | moderate | packed)
const reportSpotStatus = catchAsync(async (req, res) => {
  const { status } = req.body;
  const updatedSpot = await pulseService.submitCrowdReport(
    { spotId: req.params.spotId, status },
    req.user
  );
  req.app.get('io')?.emit('crowd_pulse_updated', {
    spotId: updatedSpot._id,
    spot: updatedSpot,
  });
  res.status(200).json({
    message: `Reported ${updatedSpot.name} as ${status}`,
    spot: updatedSpot,
  });
});

// DELETE /api/pulse/:spotId/report - Delete the current user's report for a spot
const deleteSpotReport = catchAsync(async (req, res) => {
  const updatedSpot = await pulseService.deleteCrowdReport(
    { spotId: req.params.spotId },
    req.user
  );
  req.app.get('io')?.emit('crowd_pulse_updated', {
    spotId: updatedSpot._id,
    spot: updatedSpot,
  });
  res.status(200).json({
    message: `Removed your report for ${updatedSpot.name}`,
    spot: updatedSpot,
  });
});

// POST /api/pulse/spots - Admin creates a new campus spot
const createSpot = catchAsync(async (req, res) => {
  const spot = await pulseService.createCampusSpot(req.body);
  req.app.get('io')?.emit('crowd_pulse_updated', { spotId: spot._id });
  res.status(201).json({
    message: 'Campus spot created',
    spot,
  });
});

// GET /api/pulse/quiet-rooms - Classrooms empty right now from teacher room-booking & timetable system
const getQuietStudyRooms = catchAsync(async (req, res) => {
  const { building, floor, includeLabs } = req.query;
  const data = await pulseService.getQuietStudyRooms({
    building,
    floor,
    includeLabs: includeLabs === 'true',
  });
  res.json(data);
});

module.exports = {
  getPulse,
  reportSpotStatus,
  deleteSpotReport,
  createSpot,
  getQuietStudyRooms,
};
