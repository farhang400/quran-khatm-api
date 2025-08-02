// models/JoinRequest.js
import mongoose from "mongoose";

const JoinRequestSchema = mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "Group", // ارجاع به مدل Group
    },
    groupName: {
      type: String,
      required: true,
    },
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "User", // ارجاع به مدل User
    },
    requesterUsername: {
      type: String,
      required: true,
    },
    requesterDisplayName: {
      // نام نمایشی کاربر درخواست دهنده
      type: String,
      required: true,
    },
    groupAdminId: {
      // شناسه مدیر گروه برای فیلتر کردن درخواست ها
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "User",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true, // برای افزودن createdAt و updatedAt
  }
);

// اطمینان از اینکه یک کاربر فقط یک درخواست در انتظار برای یک گروه خاص داشته باشد
JoinRequestSchema.index(
  { groupId: 1, requesterId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

const JoinRequest = mongoose.model("JoinRequest", JoinRequestSchema);

export default JoinRequest;
