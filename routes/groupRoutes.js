// routes/groupRoutes.js
import express from "express";
import Group from "../models/Group.js"; // ایمپورت مدل Group
import User from "../models/User.js"; // ایمپورت مدل User
import { protect, authorizeRoles } from "../middleware/authMiddleware.js"; // ایمپورت میدلورها

const router = express.Router();

const totalAyahsInQuran = 6261; // تعداد کل آیات قرآن

// تابع کمکی برای تخصیص مجدد آیات به اعضا
// این تابع باید export شود تا در joinRequestRoutes.js قابل استفاده باشد
export const reassignAyahsToMembers = (members) => {
  // تغییر اینجا: اضافه شدن export
  console.log(
    "DEBUG(reassignAyahs): Starting reassignAyahsToMembers with members count:",
    members.length
  );

  // جدا کردن اعضای با محدوده دستی از اعضای با محدوده خودکار
  const manualRangeMembers = members.filter(
    (m) => m.range?.manualStartAyah && m.range?.manualEndAyah
  );
  let autoRangeMembers = members.filter(
    (m) => !(m.range?.manualStartAyah && m.range?.manualEndAyah)
  );

  console.log(
    "DEBUG(reassignAyahs): Manual members count:",
    manualRangeMembers.length
  );
  console.log(
    "DEBUG(reassignAyahs): Auto members count:",
    autoRangeMembers.length
  );

  // اگر هیچ عضو خودکار وجود ندارد، کاری انجام نده
  if (autoRangeMembers.length === 0) {
    console.log(
      "DEBUG(reassignAyahs): No auto members, only processing manual members."
    );
    return members.map((m) => {
      const memberObj = m.toObject ? m.toObject() : m; // اطمینان از اینکه یک آبجکت ساده است
      // مطمئن شوید currentReadingAyah در محدوده دستی قرار می‌گیرد
      let currentAyah = memberObj.currentReadingAyah;
      let doneStatus = memberObj.done;

      if (
        currentAyah < memberObj.range.manualStartAyah ||
        currentAyah > memberObj.range.manualEndAyah ||
        doneStatus
      ) {
        currentAyah = memberObj.range.manualStartAyah;
        doneStatus = false;
      }
      return {
        ...memberObj,
        currentReadingAyah: currentAyah,
        done: doneStatus,
        range: {
          startAyah: memberObj.range.manualStartAyah,
          endAyah: memberObj.range.manualEndAyah,
          manualStartAyah: memberObj.range.manualStartAyah,
          manualEndAyah: memberObj.range.manualEndAyah,
        },
      };
    });
  }

  // محاسبه آیات باقی مانده برای تخصیص خودکار
  let remainingAyahsForAuto = totalAyahsInQuran;
  manualRangeMembers.forEach((m) => {
    remainingAyahsForAuto -=
      m.range.manualEndAyah - m.range.manualStartAyah + 1;
  });

  console.log(
    "DEBUG(reassignAyahs): Remaining ayahs for auto assignment:",
    remainingAyahsForAuto
  );

  // اگر آیات باقی مانده منفی شد (یعنی محدوده های دستی بیشتر از کل قرآن شد)
  if (remainingAyahsForAuto < 0) {
    console.warn(
      "WARNING(reassignAyahs): Manual ranges exceed total Quran ayahs. Adjusting remainingAyahsForAuto to 0."
    );
    remainingAyahsForAuto = 0;
  }

  const baseAyahsPerMember = Math.floor(
    remainingAyahsForAuto / autoRangeMembers.length
  );
  let remainderAyahs = remainingAyahsForAuto % autoRangeMembers.length;

  // اول، اعضای دستی را با محدوده های خودشان برگردان
  const finalManualMembers = manualRangeMembers.map((m) => {
    const memberObj = m.toObject ? m.toObject() : m; // اطمینان از اینکه یک آبجکت ساده است
    // مطمئن شوید currentReadingAyah در محدوده دستی قرار می‌گیرد و done را ریست کن اگر خارج شد
    let currentAyah = memberObj.currentReadingAyah;
    let doneStatus = memberObj.done;

    if (
      currentAyah < memberObj.range.manualStartAyah ||
      currentAyah > memberObj.range.manualEndAyah ||
      doneStatus
    ) {
      currentAyah = memberObj.range.manualStartAyah;
      doneStatus = false;
    }
    return {
      ...memberObj,
      currentReadingAyah: currentAyah,
      done: doneStatus,
      range: {
        startAyah: memberObj.range.manualStartAyah,
        endAyah: memberObj.range.manualEndAyah,
        manualStartAyah: memberObj.range.manualStartAyah,
        manualEndAyah: memberObj.range.manualEndAyah,
      },
    };
  });

  // حالا آیات را برای اعضای خودکار تخصیص می دهیم
  let currentAutoAyahStart = 1;
  const finalAutoMembers = autoRangeMembers.map((member, idx) => {
    const memberObj = member.toObject ? member.toObject() : member; // اطمینان از اینکه یک آبجکت ساده است
    let ayahsForThisMember = baseAyahsPerMember;
    if (remainderAyahs > 0) {
      ayahsForThisMember++;
      remainderAyahs--;
    }
    const endAyah = currentAutoAyahStart + ayahsForThisMember - 1;

    let newCurrentReadingAyah = memberObj.currentReadingAyah;
    let newDoneStatus = memberObj.done;

    // اگر محدوده عضو تغییر کرده یا قبلاً تمام کرده بود یا آیه فعلی خارج از محدوده جدید بود
    const isRangeChanged =
      !memberObj.range ||
      memberObj.range.startAyah !== currentAutoAyahStart ||
      memberObj.range.endAyah !== endAyah;

    if (
      isRangeChanged ||
      newDoneStatus ||
      newCurrentReadingAyah < currentAutoAyahStart ||
      newCurrentReadingAyah > endAyah
    ) {
      newCurrentReadingAyah = currentAutoAyahStart;
      newDoneStatus = false;
    }

    const newMember = {
      ...memberObj,
      currentReadingAyah: newCurrentReadingAyah,
      done: newDoneStatus,
      range: {
        startAyah: currentAutoAyahStart,
        endAyah: endAyah,
        manualStartAyah: null,
        manualEndAyah: null,
      },
    };
    currentAutoAyahStart = endAyah + 1;
    return newMember;
  });

  const finalMembersList = [...finalManualMembers, ...finalAutoMembers].sort(
    (a, b) => a.username.localeCompare(b.username)
  );
  console.log(
    "DEBUG(reassignAyahs): Final members list after reassign:",
    finalMembersList.map((m) => ({
      username: m.username,
      range: m.range,
      current: m.currentReadingAyah,
      done: m.done,
    }))
  );
  return finalMembersList;
};

// @desc    Get all groups (approved or pending for admins)
// @route   GET /api/groups
// @access  Public (for approved groups) or Admin (for all)
router.get("/", protect, async (req, res) => {
  try {
    let groups;
    if (req.user.role === "admin") {
      // ادمین ها می توانند همه گروه ها (تایید شده و در انتظار) را ببینند
      groups = await Group.find({})
        .populate("createdBy", "username") // اطلاعات کاربر سازنده را هم بیاور
        .populate("groupAdmin", "username"); // اطلاعات مدیر گروه را هم بیاور
    } else {
      // کاربران عادی فقط گروه های تایید شده را می توانند ببینند
      groups = await Group.find({ status: "approved" })
        .populate("createdBy", "username")
        .populate("groupAdmin", "username");
    }
    res.json(groups);
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Get a single group by ID
// @route   GET /api/groups/:id
// @access  Public (for approved groups) or Admin/Group Admin (for specific group)
router.get("/:id", protect, async (req, res) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate("createdBy", "username")
      .populate("groupAdmin", "username");

    if (!group) {
      return res.status(404).json({ message: "گروه یافت نشد." });
    }

    // فقط ادمین ها، مدیر گروه ها یا کاربرانی که گروه approved است می توانند دسترسی داشته باشند
    if (
      req.user.role === "admin" ||
      group.groupAdmin.toString() === req.user.id ||
      group.status === "approved"
    ) {
      res.json(group);
    } else {
      res.status(403).json({
        message: "دسترسی غیرمجاز - شما اجازه دسترسی به این گروه را ندارید.",
      });
    }
  } catch (error) {
    console.error(error.message);
    if (error.kind === "ObjectId") {
      // اگر ID معتبر نباشد
      return res.status(400).json({ message: "شناسه گروه نامعتبر است." });
    }
    res.status(500).send("خطای سرور");
  }
});

// @desc    Create a new group
// @route   POST /api/groups
// @access  Private (Admin or any authenticated user can request group creation)
router.post("/", protect, async (req, res) => {
  const { name, groupAdminUsername, members } = req.body;

  try {
    // بررسی اینکه آیا کاربر مورد نظر برای groupAdmin وجود دارد
    const groupAdminUser = await User.findOne({ username: groupAdminUsername });
    if (!groupAdminUser) {
      return res
        .status(400)
        .json({ message: "نام کاربری مدیر گروه وجود ندارد." });
    }

    // منطق فعلی: کاربری که درخواست گروه می دهد، groupAdmin گروه هم می شود.
    // بعدا می توانیم این را پیچیده تر کنیم که یک کاربر عادی درخواست دهد و یک مدیر گروه تعیین کند.
    // فعلا برای سادگی، groupAdmin همان req.user.id خواهد بود.
    if (
      groupAdminUser._id.toString() !== req.user.id &&
      req.user.role !== "admin"
    ) {
      return res.status(403).json({
        message:
          "دسترسی غیرمجاز - شما فقط می توانید خودتان را مدیر گروه قرار دهید یا یک ادمین باشید.",
      });
    }

    // بررسی وجود گروه با همین نام
    const existingGroup = await Group.findOne({ name });
    if (existingGroup) {
      return res
        .status(400)
        .json({ message: "گروهی با این نام قبلاً وجود دارد." });
    }

    // ایجاد گروه جدید
    const group = new Group({
      name,
      createdBy: req.user.id, // کسی که لاگین کرده گروه را ایجاد کرده
      groupAdmin: groupAdminUser._id, // شناسه کاربری که قرار است مدیر این گروه باشد
      members: members || [], // اگر اعضا فرستاده نشده بود، آرایه خالی باشد
      status: req.user.role === "admin" ? "approved" : "pending", // اگر ادمین ایجاد کرد، تایید شده؛ در غیر این صورت در انتظار
    });

    // اگر اعضا در زمان ایجاد گروه ارسال شده باشند، آیات را تخصیص بده
    if (group.members.length > 0) {
      group.members = reassignAyahsToMembers(group.members);
    }

    await group.save();

    res.status(201).json({ message: "گروه با موفقیت ایجاد شد.", group });
  } catch (error) {
    console.error(error.message);
    res.status(500).send("خطای سرور");
  }
});

// @desc    Update a group (only by admin or group admin)
// @route   PUT /api/groups/:id
// @access  Private (Admin or Group Admin)
router.put(
  "/:id",
  protect,
  authorizeRoles("admin", "group_admin"),
  async (req, res) => {
    const { name, status, members, groupAdminUsername, khatmCount } = req.body;

    try {
      let group = await Group.findById(req.params.id);

      if (!group) {
        return res.status(404).json({ message: "گروه یافت نشد." });
      }

      // فقط ادمین ها یا مدیر گروه مربوطه می توانند آن را ویرایش کنند
      if (
        req.user.role !== "admin" &&
        group.groupAdmin.toString() !== req.user.id
      ) {
        return res.status(403).json({
          message: "دسترسی غیرمجاز - شما اجازه ویرایش این گروه را ندارید.",
        });
      }

      // اگر نام کاربری مدیر گروه تغییر کرده، بررسی و به‌روزرسانی
      if (groupAdminUsername) {
        const newGroupAdminUser = await User.findOne({
          username: groupAdminUsername,
        });
        if (!newGroupAdminUser) {
          return res
            .status(400)
            .json({ message: "نام کاربری مدیر گروه جدید وجود ندارد." });
        }
        group.groupAdmin = newGroupAdminUser._id;
      }

      // به روز رسانی فیلدها
      if (name) group.name = name;
      // فقط ادمین می تواند وضعیت را تغییر دهد
      if (status && req.user.role === "admin") group.status = status;

      // تغییرات: منطق بازنشانی اعضا هنگام افزایش khatmCount
      if (khatmCount !== undefined && khatmCount > group.khatmCount) {
        console.log(
          `DEBUG(PUT /groups/:id): Khatm count incremented from ${group.khatmCount} to ${khatmCount}. Resetting members.`
        );
        group.khatmCount = khatmCount;
        // بازنشانی وضعیت همه اعضا برای ختم جدید
        group.members = group.members.map((member) => ({
          ...member.toObject(), // اطمینان از اینکه یک آبجکت ساده است
          done: false,
          currentReadingAyah: member.range.startAyah, // بازنشانی به ابتدای محدوده
        }));
      } else if (khatmCount !== undefined) {
        group.khatmCount = khatmCount; // فقط مقدار را به روز کن اگر افزایش نیافت
        console.log(
          `DEBUG(PUT /groups/:id): Khatm count updated to ${khatmCount} (no reset triggered).`
        );
      }

      // اگر لیست اعضا ارسال شده، آن را به روز کن و آیات را مجددا تخصیص بده
      if (members) {
        console.log(
          "DEBUG(PUT /groups/:id): Members list provided in update. Processing..."
        );
        // ابتدا اعضای موجود را به یک Map تبدیل می کنیم برای دسترسی سریع
        const existingMembersMap = new Map(
          group.members.map((m) => [m.username, m])
        );

        const updatedMembersList = members.map((newMemberData) => {
          const existingMember = existingMembersMap.get(newMemberData.username);
          if (existingMember) {
            // اگر عضو قبلا وجود داشت، اطلاعاتش را به روز کن
            return {
              ...existingMember.toObject(), // تبدیل به آبجکت ساده
              name: newMemberData.name || existingMember.name,
              // currentReadingAyah و done در این روت نباید مستقیماً آپدیت شوند،
              // مگر اینکه منطق خاصی برای ریست کردن کل گروه باشد.
              // اینها توسط روت PUT /api/groups/:groupId/members/:memberUsername مدیریت می شوند.
              // اما اگر محدوده دستی تغییر کرده باشد، باید اینجا اعمال شود.
              range: {
                startAyah:
                  newMemberData.range?.manualStartAyah ||
                  existingMember.range.startAyah,
                endAyah:
                  newMemberData.range?.manualEndAyah ||
                  existingMember.range.endAyah,
                manualStartAyah: newMemberData.range?.manualStartAyah || null,
                manualEndAyah: newMemberData.range?.manualEndAyah || null,
              },
            };
          } else {
            // اگر عضو جدید است، آن را اضافه کن (این منطق باید توسط POST /members انجام شود، اما برای انعطاف پذیری اینجا هم میگذاریم)
            return {
              name: newMemberData.name,
              username: newMemberData.username,
              currentReadingAyah: newMemberData.range?.manualStartAyah || 1, // شروع از آیه 1 یا محدوده دستی
              done: false,
              range: {
                startAyah: newMemberData.range?.manualStartAyah || 1,
                endAyah:
                  newMemberData.range?.manualEndAyah || totalAyahsInQuran,
                manualStartAyah: newMemberData.range?.manualStartAyah || null,
                manualEndAyah: newMemberData.range?.manualEndAyah || null,
              },
            };
          }
        });

        // اعضایی که در درخواست جدید نیستند ولی قبلا بودند، حذف می شوند
        const membersToRemove = group.members.filter(
          (existingMember) =>
            !members.some(
              (newMemberData) =>
                newMemberData.username === existingMember.username
            )
        );
        console.log(
          "DEBUG(PUT /groups/:id): Members to remove (by username):",
          membersToRemove.map((m) => m.username)
        );

        // اعضایی که در درخواست جدید هستند ولی قبلا نبودند، اضافه می شوند
        const membersToAdd = members.filter(
          (newMemberData) =>
            !group.members.some(
              (existingMember) =>
                existingMember.username === newMemberData.username
            )
        );
        console.log(
          "DEBUG(PUT /groups/:id): Members to add (by username):",
          membersToAdd.map((m) => m.username)
        );

        // ترکیب اعضای موجود به روز شده و اعضای جدید
        group.members = updatedMembersList;

        // پس از هر تغییر در لیست اعضا (اضافه/حذف/تغییر محدوده دستی)، آیات را مجددا تخصیص بده
        group.members = reassignAyahsToMembers(group.members);
      }

      await group.save();
      console.log("DEBUG(PUT /groups/:id): Group saved successfully.");

      res.json({ message: "گروه با موفقیت به روز شد.", group });
    } catch (error) {
      console.error("ERROR(PUT /groups/:id):", error.message);
      if (error.kind === "ObjectId") {
        return res.status(400).json({ message: "شناسه گروه نامعتبر است." });
      }
      res.status(500).send("خطای سرور");
    }
  }
);

// @desc    Delete a group (only by admin)
// @route   DELETE /api/groups/:id
// @access  Private (Admin Only)
router.delete("/:id", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    console.log(
      `DEBUG(DELETE /groups/:id): Attempting to delete group with ID: ${req.params.id}`
    );
    const group = await Group.findById(req.params.id);

    if (!group) {
      console.log("DEBUG(DELETE /groups/:id): Group not found.");
      return res.status(404).json({ message: "گروه یافت نشد." });
    }

    await Group.deleteOne({ _id: req.params.id }); // یا await group.remove(); در نسخه های قدیمی تر Mongoose
    console.log(
      `DEBUG(DELETE /groups/:id): Group "${group.name}" deleted successfully.`
    );

    res.json({ message: "گروه با موفقیت حذف شد." });
  } catch (error) {
    console.error("ERROR(DELETE /groups/:id):", error.message);
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "شناسه گروه نامعتبر است." });
    }
    res.status(500).send("خطای سرور");
  }
});

// @desc    Approve/Reject a pending group (only by admin)
// @route   PUT /api/groups/:id/status
// @access  Private (Admin Only)
router.put(
  "/:id/status",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    const { status } = req.body; // status می تواند 'approved' یا 'rejected' باشد
    console.log(
      `DEBUG(PUT /groups/:id/status): Attempting to change status of group ${req.params.id} to ${status}`
    );

    try {
      const group = await Group.findById(req.params.id);

      if (!group) {
        console.log("DEBUG(PUT /groups/:id/status): Group not found.");
        return res.status(404).json({ message: "گروه یافت نشد." });
      }

      if (status !== "approved" && status !== "rejected") {
        console.log(
          "DEBUG(PUT /groups/:id/status): Invalid status provided:",
          status
        );
        return res.status(400).json({
          message:
            'وضعیت نامعتبر است. وضعیت باید "approved" یا "rejected" باشد.',
        });
      }

      group.status = status;
      await group.save();
      console.log(
        `DEBUG(PUT /groups/:id/status): Group status changed to ${status} successfully.`
      );

      // اگر گروه تایید شد، می توانید منطقی برای ارسال نوتیفیکیشن یا تغییر نقش کاربر creator به group_admin اضافه کنید.
      // فعلا فقط وضعیت را تغییر می دهیم.
      if (status === "approved") {
        // اگر بخواهیم نقش سازنده گروه را به group_admin تغییر دهیم (فقط در صورتی که نقش فعلی member باشد)
        const creatorUser = await User.findById(group.createdBy);
        if (creatorUser && creatorUser.role === "member") {
          // اطمینان حاصل کنید که ادمین نیست
          creatorUser.role = "group_admin";
          await creatorUser.save();
          console.log(
            `DEBUG(PUT /groups/:id/status): Creator user ${creatorUser.username} role changed to group_admin.`
          );
        }
      }

      res.json({ message: `وضعیت گروه به ${status} تغییر یافت.`, group });
    } catch (error) {
      console.error("ERROR(PUT /groups/:id/status):", error.message);
      if (error.kind === "ObjectId") {
        return res.status(400).json({ message: "شناسه گروه نامعتبر است." });
      }
      res.status(500).send("خطای سرور");
    }
  }
);

// --- NEW ROUTES FOR GROUP MEMBERS ---

// @desc    Add a new member to a group
// @route   POST /api/groups/:id/members
// @access  Private (Admin or Group Admin)
router.post(
  "/:id/members",
  protect,
  authorizeRoles("admin", "group_admin"),
  async (req, res) => {
    const { name, username, startAyah, endAyah } = req.body; // startAyah و endAyah برای محدوده دستی
    console.log(
      `DEBUG(POST /members): Attempting to add member "${username}" to group ${req.params.id}`
    );

    try {
      const group = await Group.findById(req.params.id);

      if (!group) {
        console.log("DEBUG(POST /members): Group not found.");
        return res.status(404).json({ message: "گروه یافت نشد." });
      }

      // فقط ادمین ها یا مدیر گروه مربوطه می توانند عضو اضافه کنند
      if (
        req.user.role !== "admin" &&
        group.groupAdmin.toString() !== req.user.id
      ) {
        console.log(
          "DEBUG(POST /members): Unauthorized access. User role:",
          req.user.role,
          "Group admin:",
          group.groupAdmin.toString(),
          "Current user ID:",
          req.user.id
        );
        return res.status(403).json({
          message:
            "دسترسی غیرمجاز - شما اجازه اضافه کردن عضو به این گروه را ندارید.",
        });
      }

      // بررسی اینکه آیا نام کاربری (username) در دیتابیس کاربران وجود دارد
      const memberUser = await User.findOne({ username });
      if (!memberUser) {
        console.log(
          `DEBUG(POST /members): User with username "${username}" not found.`
        );
        return res
          .status(400)
          .json({ message: "کاربری با این نام کاربری یافت نشد." });
      }

      // بررسی اینکه آیا این کاربر قبلا در این گروه عضو شده است
      const isMemberExist = group.members.some(
        (member) => member.username === username
      );
      if (isMemberExist) {
        console.log(
          `DEBUG(POST /members): User "${username}" already a member of this group.`
        );
        return res
          .status(400)
          .json({ message: "این کاربر قبلا در این گروه عضو شده است." });
      }

      // اعتبارسنجی محدوده دستی
      let manualStartAyah = null;
      let manualEndAyah = null;

      if (startAyah !== undefined && endAyah !== undefined) {
        manualStartAyah = Number(startAyah);
        manualEndAyah = Number(endAyah);

        if (
          manualStartAyah < 1 ||
          manualEndAyah > totalAyahsInQuran ||
          manualStartAyah > manualEndAyah
        ) {
          console.log(
            "DEBUG(POST /members): Invalid manual range:",
            manualStartAyah,
            manualEndAyah
          );
          return res.status(400).json({
            message: `محدوده آیه دستی نامعتبر است. باید بین 1 تا ${totalAyahsInQuran} باشد و شروع از پایان بزرگتر نباشد.`,
          });
        }
      } else if (startAyah !== undefined || endAyah !== undefined) {
        console.log(
          "DEBUG(POST /members): Partial manual range provided. startAyah:",
          startAyah,
          "endAyah:",
          endAyah
        );
        return res.status(400).json({
          message:
            "برای تنظیم محدوده دستی، باید هم آیه شروع و هم آیه پایان را وارد کنید.",
        });
      }

      // اضافه کردن عضو جدید به آرایه members
      const newMember = {
        name,
        username,
        done: false,
        currentReadingAyah: manualStartAyah || 1, // اگر محدوده دستی بود، از آن شروع کند، در غیر این صورت از 1
        range: {
          startAyah: manualStartAyah || 1, // اینها در reassignAyahsToMembers بازنویسی می شوند اگر دستی نباشند
          endAyah: manualEndAyah || totalAyahsInQuran, // اینها در reassignAyahsToMembers بازنویسی می شوند اگر دستی نباشند
          manualStartAyah: manualStartAyah,
          manualEndAyah: manualEndAyah,
        },
      };
      console.log(
        "DEBUG(POST /members): New member object created:",
        newMember
      );

      group.members.push(newMember);

      // پس از اضافه شدن عضو، آیات را مجددا تخصیص بده
      group.members = reassignAyahsToMembers(group.members);

      await group.save();
      console.log(
        "DEBUG(POST /members): Group saved successfully after adding member."
      );

      res
        .status(201)
        .json({ message: "عضو با موفقیت به گروه اضافه شد.", group });
    } catch (error) {
      console.error("ERROR(POST /members):", error.message);
      res.status(500).send("خطای سرور");
    }
  }
);

// @desc    Update a member's reading progress or mark as done
// @route   PUT /api/groups/:groupId/members/:memberUsername
// @access  Private (Admin, Group Admin, or the Member themselves)
router.put("/:groupId/members/:memberUsername", protect, async (req, res) => {
  const { currentReadingAyah, done, manualStartAyah, manualEndAyah } = req.body; // اضافه شدن manualStartAyah, manualEndAyah
  const { groupId, memberUsername } = req.params;
  console.log(
    `DEBUG(PUT /members/:username): Attempting to update member "${memberUsername}" in group ${groupId}. Data:`,
    req.body
  );

  try {
    const group = await Group.findById(groupId);

    if (!group) {
      console.log("DEBUG(PUT /members/:username): Group not found.");
      return res.status(404).json({ message: "گروه یافت نشد." });
    }

    const memberIndex = group.members.findIndex(
      (m) => m.username === memberUsername
    );

    if (memberIndex === -1) {
      console.log(
        `DEBUG(PUT /members/:username): Member "${memberUsername}" not found in group.`
      );
      return res.status(404).json({ message: "عضو در این گروه یافت نشد." });
    }

    const member = group.members[memberIndex];

    // دسترسی: ادمین، مدیر گروه، یا خود کاربر عضو
    const canEditAll =
      req.user.role === "admin" || group.groupAdmin.toString() === req.user.id;
    const isSelf = member.username === req.user.username;
    console.log(
      `DEBUG(PUT /members/:username): User "${req.user.username}" (Role: ${req.user.role}). Can edit all: ${canEditAll}, Is self: ${isSelf}`
    );

    if (!canEditAll && !isSelf) {
      console.log("DEBUG(PUT /members/:username): Unauthorized access.");
      return res.status(403).json({
        message: "دسترسی غیرمجاز - شما اجازه ویرایش این عضو را ندارید.",
      });
    }

    // تغییرات: اجازه دادن به کاربر عادی برای تغییر وضعیت done خودش
    if (done !== undefined) {
      console.log(
        `DEBUG(PUT /members/:username): 'done' update requested: ${done}. Current member done: ${member.done}`
      );
      if (canEditAll || (isSelf && done === true)) {
        // اگر ادمین/مدیر گروه بود یا خودش بود و میخواست done را true کند
        member.done = done;
        console.log(
          `DEBUG(PUT /members/:username): Member done status set to: ${member.done}`
        );

        // NEW LOGIC: Check if all members are done and reset group for next khatm
        if (member.done === true) {
          // فقط وقتی یک عضو به done تغییر می کند، این بررسی را انجام بده
          const allMembersDone = group.members.every((m) => m.done);
          console.log(
            `DEBUG(PUT /members/:username): After member ${member.username} marked done, are all members done? ${allMembersDone}`
          );

          if (allMembersDone) {
            console.log(
              `DEBUG(PUT /members/:username): All members done! Incrementing khatmCount and resetting members.`
            );
            group.khatmCount = (group.khatmCount || 0) + 1; // Increment khatm count
            // Reset all members' done status and currentReadingAyah for the new khatm
            group.members = group.members.map((m) => ({
              ...m.toObject(),
              done: false,
              currentReadingAyah: m.range.startAyah, // Reset to start of their assigned range
            }));
            console.log(
              `DEBUG(PUT /members/:username): Group khatmCount is now ${group.khatmCount}. Members reset.`
            );
          }
        }
      } else {
        console.log(
          "DEBUG(PUT /members/:username): Unauthorized attempt to change 'done' status."
        );
        return res.status(403).json({
          message:
            "دسترسی غیرمجاز - فقط مدیران می توانند وضعیت اتمام خواندن را تغییر دهند (به جز خود کاربر برای اتمام سهمش).",
        });
      }
    }

    if (currentReadingAyah !== undefined) {
      console.log(
        `DEBUG(PUT /members/:username): 'currentReadingAyah' update requested: ${currentReadingAyah}. Current: ${member.currentReadingAyah}`
      );
      // اگر کاربر عادی است، فقط می تواند آیه خودش را پیش ببرد و از محدوده خودش خارج نشود
      if (isSelf && !canEditAll) {
        if (currentReadingAyah < member.currentReadingAyah) {
          // فقط به جلو
          console.log(
            "DEBUG(PUT /members/:username): Member trying to move backwards."
          );
          return res
            .status(400)
            .json({ message: "آیه فعلی نمی تواند کمتر از آیه قبلی باشد." });
        }
        if (currentReadingAyah > member.range.endAyah) {
          // از محدوده خارج نشود
          console.log(
            "DEBUG(PUT /members/:username): Member trying to read beyond their assigned range."
          );
          return res.status(400).json({
            message: "آیه فعلی نمی تواند بیشتر از انتهای محدوده باشد.",
          });
        }
      }
      // برای ادمین/مدیر گروه، می توانند هر آیه ای را تنظیم کنند
      member.currentReadingAyah = currentReadingAyah;
      console.log(
        `DEBUG(PUT /members/:username): Member currentReadingAyah set to: ${member.currentReadingAyah}`
      );
    }

    // BACKEND INTEGRATION: Handle manual range update
    // این بخش فقط توسط admin یا group_admin قابل ویرایش است
    if (
      canEditAll &&
      (manualStartAyah !== undefined || manualEndAyah !== undefined)
    ) {
      console.log(
        "DEBUG(PUT /members/:username): Manual range update requested by authorized user."
      );
      let newManualStart =
        manualStartAyah !== undefined
          ? Number(manualStartAyah)
          : member.range.manualStartAyah;
      let newManualEnd =
        manualEndAyah !== undefined
          ? Number(manualEndAyah)
          : member.range.manualEndAyah;

      // اگر هر دو مقدار برای محدوده دستی مشخص شده باشد
      if (
        newManualStart !== null &&
        newManualEnd !== null &&
        !isNaN(newManualStart) &&
        !isNaN(newManualEnd)
      ) {
        if (
          newManualStart < 1 ||
          newManualEnd > totalAyahsInQuran ||
          newManualStart > newManualEnd
        ) {
          console.log(
            "DEBUG(PUT /members/:username): Invalid manual range values:",
            newManualStart,
            newManualEnd
          );
          return res.status(400).json({
            message: `محدوده آیه دستی نامعتبر است. باید بین 1 تا ${totalAyahsInQuran} باشد و شروع از پایان بزرگتر نباشد.`,
          });
        }
        member.range.manualStartAyah = newManualStart;
        member.range.manualEndAyah = newManualEnd;
        member.range.startAyah = newManualStart; // محدوده فعلی را هم تنظیم کن
        member.range.endAyah = newManualEnd;
        member.currentReadingAyah = Math.max(
          newManualStart,
          Math.min(newManualEnd, member.currentReadingAyah)
        ); // آیه فعلی را در محدوده جدید نگه دار
        member.done = false; // وقتی محدوده دستی تغییر می کند، وضعیت اتمام را ریست کن
        console.log(
          `DEBUG(PUT /members/:username): Manual range set to ${newManualStart}-${newManualEnd}. currentReadingAyah reset to ${member.currentReadingAyah}. Done status reset.`
        );
      } else if (newManualStart === null && newManualEnd === null) {
        // اگر هر دو مقدار null شدند، یعنی محدوده دستی حذف شده و به حالت خودکار برمی گردد
        member.range.manualStartAyah = null;
        member.range.manualEndAyah = null;
        console.log(
          "DEBUG(PUT /members/:username): Manual range removed. Reverting to auto-assignment."
        );
        // محدوده startAyah و endAyah توسط reassignAyahsToMembers تنظیم می شود
      } else {
        console.log(
          "DEBUG(PUT /members/:username): Partial manual range provided for update."
        );
        return res.status(400).json({
          message:
            "برای تنظیم یا حذف محدوده دستی، باید هر دو آیه شروع و پایان را وارد یا خالی بگذارید.",
        });
      }
      // پس از تغییر محدوده دستی، باید آیات را مجددا تخصیص دهیم
      group.members = reassignAyahsToMembers(group.members);
    }

    await group.save();
    console.log(
      "DEBUG(PUT /members/:username): Member update and group save successful."
    );

    res.json({ message: "پیشرفت عضو با موفقیت به روز شد.", group });
  } catch (error) {
    console.error("ERROR(PUT /members/:username):", error.message);
    if (error.kind === "ObjectId") {
      return res
        .status(400)
        .json({ message: "شناسه گروه یا عضو نامعتبر است." });
    }
    res.status(500).send("خطای سرور");
  }
});

// @desc    Remove a member from a group
// @route   DELETE /api/groups/:groupId/members/:memberUsername
// @access  Private (Admin or Group Admin)
router.delete(
  "/:groupId/members/:memberUsername",
  protect,
  authorizeRoles("admin", "group_admin"),
  async (req, res) => {
    const { groupId, memberUsername } = req.params;
    console.log(
      `DEBUG(DELETE /members): Attempting to delete member "${memberUsername}" from group ${groupId}`
    );

    try {
      const group = await Group.findById(groupId);

      if (!group) {
        console.log("DEBUG(DELETE /members): Group not found.");
        return res.status(404).json({ message: "گروه یافت نشد." });
      }

      // فقط ادمین ها یا مدیر گروه مربوطه می توانند عضو حذف کنند
      if (
        req.user.role !== "admin" &&
        group.groupAdmin.toString() !== req.user.id
      ) {
        console.log(
          "DEBUG(DELETE /members): Unauthorized access. User role:",
          req.user.role,
          "Group admin:",
          group.groupAdmin.toString(),
          "Current user ID:",
          req.user.id
        );
        return res.status(403).json({
          message: "دسترسی غیرمجاز - شما اجازه حذف عضو از این گروه را ندارید.",
        });
      }

      const initialLength = group.members.length;
      group.members = group.members.filter(
        (m) => m.username !== memberUsername
      );
      console.log(
        `DEBUG(DELETE /members): Members after filter. Initial count: ${initialLength}, New count: ${group.members.length}`
      );

      if (group.members.length === initialLength) {
        console.log(
          `DEBUG(DELETE /members): Member "${memberUsername}" not found for deletion.`
        );
        return res
          .status(404)
          .json({ message: "عضو مورد نظر برای حذف در گروه یافت نشد." });
      }

      // پس از حذف عضو، آیات را مجددا تخصیص بده
      group.members = reassignAyahsToMembers(group.members);

      await group.save();
      console.log(
        "DEBUG(DELETE /members): Group saved successfully after deleting member."
      );

      res.json({ message: "عضو با موفقیت از گروه حذف شد.", group });
    } catch (error) {
      console.error("ERROR(DELETE /members):", error.message);
      if (error.kind === "ObjectId") {
        return res.status(400).json({ message: "شناسه گروه نامعتبر است." });
      }
      res.status(500).send("خطای سرور");
    }
  }
);

export default router;
