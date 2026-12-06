const crypto = require('crypto');
const cheerio = require('cheerio');

const BASE_URL = (process.env.CONTINEO_BASE_URL || 'https://parents.nie.ac.in').replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 10000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

// In-memory store for interactive Step 2 challenges (short-lived cookie jars)
const pendingChallenges = new Map();

function pruneExpiredChallenges() {
  const now = Date.now();
  for (const [token, entry] of pendingChallenges.entries()) {
    if (now > entry.expiresAt) {
      pendingChallenges.delete(token);
    }
  }
}

function randomString(len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

/**
 * Replicates Contineo's client-side `submitLogin()` DOB obfuscation:
 * interleaves `yyyy-mm-dd` with 2 random alphanumeric characters per character.
 */
function encodeContineoPassword(dobIso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dobIso || '').trim());
  if (!match) {
    throw createServiceError('DOB must be in YYYY-MM-DD format.', 'INVALID_INPUT', 400);
  }
  const [, yyyy, mm, dd] = match;
  const dob = `${yyyy}-${mm}-${dd}`;
  let randsting = '';
  for (let i = 0; i < dob.length; i += 1) {
    randsting += dob.charAt(i) + randomString(2);
  }
  const encoded = Buffer.from(randsting, 'utf8').toString('base64');
  return { encoded, yyyy, mm, dd };
}

function createServiceError(message, code, statusCode = 502) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function extractCookies(headers, jar) {
  const setCookies =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : headers.get('set-cookie')
        ? [headers.get('set-cookie')]
        : [];

  for (const raw of setCookies) {
    const firstPart = raw.split(';')[0];
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      jar.set(name, val);
    }
  }
}

function formatCookieHeader(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function fetchWithCookies(url, options = {}, jar = new Map(), maxRedirects = 5) {
  let currentUrl = url;
  let currentMethod = options.method || 'GET';
  let currentBody = options.body;
  let currentHeaders = { ...(options.headers || {}) };

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const cookieHeader = formatCookieHeader(jar);
      const res = await fetch(currentUrl, {
        method: currentMethod,
        body: currentBody,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; CampusChaos/1.0)',
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          ...currentHeaders,
        },
        redirect: 'manual',
        signal: controller.signal,
      });

      extractCookies(res.headers, jar);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return { res, html: await res.text(), url: currentUrl };
        }
        currentUrl = new URL(location, currentUrl).toString();
        currentMethod = 'GET';
        currentBody = undefined;
        delete currentHeaders['Content-Type'];
        continue;
      }

      const html = await res.text();
      return { res, html, url: currentUrl };
    } catch (err) {
      if (err.name === 'AbortError') {
        throw createServiceError(
          'Contineo portal timed out. Please try again later.',
          'PORTAL_TIMEOUT',
          504
        );
      }
      throw createServiceError(
        'Contineo portal is currently unreachable.',
        'PORTAL_UNREACHABLE',
        503
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw createServiceError('Too many redirects from Contineo portal.', 'PORTAL_REDIRECT_LOOP', 502);
}

function hasActiveRecaptcha(html) {
  // Ignore commented-out HTML blocks
  const uncommented = html.replace(/<!--[\s\S]*?-->/g, '');
  return (
    /recaptcha\/api\.js/i.test(uncommented) ||
    /class=["'][^"']*g-recaptcha/i.test(uncommented)
  );
}

/**
 * Inspects post-Step-1 HTML to see if Contineo is asking for parent phone last-4-digits.
 */
function detectStep2Challenge(html, currentUrl) {
  const $ = cheerio.load(html);
  const forms = $('form');

  for (let i = 0; i < forms.length; i += 1) {
    const form = $(forms[i]);
    const hasContineoStep2Fields =
      form.find('select[name="idType"], #id-type-select').length > 0 ||
      form.find('input[name="enteredid"], #enteredid').length > 0;

    const formText = form.text().toLowerCase();
    const isVerificationForm =
      hasContineoStep2Fields ||
      formText.includes('father') ||
      formText.includes('mother') ||
      formText.includes('last 4');

    if (!isVerificationForm) continue;

    const action = form.attr('action')
      ? new URL(form.attr('action'), currentUrl).toString()
      : currentUrl;

    const hiddenFields = {};
    form.find('input[type="hidden"]').each((_, el) => {
      const name = $(el).attr('name');
      if (name && name !== 'enteredid') {
        hiddenFields[name] = $(el).attr('value') || '';
      }
    });

    // Identify choice field (select[name="idType"] or radio) for father/mother
    let choiceFieldName = null;
    const options = [];
    const select = form.find('select[name="idType"], select').first();
    if (select.length) {
      choiceFieldName = select.attr('name') || 'idType';
      select.find('option').each((_, opt) => {
        const val = $(opt).attr('value') || '';
        if (val) options.push({ value: val, label: $(opt).text().trim() });
      });
    } else {
      form.find('input[type="radio"]').each((_, el) => {
        const name = $(el).attr('name');
        const val = $(el).attr('value') || '';
        const label = $(el).parent().text().trim() || val;
        if (name) choiceFieldName = name;
        options.push({ value: val, label });
      });
    }

    const digitFieldName =
      form.find('input[name="enteredid"]').length > 0
        ? 'enteredid'
        : form
            .find('input[type="text"], input[type="password"], input[type="number"], input:not([type])')
            .not('[type="hidden"]')
            .first()
            .attr('name') || 'enteredid';

    return {
      action,
      hiddenFields,
      choiceFieldName,
      digitFieldName,
      options,
      prompt: 'Enter the last 4 digits of your Father or Mother mobile number to verify.',
    };
  }

  return null;
}

/**
 * Extracts course percentages from Contineo's `#gaugeTypeMulti` bb.generate() script.
 */
function parseGaugePercentages(html) {
  const map = new Map();
  const gaugeScriptMatch = html.match(
    /columns\s*:\s*(\[[\s\S]*?\])\s*,\s*type\s*:\s*["']gauge["']/i
  );
  if (!gaugeScriptMatch) return map;

  try {
    // Contineo outputs multiple trailing commas like `[["BCS501",92],...,["BCS586",0],,]`
    const cleaned = gaugeScriptMatch[1].replace(/(,\s*)+([\]])/g, '$2');
    const pairs = JSON.parse(cleaned);
    for (const item of pairs) {
      if (Array.isArray(item) && item.length >= 2) {
        map.set(String(item[0]).trim(), Number(item[1]) || 0);
      }
    }
  } catch {
    // Ignore malformed gauge JSON and rely on sub-page counts
  }
  return map;
}

/**
 * Parses Contineo's Home Dashboard (`table.cn-pay-table` + `#gaugeTypeMulti`).
 * Also supports direct numeric attendance tables as a fallback.
 */
function parseHomeDashboard(html, currentUrl = `${BASE_URL}/index.php`) {
  const $ = cheerio.load(html);
  const gaugeMap = parseGaugePercentages(html);
  const courses = [];

  // Primary: Contineo Home table (`table.cn-pay-table`)
  $('table.cn-pay-table tbody tr').each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length < 2) return;

    const code = $(cells[0]).text().replace(/\s+/g, ' ').trim();
    const name = $(cells[1]).text().replace(/\s+/g, ' ').trim();
    if (!code || !name) return;

    const attHref =
      $(row).find('a[href*="task=attendencelist"], a[href*="attendance"]').first().attr('href') ||
      null;
    const attendanceUrl = attHref ? new URL(attHref, currentUrl).toString() : null;
    const gaugePercentage = gaugeMap.has(code) ? gaugeMap.get(code) : 0;

    courses.push({
      code,
      name,
      attendanceUrl,
      attended: 0,
      total: 0,
      percentage: gaugePercentage,
    });
  });

  if (courses.length > 0) {
    return courses;
  }

  // Fallback: generic numeric attendance table (e.g. [Code, Name, Attended, Total, %])
  $('table tr').each((_, row) => {
    const cells = $(row)
      .find('td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    if (cells.length < 4) return;

    let code = cells[0];
    let name = cells[1];
    if (/^\d+$/.test(cells[0]) && cells.length >= 5) {
      code = cells[1];
      name = cells[2];
    }

    const intCells = cells
      .map((c) => (/^\d+$/.test(c) ? parseInt(c, 10) : null))
      .filter((n) => n !== null);

    const candidates = /^\d+$/.test(cells[0]) ? intCells.slice(1) : intCells;
    if (candidates.length >= 2 && candidates[1] > 0) {
      const attended = candidates[0];
      const total = candidates[1];
      courses.push({
        code,
        name,
        attendanceUrl: null,
        attended,
        total,
        percentage: Number(((attended / total) * 100).toFixed(2)),
      });
    }
  });

  return courses;
}

/**
 * Extracts attended, total, faculty, stillToGo, and Present/Absent sessions
 * from a course's `task=attendencelist` HTML page.
 */
function parseCourseAttendanceDetail(html, fallbackPct = 0) {
  const $ = cheerio.load(html);

  // Extract faculty name (first text node inside .md-card-head-text before <br>)
  const facultyRaw = $('.md-card-head-text').first().clone().children().remove().end().text();
  const faculty = facultyRaw.replace(/\s+/g, ' ').trim();

  const sessions = [];

  // Present table: table.cn-attend-list1
  $('table.cn-attend-list1 tbody tr').each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length < 3) return;
    const date = $(cells[1]).text().replace(/\s+/g, ' ').trim();
    const time = $(cells[2]).text().replace(/\s+/g, ' ').trim();
    if (!date) return;
    sessions.push({ date, time, status: 'present' });
  });

  // Absent table: table.cn-attend-list2
  $('table.cn-attend-list2 tbody tr').each((_, row) => {
    const cells = $(row).find('td');
    if (cells.length < 3) return;
    const date = $(cells[1]).text().replace(/\s+/g, ' ').trim();
    const time = $(cells[2]).text().replace(/\s+/g, ' ').trim();
    if (!date) return;
    sessions.push({ date, time, status: 'absent' });
  });

  // Sort sessions newest-first (DD-MM-YYYY -> YYYY-MM-DD for comparison)
  const toSortableDate = (d) => {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : d;
  };
  sessions.sort((a, b) => {
    const da = toSortableDate(a.date);
    const db = toSortableDate(b.date);
    if (da !== db) return db.localeCompare(da);
    return (b.time || '').localeCompare(a.time || '');
  });

  // Extract badge counts: Present[34], Absent [3], Still to go [7]
  const parseBracketCount = (selector) => {
    const txt = $(selector).first().text();
    const m = txt.match(/\[(\d+)\]/);
    return m ? parseInt(m[1], 10) : null;
  };

  const presentFromRows = sessions.filter((s) => s.status === 'present').length;
  const absentFromRows = sessions.filter((s) => s.status === 'absent').length;

  const presentBadge = parseBracketCount('span.cn-attend');
  const absentBadge = parseBracketCount('span.cn-absent');
  const stillToGo = parseBracketCount('span.cn-still') ?? 0;

  const attended = presentFromRows > 0 ? presentFromRows : (presentBadge ?? 0);
  const absent = absentFromRows > 0 ? absentFromRows : (absentBadge ?? 0);
  const total = attended + absent;

  if (total > 0) {
    return {
      faculty,
      attended,
      total,
      stillToGo,
      percentage: Number(((attended / total) * 100).toFixed(2)),
      sessions,
    };
  }

  return {
    faculty,
    attended: 0,
    total: 0,
    stillToGo,
    percentage: fallbackPct,
    sessions,
  };
}

/**
 * Parses course-wise attendance rows from Contineo HTML (and fetches detail pages if jar provided).
 */
async function parseAttendanceFromDashboard(html, currentUrl, jar = null) {
  let targetHtml = html;
  let targetUrl = currentUrl;
  let rawCourses = parseHomeDashboard(targetHtml, targetUrl);

  // If logged in (Logout link present) but landed on an intermediate page, explicitly fetch dashboard
  if (rawCourses.length === 0 && jar && /task=logout|document\.log\.submit/i.test(targetHtml)) {
    const dashRes = await fetchWithCookies(
      `${BASE_URL}/index.php?option=com_studentdashboard&controller=studentdashboard&task=dashboard`,
      { method: 'GET' },
      jar
    );
    targetHtml = dashRes.html;
    targetUrl = dashRes.url;
    rawCourses = parseHomeDashboard(targetHtml, targetUrl);
  }

  if (rawCourses.length === 0) {
    const $ = cheerio.load(targetHtml);
    const title = $('title').text().trim();
    const hasLoginForm = $('#login-form').length > 0 && $('input[name="username"]').length > 0;
    const hasRecaptcha = hasActiveRecaptcha(targetHtml);
    const snippet = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 300);

    console.warn('[Contineo] Parse failed:', {
      url: targetUrl,
      title,
      hasLoginForm,
      hasRecaptcha,
      snippet,
    });

    if (hasRecaptcha && hasLoginForm) {
      throw createServiceError(
        'Contineo rejected automated verification (reCAPTCHA active on Step 2). Showing last cached attendance.',
        'CAPTCHA_ACTIVE',
        503
      );
    }

    if (hasLoginForm) {
      throw createServiceError(
        'Contineo bounced back to the login screen. Please check your USN, DOB, and parent phone last 4 digits.',
        'INVALID_CREDENTIALS',
        401
      );
    }

    if (/invalid token/i.test(snippet)) {
      throw createServiceError(
        'Contineo rejected the session/CSRF token (Invalid Token). Please try syncing again.',
        'PARSE_ERROR',
        502
      );
    }

    throw createServiceError(
      'Logged in to Contineo, but could not find attendance rows. Portal layout may need selector calibration.',
      'PARSE_ERROR',
      502
    );
  }

  let courses = rawCourses;
  if (jar && rawCourses.some((c) => c.attendanceUrl)) {
    courses = await Promise.all(
      rawCourses.map(async (course) => {
        if (!course.attendanceUrl) return course;
        try {
          const detailRes = await fetchWithCookies(
            course.attendanceUrl,
            { method: 'GET', headers: { Referer: targetUrl } },
            jar
          );
          const counts = parseCourseAttendanceDetail(detailRes.html, course.percentage);
          return {
            code: course.code,
            name: course.name,
            faculty: counts.faculty || '',
            attended: counts.attended,
            total: counts.total,
            stillToGo: counts.stillToGo || 0,
            percentage: counts.percentage,
            sessions: counts.sessions || [],
          };
        } catch {
          return {
            code: course.code,
            name: course.name,
            faculty: '',
            attended: course.attended,
            total: course.total,
            stillToGo: 0,
            percentage: course.percentage,
            sessions: [],
          };
        }
      })
    );
  } else {
    courses = rawCourses.map(({ code, name, attended, total, percentage }) => ({
      code,
      name,
      faculty: '',
      attended,
      total,
      stillToGo: 0,
      percentage,
      sessions: [],
    }));
  }

  const overallAttended = courses.reduce((sum, c) => sum + c.attended, 0);
  const overallTotal = courses.reduce((sum, c) => sum + c.total, 0);
  const activeCourses = courses.filter((c) => c.percentage > 0);
  const overallPercentage =
    overallTotal > 0
      ? Number(((overallAttended / overallTotal) * 100).toFixed(2))
      : activeCourses.length > 0
        ? Number(
            (
              activeCourses.reduce((sum, c) => sum + c.percentage, 0) / activeCourses.length
            ).toFixed(2)
          )
        : 0;

  return {
    courses,
    overall: {
      attended: overallAttended,
      total: overallTotal,
      percentage: overallPercentage,
    },
  };
}

/**
 * Synchronous wrapper for unit testing / direct HTML parsing.
 */
function parseAttendanceTable(html) {
  const rawCourses = parseHomeDashboard(html);
  if (rawCourses.length === 0) {
    throw createServiceError(
      'Logged in to Contineo, but could not find attendance rows. Portal layout may need selector calibration.',
      'PARSE_ERROR',
      502
    );
  }
  const courses = rawCourses.map(({ code, name, attended, total, percentage }) => ({
    code,
    name,
    attended,
    total,
    percentage,
  }));
  const overallAttended = courses.reduce((sum, c) => sum + c.attended, 0);
  const overallTotal = courses.reduce((sum, c) => sum + c.total, 0);
  const activeCourses = courses.filter((c) => c.percentage > 0);
  const overallPercentage =
    overallTotal > 0
      ? Number(((overallAttended / overallTotal) * 100).toFixed(2))
      : activeCourses.length > 0
        ? Number(
            (
              activeCourses.reduce((sum, c) => sum + c.percentage, 0) / activeCourses.length
            ).toFixed(2)
          )
        : 0;

  return {
    courses,
    overall: {
      attended: overallAttended,
      total: overallTotal,
      percentage: overallPercentage,
    },
  };
}

function summarizeContineoStage(res, jar) {
  const $ = cheerio.load(res.html || '');
  const alertText = $(
    '.uk-alert, .cn-error, p[style*="font-size:18px"], p[style*="color:red"]'
  )
    .first()
    .text()
    .replace(/\s+/g, ' ')
    .trim();
  return {
    status: res.res?.status,
    url: res.url,
    title: $('title').text().trim(),
    cookies: jar.size,
    hasStep2Fields: $('select[name="idType"], input[name="enteredid"]').length > 0,
    hasLoginFields: $('input[name="username"]').length > 0 && $('select[name="dd"]').length > 0,
    hasDashboardTable: $('table.cn-pay-table').length > 0,
    hasLogout: /task=logout|document\.log\.submit/i.test(res.html || ''),
    alertText: alertText || undefined,
  };
}

async function submitStep2Form({ jar, challenge, verificationType, phoneLast4 }) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(challenge.hiddenFields || {})) {
    params.set(k, v);
  }

  if (challenge.choiceFieldName) {
    const matchedOption = (challenge.options || []).find((opt) =>
      `${opt.value} ${opt.label}`.toLowerCase().includes(verificationType.toLowerCase())
    );
    params.set(
      challenge.choiceFieldName,
      matchedOption ? matchedOption.value : verificationType
    );
  }

  params.set(challenge.digitFieldName, String(phoneLast4).trim());

  const step2Res = await fetchWithCookies(
    challenge.action,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: BASE_URL,
        Referer: `${BASE_URL}/index.php`,
      },
      body: params.toString(),
    },
    jar
  );

  return step2Res;
}

/**
 * Authenticates against Contineo (Step 1 + Step 2) and returns parsed attendance.
 */
async function fetchContineoAttendance({ usn, dob, verificationType = 'father', phoneLast4 }) {
  pruneExpiredChallenges();
  const jar = new Map();

  // 1. Load login page & capture session cookie
  const loginPage = await fetchWithCookies(`${BASE_URL}/index.php`, { method: 'GET' }, jar);
  if (hasActiveRecaptcha(loginPage.html)) {
    throw createServiceError(
      'Contineo has enabled reCAPTCHA verification. Automated sync is temporarily unavailable.',
      'CAPTCHA_ACTIVE',
      503
    );
  }

  // 2. Extract Step 1 hidden fields (including task=loginOtp & dynamic 32-char CSRF token)
  const $login = cheerio.load(loginPage.html);
  const loginForm = $login('#login-form').first();
  const step1Action = loginForm.attr('action')
    ? new URL(loginForm.attr('action'), loginPage.url).toString()
    : `${BASE_URL}/index.php`;

  const step1Params = new URLSearchParams();
  loginForm.find('input[type="hidden"]').each((_, el) => {
    const name = $login(el).attr('name');
    if (name) {
      step1Params.set(name, $login(el).attr('value') || '');
    }
  });

  const { encoded, yyyy, mm, dd } = encodeContineoPassword(dob);
  step1Params.set('username', String(usn).trim().toUpperCase());
  step1Params.set('passwd', encoded);
  step1Params.set('dd', dd);
  step1Params.set('mm', mm);
  step1Params.set('yyyy', yyyy);
  if (!step1Params.has('option')) step1Params.set('option', 'com_user');
  if (!step1Params.has('task')) step1Params.set('task', 'loginOtp');
  if (!step1Params.has('remember')) step1Params.set('remember', 'No');

  const step1Res = await fetchWithCookies(
    step1Action,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: BASE_URL,
        Referer: `${BASE_URL}/index.php`,
      },
      body: step1Params.toString(),
    },
    jar
  );

  const step1Summary = summarizeContineoStage(step1Res, jar);
  console.info('[Contineo] Step 1 ->', step1Summary);

  if (/invalid username or password/i.test(step1Res.html)) {
    throw createServiceError(
      step1Summary.alertText || 'Invalid USN or Date of Birth on Contineo portal.',
      'INVALID_CREDENTIALS',
      401
    );
  }

  // 3. Handle Step 2 (Father/Mother phone last 4 digits) if presented
  let dashboardHtml = step1Res.html;
  let dashboardUrl = step1Res.url;
  const challenge = detectStep2Challenge(step1Res.html, step1Res.url);

  if (challenge) {
    if (!phoneLast4 || !/^\d{4}$/.test(String(phoneLast4).trim())) {
      const challengeToken = crypto.randomBytes(16).toString('hex');
      pendingChallenges.set(challengeToken, {
        jar,
        challenge,
        usn: String(usn).trim().toUpperCase(),
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      });
      return {
        requiresVerification: true,
        challengeToken,
        prompt: challenge.prompt,
        options: challenge.options,
      };
    }

    const step2Res = await submitStep2Form({
      jar,
      challenge,
      verificationType,
      phoneLast4,
    });

    console.info('[Contineo] Step 2 ->', summarizeContineoStage(step2Res, jar));

    // If Contineo re-renders the verification form, ask the user interactively
    const retryChallenge = detectStep2Challenge(step2Res.html, step2Res.url);
    if (retryChallenge) {
      const challengeToken = crypto.randomBytes(16).toString('hex');
      pendingChallenges.set(challengeToken, {
        jar,
        challenge: retryChallenge,
        usn: String(usn).trim().toUpperCase(),
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      });
      return {
        requiresVerification: true,
        challengeToken,
        prompt: 'Verification did not match. Please confirm Father/Mother phone last 4 digits.',
        options: retryChallenge.options,
      };
    }

    dashboardHtml = step2Res.html;
    dashboardUrl = step2Res.url;
  }

  // 4. Parse attendance from dashboard HTML (and fetch per-course attendencelist pages)
  const parsed = await parseAttendanceFromDashboard(dashboardHtml, dashboardUrl, jar);
  return {
    requiresVerification: false,
    ...parsed,
  };
}

/**
 * Completes an interactive Step 2 challenge using a held cookie jar.
 */
async function submitContineoVerification({ challengeToken, verificationType, phoneLast4 }) {
  pruneExpiredChallenges();
  const entry = pendingChallenges.get(challengeToken);
  if (!entry) {
    throw createServiceError(
      'Verification session expired. Please click Sync again.',
      'CHALLENGE_EXPIRED',
      410
    );
  }

  pendingChallenges.delete(challengeToken);

  const step2Res = await submitStep2Form({
    jar: entry.jar,
    challenge: entry.challenge,
    verificationType,
    phoneLast4,
  });

  if (detectStep2Challenge(step2Res.html, step2Res.url)) {
    throw createServiceError(
      'Parent phone last 4 digits did not match Contineo records.',
      'INVALID_VERIFICATION',
      401
    );
  }

  const parsed = await parseAttendanceFromDashboard(step2Res.html, step2Res.url, entry.jar);
  return {
    usn: entry.usn,
    ...parsed,
  };
}

/**
 * Development-only realistic sample data for testing while Contineo is offline.
 */
function getDevMockAttendance(usn = '4NI23CS001') {
  const courses = [
    { code: '23CS401', name: 'Design & Analysis of Algorithms', attended: 34, total: 40, percentage: 85.0 },
    { code: '23CS402', name: 'Operating Systems', attended: 28, total: 38, percentage: 73.68 },
    { code: '23CS403', name: 'Database Management Systems', attended: 31, total: 36, percentage: 86.11 },
    { code: '23CS404', name: 'Computer Networks', attended: 22, total: 32, percentage: 68.75 },
    { code: '23CSL45', name: 'Algorithms & OS Lab', attended: 14, total: 15, percentage: 93.33 },
    { code: '23MA401', name: 'Discrete Mathematics & Graph Theory', attended: 27, total: 36, percentage: 75.0 },
  ];

  const overallAttended = courses.reduce((s, c) => s + c.attended, 0);
  const overallTotal = courses.reduce((s, c) => s + c.total, 0);

  return {
    usn: String(usn).trim().toUpperCase(),
    courses,
    overall: {
      attended: overallAttended,
      total: overallTotal,
      percentage: Number(((overallAttended / overallTotal) * 100).toFixed(2)),
    },
  };
}

module.exports = {
  encodeContineoPassword,
  detectStep2Challenge,
  parseHomeDashboard,
  parseCourseAttendanceDetail,
  parseAttendanceTable,
  fetchContineoAttendance,
  submitContineoVerification,
  getDevMockAttendance,
};

