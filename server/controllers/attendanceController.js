const AttendanceCache = require('../models/AttendanceCache');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { encryptText, decryptText } = require('../utils/cryptoUtils');
const {
  fetchContineoAttendance,
  submitContineoVerification,
  getDevMockAttendance,
} = require('../services/contineoService');

function formatAttendanceResponse(cache, fallbackUsn = '', extra = {}) {
  if (!cache) {
    return {
      linked: false,
      hasSavedCredentials: false,
      usn: fallbackUsn || '',
      verificationType: 'father',
      courses: [],
      overall: { attended: 0, total: 0, percentage: 0 },
      lastSyncedAt: null,
      lastSyncStatus: null,
      lastError: '',
      stale: false,
      ...extra,
    };
  }

  return {
    linked: Boolean(cache.encryptedDob || cache.courses.length > 0),
    hasSavedCredentials: Boolean(cache.encryptedDob && cache.encryptedPhoneLast4),
    usn: cache.usn || fallbackUsn || '',
    verificationType: cache.verificationType || 'father',
    courses: cache.courses || [],
    overall: cache.overall || { attended: 0, total: 0, percentage: 0 },
    lastSyncedAt: cache.lastSyncedAt,
    lastSyncStatus: cache.lastSyncStatus,
    lastError: cache.lastError || '',
    stale: cache.lastSyncStatus === 'stale',
    ...extra,
  };
}

exports.getAttendance = catchAsync(async (req, res) => {
  const cache = await AttendanceCache.findOne({ user: req.user._id }).select(
    '+encryptedDob +encryptedPhoneLast4'
  );
  res.status(200).json(formatAttendanceResponse(cache, req.user.usn));
});

exports.syncAttendance = catchAsync(async (req, res, next) => {
  const { usn, dob, verificationType, phoneLast4, useMock } = req.body || {};

  const existing = await AttendanceCache.findOne({ user: req.user._id }).select(
    '+encryptedDob +encryptedPhoneLast4'
  );

  const resolvedUsn = (usn || existing?.usn || req.user.usn || '').trim().toUpperCase();

  // Dev-only mock fixture for local UI & cache testing while Contineo is offline
  if (useMock) {
    if (process.env.NODE_ENV === 'production') {
      return next(new AppError('Mock attendance is disabled in production.', 403));
    }
    const mockData = getDevMockAttendance(resolvedUsn || '4NI23CS001');
    const updated = await AttendanceCache.findOneAndUpdate(
      { user: req.user._id },
      {
        user: req.user._id,
        usn: mockData.usn,
        verificationType: verificationType || existing?.verificationType || 'father',
        courses: mockData.courses,
        overall: mockData.overall,
        lastSyncedAt: new Date(),
        lastSyncStatus: 'success',
        lastError: '',
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).select('+encryptedDob +encryptedPhoneLast4');

    return res.status(200).json(
      formatAttendanceResponse(updated, req.user.usn, {
        isMock: true,
        syncWarning: 'Loaded development sample attendance data.',
      })
    );
  }

  const resolvedDob = dob ? String(dob).trim() : decryptText(existing?.encryptedDob);
  const resolvedVerificationType =
    verificationType || existing?.verificationType || 'father';
  const resolvedPhoneLast4 = phoneLast4
    ? String(phoneLast4).trim()
    : decryptText(existing?.encryptedPhoneLast4);

  if (!resolvedUsn || !resolvedDob) {
    return next(
      new AppError('USN and Date of Birth are required to sync with Contineo.', 400)
    );
  }

  try {
    const result = await fetchContineoAttendance({
      usn: resolvedUsn,
      dob: resolvedDob,
      verificationType: resolvedVerificationType,
      phoneLast4: resolvedPhoneLast4,
    });

    // Save USN + encrypted DOB/phone right away so verify step can reuse them
    const credentialUpdate = {
      user: req.user._id,
      usn: resolvedUsn,
      verificationType: resolvedVerificationType,
      ...(dob ? { encryptedDob: encryptText(resolvedDob) } : {}),
      ...(phoneLast4 ? { encryptedPhoneLast4: encryptText(resolvedPhoneLast4) } : {}),
    };

    if (!req.user.usn && resolvedUsn) {
      await User.findByIdAndUpdate(req.user._id, { usn: resolvedUsn });
    }

    if (result.requiresVerification) {
      await AttendanceCache.findOneAndUpdate(
        { user: req.user._id },
        credentialUpdate,
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      return res.status(200).json({
        requiresVerification: true,
        challengeToken: result.challengeToken,
        prompt: result.prompt,
        options: result.options,
      });
    }

    const updated = await AttendanceCache.findOneAndUpdate(
      { user: req.user._id },
      {
        ...credentialUpdate,
        courses: result.courses,
        overall: result.overall,
        lastSyncedAt: new Date(),
        lastSyncStatus: 'success',
        lastError: '',
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).select('+encryptedDob +encryptedPhoneLast4');

    return res.status(200).json(formatAttendanceResponse(updated, req.user.usn));
  } catch (err) {
    // Graceful stale fallback if portal is unreachable, timed out, or CAPTCHA-gated
    const isTransientPortalFailure = [
      'PORTAL_UNREACHABLE',
      'PORTAL_TIMEOUT',
      'CAPTCHA_ACTIVE',
      'PARSE_ERROR',
    ].includes(err.code);

    if (isTransientPortalFailure && existing && existing.courses.length > 0) {
      existing.lastSyncStatus = 'stale';
      existing.lastError = err.message;
      await existing.save();

      return res.status(200).json(
        formatAttendanceResponse(existing, req.user.usn, {
          stale: true,
          syncWarning: `${err.message} Showing your last cached attendance.`,
        })
      );
    }

    return next(new AppError(err.message || 'Failed to sync with Contineo.', err.statusCode || 502));
  }
});

exports.verifySyncChallenge = catchAsync(async (req, res, next) => {
  const { challengeToken, verificationType = 'father', phoneLast4 } = req.body || {};

  if (!challengeToken || !/^\d{4}$/.test(String(phoneLast4 || '').trim())) {
    return next(new AppError('Challenge token and 4-digit parent phone suffix are required.', 400));
  }

  try {
    const result = await submitContineoVerification({
      challengeToken,
      verificationType,
      phoneLast4: String(phoneLast4).trim(),
    });

    const updated = await AttendanceCache.findOneAndUpdate(
      { user: req.user._id },
      {
        verificationType,
        encryptedPhoneLast4: encryptText(String(phoneLast4).trim()),
        courses: result.courses,
        overall: result.overall,
        lastSyncedAt: new Date(),
        lastSyncStatus: 'success',
        lastError: '',
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).select('+encryptedDob +encryptedPhoneLast4');

    return res.status(200).json(formatAttendanceResponse(updated, req.user.usn));
  } catch (err) {
    return next(new AppError(err.message || 'Verification failed.', err.statusCode || 400));
  }
});

exports.unlinkCredentials = catchAsync(async (req, res) => {
  const clearCache = req.query.clearCache === 'true';

  if (clearCache) {
    await AttendanceCache.findOneAndDelete({ user: req.user._id });
    return res.status(200).json(formatAttendanceResponse(null, req.user.usn));
  }

  const updated = await AttendanceCache.findOneAndUpdate(
    { user: req.user._id },
    { $unset: { encryptedDob: 1, encryptedPhoneLast4: 1 } },
    { new: true }
  );

  return res.status(200).json(formatAttendanceResponse(updated, req.user.usn));
});

