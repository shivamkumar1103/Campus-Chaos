const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    date: { type: String, trim: true, default: '' },
    time: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['present', 'absent', 'other'], default: 'other' },
  },
  { _id: false }
);

const courseAttendanceSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    faculty: { type: String, trim: true, default: '' },
    attended: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    stillToGo: { type: Number, default: 0, min: 0 },
    percentage: { type: Number, required: true, min: 0, max: 100 },
    sessions: { type: [sessionSchema], default: [] },
  },
  { _id: false }
);

const attendanceCacheSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    usn: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    encryptedDob: {
      type: String,
      select: false,
    },
    verificationType: {
      type: String,
      enum: ['father', 'mother'],
      default: 'father',
    },
    encryptedPhoneLast4: {
      type: String,
      select: false,
    },
    courses: {
      type: [courseAttendanceSchema],
      default: [],
    },
    overall: {
      attended: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      percentage: { type: Number, default: 0 },
    },
    lastSyncedAt: {
      type: Date,
      default: null,
    },
    lastSyncStatus: {
      type: String,
      enum: ['success', 'stale', 'error'],
      default: 'success',
    },
    lastError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceCache', attendanceCacheSchema);

