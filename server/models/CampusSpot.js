const mongoose = require('mongoose');

const campusSpotSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    category: {
      type: String,
      enum: ['food', 'print', 'study', 'recreation', 'admin', 'other'],
      default: 'other',
    },
    location: {
      type: String,
      trim: true,
      default: 'Main Campus',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    ttlMinutes: {
      type: Number,
      default: 25,
      min: 20,
      max: 30,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CampusSpot', campusSpotSchema);
