require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const CampusSpot = require('../models/CampusSpot');
const CrowdReport = require('../models/CrowdReport');
const { DEFAULT_CAMPUS_SPOTS } = require('../services/pulseService');

const run = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('Set MONGO_URI in server/.env first');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB. Syncing CampusSpot defaults (all other collections untouched)...');

  const defaultSlugs = DEFAULT_CAMPUS_SPOTS.map((s) => s.slug);

  // Remove spots that are no longer in DEFAULT_CAMPUS_SPOTS and their orphaned reports
  const staleSpots = await CampusSpot.find({ slug: { $nin: defaultSlugs } }).select('_id slug name');
  if (staleSpots.length > 0) {
    const staleIds = staleSpots.map((s) => s._id);
    const deletedReports = await CrowdReport.deleteMany({ spot: { $in: staleIds } });
    await CampusSpot.deleteMany({ _id: { $in: staleIds } });
    console.log(
      `Removed ${staleSpots.length} stale spots (${staleSpots.map((s) => s.name).join(', ')}) and ${deletedReports.deletedCount} orphaned reports.`
    );
  }

  // Upsert each default spot by slug
  for (const spot of DEFAULT_CAMPUS_SPOTS) {
    await CampusSpot.findOneAndUpdate(
      { slug: spot.slug },
      {
        $set: {
          name: spot.name,
          category: spot.category,
          location: spot.location,
          description: spot.description,
          ttlMinutes: spot.ttlMinutes,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  const finalSpots = await CampusSpot.find({}).sort({ name: 1 }).select('name slug category ttlMinutes');
  console.log(`Synced ${finalSpots.length} CampusPulse spots:`);
  finalSpots.forEach((s) => console.log(`  - ${s.name} (${s.slug}) [${s.category}, TTL ${s.ttlMinutes}m]`));

  await mongoose.disconnect();
  process.exit(0);
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
