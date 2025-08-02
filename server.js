// server.js

// وارد کردن پکیج های مورد نیاز
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import groupRoutes from "./routes/groupRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import joinRequestRoutes from "./routes/joinRequestRoutes.js"; // NEW: Import joinRequestRoutes

// تنظیم dotenv برای بارگذاری متغیرهای محیطی از فایل .env
dotenv.config();

// اتصال به دیتابیس MongoDB
connectDB();

// ایجاد یک نمونه از برنامه express
const app = express();

// استفاده از middleware برای فعال کردن CORS
// این کار به فرانت اند شما اجازه می دهد با بک اند ارتباط برقرار کند
app.use(cors());

// استفاده از middleware برای خواندن JSON از درخواست ها
app.use(express.json());

// تعریف مسیرهای API
app.use("/api/auth", authRoutes); // <-- این خط را اضافه کنید. همه روت های auth با /api/auth شروع می شوند
app.use("/api/groups", groupRoutes); // <-- این خط را اضافه کنید. همه روت های گروه با /api/groups شروع می شوند
app.use("/api/users", userRoutes); // <-- این خط را اضافه کنید. همه روت های کاربر با /api/users شروع می شوند
app.use("/api/join-requests", joinRequestRoutes); // NEW: Use joinRequestRoutes

// تعریف یک مسیر ساده (endpoint) برای تست
app.get("/", (req, res) => {
  res.send("Hello from Quran Khatm Backend!");
});

// گرفتن پورت از متغیرهای محیطی یا استفاده از 5000 به عنوان پیش فرض
const PORT = process.env.PORT || 5000;

// راه اندازی سرور
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Open your browser at http://localhost:${PORT}`);
});
