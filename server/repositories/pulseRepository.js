const CampusSpot = require('../models/CampusSpot');
const CrowdReport = require('../models/CrowdReport');

const findActiveSpots = () => {
  return CampusSpot.find({ isActive: true }).sort({ category: 1, name: 1 });
};

const findSpotById = (id) => {
  return CampusSpot.findById(id);
};

const countSpots = () => {
  return CampusSpot.countDocuments();
};

const insertSpots = (spots) => {
  return CampusSpot.insertMany(spots, { ordered: false });
};

const createSpot = (data) => {
  return CampusSpot.create(data);
};

const findActiveReports = (now = new Date()) => {
  return CrowdReport.find({ expiresAt: { $gt: now } })
    .sort({ updatedAt: -1 })
    .lean();
};

const findActiveReportsForSpot = (spotId, now = new Date()) => {
  return CrowdReport.find({ spot: spotId, expiresAt: { $gt: now } })
    .sort({ updatedAt: -1 })
    .lean();
};

const upsertUserReport = ({ spotId, userId, status, expiresAt }) => {
  return CrowdReport.findOneAndUpdate(
    { spot: spotId, reportedBy: userId },
    {
      $set: {
        status,
        expiresAt,
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );
};

const deleteUserReport = ({ spotId, userId }) => {
  return CrowdReport.findOneAndDelete({ spot: spotId, reportedBy: userId });
};

module.exports = {
  findActiveSpots,
  findSpotById,
  countSpots,
  insertSpots,
  createSpot,
  findActiveReports,
  findActiveReportsForSpot,
  upsertUserReport,
  deleteUserReport,
};
