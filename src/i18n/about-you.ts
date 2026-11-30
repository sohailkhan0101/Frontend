export const aboutYouMessages = {
  identityInUse: [
    "This identity number cannot be used. Check it or contact support.",
    "لا يمكن استخدام رقم الهوية هذا. تحقق منه أو تواصل مع الدعم.",
  ],
  selectSearch: ["Search…", "بحث…"],
  selectNoMatches: ["No matching options", "لا توجد خيارات مطابقة"],
  heightRange: [
    "Enter a height from 50 to 250 cm, with up to two decimal places.",
    "أدخل طولاً من 50 إلى 250 سم، بمنزلتين عشريتين كحد أقصى.",
  ],
  weightRange: [
    "Enter a weight from 20 to 300 kg, with up to two decimal places.",
    "أدخل وزناً من 20 إلى 300 كجم، بمنزلتين عشريتين كحد أقصى.",
  ],
  validBirthDate: [
    "Enter a valid date of birth that is not in the future.",
    "أدخل تاريخ ميلاد صحيحاً لا يقع في المستقبل.",
  ],
  passportFormat: [
    "Enter 4–20 letters or numbers for your passport.",
    "أدخل من 4 إلى 20 حرفاً أو رقماً لجواز السفر.",
  ],
  identityFormat: [
    "Enter the 10 digits on your National ID or Iqama.",
    "أدخل الأرقام العشرة للهوية الوطنية أو الإقامة.",
  ],
  savedReport: ["Saved report", "تقرير محفوظ"],
  loadingReportType: ["Loading report upload options…", "جارٍ تحميل خيارات رفع التقرير…"],
  workerReportTypeMissing: [
    "This report is missing from the registration upload list. Contact support if it is still missing after retrying.",
    "هذا التقرير غير موجود في قائمة مستندات التسجيل. تواصل مع الدعم إذا استمرت المشكلة بعد إعادة المحاولة.",
  ],
  reportTypeUnavailable: [
    "This report type is unavailable. Please try again later.",
    "نوع التقرير غير متاح. يرجى المحاولة لاحقاً.",
  ],
  reportFileInvalid: [
    "Choose a non-empty file in an allowed format and within the size limit.",
    "اختر ملفاً غير فارغ بصيغة مسموحة وضمن الحجم المحدد.",
  ],
  reportWillUpload: [
    "This report will be uploaded when you save.",
    "سيتم رفع هذا التقرير عند الحفظ.",
  ],
  reportExpiryRequired: [
    "Enter a valid expiry date for this report.",
    "أدخل تاريخ انتهاء صالحاً لهذا التقرير.",
  ],
  reportRequired: ["Upload a valid report.", "ارفع تقريراً صالحاً."],
  savingPersonal: [
    "Saving personal information…",
    "جارٍ حفظ المعلومات الشخصية…",
  ],
  savingIdentity: ["Saving identity details…", "جارٍ حفظ بيانات الهوية…"],
  savingReports: ["Uploading health reports…", "جارٍ رفع التقارير الصحية…"],
  savingHealth: ["Saving health information…", "جارٍ حفظ المعلومات الصحية…"],
  backToAccount: ["Back to my account", "العودة إلى حسابي"],
  checkField: ["Please check this field.", "يرجى التحقق من هذا الحقل."],
  aboutProgressPending: [
    "Your details are saved. Onboarding hasn’t confirmed this step is complete yet. Review your details and select Save and continue to check again.",
    "حُفظت بياناتك. لم يتأكد اكتمال هذه الخطوة بعد. راجع بياناتك ثم اختر «حفظ ومتابعة» للتحقق مجددًا.",
  ],
  aboutPartialSaved: [
    "Your completed saves have been kept. Please resolve the issue before continuing.",
    "تم الاحتفاظ بالبيانات التي حُفظت بنجاح. يرجى حل المشكلة قبل المتابعة.",
  ],
  aboutReconcile: [
    "The saved information may have changed. Reload and review it before saving again.",
    "قد تكون البيانات المحفوظة قد تغيرت. أعد تحميلها وراجعها قبل الحفظ مجدداً.",
  ],
  reloadSavedDetails: ["Reload saved details", "إعادة تحميل البيانات المحفوظة"],
  reloadSavedWarning: [
    "This replaces your current entries with the latest saved details. Unsaved entries and file selections will be cleared. Uploaded reports remain available in the saved report list.",
    "سيتم استبدال المدخلات الحالية بأحدث البيانات المحفوظة ومسح المدخلات والملفات غير المحفوظة. تبقى التقارير المرفوعة متاحة في قائمة التقارير المحفوظة.",
  ],
  identitySaved: [
    "Your identity details are saved. The full number is hidden for your privacy.",
    "تم حفظ بيانات هويتك. الرقم الكامل مخفي لحماية خصوصيتك.",
  ],
  editIdentity: ["Change identity details", "تغيير بيانات الهوية"],
  aboutSaved: [
    "Your personal, identity and health details are saved. You can continue to Work & skills.",
    "تم حفظ بياناتك الشخصية وبيانات الهوية والصحة. يمكنك المتابعة إلى العمل والمهارات.",
  ],
  saveAbout: ["Save my details", "حفظ بياناتي"],
  roleGuest: ["Guest Services", "خدمات الضيوف"],
  roleGuestDesc: [
    "Welcome guests and help them enjoy the event.",
    "استقبال الضيوف ومساعدتهم للاستمتاع بالفعالية.",
  ],
  roleLogistics: ["Event Logistics", "الخدمات اللوجستية للفعاليات"],
  roleLogisticsDesc: [
    "Support event setup and on-site coordination.",
    "دعم تجهيز الفعاليات والتنسيق في الموقع.",
  ],
  roleRegistration: ["Registration Assistant", "مساعد تسجيل"],
  roleRegistrationDesc: [
    "Help attendees check in and find their way.",
    "مساعدة الحضور في التسجيل والوصول إلى وجهتهم.",
  ],
} as const;
