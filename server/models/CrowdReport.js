const mongoose = require('mongoose');

const crowdReportSchema = new mongoose.Schema(
  {
    spot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CampusSpot',
      required: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['empty', 'moderate', 'packed'],
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// MongoDB TTL index: automatically purges expired reports once expiresAt is reached
crowdReportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
crowdReportSchema.index({ spot: 1, expiresAt: 1 });
crowdReportSchema.index({ spot: 1, reportedBy: 1 });

module.exports = mongoose.model('CrowdReport', crowdReportSchema);
