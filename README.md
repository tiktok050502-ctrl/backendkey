# PromptPro License Server

Backend server để quản lý license keys dựa trên Machine ID.

## Cài đặt

```bash
cd server
npm install
```

## Chạy server

```bash
npm start
```

Server sẽ chạy tại `http://localhost:3000`

## Cấu hình

### Admin Secret
Mở file `db.json` và thay đổi `adminSecret`:
```json
{
  "settings": {
    "adminSecret": "YOUR_SECURE_SECRET_HERE"
  }
}
```

### Deploy lên Render.com (Miễn phí)

1. Push code lên GitHub
2. Tạo account tại [render.com](https://render.com)
3. Tạo **Web Service** mới
4. Chọn repository của bạn
5. Cấu hình:
   - **Build Command:** `cd server && npm install`
   - **Start Command:** `cd server && npm start`
6. Deploy!

## API Endpoints

### 1. Generate License (Admin)
Tạo license mới cho một máy.

**Request:**
```bash
POST /api/license/generate
Content-Type: application/json

{
  "machineId": "ABC123-XYZ789-unique-id",
  "duration": "1_YEAR",
  "adminSecret": "CHANGE_THIS_SECRET_KEY_ADMIN_2026"
}
```

**Duration options:**
- `1_DAY` - Hết hạn sau 1 ngày
- `1_MONTH` - Hết hạn sau 1 tháng  
- `1_YEAR` - Hết hạn sau 1 năm
- `LIFETIME` - Vĩnh viễn

**Response:**
```json
{
  "success": true,
  "message": "License generated successfully",
  "license": {
    "machineId": "ABC123-XYZ789-unique-id",
    "key": "LIC-A1B2-C3D4-E5F6-G7H8",
    "duration": "1_YEAR",
    "expiresAt": "2027-01-09T16:07:00.000Z",
    "status": "active",
    "createdAt": "2026-01-09T16:07:00.000Z"
  }
}
```

### 2. Verify License (Client)
Kiểm tra license có hợp lệ không.

**Request:**
```bash
POST /api/license/verify
Content-Type: application/json

{
  "machineId": "ABC123-XYZ789-unique-id"
}
```

**Response (Valid):**
```json
{
  "valid": true,
  "message": "License is valid",
  "license": {
    "key": "LIC-A1B2-C3D4-E5F6-G7H8",
    "duration": "1_YEAR",
    "expiresAt": "2027-01-09T16:07:00.000Z",
    "daysRemaining": 365
  }
}
```

**Response (Invalid):**
```json
{
  "valid": false,
  "message": "No license found for this machine. Please contact admin to get a license."
}
```

### 3. Get License Info
Lấy thông tin chi tiết về license.

**Request:**
```bash
GET /api/license/info/:machineId
```

### 4. Revoke License (Admin)
Thu hồi license.

**Request:**
```bash
DELETE /api/license/revoke
Content-Type: application/json

{
  "machineId": "ABC123-XYZ789-unique-id",
  "adminSecret": "CHANGE_THIS_SECRET_KEY_ADMIN_2026"
}
```

### 5. List All Licenses (Admin)
Xem tất cả licenses.

**Request:**
```bash
POST /api/license/list
Content-Type: application/json

{
  "adminSecret": "CHANGE_THIS_SECRET_KEY_ADMIN_2026"
}
```

## Database (db.json)

Dữ liệu được lưu trong file `db.json`:

```json
{
  "licenses": [
    {
      "machineId": "unique-hardware-id",
      "key": "LIC-XXXX-XXXX-XXXX-XXXX",
      "duration": "1_YEAR",
      "expiresAt": "2027-01-09T00:00:00.000Z",
      "status": "active",
      "createdAt": "2026-01-09T00:00:00.000Z",
      "lastVerified": "2026-01-09T12:00:00.000Z"
    }
  ],
  "settings": {
    "adminSecret": "YOUR_SECRET_HERE"
  }
}
```

## Testing Local

```bash
# Start server
npm start

# Test generate license
curl -X POST http://localhost:3000/api/license/generate \
  -H "Content-Type: application/json" \
  -d '{"machineId":"TEST123","duration":"1_MONTH","adminSecret":"CHANGE_THIS_SECRET_KEY_ADMIN_2026"}'

# Test verify license
curl -X POST http://localhost:3000/api/license/verify \
  -H "Content-Type: application/json" \
  -d '{"machineId":"TEST123"}'
```

## Security Notes

⚠️ **Quan trọng:**
- Thay đổi `adminSecret` trong `db.json` trước khi deploy
- Không commit `db.json` vào Git (thêm vào `.gitignore`)
- Chỉ dùng HTTPS khi deploy production
