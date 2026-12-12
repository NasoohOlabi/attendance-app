const LANG_KEY = "attendance.lang";
const FONT_KEY = "attendance.font";
const FONTS = { cairo: true, tajawal: true, plex: true, naskh: true };

type Language = "en" | "ar";
type Font = keyof typeof FONTS;
type ProfileField = { label: string; value: string; kind?: string };
type Labels = Readonly<Record<string, string | undefined>>;

/** English source strings. Arabic is the only other language. Names are never keys. */
const AR = {
  "Masjid Attendance": "حضور المسجد",
  "Ashbal account": "حساب أشبال",
  "Scanner": "الماسح",
  "Scan activity": "نشاط الماسح",
  "Students present": "الطلاب الحاضرون",
  "No stored prints were loaded.": "لم تُحمّل أي بصمات محفوظة.",
  "Ashbal account and scanner.": "حساب أشبال والماسح.",
  "Sign in with Ashbal": "تسجيل الدخول عبر أشبال",
  "Restart Masjid Attendance and try Ashbal sign-in again.": "أعد تشغيل تطبيق حضور المسجد وحاول تسجيل الدخول عبر أشبال مرة أخرى.",
  "Cancel sign-in": "إلغاء تسجيل الدخول",
  "Signed in to Ashbal": "تم تسجيل الدخول إلى أشبال",
  "Signed out of Ashbal": "تم تسجيل الخروج من أشبال",
  "Complete sign-in in your browser.": "أكمل تسجيل الدخول في المتصفح.",
  "Could not sign in with Ashbal. Try again.": "تعذّر تسجيل الدخول عبر أشبال. حاول مرة أخرى.",
  "Ashbal sign-in timed out.": "انتهت مهلة تسجيل الدخول عبر أشبال.",
  "Ashbal sign-in was declined.": "لم تتم الموافقة على تسجيل الدخول عبر أشبال.",
  "The saved Ashbal account could not be opened.": "تعذّر فتح حساب أشبال المحفوظ.",
  "Could not save the Ashbal account on this device.": "تعذّر حفظ حساب أشبال على هذا الجهاز.",
  "Could not sign out of Ashbal on this device.": "تعذّر تسجيل الخروج من أشبال على هذا الجهاز.",
  "Finish Ashbal sign-in first.": "أكمل تسجيل الدخول عبر أشبال أولاً.",
  "Sign in with Ashbal to record attendance.": "سجّل الدخول عبر أشبال لتسجيل الحضور.",
  "Sign in with Ashbal to look up students.": "سجّل الدخول عبر أشبال للبحث عن الطلاب.",
  "Sign in with Ashbal to enroll fingerprints.": "سجّل الدخول عبر أشبال لتسجيل البصمات.",
  "Attendance is saved on this device.": "يُحفظ الحضور على هذا الجهاز.",
  "Attendance saved on this device.": "حُفظ الحضور على هذا الجهاز.",
  "Waiting to sync with Ashbal": "بانتظار المزامنة مع أشبال",
  "Approve attendance sync in your browser.": "وافق على مزامنة الحضور في المتصفح.",
  "Synced to Ashbal": "تمت المزامنة مع أشبال",
  "Ashbal kept the existing mark": "احتفظ أشبال بسجل الحضور الحالي",
  "Link this fingerprint in Fingerprints": "اربط هذه البصمة من صفحة البصمات",
  "Ashbal did not accept this mark": "لم يقبل أشبال تسجيل الحضور",
  "Ashbal did not accept an undo.": "لم يقبل أشبال التراجع عن تسجيل الحضور.",
  "Could not read local attendance.": "تعذّرت قراءة سجل الحضور المحلي.",
  "Could not read the local student list.": "تعذّرت قراءة قائمة الطلاب على هذا الجهاز.",
  "Searching students…": "جارٍ البحث عن الطلاب…",
  "Add a student in Ashbal": "إضافة طالب في أشبال",
  "Search Ashbal": "ابحث في أشبال",
  "No matching students in Ashbal": "لا يوجد طلاب مطابقون في أشبال",
  "Approve roster search in your browser.": "وافق على البحث في قائمة الطلاب من المتصفح.",
  "Enter 2 to 120 characters to search Ashbal.": "أدخل من حرفين إلى ١٢٠ حرفًا للبحث في أشبال.",
  "Ashbal administrator access is required to search the roster.": "يتطلب البحث في قائمة الطلاب صلاحيات مسؤول في أشبال.",
  "This Ashbal server does not support roster search yet.": "خادم أشبال هذا لا يدعم البحث في قائمة الطلاب بعد.",
  "Could not search Ashbal students.": "تعذّر البحث عن الطلاب في أشبال.",
  "Approve student creation in your browser.": "وافق على إضافة الطالب في المتصفح.",
  "Approve teacher lookup in your browser.": "وافق على جلب قائمة المعلمين في المتصفح.",
  "Cancel Ashbal approval": "إلغاء الموافقة في أشبال",
  "Choose the same Ashbal account you use in this app.": "اختر حساب أشبال نفسه الذي تستخدمه في هذا التطبيق.",
  "Ashbal administrator access is required to add students.": "تتطلب إضافة الطلاب صلاحيات مسؤول في أشبال.",
  "Could not confirm student creation in Ashbal. Retry with the same details.": "تعذّر تأكيد إضافة الطالب في أشبال. حاول مجددًا بالبيانات نفسها.",
  "First name": "الاسم الأول",
  "Last name": "اسم العائلة",
  "Father's name": "اسم الأب",
  "Birth year": "سنة الميلاد",
  "WhatsApp number": "رقم واتساب",
  Group: "المجموعة",
  "No phone number in Ashbal": "لا يوجد رقم هاتف في أشبال",
  "Student details are unavailable.": "تعذّر تحميل بيانات الطالب.",
  "Loading student details…": "جارٍ تحميل بيانات الطالب…",
  Location: "المنطقة",
  Teacher: "المعلم",
  Unassigned: "غير معيّن",
  "Load teachers": "جلب المعلمين",
  "No teachers available.": "لا يوجد معلمون متاحون.",
  Active: "نشط",
  "This student has no ID.": "ليس لهذا الطالب معرّف.",
  "Save student and fingerprint": "حفظ الطالب والبصمة",
  "Could not load teachers from Ashbal.": "تعذّر جلب المعلمين من أشبال.",
  "Enter a first and last name totaling at most 200 characters.": "أدخل الاسم الأول واسم العائلة على ألا يتجاوز الاسم الكامل 200 حرف.",
  "Enter the student's last name.": "أدخل اسم عائلة الطالب.",
  "Enter a birth year between 1900 and the current year.": "أدخل سنة ميلاد بين 1900 والسنة الحالية.",
  "Check the student details and try again.": "راجع بيانات الطالب وحاول مجددًا.",
  "Ashbal rejected the student details. Check the form and try again.": "رفض أشبال بيانات الطالب. راجع النموذج وحاول مجددًا.",
  "A student with this name already exists. Enter the father's name.": "يوجد طالب مسجّل بهذا الاسم. أدخل اسم الأب.",
  "A student with these names already exists. Enter the birth year.": "يوجد طالب مسجّل بهذه الأسماء. أدخل سنة الميلاد.",
  "A student with these names and birth year already exists.": "يوجد طالب مسجّل بهذه الأسماء وسنة الميلاد.",
  "Remove this student from today's attendance.": "إزالة الطالب من قائمة حضور اليوم.",
  Search: "بحث",
  Dashboard: "لوحة المعلومات",
  "Attendance trends": "إحصاءات الحضور",
  Back: "رجوع",
  "No attendance history yet.": "لا يوجد سجل حضور بعد.",
  "Software update": "تحديث التطبيق",
  "Try again": "حاول مرة أخرى",
  "Update check failed.": "تعذّر التحقق من وجود تحديث.",
  "Scanner program": "برنامج الماسح",
  "Updates are available in installed builds.": "تتوفر التحديثات في النسخ المثبّتة.",
  "That student is not on today's list.": "هذا الطالب غير موجود في قائمة اليوم.",
  "Student ID": "معرف الطالب",
  "Remove": "إزالة",
  Version: "\u0627\u0644\u0625\u0635\u062f\u0627\u0631",
  Attendance: "الحضور",
  Settings: "الإعدادات",
  "Data environment": "بيئة البيانات",
  "Course": "الدورة",
  "Local attendance": "الحضور المحلي",
  "Reconnect Ashbal": "أعد ربط حساب أشبال",
  "Course and attendance sync are enabled. Student details appear on check-in.": "مزامنة الدورات والحضور مفعّلة. تظهر بيانات الطالب عند تسجيل حضوره.",
  "Reconnect once to enable course sync, attendance sync and student details.": "أعد ربط الحساب مرة واحدة لمزامنة الدورات والحضور وعرض بيانات الطلاب.",
  "Open student information in Ashbal": "افتح بيانات الطالب في أشبال",
  "Open course attendance in Ashbal": "افتح حضور الدورة في أشبال",
  "Could not open Ashbal in your browser.": "تعذّر فتح أشبال في متصفحك.",
  "Link to Ashbal": "اربط بأشبال",
  "Change Ashbal link": "غيّر الربط بأشبال",
  "Link this fingerprint to Ashbal?": "هل تريد ربط هذه البصمة بأشبال؟",
  "Future check-ins for this fingerprint will use the selected Ashbal student.": "ستُسجّل مرات الحضور القادمة بهذه البصمة للطالب المحدد في أشبال.",
  "Link fingerprint": "اربط البصمة",
  "Search Ashbal students": "ابحث عن طلاب أشبال",
  "Choose an older fingerprint link.": "اختر بصمة مرتبطة بمعرّف قديم.",
  "Search Ashbal and choose the matching student.": "ابحث في أشبال واختر الطالب المطابق.",
  "Choose an Ashbal course.": "اختر دورة من أشبال.",
  "Finish the current scan before changing courses.": "أكمل المسح الحالي قبل تبديل الدورة.",
  "Could not save the selected course.": "تعذّر حفظ الدورة المختارة.",
  "The attendance context changed. Try again.": "تغيّرت بيانات الحضور. حاول مرة أخرى.",
  "Production": "الإنتاج",
  "Local dev": "التطوير المحلي",
  "Checking local Ashbal…": "جارٍ التحقق من خادم أشبال المحلي…",
  "Local Ashbal is offline": "خادم أشبال المحلي غير متصل",
  "Local Ashbal is online": "خادم أشبال المحلي متصل",
  "Start the local Ashbal server to load courses.": "شغّل خادم أشبال المحلي لتحميل الدورات.",
  "Sign in to Ashbal in Settings to load courses.": "سجّل الدخول إلى أشبال من الإعدادات لتحميل الدورات.",
  "Reconnect Ashbal in Settings to enable sync.": "أعد ربط حساب أشبال من الإعدادات لتفعيل المزامنة.",
  "No courses are available to this Ashbal account.": "لا توجد دورات متاحة لحساب أشبال هذا.",
  "Production connects to Railway. Local dev uses the Ashbal server on this computer and keeps its own records.": "يتصل الإنتاج بخادم Railway. تستخدم بيئة التطوير خادم أشبال على هذا الجهاز وتحتفظ بسجلات منفصلة.",
  "Choose Production or Local dev.": "اختر الإنتاج أو التطوير المحلي.",
  "Open Settings to change environments.": "افتح الإعدادات لتبديل البيئة.",
  "Finish or discard the current enrollment before changing environments.": "أكمل تسجيل البصمة الحالية أو ألغِه قبل تبديل البيئة.",
  "An environment change is already in progress.": "جارٍ تبديل البيئة.",
  "Could not change the local environment.": "تعذّر تبديل البيئة المحلية.",
  "Place a finger": "ضع إصبعاً",
  Listening: "يستمع",
  "One moment": "لحظة",
  "Place your finger": "ضع إصبعك",
  "Hold still": "ثبّت إصبعك",
  "Ready": "جاهز",
  "Scanning": "جارٍ المسح",
  "Waiting": "انتظار",
  "Complete": "اكتمل",
  "Scan kept": "تم الاحتفاظ بالمسحة",
  "Fingerprint saved": "تم حفظ البصمة",
  Today: "اليوم",
  "Here today": "الحاضرون اليوم",
  "Loading the sheet": "جارٍ تحميل الكشف",
  "No one yet": "لا أحد بعد",
  Undo: "تراجع",
  "Last match": "آخر تطابق",
  Skip: "تخطي",
  Done: "تم",
  "New fingerprint": "بصمة جديدة",
  "Choose who this print belongs to.": "اختر صاحب هذه البصمة.",
  "Choose who this scan belongs to.": "اختر صاحب هذه المسحة.",
  Rescan: "أعد المسح",
  "Add more scans": "أضف مسحات",
  "Search students": "ابحث عن الطلاب",
  "With fingerprints": "طلاب لديهم بصمات",
  "Without fingerprints": "طلاب بلا بصمات",
  "Type a name": "اكتب اسماً",
  "No matching students": "لا طلاب مطابقين",
  "Service account path, spreadsheet, gid, and scanner.":
    "مسار حساب الخدمة، والجدول، والمعرّف، والماسح.",
  "Service account JSON": "ملف حساب الخدمة",
  "Google account, spreadsheet, gid, and scanner.": "حساب Google والجدول ومعرّف الورقة والماسح.",
  "Google sheet": "كشف غوغل",
  General: "عام",
  "Attendance destination": "وجهة تسجيل الحضور",
  "Daily sheet changes are waiting.": "تغييرات جدول الحضور اليومي بانتظار المزامنة.",
  "Daily attendance sheet": "جدول الحضور اليومي",
  "Pages spreadsheet id": "معرّف جدول الصفحات",
  "Attendance log gid": "معرّف ورقة سجل الحضور",
  "Fingerprint sheet gid": "معرّف ورقة البصمات",
  "Set each date to its existing attendance day ID and map each roster ID to its enrolment ID. Keep earlier dates until their queued scans are sent.": "أدخل معرّف يوم الحضور لكل تاريخ، واربط معرّف كل طالب بمعرّف تسجيله. احتفظ بالتواريخ السابقة حتى تُرسل سجلاتها المعلقة.",
  "Sign out": "تسجيل الخروج",
  "Loading attendance": "جارٍ تحميل الحضور",
  "Recorded on this device": "مسجّل على هذا الجهاز",
  "Attendance from Ashbal": "الحضور من أشبال",
  "Loading attendance from Ashbal…": "جارٍ تحميل الحضور من أشبال…",
  "Could not load attendance from Ashbal.": "تعذّر تحميل الحضور من أشبال.",
  "Showing the last Ashbal totals.": "يُعرض آخر إجمالي جُلب من أشبال.",
  "Reports in Ashbal": "التقارير في أشبال",
  "Remove one student's fingerprints from this computer.": "احذف بصمات طالب من هذا الجهاز.",
  "Remove this student's saved fingerprints from this computer.": "احذف بصمات هذا الطالب المحفوظة على هذا الجهاز.",
  "Remove all saved fingerprints from this computer.": "احذف جميع البصمات المحفوظة على هذا الجهاز.",
  "Type a name or student number": "اكتب الاسم أو رقم الطالب",
  "Student details": "بيانات الطالب",
  Previous: "السابق",
  Next: "التالي",
  Refresh: "تحديث",
  Close: "إغلاق",
  "Service account": "حساب الخدمة",
  "Import a service account": "استيراد حساب خدمة",
  "Choose the JSON key downloaded from Google Cloud. It will be encrypted for this Windows user.": "اختر ملف JSON الذي نزّلته من Google Cloud. سيُشفّر لحساب Windows الحالي.",
  "Import JSON": "استيراد JSON",
  "Replace account": "استبدال الحساب",
  "No service account imported.": "لم يُستورد حساب خدمة بعد.",
  "An external key is configured. Import it to store an encrypted copy.": "يوجد ملف مفتاح خارجي. استورده لحفظ نسخة مشفّرة.",
  "Service account imported and encrypted.": "استُورد حساب الخدمة وحُفظ مشفّرًا.",
  "The saved account cannot be opened. Import it again for this Windows user.": "لا يمكن فتح الحساب المحفوظ. استورده مجددًا لحساب Windows الحالي.",
  "Importing account…": "جارٍ استيراد الحساب…",
  "The account could not be imported.": "تعذّر استيراد الحساب.",
  "The original file is not deleted. Share your sheets as Editor with the account email.": "لا يُحذف الملف الأصلي. شارك الجداول بصلاحية محرّر مع بريد الحساب.",
  "Encrypted account location": "موقع الحساب المشفّر",
  "Choose a valid Google service-account JSON file with its private key.": "اختر ملف JSON صالحًا لحساب خدمة Google يتضمّن مفتاحه الخاص.",
  "Choose a readable service-account JSON file smaller than 64 KB.": "اختر ملف JSON قابلًا للقراءة لحساب الخدمة وحجمه أقل من 64 كيلوبايت.",
  "Windows secure storage is unavailable. The account was not saved.": "التخزين الآمن في Windows غير متاح. لم يُحفظ الحساب.",
  "The service account could not be encrypted. The previous account was kept.": "تعذّر تشفير حساب الخدمة. احتُفظ بالحساب السابق.",
  Browse: "استعراض",
  "Spreadsheet id": "معرّف الجدول",
  "Sheet gid": "معرّف الورقة",
  "Prints are stored in": "البصمات محفوظة في",
  "Delete all fingerprints": "احذف كل البصمات",
  "Sync student list": "مزامنة قائمة الطلاب",
  Fingerprints: "البصمات",
  "Remove one student's prints from this computer and the fingerprints sheet.":
    "أزل بصمات طالب واحد من هذا الجهاز ومن ورقة البصمات.",
  "No fingerprints stored": "لا بصمات محفوظة",
  "Unlinked fingerprint": "بصمة غير مرتبطة بطالب",
  "Browse the fingerprints saved on this computer.": "تصفّح البصمات المحفوظة على هذا الجهاز.",
  "View fingerprint photos": "عرض صور البصمات",
  "No fingerprint photo saved": "لا توجد صورة محفوظة للبصمة",
  Delete: "حذف",
  "Delete this student's fingerprints?": "حذف بصمات هذا الطالب؟",
  "This student's prints are removed from this computer and the fingerprints sheet. Attendance is not changed.":
    "تُحذف بصمات هذا الطالب من هذا الجهاز ومن ورقة البصمات. كشف الحضور لا يتغير.",
  "Prints deleted.": "حُذفت البصمات.",
  "The fingerprint sheet was not cleared. Prints on this computer were kept.":
    "لم تُمسح ورقة البصمات. بقيت البصمات على هذا الجهاز.",
  "Check for updates": "\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u0627\u062a",
  "Checking for updates…": "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u0627\u062a\u2026",
  "Download update": "\u0646\u0632\u0651\u0644 \u0627\u0644\u062a\u062d\u062f\u064a\u062b",
  "Downloading update…": "\u062c\u0627\u0631\u064d \u062a\u0646\u0632\u064a\u0644 \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u2026",
  "Up to date": "\u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0645\u062d\u062f\u0651\u062b",
  "Restart to update": "\u0623\u0639\u062f \u0627\u0644\u062a\u0634\u063a\u064a\u0644 \u0644\u0644\u062a\u062d\u062f\u064a\u062b",
  "Retry update": "\u0623\u0639\u062f \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629",
  "By day": "By day",
  Save: "حفظ",
  Cancel: "إلغاء",
  "Drop these scans?": "إلغاء هذه المسحات؟",
  "These scans are dropped. No student is saved.": "تُلغى هذه المسحات. لا يُحفظ أي طالب.",
  "Drop scans": "أزل المسحات",
  "Close the app and open it again, then cancel.": "أغلق التطبيق وافتحه من جديد، ثم ألغِ.",
  Language: "اللغة",
  "Arabic font": "خط العربية",
  "Scanned finger": "الإصبع الممسوح",
  "Remove from today?": "إزالة من اليوم؟",
  "Mark without a finger": "سجّل بلا إصبع",
  "Mark without a finger?": "تسجيل بلا إصبع؟",
  "Mark present": "سجّل حاضر",
  "Already here today.": "حاضر اليوم.",
  "Today's cell is cleared. The time logged for today is removed. Other days stay.":
    "تُمسح خلية اليوم، ويُحذف وقت اليوم من السجل. بقية الأيام تبقى.",
  "Delete all fingerprints?": "حذف كل البصمات؟",
  "Prints on this computer and on the fingerprints sheet are removed. The attendance sheet is not changed.":
    "تُحذف البصمات من هذا الجهاز ومن ورقة البصمات. كشف الحضور لا يتغير.",
  "Delete fingerprints": "احذف البصمات",
  "Close the app and open it again, then undo.": "أغلق التطبيق وافتحه من جديد، ثم تراجع.",
  "Close the app and open it again, then change the time.": "أغلق التطبيق وافتحه من جديد، ثم غيّر الوقت.",
  "Close the app and open it again, then add more scans.": "أغلق التطبيق وافتحه من جديد، ثم أضف مسحات.",
  "Close the app and open it again, then delete the fingerprints.": "أغلق التطبيق وافتحه من جديد، ثم احذف البصمات.",
  Student: "طالب",
  Yes: "نعم",
  No: "لا",
  add: "إضافة",
  "Waiting for a finger": "بانتظار إصبع",
  Waited: "انتظر",
  "Scanner ready": "الماسح جاهز",
  "Next scan": "المسح التالي",
  "Reading the finger": "يقرأ الإصبع",
  "Finger seen": "ظهر الإصبع",
  "Print saved": "حُفظت البصمة",
  "Picture saved": "حُفظت الصورة",
  Matched: "تطابق",
  "Not recognized": "غير معروفة",
  "No finger": "لا إصبع",
  "Took too long": "طال الانتظار",
  "Trying again": "محاولة أخرى",
  "Scanner not ready": "الماسح غير جاهز",
  "Scanner launcher missing. Install or rebuild the scanner package.": "مشغّل الماسح مفقود. ثبّت حزمة الماسح أو أعد بناءها.",
  Setup: "الإعداد",
  "Waiting to sync": "بانتظار المزامنة",
  "The student list could not be loaded. The computer is offline.": "تعذّر تحميل قائمة الطلاب. الجهاز غير متصل.",
  "The student list could not be loaded.": "تعذّر تحميل قائمة الطلاب.",
  "The time log was not written.": "لم يُكتب سجل الوقت.",
  "The attendance cell was not written.": "لم تُكتب خلية الحضور.",
  "The fingerprint sheet could not be read.": "تعذّرت قراءة ورقة البصمات.",
  "The sheet could not be updated.": "تعذّر تحديث الكشف.",
  "Google Sheets is rate limited. Trying again in a minute.": "تجاوز جداول غوغل حد القراءة. المحاولة بعد دقيقة.",
  "Marked present.": "سُجّل حاضراً.",
  "Marked present. The time log was not written.": "سُجّل حاضراً. لم يُكتب سجل الوقت.",
  "Today's date column is missing, so the sheet was not changed.": "عمود تاريخ اليوم غير موجود، فلم يتغير الكشف.",
  "That id is on the sheet more than once, so no cell was changed.": "هذا المعرّف مكرر في الكشف، فلم تتغير أي خلية.",
  "That student has no id, so no cell was changed.": "هذا الطالب بلا معرّف، فلم تتغير أي خلية.",
  "That student is not on the sheet. No row was added.": "هذا الطالب غير موجود في الكشف. لم يُضف صف.",
  "The fingerprint sheet was not written.": "لم تُكتب ورقة البصمات.",
  "Marked present. The fingerprint sheet was not written.": "سُجّل حاضراً. لم تُكتب ورقة البصمات.",
  "Marked present. The time log was not written. The fingerprint sheet was not written.":
    "سُجّل حاضراً. لم يُكتب سجل الوقت. لم تُكتب ورقة البصمات.",
  "Saved on this computer. The fingerprint sheet was not written.": "حُفظ على هذا الجهاز. لم تُكتب ورقة البصمات.",
  "The scanner is having trouble. Still listening.": "الماسح يواجه مشكلة. ما زال يستمع.",
  "Syncing templates…": "جارٍ مزامنة القوالب…",
  "Syncing…": "جارٍ المزامنة…",
  "Loading students…": "جارٍ تحميل الطلاب…",
  "No students on the sheet yet. Add them in Google Sheets. This print is kept.":
    "لا طلاب في الكشف بعد. أضفهم في جداول غوغل. هذه البصمة محفوظة.",
  "Saving these scans…": "جارٍ حفظ هذه المسحات…",
  "Saving this print…": "جارٍ حفظ هذه البصمة…",
  "Saved on this computer.": "حُفظ على هذا الجهاز.",
  "All fingerprints deleted.": "حُذفت كل البصمات.",
  "The fingerprint sheet is not available.": "ورقة البصمات غير متاحة.",
  "The sheet is not available.": "الكشف غير متاح.",
  "Enter a time like 16:55.": "أدخل وقتاً مثل 16:55.",
  "No time log sheet is configured.": "لم يُضبط جدول سجل الوقت.",
  "The app is still starting.": "التطبيق ما زال يبدأ.",
  "Choose a student from the list.": "اختر طالباً من القائمة.",
  "No fingerprint is waiting.": "لا بصمة بانتظار الربط.",
  "The saved print is empty.": "البصمة المحفوظة فارغة.",
  "Service account must be a file path, not the key itself.": "حساب الخدمة يجب أن يكون مسار ملف، لا المفتاح نفسه.",
  "Sheet gid must be a number.": "معرّف الورقة يجب أن يكون رقماً.",
  "Today's date column is missing.": "عمود تاريخ اليوم غير موجود.",
  "That student is not on the sheet.": "هذا الطالب غير موجود في الكشف.",
  "The time log row no longer matches, so it was left.": "صف سجل الوقت لم يعد مطابقاً، فتُرك كما هو.",
  "The time log was not changed.": "لم يتغير سجل الوقت.",
  "Scanner did not run.": "لم يعمل الماسح.",
  "That cell is in a protected range, so the sheet was not changed.": "هذه الخلية في نطاق محمي، فلم يتغير الكشف.",
  "Sheet permission denied.": "لا إذن على الكشف.",
} satisfies Labels;

const MATCH_TAILS = Object.entries(AR)
  .filter(([key]) => key.length > 12)
  .sort(([a], [b]) => b.length - a.length);

function lookup(labels: Labels, key: string) {
  return Object.hasOwn(labels, key) ? labels[key] : undefined;
}

function isFont(value: unknown): value is Font {
  return typeof value === "string" && Object.hasOwn(FONTS, value);
}

function ltr(value: string) {
  return `\u2066${value}\u2069`;
}

function prints(n: string) {
  const count = Number(n);
  if (count === 1) return "بصمة واحدة";
  if (count === 2) return "بصمتان";
  if (count >= 3 && count <= 10) return `${count} بصمات`;
  return `${count} بصمة`;
}

function scans(n: string) {
  const count = Number(n);
  if (count === 1) return "مسحة واحدة";
  if (count === 2) return "مسحتان";
  if (count >= 3 && count <= 10) return `${count} مسحات`;
  return `${count} مسحة`;
}

function pattern(value: string): string {
  let match = value.match(/^(\d+) scans? kept\. Place another finger\.$/);
  if (match) return `حُفظت ${scans(match[1])}. ضع إصبعاً آخر.`;

  match = value.match(/^Choose who these (\d+) scans belong to\.$/);
  if (match) {
    const count = Number(match[1]);
    if (count === 2) return "اختر صاحب هاتين المسحتين.";
    return `اختر صاحب هذه المسحات (${count}).`;
  }

  match = value.match(/^Done · (\d+) scans?$/);
  if (match) return `تم · ${scans(match[1])}`;

  match = value.match(/^(\d+) prints?$/);
  if (match) return prints(match[1]);

  match = value.match(/^Scanner CLI not found at (.+)$/);
  if (match) return `لم يُعثر على الماسح في ${ltr(match[1])}`;

  match = value.match(/^Synced (.+)$/);
  if (match) return `تمت المزامنة ${ltr(match[1])}`;

  match = value.match(/^Saved (\d+) scans?\. (.+)$/);
  if (match) return `حُفظت ${scans(match[1])}. ${translate(match[2], "ar")}`;

  match = value.match(/^Linked (.+?)\. (.+)$/);
  if (match) return `رُبطت بـ ${match[1]}. ${translate(match[2], "ar")}`;

  match = value.match(/^Time for (.+) set to (.+)\.$/);
  if (match) return `وقت ${match[1]} أصبح ${ltr(match[2])}.`;

  match = value.match(/^Time for (.+)$/);
  if (match) return `وقت ${match[1]}`;

  match = value.match(/^(.+) removed from today\.(.*)$/);
  if (match) {
    const note = match[2].trim();
    const line = `أُزيل ${match[1]} من اليوم.`;
    return note ? `${line} ${translate(note, "ar")}` : line;
  }

  match = value.match(/^Can't load students from the sheet: (.+)$/);
  if (match) return `تعذر تحميل الطلاب من الكشف: ${translate(match[1], "ar")}`;

  match = value.match(/^(.+) failed \(([^)]+)\): (.+)\.$/);
  if (match) {
    const operation = lookup({
      "Time log append": "إضافة سجل الوقت",
      "Time log clear": "مسح سجل الوقت",
      "Time log read": "قراءة سجل الوقت",
      "Roster read": "قراءة قائمة الطلاب",
      "Fingerprint sheet append": "إضافة ورقة البصمات",
      "Fingerprint sheet read": "قراءة ورقة البصمات",
      "Attendance cell": "خلية الحضور",
      "Sheet append": "إضافة صف",
      "Sheet update": "تحديث الكشف",
      "Google request": "طلب غوغل",
    }, match[1]) || match[1];
    const reason = lookup({
      "log unavailable": "السجل غير متاح",
      "permission denied": "لا إذن",
      "protected range": "نطاق محمي",
      "the request failed": "فشل الطلب",
    }, match[3]) || match[3];
    return `${operation} فشلت (${ltr(match[2])}): ${reason}.`;
  }

  match = value.match(/^Sheet permission denied\. Share as Editor with (.+)$/);
  if (match) return `لا إذن على الكشف. شارك كمحرر مع ${ltr(match[1])}`;

  if (value.startsWith("Matched ")) {
    const rest = value.slice("Matched ".length);
    for (const [tail, label] of MATCH_TAILS) {
      if (rest.endsWith(tail) && rest.length > tail.length) {
        const name = rest.slice(0, rest.length - tail.length).trim();
        if (name) return `${AR.Matched} ${name} ${label}`;
      }
    }
    return `${AR.Matched} ${rest}`;
  }

  return "";
}

export function currentLang(): Language {
  try {
    return localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

/** Translate one visible string. Unknown text, including student names, is returned as given. */
export function translate(text: unknown, lang = currentLang()): string {
  const value = String(text ?? "");
  if (!value || lang !== "ar") return value;
  return lookup(AR, value) ?? (pattern(value) || value);
}

const PROFILE_LABELS = {
  "رقم الطالب": "Student number",
  "المرحلة الدراسية": "Grade level",
  "تاريخ الميلاد": "Date of birth",
  "ولي الأمر": "Guardian",
  "المدرسة": "School",
  "هاتف الطالب": "Student phone",
  "هاتف الأب": "Father’s phone",
  "هاتف الأم": "Mother’s phone",
  "هاتف المنزل": "Home phone",
  "الجزء الحالي": "Current juz",
  "الأجزاء المحفوظة سابقاً": "Previously memorized juz",
  "الجنس": "Gender",
  "الحالة": "Status",
  "تاريخ الانضمام": "Date joined",
  "ملاحظات": "Notes",
  "المجموعة": "Group",
  "الدورة": "Course",
  "تاريخ التسجيل": "Enrollment date",
};

const PROFILE_CHOICES: Readonly<Record<string, Labels | undefined>> = {
  "الجنس": { "ذكر": "Male", "أنثى": "Female" },
  "الحالة": { "نشط": "Active", "غير نشط": "Inactive", "متخرج": "Graduated", "موقوف": "Blocked" },
};

export function profileFieldLabel(label: string, lang = currentLang()) {
  return lang === "en" ? (lookup(PROFILE_LABELS, label) ?? label) : label;
}

export function profileFieldValue(field: ProfileField, lang = currentLang()) {
  if (field.kind === "flag") return translate(field.value, lang);
  const choices = lang === "en" && Object.hasOwn(PROFILE_CHOICES, field.label) ? PROFILE_CHOICES[field.label] : undefined;
  return (choices && lookup(choices, field.value)) ?? field.value;
}

export function currentFont(): Font {
  try {
    const id = localStorage.getItem(FONT_KEY);
    if (isFont(id)) return id;
  } catch {
    /* keep the default */
  }
  return "cairo";
}

export function setFont(id: unknown): Font {
  const next = isFont(id) ? id : "cairo";
  try {
    localStorage.setItem(FONT_KEY, next);
  } catch {
    /* the choice still applies for this view */
  }
  return next;
}

export function setLang(lang: unknown): Language {
  const next = lang === "ar" ? "ar" : "en";
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    /* the choice still applies for this view */
  }
  return next;
}
