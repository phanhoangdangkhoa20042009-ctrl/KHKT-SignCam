import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const auth = require('C:/Users/ADMIN/AppData/Roaming/npm/node_modules/firebase-tools/lib/auth.js');

console.log('🚀 Đang mở trình duyệt để xác thực Firebase cho tài khoản nguoitruongthanh1106@gmail.com...');

try {
  const account = await auth.loginAdditionalAccount(true, 'nguoitruongthanh1106@gmail.com');
  console.log('✅ ĐĂNG NHẬP THÀNH CÔNG:', account.user.email);
  auth.setGlobalDefaultAccount(account);
  console.log('✅ Đã đặt làm tài khoản mặc định!');
} catch (err) {
  console.error('❌ Lỗi xác thực:', err.message);
}
