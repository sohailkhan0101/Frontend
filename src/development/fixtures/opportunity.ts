import type { discoveryApi } from "../../api/discovery.api";

function named(id: string, name_en: string, name_ar: string) {
  return { id, name_en, name_ar };
}

const role = named("crew", "General Event Crew", "طاقم الفعالية");
const event = named(
  "crafts",
  "Desert Craft Festival",
  "مهرجان الحرف الصحراوية",
);

export const sampleOpportunity = {
  id: "preview-desert-crew",
  title_en: role.name_en + " | " + event.name_en,
  title_ar: role.name_ar + " | " + event.name_ar,
  role,
  event,
  category: named("operations", "Event Operations", "عمليات الفعاليات"),
  subcategory: named("guest-services", "Guest Services", "خدمات الزوار"),
  event_type: named("corporate", "Corporate Events", "فعاليات الشركات"),
  country: named("sa", "Saudi Arabia", "المملكة العربية السعودية"),
  city: named("riyadh", "Riyadh", "الرياض"),
  region: named("riyadh-region", "Riyadh Region", "منطقة الرياض"),
  venue_name_en: "Crafts Village",
  venue_name_ar: "قرية الحرف",
  location_details_en:
    "Meet the crew lead at Gate B, beside the pottery courtyard.",
  location_details_ar: "قابل مشرف الفريق عند البوابة ب بجوار ساحة الفخار.",
  overview_en:
    "For two days, the lanes of Crafts Village become working studios. Weavers, potters and woodcarvers from across Saudi Arabia demonstrate their craft while visitors move between workshops and the evening market.\n\nAs part of the event crew, you’ll prepare the site before opening and help guests find their way throughout the day. At handover, brief the incoming crew on workshop queues, accessibility requests and any changes to the programme.",
  overview_ar:
    "على مدار يومين تتحول ممرات قرية الحرف إلى ورش حية يستعرض فيها النساجون والخزافون والنحاتون أعمالهم. يتنقل الزوار بين الورش والسوق المسائي.\n\nستشارك في تجهيز الموقع قبل الافتتاح وإرشاد الزوار خلال اليوم. عند تبديل الوردية أطلع الفريق التالي على طوابير الورش وطلبات تسهيل الوصول وتغييرات البرنامج.",
  responsibilities_en:
    "• Set out workshop signs and check that visitor routes are clear before opening.\n• Welcome guests, explain the programme and direct groups to available demonstrations.\n• Coordinate queue changes with workshop hosts over the radio.\n• Record lost property and hand outstanding requests to the evening lead.",
  responsibilities_ar:
    "• ضع لوحات الورش وتأكد من خلو الممرات قبل الافتتاح.\n• رحّب بالزوار وعرّفهم بالبرنامج وأرشد المجموعات إلى العروض المتاحة.\n• نسّق تنظيم الطوابير مع مشرفي الورش عبر اللاسلكي.\n• سجّل المفقودات وسلّم الطلبات المتبقية إلى مشرف المساء.",
  required_abilities_en:
    "• Give clear directions in a busy outdoor setting.\n• Follow radio instructions and stay calm when queues build.\n• Work closely with hosts, security and the accessibility team.",
  required_abilities_ar:
    "• تقديم إرشادات واضحة في موقع خارجي مزدحم.\n• اتباع تعليمات اللاسلكي والتصرف بهدوء عند الازدحام.\n• التعاون مع المضيفين والأمن وفريق تسهيل الوصول.",
  preferred_candidate_en:
    "• Experience welcoming guests at exhibitions, markets or festivals.\n• An interest in Saudi crafts and a patient approach to visitor questions.",
  preferred_candidate_ar:
    "• خبرة في استقبال زوار المعارض أو الأسواق أو المهرجانات.\n• اهتمام بالحرف السعودية وصبر في الإجابة عن أسئلة الزوار.",
  additional_requirements_en:
    "• Attend the briefing before your assigned shift.\n• Wear comfortable closed shoes for the outdoor walkways.",
  additional_requirements_ar:
    "• احضر الإحاطة قبل ورديتك.\n• ارتدِ حذاءً مغلقاً ومريحاً للممرات الخارجية.",
  credential_requirements_en:
    "Bring a valid government-issued ID for crew check-in. A customer service certificate is welcome.",
  credential_requirements_ar:
    "أحضر هوية رسمية سارية لتسجيل دخول الفريق. يُرحّب بشهادة في خدمة العملاء.",
  skills: [
    named("communication", "Professional communication", "التواصل المهني"),
    named("punctuality", "Punctuality", "الالتزام بالمواعيد"),
    named("teamwork", "Teamwork", "العمل الجماعي"),
  ],
  minimum_experience_years: 0,
  maximum_experience_years: 15,
  experience_level: named("early", "Early Career", "بداية المسار المهني"),
  nationalities: [],
  gender_is_strict: false,
  nationality_is_strict: false,
  timezone: "Asia/Riyadh",
  schedule_mode: "shift_based",
  applications_are_open: true,
  application_deadline_at: "2027-01-19T15:00:00+03:00",
  compensation: {
    amount: "450.00",
    basis: "per_shift",
    currency: { code: "SAR", name_en: "Saudi Riyal", name_ar: "ريال سعودي" },
  },
  shifts: [
    named("day", "Day crew", "الفريق النهاري"),
    named("evening", "Evening crew", "الفريق المسائي"),
  ].map((shift, index) => ({
    ...shift,
    occurrences: [20, 21].map((day) => ({
      id: shift.id + "-" + day,
      starts_at: `2027-01-${day}T${index ? "17" : "10"}:00:00+03:00`,
      ends_at: `2027-01-${day}T${index ? "23" : "16"}:00:00+03:00`,
      headcount_required: index ? 3 : 1,
      break_minutes: 30,
      status: "scheduled",
    })),
  })),
} satisfies Awaited<ReturnType<typeof discoveryApi.job>>;
