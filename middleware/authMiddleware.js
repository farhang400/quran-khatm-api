// middleware/authMiddleware.js
import jwt from "jsonwebtoken";
import User from "../models/User.js"; // ایمپورت مدل User

const protect = async (req, res, next) => {
  let token;

  // بررسی وجود توکن در هدر Authorization
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // دریافت توکن از هدر: "Bearer TOKEN_STRING"
      token = req.headers.authorization.split(" ")[1];

      // تایید توکن
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // یافتن کاربر بر اساس شناسه (ID) از توکن و اضافه کردن به شیء درخواست
      req.user = await User.findById(decoded.user.id).select("-password"); // -password یعنی پسورد رو برنگردون

      next(); // ادامه به روت بعدی
    } catch (error) {
      console.error("توکن نامعتبر است یا منقضی شده:", error.message);
      res.status(401).json({ message: "دسترسی غیرمجاز - توکن نامعتبر است." });
    }
  }

  if (!token) {
    res.status(401).json({ message: "دسترسی غیرمجاز - توکن یافت نشد." });
  }
};

// این تابع بررسی می کند که آیا کاربر نقش (role) مشخصی دارد یا نه
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `دسترسی غیرمجاز - فقط ${roles.join(
          " یا "
        )} می توانند به این مسیر دسترسی داشته باشند.`,
      });
    }
    next();
  };
};

export { protect, authorizeRoles };
