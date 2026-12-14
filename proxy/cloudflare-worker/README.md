# SignCam Gemini Live Ephemeral Token Proxy (Cloudflare Worker)

Proxy không phụ thuộc thư viện ngoài (zero-dependency) dành cho bản Web Hosting tĩnh (Firebase Spark tại `https://suachuadanhda-bnh.web.app`), cấp **Ephemeral Token dùng 1 lần (`v1alpha`)** cho chế độ **Tìm Đồ Thông Minh (Gemini Live)** mà **không bao giờ để lộ `GEMINI_API_KEY`** xuống trình duyệt.

## Kiến trúc & Bảo mật

- **API Route**: `POST /api/gemini-live/token` (và preflight `OPTIONS /api/gemini-live/token`)
- **Secret Isolation**: `GEMINI_API_KEY` lưu qua `wrangler secret put GEMINI_API_KEY` (hoặc `.dev.vars` đã được `.gitignore` chặn khi chạy cục bộ).
- **Khóa loại khóa**: Từ chối ngay khóa Vertex AI Express (`^AQ\.`) với mã lỗi HTTP `400` (`VERTEX_EXPRESS_UNSUPPORTED_FOR_LIVE_API`), chỉ dùng khóa Google AI Studio (`AIza...`).
- **Strict CORS**: Chỉ cho phép `https://suachuadanhda-bnh.web.app` (và danh sách bổ sung trong `ALLOWED_ORIGINS`, luôn loại bỏ `*`).
- **Rate Limiting**: Sử dụng Cloudflare native `[[ratelimits]]` (`TOKEN_RATE_LIMITER`, 10 req/phút theo `cf-connecting-ip`, không tin `X-Forwarded-For`), có bộ giới hạn dự phòng khi chạy local dev.
- **Khóa `systemInstruction` & `model` phía server**: Proxy chỉ đọc `targetObject` (làm sạch ký tự điều khiển/nháy, tối đa 80 ký tự), tự tạo prompt dẫn đường người khiếm thị và khóa chặt trong `bidiGenerateContentSetup` (`uses: 1`, `newSessionExpireTime: +60s`, `expireTime: +15m`, `generationConfig.responseModalities: ["AUDIO"]`, `outputAudioTranscription: {}`). Mọi `systemInstruction`, `model`, `bidiGenerateContentSetup`, hoặc `liveConnectConstraints` từ client gửi lên đều bị bỏ qua.
- **No-Store & Error Sanitization**: Mọi phản hồi đều gắn `Cache-Control: no-store` và không bao giờ phản hồi nguyên văn body lỗi của Google.

## Hướng dẫn triển khai (Deploy)

### 1. Cài đặt Wrangler CLI

```bash
npm install -g wrangler
wrangler login
```

### 2. Nạp bí mật `GEMINI_API_KEY` (Google AI Studio)

```bash
cd proxy/cloudflare-worker
wrangler secret put GEMINI_API_KEY
```

> Lưu ý: Dùng khóa **Google AI Studio** (`AIza...`). Không dùng khóa Vertex AI Express (`AQ....`) vì Vertex Express không hỗ trợ Gemini Live WebSocket / Ephemeral Tokens.

### 3. Chạy thử cục bộ (tùy chọn)

Tạo file `proxy/cloudflare-worker/.dev.vars` (đã có trong `.gitignore`, tuyệt đối không commit):

```dotenv
GEMINI_API_KEY=YOUR_GOOGLE_AI_STUDIO_API_KEY_HERE
ALLOWED_ORIGINS=https://suachuadanhda-bnh.web.app,http://localhost:5173
```

Chạy dev server:

```bash
wrangler dev
```

### 4. Triển khai lên Cloudflare Workers Free Tier

```bash
wrangler deploy
```

Sau khi deploy thành công, Cloudflare trả về URL dạng:

```text
https://signcam-gemini-token-proxy.<subdomain>.workers.dev
```

### 5. Kết nối với SignCam Web App

Trước khi chạy `npm run build` để triển khai lên Firebase Hosting, đặt biến công khai (an toàn vì chỉ là URL proxy, không chứa API key):

```dotenv
VITE_GEMINI_TOKEN_PROXY_URL=https://signcam-gemini-token-proxy.<subdomain>.workers.dev/api/gemini-live/token
```

## Hợp đồng API

### Request

```http
POST /api/gemini-live/token
Origin: https://suachuadanhda-bnh.web.app
Content-Type: application/json

{ "targetObject": "chìa khóa xe" }
```

### Response (`200 OK`, `Cache-Control: no-store`)

```json
{
  "token": "auth_tokens/...",
  "wsUrl": "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=auth_tokens%2F...",
  "model": "models/gemini-2.5-flash-native-audio-preview-12-2025",
  "apiVersion": "v1alpha",
  "expiresAt": "2026-12-13T16:25:00Z"
}
```
