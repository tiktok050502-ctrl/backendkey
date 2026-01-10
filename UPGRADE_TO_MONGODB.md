# 🔧 Upgrade Server to MongoDB (Free & Persistent)

## ❌ Vấn Đề Hiện Tại

**Render Free Tier + JSON File:**
- ✅ Miễn phí
- ❌ Server sleep sau 15 phút
- ❌ **Data bị mất khi restart**
- ❌ Chỉ lưu được 1 license

## ✅ Giải Pháp: MongoDB Atlas

**MongoDB Atlas Free Tier:**
- ✅ Miễn phí vĩnh viễn (512MB storage)
- ✅ **Data persistent** - không bao giờ mất
- ✅ Lưu unlimited licenses
- ✅ Tự động backup
- ✅ Tốc độ nhanh

---

## 📋 Hướng Dẫn Setup (10 phút)

### Bước 1: Tạo MongoDB Atlas Account

1. Truy cập: https://www.mongodb.com/cloud/atlas/register
2. Đăng ký free (dùng Google/GitHub)
3. Chọn **M0 Free Tier**
4. Chọn region gần nhất (Singapore)
5. Tạo cluster (đợi 3-5 phút)

### Bước 2: Tạo Database User

1. Vào **Database Access**
2. Click **Add New Database User**
3. Username: `promptpro_admin`
4. Password: Tạo password mạnh (copy lưu lại)
5. Role: **Read and write to any database**
6. Click **Add User**

### Bước 3: Whitelist IP

1. Vào **Network Access**
2. Click **Add IP Address**
3. Chọn **Allow Access from Anywhere** (0.0.0.0/0)
4. Click **Confirm**

### Bước 4: Lấy Connection String

1. Vào **Database** → Click **Connect**
2. Chọn **Connect your application**
3. Driver: **Node.js**
4. Copy connection string:
```
mongodb+srv://promptpro_admin:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
```
5. Thay `<password>` bằng password ở Bước 2

---

## 💻 Update Code

### 1. Install MongoDB Driver

```bash
cd server
npm install mongodb
```

### 2. Update `server/server.js`

Thay thế file hiện tại bằng code mới (tôi sẽ tạo file `server-mongodb.js`)

### 3. Update Environment Variables trên Render

1. Vào Render Dashboard → Your Service
2. **Environment** tab
3. Thêm biến:
   - Key: `MONGODB_URI`
   - Value: Connection string từ Bước 4

### 4. Deploy

```bash
git add .
git commit -m "Upgrade to MongoDB"
git push
```

Render sẽ tự động redeploy!

---

## 🎯 Kết Quả

**Sau khi upgrade:**
- ✅ Tạo 100 licenses → Lưu hết
- ✅ Server restart → Data vẫn còn
- ✅ Không giới hạn số lượng licenses
- ✅ Admin-tool luôn sync đúng
- ✅ Vẫn hoàn toàn miễn phí

---

## 🔄 Migration Data

Nếu có licenses quan trọng trong `db.json` hiện tại:

1. Export từ admin-tool (copy licenses)
2. Sau khi upgrade MongoDB
3. Import lại qua admin-tool (tạo từng license)

---

## ⏱️ Timeline

- Setup MongoDB: **5 phút**
- Update code: **3 phút**
- Deploy: **2 phút**
- **Tổng: ~10 phút**

---

## 🆚 So Sánh

| Feature | JSON File | MongoDB |
|---------|-----------|---------|
| Cost | Free | Free |
| Persistent | ❌ | ✅ |
| Multiple Licenses | ❌ | ✅ |
| Auto Backup | ❌ | ✅ |
| Speed | Fast | Fast |
| Setup Time | 0 min | 10 min |

**Khuyến nghị: Upgrade ngay!** 🚀
