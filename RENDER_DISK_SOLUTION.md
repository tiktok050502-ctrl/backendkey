# 🎯 Option 1: JSON File + Render Disk

## Cách Hoạt Động

### 1. **Lưu Data Vào Đâu?**

**Local (Development):**
```
promptpro/server/db.json
```

**Production (Render):**
```
/data/db.json  ← Render Disk mount point
```

### 2. **Render Disk Là Gì?**

- **Persistent Storage** trên Render server
- Giống như ổ cứng gắn vào server
- Data **KHÔNG MẤT** khi server restart
- Free tier: **1GB** storage

### 3. **Flow Hoạt Động**

```
User tạo license
    ↓
Server nhận request
    ↓
Đọc /data/db.json (hoặc tạo mới nếu chưa có)
    ↓
Thêm license vào array
    ↓
Ghi lại vào /data/db.json
    ↓
✅ Data lưu vĩnh viễn!
```

### 4. **Server Restart?**

```
Server restart
    ↓
Đọc /data/db.json từ Render Disk
    ↓
Load tất cả licenses
    ↓
✅ Data vẫn còn nguyên!
```

---

## 📋 Implementation Steps

### Bước 1: Revert Code về JSON

```javascript
// server.js - Phần quan trọng

// Database path
const DB_PATH = process.env.NODE_ENV === 'production' 
    ? '/data/db.json'      // Render Disk
    : join(__dirname, 'db.json');  // Local

// Read database
function readDB() {
    try {
        if (!existsSync(DB_PATH)) {
            // Tạo file mới nếu chưa có
            writeFileSync(DB_PATH, JSON.stringify({
                licenses: [],
                settings: { adminSecret: 'xxx' }
            }));
        }
        const data = readFileSync(DB_PATH, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { licenses: [], settings: {} };
    }
}

// Write database
function writeDB(data) {
    writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}
```

### Bước 2: Add Render Disk

**Trên Render Dashboard:**

1. Service: **backendkey-2ruz**
2. Tab: **Disks**
3. Click: **Add Disk**
4. Config:
   - Name: `data`
   - Mount Path: `/data`
   - Size: `1` GB
5. Save

### Bước 3: Deploy

```bash
git add .
git commit -m "Revert to JSON file with Render Disk"
git push origin main
```

Render auto-deploy → Server dùng `/data/db.json` → ✅ Persistent!

---

## ✅ Kết Quả

**Sau khi setup:**
- ✅ Tạo 100 licenses → Lưu vào `/data/db.json`
- ✅ Server restart → Đọc lại từ `/data/db.json`
- ✅ Data vĩnh viễn, không mất
- ✅ Không có lỗi SSL/MongoDB
- ✅ Đơn giản, dễ debug

---

## 🔧 Troubleshooting

**Nếu data mất:**
- Check Render Disk đã mount chưa
- Check logs: `console.log('DB Path:', DB_PATH)`
- Verify `/data` folder exists

**Performance:**
- JSON file nhanh với <1000 licenses
- Nếu cần >1000 licenses → Upgrade sang database

---

## 🚀 Bắt Đầu

Tôi sẽ:
1. ✅ Revert code về JSON
2. ✅ Push lên GitHub
3. ⏸️ Bạn add Render Disk
4. ✅ Deploy tự động
5. ✅ Test!

**Sẵn sàng chưa?**
