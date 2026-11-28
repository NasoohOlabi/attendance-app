const LANG_KEY = "attendance.lang";
const FONT_KEY = "attendance.font";
const FONTS = ["cairo", "tajawal", "plex", "naskh"];

/** English source strings. Arabic is the only other language. Names are never keys. */
const AR = {
  Search: "بحث",
  Dashboard: "لوحة المعلومات",
  "Attendance trends": "إحصاءات الحضور",
  Back: "رجوع",
  "No attendance history yet.": "لا يوجد سجل حضور بعد.",
  "Software update": "تحديث التطبيق",
  "Try again": "حاول مرة أخرى",
  "Update check failed.": "تعذّر التحقق من وجود تحديث.",
  "Scanner program": "برنامج الماسح",
  "Bouty: attendance synced.": "البوطي: تمت مزامنة الحضور.",
  "Bouty settings could not be read.": "تعذّرت قراءة إعدادات البوطي.",
  "Bouty account could not be opened.": "تعذّر فتح حساب البوطي.",
  "Updates are available in installed builds.": "تتوفر التحديثات في النسخ المثبّتة.",
  "That student is not on today's list.": "هذا الطالب غير موجود في قائمة اليوم.",
  "Bouty is signing out.": "جارٍ تسجيل الخروج من البوطي.",
  "Bouty account changed.": "تغيّر حساب البوطي.",
  "Manual attendance overrides": "تحديد بيانات الحضور يدوياً",
  "Bouty finds attendance days and student enrolments automatically.": "يحدد البوطي أيام الحضور وتسجيلات الطلاب تلقائياً.",
  "Usually leave these empty. A manual override is used only when both a student link and a date are listed here. Otherwise Bouty finds the attendance details automatically.": "اترك هذه القوائم فارغة عادةً. تُستخدم البيانات اليدوية فقط عند إضافة ربط الطالب والتاريخ معاً هنا. وإلا يحدد البوطي تفاصيل الحضور تلقائياً.",
  "Attendance dates": "تواريخ الحضور",
  "Link a Damascus date to an existing Bouty attendance day ID. This does not create a day. Keep dates while their attendance is waiting to sync.": "اربط التاريخ بتوقيت دمشق بمعرف يوم حضور موجود في البوطي. هذا لا ينشئ يوماً جديداً. احتفظ بالتواريخ ما دام حضورها بانتظار المزامنة.",
  "Add date": "إضافة تاريخ",
  "Student links": "ربط الطلاب",
  "Link a student ID to their active Bouty enrolment ID. The enrolment ID identifies their registration, not the student.": "اربط معرف الطالب بمعرف تسجيله النشط في البوطي. معرف التسجيل يخص تسجيل الطالب وليس معرف الطالب نفسه.",
  "Add student link": "إضافة ربط طالب",
  "Attendance status codes": "رموز حالة الحضور",
  "Used with manual overrides. Keep the defaults unless your Bouty administrator gives you different codes.": "تُستخدم مع البيانات اليدوية. احتفظ بالقيم الافتراضية ما لم يزودك مسؤول البوطي برموز مختلفة.",
  "Present code": "رمز الحضور",
  "Absent code": "رمز الغياب",
  "Save overrides": "حفظ البيانات اليدوية",
  "Date in Damascus": "التاريخ بتوقيت دمشق",
  "Attendance day ID": "معرف يوم الحضور",
  "Student ID": "معرف الطالب",
  "Enrolment ID": "معرف التسجيل",
  "Remove": "إزالة",
  "Each attendance date can only be listed once.": "يمكن إضافة كل تاريخ حضور مرة واحدة فقط.",
  Version: "\u0627\u0644\u0625\u0635\u062f\u0627\u0631",
  Attendance: "الحضور",
  Settings: "الإعدادات",
  "Test mode": "وضع التجربة",
  "Test mode · Attendance stays on this device": "وضع التجربة · يُحفظ الحضور على هذا الجهاز فقط",
  "Test attendance appears only on this device, in Today and Dashboard. Turning test mode off or closing the app discards practice marks and fingerprint changes.":
    "يظهر الحضور التجريبي على هذا الجهاز فقط، في قائمة اليوم ولوحة المعلومات. عند إيقاف وضع التجربة أو إغلاق التطبيق، تُلغى تسجيلات الحضور التجريبية وتغييرات البصمات.",
  "Attendance recorded in test mode.": "سُجّل الحضور في وضع التجربة.",
  "Finish or discard the current enrollment before starting test mode.": "أكمل تسجيل البصمة الحالية أو ألغِه قبل بدء وضع التجربة.",
  "Changing test mode. Wait for the scanner to finish.": "جارٍ تبديل وضع التجربة. انتظر حتى ينتهي الماسح.",
  "Exit test mode to change these settings.": "أوقف وضع التجربة لتعديل هذه الإعدادات.",
  "Open Settings to change test mode.": "افتح الإعدادات لتبديل وضع التجربة.",
  "Sign in to Bouty before starting test mode.": "سجّل الدخول إلى البوطي قبل بدء وضع التجربة.",
  "Could not change test mode.": "تعذّر تبديل وضع التجربة.",
  "Remove this student from today's test attendance.": "إزالة الطالب من قائمة الحضور التجريبي لهذا اليوم.",
  "Place a finger": "ضع إصبعاً",
  Listening: "يستمع",
  "One moment": "لحظة",
  "Place your finger": "ضع إصبعك",
  "Hold still": "ابقَ ثابتاً",
  Today: "اليوم",
  "Here today": "الحاضرون اليوم",
  "Loading the sheet": "جارٍ تحميل الكشف",
  "No one yet": "لا أحد بعد",
  Undo: "تراجع",
  "Last match": "آخر تطابق",
  "Phone number is missing": "رقم الهاتف مفقود",
  "Contact phone number": "رقم هاتف للتواصل",
  "Save number": "حفظ الرقم",
  "Enter a valid phone number.": "أدخل رقم هاتف صالحاً.",
  "Could not save the phone number. Try again.": "تعذّر حفظ رقم الهاتف. حاول مرة أخرى.",
  "Bouty rejected the phone number. Check it and try again.": "رفض البوطي رقم الهاتف. تحقّق منه وحاول مرة أخرى.",
  "Bouty rejected the student profile. Review it in Bouty.": "رفض البوطي بيانات الطالب. راجعها في البوطي.",
  "Bouty did not confirm the phone number.": "لم يؤكّد البوطي حفظ رقم الهاتف.",
  "Scan this student again to save a phone number.": "أعد مسح بصمة هذا الطالب لحفظ رقم الهاتف.",
  Skip: "تخطي",
  Done: "تم",
  "New fingerprint": "بصمة جديدة",
  "Choose who this print belongs to.": "اختر صاحب هذه البصمة.",
  "Choose who this scan belongs to.": "اختر صاحب هذه المسحة.",
  Rescan: "أعد المسح",
  "Add more scans": "أضف مسحات",
  "Search students": "ابحث عن الطلاب",
  "Type a name": "اكتب اسماً",
  "No matching students": "لا طلاب مطابقين",
  "Service account path, spreadsheet, gid, and scanner.":
    "مسار حساب الخدمة، والجدول، والمعرّف، والماسح.",
  "Service account JSON": "ملف حساب الخدمة",
  "Google account, spreadsheet, gid, and scanner.": "حساب Google والجدول ومعرّف الورقة والماسح.",
  "Bouty account, Pages sheet, and scanner.": "حساب البوطي وجدول الصفحات والماسح.",
  "Google sheet": "كشف غوغل",
  General: "عام",
  "Attendance destination": "وجهة تسجيل الحضور",
  "Daily sheet changes are waiting.": "تغييرات جدول الحضور اليومي بانتظار المزامنة.",
  "Daily attendance sheet": "جدول الحضور اليومي",
  "Bouty website": "موقع البوطي",
  "Pages spreadsheet id": "معرّف جدول الصفحات",
  "Attendance log gid": "معرّف ورقة سجل الحضور",
  "Fingerprint sheet gid": "معرّف ورقة البصمات",
  Bouty: "البوطي",
  "Bouty username": "اسم مستخدم البوطي",
  "Bouty password": "كلمة مرور البوطي",
  "Bouty attendance settings": "إعدادات حضور البوطي",
  "Advanced Bouty settings": "إعدادات البوطي المتقدمة",
  "Save Bouty settings": "حفظ إعدادات البوطي",
  "Fingerprints are not sent to Bouty.": "لا تُرسل البصمات إلى البوطي.",
  "Set each date to its existing attendance day ID and map each roster ID to its enrolment ID. Keep earlier dates until their queued scans are sent.": "أدخل معرّف يوم الحضور لكل تاريخ، واربط معرّف كل طالب بمعرّف تسجيله. احتفظ بالتواريخ السابقة حتى تُرسل سجلاتها المعلقة.",
  "Bouty account saved.": "حُفظ حساب البوطي.",
  "Bouty is not configured.": "لم تُضبط إعدادات البوطي.",
  "Bouty: attendance is waiting to sync.": "البوطي: الحضور بانتظار المزامنة.",
  "Bouty: an attendance day or student mapping is missing.": "البوطي: ينقص يوم الحضور أو ربط الطالب.",
  "Bouty: sign in to sync attendance.": "البوطي: سجّل الدخول لمزامنة الحضور.",
  "Bouty: attendance could not be queued.": "البوطي: تعذّر حفظ الحضور للمزامنة.",
  "Bouty attendance day is missing or ambiguous.": "البوطي: يوم الحضور غير موجود أو غير محدد بوضوح.",
  "Bouty has no attendance day for this date.": "البوطي: لا يوجد يوم حضور لهذا التاريخ.",
  "Bouty has no group sessions for this attendance day. Add the groups in Bouty to sync queued marks.": "البوطي: لا توجد جلسات مجموعات لهذا اليوم. أضف المجموعات في البوطي لمزامنة سجلات الحضور المعلّقة.",
  "Bouty connection failed.": "تعذّر الاتصال بالبوطي.",
  "Bouty could not verify the sign-in.": "تعذّر التحقق من تسجيل الدخول إلى البوطي.",
  "Bouty login failed.": "تعذّر تسجيل الدخول إلى البوطي.",
  "Browse Bouty students": "تصفّح طلاب البوطي",
  "Connect to Bouty to save the student list for offline use.": "اتصل بالبوطي لحفظ قائمة الطلاب للاستخدام دون إنترنت.",
  "Showing saved Bouty students.": "تُعرض قائمة طلاب البوطي المحفوظة.",
  "Sign in to Bouty": "تسجيل الدخول إلى البوطي",
  "Signed in to Bouty": "تم تسجيل الدخول إلى البوطي",
  "Signed out of Bouty": "تم تسجيل الخروج من البوطي",
  "Sign out": "تسجيل الخروج",
  "Bouty account and scanner.": "حساب البوطي والماسح.",
  "Loading attendance": "جارٍ تحميل الحضور",
  "Recorded on this device": "مسجّل على هذا الجهاز",
  "Attendance queued for Bouty.": "الحضور بانتظار المزامنة مع البوطي.",
  "Bouty: sign in to record attendance.": "البوطي: سجّل الدخول لتسجيل الحضور.",
  "Set this student's attendance to Absent on Bouty.": "تسجيل غياب هذا الطالب في البوطي.",
  "Remove one student's fingerprints from this computer.": "احذف بصمات طالب من هذا الجهاز.",
  "Remove this student's saved fingerprints from this computer.": "احذف بصمات هذا الطالب المحفوظة على هذا الجهاز.",
  "Remove all saved fingerprints from this computer.": "احذف جميع البصمات المحفوظة على هذا الجهاز.",
  "Type a name or student number": "اكتب الاسم أو رقم الطالب",
  "Student details": "بيانات الطالب",
  Previous: "السابق",
  Next: "التالي",
  Refresh: "تحديث",
  Close: "إغلاق",
  "Bouty enrolment is not in the attendance day.": "البوطي: تسجيل الطالب غير موجود في يوم الحضور.",
  "Bouty student identity is missing or ambiguous.": "البوطي: تعذّر تحديد هوية الطالب بشكل واضح.",
  "Bouty active enrolment is missing or ambiguous.": "البوطي: التسجيل النشط للطالب غير موجود أو غير محدد بوضوح.",
  "Bouty needs the student's name to identify the enrolment.": "البوطي: يلزم اسم الطالب لتحديد تسجيله.",
  "Bouty search is ambiguous.": "البوطي: نتائج البحث كثيرة ولا تحدد الطالب بوضوح.",
  "Bouty student information is unavailable.": "تعذّر تحميل معلومات الطالب من البوطي.",
  "Loading Bouty student information…": "جارٍ تحميل معلومات الطالب من البوطي…",
  "Search Bouty for the student.": "ابحث عن الطالب في البوطي.",
  "Searching Bouty…": "جارٍ البحث في البوطي…",
  "Type at least two characters to search Bouty.": "أدخل حرفين على الأقل للبحث في البوطي.",
  "Bouty: sign in to look up students.": "البوطي: سجّل الدخول للبحث عن الطلاب.",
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
  Delete: "حذف",
  "Delete this student's fingerprints?": "حذف بصمات هذا الطالب؟",
  "This student's prints are removed from this computer and the fingerprints sheet. Attendance is not changed.":
    "تُحذف بصمات هذا الطالب من هذا الجهاز ومن ورقة البصمات. كشف الحضور لا يتغير.",
  "Prints deleted.": "حُذفت البصمات.",
  "The fingerprint sheet was not cleared. Prints on this computer were kept.":
    "لم تُمسح ورقة البصمات. بقيت البصمات على هذا الجهاز.",
  "Check for updates": "\u062a\u062d\u0642\u0642 \u0645\u0646 \u0627\u0644\u062a\u062d\u062f\u064a\u062b\u0627\u062a",
  "Update track": "مسار التحديث",
  Stable: "مستقر",
  Nightly: "ليلي",
  "Nightly receives pre-release builds first.": "المسار الليلي يستقبل الإصدارات التجريبية أولاً.",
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
  "This student has no Bouty ID.": "لا يوجد معرف البوطي لهذا الطالب.",
  "Today's cell is cleared. The time logged for today is removed. Other days stay.":
    "تُمسح خلية اليوم، ويُحذف وقت اليوم من السجل. بقية الأيام تبقى.",
  Remove: "إزالة",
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
};

const MATCH_TAILS = Object.keys(AR)
  .filter((key) => key.length > 12)
  .sort((a, b) => b.length - a.length);

function ltr(value) {
  return `\u2066${value}\u2069`;
}

function prints(n) {
  const count = Number(n);
  if (count === 1) return "بصمة واحدة";
  if (count === 2) return "بصمتان";
  if (count >= 3 && count <= 10) return `${count} بصمات`;
  return `${count} بصمة`;
}

function scans(n) {
  const count = Number(n);
  if (count === 1) return "مسحة واحدة";
  if (count === 2) return "مسحتان";
  if (count >= 3 && count <= 10) return `${count} مسحات`;
  return `${count} مسحة`;
}

function pattern(value) {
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
    const operation = {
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
    }[match[1]] || match[1];
    const reason = {
      "log unavailable": "السجل غير متاح",
      "permission denied": "لا إذن",
      "protected range": "نطاق محمي",
      "the request failed": "فشل الطلب",
    }[match[3]] || match[3];
    return `${operation} فشلت (${ltr(match[2])}): ${reason}.`;
  }

  match = value.match(/^Sheet permission denied\. Share as Editor with (.+)$/);
  if (match) return `لا إذن على الكشف. شارك كمحرر مع ${ltr(match[1])}`;

  if (value.startsWith("Matched ")) {
    const rest = value.slice("Matched ".length);
    for (const tail of MATCH_TAILS) {
      if (rest.endsWith(tail) && rest.length > tail.length) {
        const name = rest.slice(0, rest.length - tail.length).trim();
        if (name) return `${AR.Matched} ${name} ${AR[tail]}`;
      }
    }
    return `${AR.Matched} ${rest}`;
  }

  return "";
}

export function currentLang() {
  try {
    return localStorage.getItem(LANG_KEY) === "ar" ? "ar" : "en";
  } catch {
    return "en";
  }
}

/** Translate one visible string. Unknown text, including student names, is returned as given. */
export function translate(text, lang = currentLang()) {
  const value = String(text ?? "");
  if (!value || lang !== "ar") return value;
  if (Object.prototype.hasOwnProperty.call(AR, value)) return AR[value];
  return pattern(value) || value;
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

const PROFILE_CHOICES = {
  "الجنس": { "ذكر": "Male", "أنثى": "Female" },
  "الحالة": { "نشط": "Active", "غير نشط": "Inactive", "متخرج": "Graduated", "موقوف": "Blocked" },
};

export function profileFieldLabel(label, lang = currentLang()) {
  return lang === "en" && Object.hasOwn(PROFILE_LABELS, label) ? PROFILE_LABELS[label] : label;
}

export function profileFieldValue(field, lang = currentLang()) {
  if (field.kind === "flag") return translate(field.value, lang);
  const choices = Object.hasOwn(PROFILE_CHOICES, field.label) ? PROFILE_CHOICES[field.label] : {};
  if (lang === "en" && Object.hasOwn(choices, field.value)) return choices[field.value];
  return field.value;
}

export function applyDom() {
  const lang = currentLang();
  document.documentElement.lang = lang === "ar" ? "ar" : "en";
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  for (const el of document.querySelectorAll("[data-i18n]")) {
    el.textContent = translate(el.getAttribute("data-i18n"), lang);
  }
  for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
    el.placeholder = translate(el.getAttribute("data-i18n-placeholder"), lang);
  }
  for (const el of document.querySelectorAll("[data-i18n-aria]")) {
    el.setAttribute("aria-label", translate(el.getAttribute("data-i18n-aria"), lang));
  }
  for (const el of document.querySelectorAll("[data-i18n-alt]")) {
    el.alt = translate(el.getAttribute("data-i18n-alt"), lang);
  }
  for (const button of document.querySelectorAll("[data-lang]")) {
    button.setAttribute("aria-pressed", button.dataset.lang === lang ? "true" : "false");
  }
  applyFont();
}

export function currentFont() {
  try {
    const id = localStorage.getItem(FONT_KEY);
    if (FONTS.includes(id)) return id;
  } catch {
    /* keep the default */
  }
  return "cairo";
}

export function applyFont() {
  const id = currentFont();
  document.documentElement.dataset.font = id;
  for (const button of document.querySelectorAll("[data-font]")) {
    button.setAttribute("aria-pressed", button.dataset.font === id ? "true" : "false");
  }
}

export function setFont(id) {
  const next = FONTS.includes(id) ? id : "cairo";
  try {
    localStorage.setItem(FONT_KEY, next);
  } catch {
    /* the choice still applies for this view */
  }
  applyFont();
  return next;
}

export function setLang(lang) {
  const next = lang === "ar" ? "ar" : "en";
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    /* the choice still applies for this view */
  }
  applyDom();
  return next;
}
