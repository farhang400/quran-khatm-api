// routes/authRoutes.js
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js"; // ایمپورت مدل User
import { protect } from "../middleware/authMiddleware.js"; // ایمپورت میدلور protect

const router = express.Router();

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
router.post("/register", async (req, res) => {
  const { username, password } = req.body;

  try {
    // بررسی وجود کاربر
    let user = await User.findOne({ username });

    if (user) {
      return res
        .status(400)
        .json({ message: "کاربری با این نام کاربری قبلا ثبت شده است." });
    }

    // ایجاد کاربر جدید
    user = new User({
      username,
      password, // پسورد هنوز هش نشده
    });

    // هش کردن پسورد
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(password, salt);

    // ذخیره کاربر در دیتابیس
    await user.save();

    // ایجاد JWT
    const payload = {
      user: {
        id: user.id,
        role: user.role, // اضافه کردن نقش کاربر به توکن
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET, // این متغیر رو در مرحله بعد به .env اضافه میکنیم
      { expiresIn: "1h" }, // توکن برای 1 ساعت معتبر است
      (err, token) => {
        if (err) throw err;
        res.status(201).json({
          token,
          id: user._id, // NEW: Include user ID in response
          role: user.role,
          username: user.username,
          message: "ثبت نام با موفقیت انجام شد.",
        });
      }
    );
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    // بررسی وجود کاربر
    let user = await User.findOne({ username });

    if (!user) {
      return res
        .status(400)
        .json({ message: "نام کاربری یا رمز عبور اشتباه است." });
    }

    // مقایسه پسورد
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res
        .status(400)
        .json({ message: "نام کاربری یا رمز عبور اشتباه است." });
    }

    // ایجاد JWT
    const payload = {
      user: {
        id: user.id,
        role: user.role, // اضافه کردن نقش کاربر به توکن
      },
    };

    jwt.sign(
      payload,
      process.env.JWT_SECRET, // این متغیر رو در مرحله بعد به .env اضافه میکنیم
      { expiresIn: "1h" }, // توکن برای 1 ساعت معتبر است
      (err, token) => {
        if (err) throw err;
        res.json({
          token,
          id: user._id, // NEW: Include user ID in response
          role: user.role,
          username: user.username,
          message: "ورود با موفقیت انجام شد.",
        });
      }
    );
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Get current authenticated user details
// @route   GET /api/auth/me
// @access  Private
router.get("/me", protect, async (req, res) => {
  try {
    // req.user توسط میدلور protect اضافه می شود و حاوی اطلاعات کاربر احراز هویت شده است
    // این اطلاعات از توکن JWT استخراج شده و در میدلور protect به req.user اختصاص داده شده است.
    // اگر نیاز به آخرین اطلاعات از دیتابیس باشد (مثلاً نقش تغییر کرده باشد)، باید آن را دوباره از دیتابیس واکشی کنیم.
    const user = await User.findById(req.user.id).select("-password"); // رمز عبور را انتخاب نکنید

    if (user) {
      // فقط جزئیات لازم برای فرانت اند را برگردانید
      return res.json({
        id: user._id, // شناسه کاربر
        username: user.username,
        role: user.role,
      });
    } else {
      return res.status(404).json({ message: "کاربر یافت نشد." });
    }
  } catch (error) {
    console.error("Error fetching current user details:", error.message);
    res.status(500).send("خطای سرور");
  }
});

export default router;

// // routes/authRoutes.js
// import express from "express";
// import bcrypt from "bcryptjs";
// import jwt from "jsonwebtoken";
// import User from "../models/User.js"; // ایمپورت مدل User

// const router = express.Router();

// // @desc    Register a new user
// // @route   POST /api/auth/register
// // @access  Public
// router.post("/register", async (req, res) => {
//   const { username, password } = req.body;

//   try {
//     // بررسی وجود کاربر
//     let user = await User.findOne({ username });

//     if (user) {
//       return res
//         .status(400)
//         .json({ message: "کاربری با این نام کاربری قبلا ثبت شده است." });
//     }

//     // ایجاد کاربر جدید
//     user = new User({
//       username,
//       password, // پسورد هنوز هش نشده
//     });

//     // هش کردن پسورد
//     const salt = await bcrypt.genSalt(10);
//     user.password = await bcrypt.hash(password, salt);

//     // ذخیره کاربر در دیتابیس
//     await user.save();

//     // ایجاد JWT
//     const payload = {
//       user: {
//         id: user.id,
//         role: user.role, // اضافه کردن نقش کاربر به توکن
//       },
//     };

//     jwt.sign(
//       payload,
//       process.env.JWT_SECRET, // این متغیر رو در مرحله بعد به .env اضافه میکنیم
//       { expiresIn: "1h" }, // توکن برای 1 ساعت معتبر است
//       (err, token) => {
//         if (err) throw err;
//         res.status(201).json({
//           token,
//           role: user.role,
//           username: user.username,
//           message: "ثبت نام با موفقیت انجام شد.",
//         });
//       }
//     );
//   } catch (error) {
//     console.error(error.message);
//     res.status(500).send("خطای سرور");
//   }
// });

// // @desc    Authenticate user & get token
// // @route   POST /api/auth/login
// // @access  Public
// router.post("/login", async (req, res) => {
//   const { username, password } = req.body;

//   try {
//     // بررسی وجود کاربر
//     let user = await User.findOne({ username });

//     if (!user) {
//       return res
//         .status(400)
//         .json({ message: "نام کاربری یا رمز عبور اشتباه است." });
//     }

//     // مقایسه پسورد
//     const isMatch = await bcrypt.compare(password, user.password);

//     if (!isMatch) {
//       return res
//         .status(400)
//         .json({ message: "نام کاربری یا رمز عبور اشتباه است." });
//     }

//     // ایجاد JWT
//     const payload = {
//       user: {
//         id: user.id,
//         role: user.role, // اضافه کردن نقش کاربر به توکن
//       },
//     };

//     jwt.sign(
//       payload,
//       process.env.JWT_SECRET, // این متغیر رو در مرحله بعد به .env اضافه میکنیم
//       { expiresIn: "1h" }, // توکن برای 1 ساعت معتبر است
//       (err, token) => {
//         if (err) throw err;
//         res.json({
//           token,
//           role: user.role,
//           username: user.username,
//           message: "ورود با موفقیت انجام شد.",
//         });
//       }
//     );
//   } catch (error) {
//     console.error(error.message);
//     res.status(500).send("خطای سرور");
//   }
// });

// export default router;
