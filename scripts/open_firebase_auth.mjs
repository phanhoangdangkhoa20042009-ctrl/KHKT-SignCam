import { createRequire } from 'module';
import { exec } from 'child_process';
const require = createRequire(import.meta.url);

const http = require('http');
const url = require('url');
const api = require('C:/Users/ADMIN/AppData/Roaming/npm/node_modules/firebase-tools/lib/api.js');
const auth = require('C:/Users/ADMIN/AppData/Roaming/npm/node_modules/firebase-tools/lib/auth.js');
const { readTemplate } = require('C:/Users/ADMIN/AppData/Roaming/npm/node_modules/firebase-tools/lib/templates.js');
// Hàm decode JWT đơn giản không cần cài thêm thư viện
function decodeJwt(token) {
  if (!token) return {};
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
}

const SCOPES = [
  'email',
  'openid',
  'https://www.googleapis.com/auth/cloudplatformprojects.readonly',
  'https://www.googleapis.com/auth/firebase',
  'https://www.googleapis.com/auth/cloud-platform'
];

const port = 9005;
const callbackUrl = `http://localhost:${port}`;
const userHint = 'nguoitruongthanh1106@gmail.com';

const authUrl = `${api.authOrigin()}/o/oauth2/auth?` + new URLSearchParams({
  client_id: api.clientId(),
  scope: SCOPES.join(' '),
  response_type: 'code',
  redirect_uri: callbackUrl,
  login_hint: userHint
}).toString();

console.log('🔗 AUTH_URL_GENERATED:');
console.log(authUrl);

// Mở trực tiếp trên Chrome bằng Windows Start-Process
exec(`powershell -Command "Start-Process '${authUrl}'"`, (err) => {
  if (err) console.error('Lỗi mở trình duyệt:', err);
  else console.log('🌐 Đã kích hoạt mở trang cấp quyền trên Chrome!');
});

// Lắng nghe callback khi người dùng bấm Allow
const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const code = parsed.query.code;
  if (!code) {
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>Lỗi: Không tìm thấy authorization code</h1>');
    return;
  }

  try {
    const tokenUrl = `${api.googleOrigin()}/oauth2/v4/token`;
    const body = new URLSearchParams({
      code,
      client_id: api.clientId(),
      client_secret: api.clientSecret(),
      redirect_uri: callbackUrl,
      grant_type: 'authorization_code'
    });

    const tokenRes = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    });

    const tokens = await tokenRes.json();
    const decodedUser = decodeJwt(tokens.id_token);

    const account = {
      user: decodedUser,
      tokens: {
        refresh_token: tokens.refresh_token,
        access_token: tokens.access_token,
        expires_at: Date.now() + tokens.expires_in * 1000
      }
    };

    auth.addAdditionalAccount(account);
    auth.setGlobalDefaultAccount(account);

    console.log('🎉 XÁC THỰC THÀNH CÔNG CHO:', decodedUser.email);

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
      <div style="font-family:sans-serif; text-align:center; padding:3rem;">
        <h1 style="color:#10b981;">🎉 Đăng nhập Firebase thành công!</h1>
        <p>Tài khoản: <strong>${decodedUser.email}</strong></p>
        <p>Bạn có thể đóng tab này và quay lại tiếp tục.</p>
      </div>
    `);

    setTimeout(() => {
      server.close();
      process.exit(0);
    }, 1500);
  } catch (err) {
    console.error('Lỗi đổi token:', err);
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<h1>Lỗi xác thực: ${err.message}</h1>`);
  }
});

server.listen(port, () => {
  console.log(`📡 Đang lắng nghe callback tại http://localhost:${port}...`);
});
