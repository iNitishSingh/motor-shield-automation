// =====================================================================
// MOCK INSURANCE PORTAL (demo application + mock REST API)
// ---------------------------------------------------------------------
// THIS IS NOT PART OF THE TEST FRAMEWORK. It is a stand-in for the real
// "application under test" so that every example in the book runs on
// your laptop without a real insurance backend.
// In a real project you delete this folder and point BASE_URL / API_URL
// (config/env.config.js) at your QA/UAT environment.
// Uses only Node.js built-in modules - no Express needed.
// =====================================================================
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.MOCK_PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------- In-memory "database" (resets on every restart) ----------
const db = { customers: {}, quotes: {}, applications: {}, payments: {}, policies: {}, tokens: {} };
const counters = { CUS: 1000, QT: 5000, APP: 7000, PAY: 9000, POL: 100000 };
const nextId = (prefix) => `${prefix}${++counters[prefix]}`;

const USERS = { agent01: 'Welcome@123', underwriter01: 'Welcome@123' };
const TOKEN_TTL_SECONDS = 900;

// ---------- Premium rules (the "business logic" we will test) ----------
const RATE_PER_1000 = [
  { maxAge: 35, rate: 2.5 },
  { maxAge: 45, rate: 3.5 },
  { maxAge: 60, rate: 5.0 },
  { maxAge: 200, rate: 8.0 },
];
const round2 = (n) => Math.round(n * 100) / 100;

function ageFrom(dob) {
  const d = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

function calculatePremium({ age, sumInsured, criticalIllness, tenureYears = 1 }) {
  const { rate } = RATE_PER_1000.find((b) => age <= b.maxAge);
  const basePremium = round2((sumInsured / 1000) * rate * tenureYears);
  const riderPremium = criticalIllness ? round2(basePremium * 0.1) : 0;
  const discount = tenureYears === 2 ? round2((basePremium + riderPremium) * 0.05) : 0;
  const netPremium = round2(basePremium + riderPremium - discount);
  const gst = round2(netPremium * 0.18);
  return { rate, basePremium, riderPremium, discount, netPremium, gst, totalPremium: round2(netPremium + gst) };
}

// ---------- Motor premium rules (BRD v1.2, section 3) ----------
const MOTOR_PRODUCT_CODE = 'MOT-PVT';
const MOTOR_TP_PREMIUM = 3416;
const MOTOR_NCB_SLABS = [0, 20, 25, 35, 45, 50];
const MOTOR_IDV_MIN = 100000;
const MOTOR_IDV_MAX = 5000000;
const MOTOR_ZERO_DEP_MAX_AGE = 5;
const MOTOR_OD_RATES = [ // own-damage rate (% of IDV) by vehicle age in years
  { maxAge: 1, rate: 3.0 },
  { maxAge: 3, rate: 2.6 },
  { maxAge: 5, rate: 2.2 },
  { maxAge: Infinity, rate: 1.8 },
];

function calculateMotorPremium({ idv, vehicleAgeYears, ncbPercent = 0, zeroDep = false }) {
  const { rate } = MOTOR_OD_RATES.find((b) => vehicleAgeYears <= b.maxAge);
  const odPremium = round2((idv * rate) / 100);
  const zeroDepPremium = zeroDep ? round2(odPremium * 0.15) : 0;
  const ncbDiscount = round2(((odPremium + zeroDepPremium) * ncbPercent) / 100);
  const tpPremium = MOTOR_TP_PREMIUM;
  const netPremium = round2(odPremium + zeroDepPremium - ncbDiscount + tpPremium);
  const gst = round2(netPremium * 0.18);
  return { rate, odPremium, zeroDepPremium, ncbPercent, ncbDiscount, tpPremium, netPremium, gst, totalPremium: round2(netPremium + gst) };
}

// ---------- Small HTTP helpers ----------
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}
const error = (res, status, code, message, details) => send(res, status, { error: { code, message, details } });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('INVALID_JSON')); }
    });
  });
}

function authenticate(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Basic ')) {
    const [u, p] = Buffer.from(header.slice(6), 'base64').toString().split(':');
    return USERS[u] === p ? { username: u } : null;
  }
  if (!header.startsWith('Bearer ')) return null;
  const entry = db.tokens[header.slice(7)];
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry;
}

function requireFields(body, fields) {
  return fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
}

// ---------- API routes ----------
async function handleApi(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api','quotes','QT5001']
  const resource = parts[1];
  const id = parts[2];
  let body = {};
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    try { body = await readBody(req); } catch { return error(res, 400, 'INVALID_JSON', 'Request body is not valid JSON'); }
  }

  // Optional artificial delay to practise timeouts: /api/...?delayMs=3000
  const delay = Number(url.searchParams.get('delayMs') || 0);
  if (delay) await new Promise((r) => setTimeout(r, Math.min(delay, 10000)));

  // POST /api/auth/token  -> public endpoint
  if (resource === 'auth' && id === 'token' && req.method === 'POST') {
    if (USERS[body.username] !== body.password) return error(res, 401, 'INVALID_CREDENTIALS', 'Username or password is incorrect');
    const token = crypto.randomBytes(24).toString('hex');
    db.tokens[token] = { username: body.username, expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000 };
    return send(res, 200, { accessToken: token, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS, username: body.username });
  }
  if (resource === 'health') return send(res, 200, { status: 'UP', time: new Date().toISOString() });

  const user = authenticate(req);
  if (!user) return error(res, 401, 'UNAUTHORIZED', 'Missing or invalid token');

  // ----- Customers -----
  if (resource === 'customers') {
    if (req.method === 'POST' && !id) {
      const missing = requireFields(body, ['firstName', 'lastName', 'dateOfBirth', 'email', 'mobile']);
      if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
      if (!/^[6-9]\d{9}$/.test(String(body.mobile))) return error(res, 422, 'VALIDATION_ERROR', 'Mobile must be a 10-digit Indian number', ['mobile']);
      if (!/^\S+@\S+\.\S+$/.test(body.email)) return error(res, 422, 'VALIDATION_ERROR', 'Email is invalid', ['email']);
      const age = ageFrom(body.dateOfBirth);
      if (Number.isNaN(age) || age < 18 || age > 75) return error(res, 422, 'VALIDATION_ERROR', 'Age must be between 18 and 75', ['dateOfBirth']);
      const customer = { customerId: nextId('CUS'), ...body, age, createdBy: user.username, createdAt: new Date().toISOString() };
      db.customers[customer.customerId] = customer;
      return send(res, 201, customer);
    }
    if (req.method === 'GET' && id) {
      return db.customers[id] ? send(res, 200, db.customers[id]) : error(res, 404, 'NOT_FOUND', `Customer ${id} not found`);
    }
    if (req.method === 'PATCH' && id) {
      if (!db.customers[id]) return error(res, 404, 'NOT_FOUND', `Customer ${id} not found`);
      Object.assign(db.customers[id], body, { updatedAt: new Date().toISOString() });
      return send(res, 200, db.customers[id]);
    }
    if (req.method === 'DELETE' && id) {
      if (!db.customers[id]) return error(res, 404, 'NOT_FOUND', `Customer ${id} not found`);
      delete db.customers[id];
      res.writeHead(204); return res.end();
    }
  }

  // ----- Quotes -----
  if (resource === 'quotes') {
    if (req.method === 'POST' && !id && body.productCode === MOTOR_PRODUCT_CODE) {
      const missing = requireFields(body, ['customerId', 'idv', 'vehicleAgeYears']);
      if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
      const customer = db.customers[body.customerId];
      if (!customer) return error(res, 404, 'NOT_FOUND', `Customer ${body.customerId} not found`);
      const idv = Number(body.idv);
      const vehicleAgeYears = Number(body.vehicleAgeYears);
      const ncbPercent = Number(body.ncbPercent ?? 0);
      const zeroDep = body.zeroDep === true;
      if (!Number.isFinite(idv) || idv < MOTOR_IDV_MIN || idv > MOTOR_IDV_MAX) {
        return error(res, 422, 'VALIDATION_ERROR', `idv must be between ${MOTOR_IDV_MIN} and ${MOTOR_IDV_MAX}`, ['idv']);
      }
      if (!Number.isFinite(vehicleAgeYears) || vehicleAgeYears < 0) {
        return error(res, 422, 'VALIDATION_ERROR', 'vehicleAgeYears must be 0 or more', ['vehicleAgeYears']);
      }
      if (!MOTOR_NCB_SLABS.includes(ncbPercent)) {
        return error(res, 422, 'VALIDATION_ERROR', `ncbPercent must be one of ${MOTOR_NCB_SLABS.join(', ')}`, ['ncbPercent']);
      }
      if (zeroDep && vehicleAgeYears > MOTOR_ZERO_DEP_MAX_AGE) {
        return error(res, 422, 'VALIDATION_ERROR', `Zero depreciation is allowed only for vehicles up to ${MOTOR_ZERO_DEP_MAX_AGE} years old`, ['zeroDep']);
      }
      const premium = calculateMotorPremium({ idv, vehicleAgeYears, ncbPercent, zeroDep });
      const quote = {
        quoteId: nextId('QT'), customerId: customer.customerId, productCode: MOTOR_PRODUCT_CODE,
        productName: 'Motor Shield Private Car', sumInsured: idv, idv, vehicleAgeYears, ncbPercent, zeroDep,
        tenureYears: 1, premium, status: 'QUOTED', validTill: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
      };
      db.quotes[quote.quoteId] = quote;
      return send(res, 201, quote);
    }
    if (req.method === 'POST' && !id) {
      const missing = requireFields(body, ['customerId', 'productCode', 'sumInsured']);
      if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
      const customer = db.customers[body.customerId];
      if (!customer) return error(res, 404, 'NOT_FOUND', `Customer ${body.customerId} not found`);
      const allowedSI = [300000, 500000, 1000000, 2500000];
      if (!allowedSI.includes(Number(body.sumInsured))) return error(res, 422, 'VALIDATION_ERROR', `sumInsured must be one of ${allowedSI.join(', ')}`, ['sumInsured']);
      const tenureYears = Number(body.tenureYears || 1);
      const premium = calculatePremium({ age: customer.age, sumInsured: Number(body.sumInsured), criticalIllness: Boolean(body.criticalIllness), tenureYears });
      const quote = {
        quoteId: nextId('QT'), customerId: customer.customerId, productCode: body.productCode,
        productName: body.productCode === 'HLT-IND' ? 'Health Shield Individual' : 'Health Shield Family',
        sumInsured: Number(body.sumInsured), tenureYears, criticalIllness: Boolean(body.criticalIllness),
        premium, status: 'QUOTED', validTill: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10),
      };
      db.quotes[quote.quoteId] = quote;
      return send(res, 201, quote);
    }
    if (req.method === 'GET' && id) return db.quotes[id] ? send(res, 200, db.quotes[id]) : error(res, 404, 'NOT_FOUND', `Quote ${id} not found`);
    if (req.method === 'GET' && !id) {
      // GET /api/quotes?customerId=CUS1001&page=1&size=5  (query params + pagination)
      const cid = url.searchParams.get('customerId');
      const page = Number(url.searchParams.get('page') || 1);
      const size = Number(url.searchParams.get('size') || 10);
      const all = Object.values(db.quotes).filter((q) => !cid || q.customerId === cid);
      return send(res, 200, { page, size, total: all.length, items: all.slice((page - 1) * size, page * size) });
    }
  }

  // ----- Applications (proposal) -----
  if (resource === 'applications' && req.method === 'POST' && !id) {
    const missing = requireFields(body, ['quoteId', 'nomineeName', 'nomineeRelation', 'declarationAccepted']);
    if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
    const quote = db.quotes[body.quoteId];
    if (!quote) return error(res, 404, 'NOT_FOUND', `Quote ${body.quoteId} not found`);
    if (quote.status !== 'QUOTED') return error(res, 409, 'INVALID_STATE', `Quote is already ${quote.status}`);
    if (body.declarationAccepted !== true) return error(res, 422, 'VALIDATION_ERROR', 'Declaration must be accepted', ['declarationAccepted']);
    quote.status = 'CONVERTED';
    const application = { applicationId: nextId('APP'), quoteId: quote.quoteId, customerId: quote.customerId,
      nomineeName: body.nomineeName, nomineeRelation: body.nomineeRelation, amountDue: quote.premium.totalPremium,
      status: 'PENDING_PAYMENT', submittedAt: new Date().toISOString() };
    db.applications[application.applicationId] = application;
    return send(res, 201, application);
  }
  if (resource === 'applications' && req.method === 'GET' && id) {
    return db.applications[id] ? send(res, 200, db.applications[id]) : error(res, 404, 'NOT_FOUND', `Application ${id} not found`);
  }

  // ----- Payments -----
  if (resource === 'payments' && req.method === 'POST') {
    const missing = requireFields(body, ['applicationId', 'amount', 'method']);
    if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
    const app = db.applications[body.applicationId];
    if (!app) return error(res, 404, 'NOT_FOUND', `Application ${body.applicationId} not found`);
    if (app.status !== 'PENDING_PAYMENT') return error(res, 409, 'INVALID_STATE', `Application is ${app.status}`);
    if (round2(Number(body.amount)) !== app.amountDue) return error(res, 422, 'AMOUNT_MISMATCH', `Amount must be ${app.amountDue}`);
    // Test card rules: card ending 0002 is always declined (to practise negative flows)
    const declined = body.method === 'CARD' && String(body.cardNumber || '').replace(/\s/g, '').endsWith('0002');
    const payment = { paymentId: nextId('PAY'), applicationId: app.applicationId, amount: app.amountDue, method: body.method,
      status: declined ? 'DECLINED' : 'SUCCESS', transactionRef: `TXN${Date.now()}`, paidAt: new Date().toISOString() };
    db.payments[payment.paymentId] = payment;
    if (!declined) app.status = 'PAID';
    return send(res, declined ? 402 : 201, payment);
  }

  // ----- Policies -----
  if (resource === 'policies') {
    if (req.method === 'POST' && !id) {
      const missing = requireFields(body, ['applicationId', 'paymentId']);
      if (missing.length) return error(res, 422, 'VALIDATION_ERROR', 'Mandatory fields missing', missing);
      const app = db.applications[body.applicationId];
      const pay = db.payments[body.paymentId];
      if (!app || !pay) return error(res, 404, 'NOT_FOUND', 'Application or payment not found');
      if (pay.status !== 'SUCCESS' || app.status !== 'PAID') return error(res, 409, 'INVALID_STATE', 'Payment not successful');
      const quote = db.quotes[app.quoteId];
      const customer = db.customers[app.customerId];
      const start = new Date(); start.setDate(start.getDate() + 1);
      const end = new Date(start); end.setFullYear(end.getFullYear() + quote.tenureYears); end.setDate(end.getDate() - 1);
      const policy = {
        policyNumber: `POL/${quote.productCode === MOTOR_PRODUCT_CODE ? 'MOT' : 'HLT'}/${new Date().getFullYear()}/${++counters.POL}`,
        status: 'ISSUED', productName: quote.productName, customerId: customer.customerId,
        insuredName: `${customer.firstName} ${customer.lastName}`, sumInsured: quote.sumInsured,
        totalPremium: quote.premium.totalPremium, nomineeName: app.nomineeName,
        startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10),
        quoteId: quote.quoteId, applicationId: app.applicationId, paymentId: pay.paymentId,
      };
      app.status = 'POLICY_ISSUED';
      db.policies[policy.policyNumber] = policy;
      return send(res, 201, policy);
    }
    if (req.method === 'GET' && id) {
      const key = decodeURIComponent(parts.slice(2).join('/'));
      return db.policies[key] ? send(res, 200, db.policies[key]) : error(res, 404, 'NOT_FOUND', `Policy ${key} not found`);
    }
  }
  return error(res, 404, 'ROUTE_NOT_FOUND', `${req.method} ${url.pathname} is not supported`);
}

// ---------- Static UI ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
function serveStatic(res, pathname) {
  const file = path.join(PUBLIC_DIR, pathname === '/' ? 'login.html' : pathname);
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'text/plain' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return serveStatic(res, url.pathname);
  } catch (e) {
    return error(res, 500, 'INTERNAL_ERROR', e.message);
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Mock Insurance Portal running at http://localhost:${PORT}`));
}
module.exports = { server, calculatePremium, calculateMotorPremium };
