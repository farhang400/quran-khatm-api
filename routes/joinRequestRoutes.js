// routes/joinRequestRoutes.js
import express from "express";
import JoinRequest from "../models/JoinRequest.js";
import Group from "../models/Group.js";
import User from "../models/User.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { reassignAyahsToMembers } from "./groupRoutes.js"; // ایمپورت تابع تخصیص آیات

const router = express.Router();

// @desc    Send a join request to a group
// @route   POST /api/join-requests
// @access  Private (Authenticated users)
router.post("/", protect, async (req, res) => {
  const { groupId } = req.body;
  const requesterId = req.user.id;
  const requesterUsername = req.user.username;
  const requesterDisplayName = req.user.name || req.user.username; // استفاده از نام نمایشی یا نام کاربری

  try {
    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({ message: "گروه یافت نشد." });
    }

    // بررسی اینکه آیا کاربر قبلاً عضو گروه است
    const isAlreadyMember = group.members.some(
      (member) => member.username === requesterUsername
    );
    if (isAlreadyMember) {
      return res.status(400).json({ message: "شما قبلاً عضو این گروه هستید." });
    }

    // بررسی اینکه آیا درخواست در انتظار دیگری برای این گروه وجود دارد
    const existingPendingRequest = await JoinRequest.findOne({
      groupId,
      requesterId,
      status: "pending",
    });
    if (existingPendingRequest) {
      return res.status(400).json({
        message: "شما قبلاً یک درخواست در انتظار برای این گروه ارسال کرده‌اید.",
      });
    }

    const joinRequest = new JoinRequest({
      groupId,
      groupName: group.name,
      requesterId,
      requesterUsername,
      requesterDisplayName,
      groupAdminId: group.groupAdmin, // شناسه مدیر گروه را از گروه دریافت کن
      status: "pending",
    });

    await joinRequest.save();
    res.status(201).json({
      message: "درخواست پیوستن به گروه با موفقیت ارسال شد.",
      joinRequest,
    });
  } catch (error) {
    console.error("Error sending join request:", error.message);
    // Handle unique index error for pending requests
    if (error.code === 11000) {
      return res.status(400).json({
        message: "شما قبلاً یک درخواست در انتظار برای این گروه ارسال کرده‌اید.",
      });
    }
    res.status(500).send("خطای سرور در ارسال درخواست پیوستن.");
  }
});

// @desc    Get join requests (admin gets all, group_admin gets theirs, member gets their own)
// @route   GET /api/join-requests
// @access  Private (Authenticated users)
router.get("/", protect, async (req, res) => {
  try {
    let query = {};

    if (req.user.role === "admin") {
      // Admin can see all requests
      query = {};
    } else if (req.user.role === "group_admin") {
      // Group admin can see requests for groups they manage
      query = { groupAdminId: req.user.id };
    } else {
      // member
      // Member can see their own requests
      query = { requesterId: req.user.id };
    }

    const requests = await JoinRequest.find(query)
      .populate("groupId", "name") // فقط نام گروه را بیاور
      .populate("requesterId", "username name") // نام کاربری و نام درخواست دهنده را بیاور
      .populate("groupAdminId", "username"); // نام کاربری مدیر گروه را بیاور

    res.json(requests);
  } catch (error) {
    console.error("Error fetching join requests:", error.message);
    res.status(500).send("خطای سرور در دریافت درخواست‌های پیوستن.");
  }
});

// @desc    Update join request status (approve/reject)
// @route   PUT /api/join-requests/:id/status
// @access  Private (Admin or Group Admin)
router.put(
  "/:id/status",
  protect,
  authorizeRoles("admin", "group_admin"),
  async (req, res) => {
    const { status } = req.body; // 'approved' or 'rejected'
    const requestId = req.params.id;

    try {
      const joinRequest = await JoinRequest.findById(requestId);

      if (!joinRequest) {
        return res.status(404).json({ message: "درخواست پیوستن یافت نشد." });
      }

      // فقط ادمین یا مدیر گروه مربوطه می تواند وضعیت را تغییر دهد
      if (
        req.user.role !== "admin" &&
        joinRequest.groupAdminId.toString() !== req.user.id
      ) {
        return res.status(403).json({
          message:
            "دسترسی غیرمجاز - شما اجازه تغییر وضعیت این درخواست را ندارید.",
        });
      }

      if (status !== "approved" && status !== "rejected") {
        return res.status(400).json({
          message:
            'وضعیت نامعتبر است. وضعیت باید "approved" یا "rejected" باشد.',
        });
      }

      joinRequest.status = status;

      if (status === "approved") {
        const group = await Group.findById(joinRequest.groupId);
        if (!group) {
          return res
            .status(404)
            .json({ message: "گروه مربوط به درخواست یافت نشد." });
        }

        // بررسی مجدد که کاربر قبلاً عضو نشده باشد
        const isAlreadyMember = group.members.some(
          (member) => member.username === joinRequest.requesterUsername
        );
        if (isAlreadyMember) {
          // اگر قبلا عضو شده بود، درخواست را رد کن و پیام بده
          joinRequest.status = "rejected";
          await joinRequest.save();
          return res
            .status(400)
            .json({ message: "کاربر قبلاً عضو این گروه است، درخواست رد شد." });
        }

        // افزودن عضو به گروه
        group.members.push({
          name: joinRequest.requesterDisplayName,
          username: joinRequest.requesterUsername,
          currentReadingAyah: 1, // شروع از آیه 1
          done: false,
          range: {
            startAyah: 1, // اینها توسط reassignAyahsToMembers تنظیم می شوند
            endAyah: 6261, // اینها توسط reassignAyahsToMembers تنظیم می شوند
            manualStartAyah: null,
            manualEndAyah: null,
          },
        });

        // تخصیص مجدد آیات به اعضا
        group.members = reassignAyahsToMembers(group.members);
        await group.save();
      }

      await joinRequest.save();
      res.json({
        message: `درخواست با موفقیت ${
          status === "approved" ? "تأیید" : "رد"
        } شد.`,
        joinRequest,
      });
    } catch (error) {
      console.error("Error updating join request status:", error.message);
      res.status(500).send("خطای سرور در به روز رسانی وضعیت درخواست.");
    }
  }
);

export default router;
