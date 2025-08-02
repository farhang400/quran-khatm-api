// models/User.js
import mongoose from "mongoose";

const userSchema = mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true, // هر نام کاربری باید منحصر به فرد باشد
      trim: true, // فاصله های اضافی از ابتدا و انتهای رشته حذف شود
      minlength: 3, // حداقل 3 کاراکتر
    },
    password: {
      type: String,
      required: true,
      minlength: 6, // حداقل 6 کاراکتر
    },
    role: {
      type: String,
      enum: ["admin", "group_admin", "member"], // نقش های مجاز
      default: "member", // نقش پیش فرض 'member' است
    },
    // اگر خواستید اطلاعات بیشتری مثل نام واقعی، ایمیل و... هم اضافه کنید:
    // fullName: {
    //   type: String,
    //   trim: true,
    // },
    // email: {
    //   type: String,
    //   unique: true,
    //   trim: true,
    //   // validator: (v) => /^\S+@\S+\.\S+$/.test(v), // مثال: ولیدیشن ایمیل
    //   // message: props => `${props.value} is not a valid email!`
    // },
  },
  {
    timestamps: true, // اضافه کردن فیلدهای createdAt و updatedAt به صورت خودکار
  }
);

const User = mongoose.model("User", userSchema);

export default User;
