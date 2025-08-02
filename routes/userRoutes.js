// routes/userRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js"; // ایمپورت مدل User
import { protect, authorizeRoles } from "../middleware/authMiddleware.js"; // ایمپورت میدلورها

const router = express.Router();

// @desc    Admin creates a new user
// @route   POST /api/users
// @access  Private (Admin Only)
router.post("/", protect, authorizeRoles("admin"), async (req, res) => {
  const { username, password, role } = req.body;

  try {
    // بررسی وجود کاربر
    let user = await User.findOne({ username });

    if (user) {
      return res
        .status(400)
        .json({ message: "کاربری با این نام کاربری قبلا ثبت شده است." });
    }

    // بررسی اعتبار نقش ارسالی
    const validRoles = ["admin", "group_admin", "member"];
    if (role && !validRoles.includes(role)) {
      return res.status(400).json({
        message:
          "نقش نامعتبر است. نقش می تواند admin, group_admin یا member باشد.",
      });
    }

    // هش کردن پسورد
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // ایجاد کاربر جدید
    user = new User({
      username,
      password: hashedPassword,
      role: role || "member", // اگر نقش مشخص نشد، پیش فرض member باشد
    });

    // ذخیره کاربر در دیتابیس
    await user.save();

    // برگرداندن اطلاعات کاربر بدون پسورد
    res.status(201).json({
      _id: user._id,
      username: user.username,
      role: user.role,
      createdAt: user.createdAt,
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Admin gets all users
// @route   GET /api/users
// @access  Private (Admin Only)
router.get("/", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const users = await User.find({}).select("-password"); // بدون پسورد برگردانده شود
    res.json(users);
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Admin updates a user's role
// @route   PUT /api/users/:id/role
// @access  Private (Admin Only)
router.put("/:id/role", protect, authorizeRoles("admin"), async (req, res) => {
  const { role } = req.body;

  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "کاربر یافت نشد." });
    }

    const validRoles = ["admin", "group_admin", "member"];
    if (!validRoles.includes(role)) {
      return res.status(400).json({
        message:
          "نقش نامعتبر است. نقش می تواند admin, group_admin یا member باشد.",
      });
    }

    user.role = role;
    await user.save();

    res.json({
      _id: user._id,
      username: user.username,
      role: user.role,
    });
  } catch (error) {
    console.error(error.message);
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "شناسه کاربر نامعتبر است." });
    }
    res.status(500).send("خطای سرور");
  }
});

// @desc    Admin deletes a user
// @route   DELETE /api/users/:id
// @access  Private (Admin Only)
router.delete("/:id", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: "کاربر یافت نشد." });
    }

    // جلوگیری از حذف خود ادمین اصلی
    if (user._id.toString() === req.user.id) {
      return res
        .status(403)
        .json({ message: "شما نمی توانید حساب کاربری خود را حذف کنید." });
    }

    await User.deleteOne({ _id: req.params.id });
    res.json({ message: "کاربر با موفقیت حذف شد." });
  } catch (error) {
    console.error(error.message);
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "شناسه کاربر نامعتبر است." });
    }
    res.status(500).send("خطای سرور");
  }
});

export default router;
