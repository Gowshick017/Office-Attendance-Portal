const http = require('http');

async function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch(e) {}
        resolve({ status: res.statusMessage, statusCode: res.statusCode, headers: res.headers, data, json });
      });
    });
    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('=== ATTENDFLOW AI COMPREHENSIVE TEST SUITE ===\n');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  // 1. Pages
  const pages = [
    '/',
    '/login',
    '/employee/dashboard',
    '/employee/attendance',
    '/employee/history',
    '/employee/leave',
    '/employee/profile',
    '/admin/dashboard',
    '/admin/attendance',
    '/admin/employees',
    '/admin/leave',
    '/admin/reports',
    '/admin/settings',
    '/chatbot'
  ];

  console.log('--- Testing Frontend Pages ---');
  for (const page of pages) {
    await test(`Page: ${page}`, async () => {
      const res = await request(page);
      if (res.statusCode !== 200) {
        throw new Error(`Expected 200, got ${res.statusCode}`);
      }
    });
  }

  // 2. Active Session API
  console.log('\n--- Testing Auth & Session Endpoints ---');
  let activeSessionToken = '';
  await test('GET /api/auth/active-session', async () => {
    const res = await request('/api/auth/active-session');
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}`);
    if (!res.json) throw new Error('Expected JSON response');
    if (res.json.token) activeSessionToken = res.json.token;
    console.log(`       Active User: ${res.json.user ? res.json.user.name : 'None'}`);
  });

  // 3. Login API (Admin)
  let adminToken = '';
  await test('POST /api/auth/login (Admin Login)', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@triviktech.com', password: 'Admin@123' }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    if (!res.json.token) throw new Error('No token returned');
    adminToken = res.json.token;
  });

  // 4. Login API (Employee)
  let empToken = '';
  await test('POST /api/auth/login (Employee Login)', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'gowshick@triviktech.com', password: 'Password@123' }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    if (!res.json.token) throw new Error('No token returned');
    empToken = res.json.token;
  });

  // 5. Auth /me
  await test('GET /api/auth/me (Authenticated Session)', async () => {
    const res = await request('/api/auth/me', {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    if (res.json.user.email !== 'gowshick@triviktech.com') {
      throw new Error(`Expected email gowshick@triviktech.com, got ${res.json.user.email}`);
    }
  });

  // 6. Attendance API
  console.log('\n--- Testing Attendance & Operations Endpoints ---');
  await test('GET /api/attendance', async () => {
    const res = await request('/api/attendance', {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    const count = Array.isArray(res.json) ? res.json.length : (res.json.records ? res.json.records.length : 0);
    console.log(`       Found ${count} attendance records`);
  });

  // 7. Admin Dashboard API
  await test('GET /api/admin/dashboard', async () => {
    const res = await request('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
  });

  // 8. Employees API
  await test('GET /api/employees', async () => {
    const res = await request('/api/employees', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    const count = Array.isArray(res.json) ? res.json.length : (res.json.employees ? res.json.employees.length : 0);
    console.log(`       Found ${count} employees in database`);
  });

  // 9. Leave API
  await test('GET /api/leave', async () => {
    const res = await request('/api/leave', {
      headers: { Authorization: `Bearer ${empToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
  });

  // 10. Settings API
  await test('GET /api/settings', async () => {
    const res = await request('/api/settings', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
  });

  // 11. Reports Export API
  await test('GET /api/reports/export', async () => {
    const res = await request('/api/reports/export?format=json', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
  });

  // 12. Face Attendance Startup Config
  await test('GET /api/face-attendance/startup-config', async () => {
    const res = await request('/api/face-attendance/startup-config', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
  });

  // 13. Chatbot API
  await test('POST /api/chatbot', async () => {
    const res = await request('/api/chatbot', {
      method: 'POST',
      headers: { Authorization: `Bearer ${empToken}` },
      body: { message: 'What is my attendance status today?' }
    });
    if (res.statusCode !== 200) throw new Error(`Status ${res.statusCode}: ${res.data}`);
    if (!res.json.reply) throw new Error('No chatbot reply field');
  });

  console.log(`\n==============================================`);
  console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log(`==============================================\n`);

  if (failed > 0) process.exit(1);
}

runTests();
