import {
  questionSchema,
  type Format,
  type Blueprint,
} from "../../features/admin/forms/model";

function question(
  key: string,
  type: Format,
  en: string,
  ar: string,
  section: [string, string],
  required = false,
  choices: [string, string][] = [],
) {
  return questionSchema.parse({
    question_key: key,
    question_type: type,
    text_en: en,
    text_ar: ar,
    is_required: required,
    section_title_en: section[0],
    section_title_ar: section[1],
    options: choices.map(([label_en, label_ar], index) => ({
      option_key: key + "-" + index,
      value_code: String(index),
      label_en,
      label_ar,
    })),
  });
}
const experience: [string, string] = [
  "Event experience",
  "الخبرة في الفعاليات",
];
const preferences: [string, string] = [
  "Working on site",
  "العمل في موقع الفعالية",
];
export const sampleRoleBlueprint: Blueprint = {
  title_en: "Event team questionnaire",
  title_ar: "استبيان فريق الفعالية",
  instructions_en:
    "Tell us about your experience and the tasks you enjoy on an event day.",
  instructions_ar: "حدّثنا عن خبرتك والمهام التي تفضلها في يوم الفعالية.",
  questions: [
    question(
      "events",
      "integer",
      "How many events have you worked at?",
      "كم فعالية سبق لك العمل فيها؟",
      experience,
      true,
    ),
    question(
      "event-type",
      "single_select",
      "Which event setting do you know best?",
      "أي نوع من الفعاليات تعرفه أكثر؟",
      experience,
      false,
      [
        ["Exhibitions", "المعارض"],
        ["Festivals", "المهرجانات"],
        ["Conferences", "المؤتمرات"],
        ["This is my first event", "هذه أول فعالية لي"],
      ],
    ),
    question(
      "teamwork",
      "paragraph",
      "Describe a time you helped a team solve a problem.",
      "صف موقفًا ساعدت فيه فريقًا على حل مشكلة.",
      experience,
    ),
    question(
      "equipment",
      "multi_select",
      "Which tools have you used during an event?",
      "ما الأدوات التي استخدمتها أثناء العمل في فعالية؟",
      experience,
      false,
      [
        ["Handheld radio", "جهاز اتصال لاسلكي"],
        ["Ticket scanner", "جهاز مسح التذاكر"],
        ["Guest registration tablet", "جهاز لوحي لتسجيل الزوار"],
      ],
    ),
    question(
      "tasks",
      "multi_select",
      "Which tasks would you like to handle?",
      "ما المهام التي تود القيام بها؟",
      preferences,
      true,
      [
        ["Guest check-in", "تسجيل الزوار"],
        ["Stage coordination", "تنسيق المسرح"],
        ["Wayfinding", "إرشاد الزوار"],
        ["Venue setup", "تجهيز الموقع"],
      ],
    ),
    question(
      "briefing",
      "boolean",
      "Can you attend a team briefing before your shift?",
      "هل يمكنك حضور اجتماع الفريق قبل ورديتك؟",
      preferences,
    ),
    question(
      "availability",
      "date",
      "When could you attend your first briefing?",
      "متى يمكنك حضور اجتماعك الأول؟",
      preferences,
    ),
    question(
      "entrance-change",
      "paragraph",
      "A venue entrance closes during your shift. How would you help arriving guests?",
      "أُغلق أحد مداخل الموقع أثناء ورديتك. كيف ستساعد الزوار القادمين؟",
      preferences,
    ),
    question(
      "notes",
      "short_text",
      "What would help you prepare for your first shift?",
      "ما الذي يساعدك على الاستعداد لورديتك الأولى؟",
      preferences,
    ),
  ],
  groups: [],
  eligibility: [],
};
