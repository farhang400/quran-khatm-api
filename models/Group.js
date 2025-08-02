// models/Group.js
import mongoose from "mongoose";

// تعریف شمای فرعی برای یک عضو در گروه
// این شامل نام عضو، نام کاربری، وضعیت اتمام، و محدوده آیات خوانده شده است
const memberSchema = mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    username: {
      // نام کاربری کاربر مرتبط با این عضو
      type: String,
      required: true,
      trim: true,
    },
    done: {
      // آیا سهم این عضو به اتمام رسیده است؟
      type: Boolean,
      default: false,
    },
    currentReadingAyah: {
      // آخرین آیه ای که این عضو خوانده است
      type: Number,
      default: 0,
    },
    range: {
      // محدوده آیات اختصاص داده شده به این عضو
      startAyah: {
        type: Number,
        required: true,
      },
      endAyah: {
        type: Number,
        required: true,
      },
    },
  },
  { _id: false }
); // _id: false برای جلوگیری از ایجاد _id برای هر عضو در آرایه

// تعریف شمای اصلی برای گروه
const groupSchema = mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"], // وضعیت گروه: در انتظار، تایید شده، رد شده
      default: "pending", // وضعیت پیش فرض 'در انتظار' است
    },
    createdBy: {
      // کاربر (با استفاده از objectId) که گروه را ایجاد کرده است
      type: mongoose.Schema.Types.ObjectId,
      ref: "User", // ارجاع به مدل User
      required: true,
    },
    groupAdmin: {
      // کاربر (با استفاده از objectId) که مدیر این گروه است
      type: mongoose.Schema.Types.ObjectId,
      ref: "User", // ارجاع به مدل User
      required: true,
    },
    members: [memberSchema], // آرایه ای از اعضا که از شمای memberSchema استفاده می کند
    khatmCount: {
      // تعداد ختم های کامل شده توسط این گروه
      type: Number,
      default: 0,
    },
    // برای درخواست های joinGroup,
    // اینها در آینده می توانند در یک مدل جداگانه مدیریت شوند یا در اینجا به عنوان یک آرایه ساده ذخیره شوند
    // joinRequests: [
    //   {
    //     userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    //     status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    //     requestedAt: { type: Date, default: Date.now },
    //   }
    // ]
  },
  {
    timestamps: true, // اضافه کردن فیلدهای createdAt و updatedAt
  }
);

const Group = mongoose.model("Group", groupSchema);

export default Group;
