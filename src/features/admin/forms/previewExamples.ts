import {
  blankBlueprint,
  importQuestion,
  newQuestion,
  type BankDetail,
  type Blueprint,
  type FormDetail,
  type Option,
  type Question,
} from "./model";
import type { Answers } from "./rules";

type BilingualText = readonly [string, string];

function question(
  text: BilingualText,
  section: BilingualText,
  fields: Partial<Question>,
): Question {
  return {
    ...newQuestion(),
    text_en: text[0],
    text_ar: text[1],
    section_title_en: section[0],
    section_title_ar: section[1],
    ...fields,
  };
}
function option(
  label_en: string,
  label_ar: string,
  value_code: string,
): Option {
  return { option_key: crypto.randomUUID(), label_en, label_ar, value_code };
}
function example(
  name: BilingualText,
  instructions: BilingualText,
  fields: Pick<FormDetail, "status" | "usage_scope">,
  content: Partial<Blueprint>,
  answers: Answers,
) {
  const form: FormDetail = {
    ...fields,
    id: crypto.randomUUID(),
    version_id: crypto.randomUUID(),
    row_version: 1,
    version_number: 1,
    name_en: name[0],
    name_ar: name[1],
    blueprint: {
      ...blankBlueprint,
      title_en: name[0],
      title_ar: name[1],
      instructions_en: instructions[0],
      instructions_ar: instructions[1],
      ...content,
    },
    settings: {
      row_version: 1,
      name_en: name[0],
      name_ar: name[1],
      is_reusable: true,
      is_active: true,
    },
  };
  return { form, answers };
}

export function createFormExamples(eveningBankQuestion: BankDetail) {
  const availability = ["Availability", "التفرغ"] as const;
  const logistics = [
    "Travel home after the shift",
    "العودة إلى المنزل بعد الوردية",
  ] as const;
  const evening = {
    ...importQuestion(eveningBankQuestion),
    is_required: true,
    section_title_en: availability[0],
    section_title_ar: availability[1],
    help_en: "Evening shifts normally finish by 11 pm.",
    help_ar: "تنتهي الورديات المسائية عادةً بحلول الساعة الحادية عشرة مساءً.",
  };
  const eveningFollowUps = crypto.randomUUID();
  const start = question(
    ["What is your first available date?", "ما أول تاريخ يمكنك العمل فيه؟"],
    availability,
    {
      question_type: "date",
      visibility_group: eveningFollowUps,
      is_required: true,
    },
  );
  const transport = question(
    [
      "How will you get home after the shift?",
      "كيف ستعود إلى المنزل بعد الوردية؟",
    ],
    logistics,
    {
      question_type: "single_select",
      is_required: true,
      visibility_group: eveningFollowUps,
      options: [
        option("Own transport", "مواصلات خاصة", "own"),
        option("Public transport", "النقل العام", "public"),
        option("Need a lift", "أحتاج إلى توصيلة", "lift"),
      ],
    },
  );

  const experience = ["Technical experience", "الخبرة التقنية"] as const;
  const certification = ["Safety training", "تدريب السلامة"] as const;
  const years = question(
    [
      "How many years have you worked on live sound?",
      "كم سنة عملت في الصوت المباشر؟",
    ],
    experience,
    {
      question_type: "integer",
      is_required: true,
      validation_rules: { minimum: 0, maximum: 40 },
      help_en: "Count full years of paid or volunteer work.",
      help_ar: "احسب سنوات العمل الكاملة، سواء كان العمل مدفوعًا أو تطوعيًا.",
    },
  );
  const mixers = question(
    [
      "Which equipment can you set up independently?",
      "ما المعدات التي يمكنك إعدادها بشكل مستقل؟",
    ],
    experience,
    {
      question_type: "multi_select",
      is_required: true,
      validation_rules: { min_items: 1, max_items: 3 },
      options: [
        option("Digital mixer", "مازج رقمي", "mixer"),
        option("Wireless microphones", "ميكروفونات لاسلكية", "mics"),
        option("Stage monitors", "سماعات مراقبة المسرح", "monitors"),
      ],
    },
  );
  const backup = question(
    [
      "Describe a sound issue you resolved on site.",
      "صف مشكلة صوتية حللتها في الموقع.",
    ],
    experience,
    {
      question_type: "paragraph",
      validation_rules: { max_length: 400 },
    },
  );
  const trained = question(
    [
      "Have you completed electrical safety training?",
      "هل أكملت تدريب السلامة الكهربائية؟",
    ],
    certification,
    {
      question_type: "boolean",
      is_required: true,
    },
  );
  const certificateGroup = crypto.randomUUID();
  const certificate = question(
    ["Upload your training certificate.", "ارفع شهادة التدريب."],
    certification,
    {
      question_type: "file",
      is_sensitive: true,
      visibility_group: certificateGroup,
      validation_rules: { max_items: 1 },
      help_en:
        "Use a current certificate showing your name and the course date.",
      help_ar: "استخدم شهادة حديثة تحمل اسمك وتاريخ الدورة.",
    },
  );
  const preferenceGroup = crypto.randomUUID();

  const languages = ["Visitor support", "دعم الزوار"] as const;
  const greeting = question(
    [
      "Which languages can you use to assist visitors?",
      "ما اللغات التي يمكنك استخدامها لمساعدة الزوار؟",
    ],
    languages,
    {
      question_type: "multi_select",
      is_required: true,
      validation_rules: { min_items: 1 },
      options: [
        option("Arabic", "العربية", "arabic"),
        option("English", "الإنجليزية", "english"),
        option("Urdu", "الأردية", "urdu"),
      ],
    },
  );
  const confidence = question(
    [
      "How confident are you giving directions in a busy venue?",
      "ما مدى ثقتك في إعطاء التوجيهات في موقع مزدحم؟",
    ],
    languages,
    {
      question_type: "single_select",
      is_required: true,
      options: [
        option("Very confident", "واثق جدًا", "very"),
        option("Somewhat confident", "واثق إلى حد ما", "some"),
        option("I would need guidance", "أحتاج إلى إرشاد", "guidance"),
      ],
    },
  );
  const exampleReply = question(
    [
      "How would you help a visitor who cannot find their entrance?",
      "كيف ستساعد زائرًا لا يجد مدخل المكان؟",
    ],
    languages,
    {
      question_type: "paragraph",
      is_required: true,
      validation_rules: { max_length: 350 },
    },
  );

  return [
    example(
      ["Shift availability", "التفرغ للورديات"],
      [
        "Tell us when you can start and whether you can work evenings.",
        "أخبرنا بموعد بدء العمل وما إذا كنت تستطيع العمل مساءً.",
      ],
      { status: "published", usage_scope: "both" },
      {
        questions: [evening, start, transport],
        groups: [
          {
            key: eveningFollowUps,
            match_mode: "all",
            conditions: [
              {
                source_key: evening.question_key,
                operator: "equals",
                comparison_value: true,
              },
            ],
          },
        ],
      },
      {
        [evening.question_key]: true,
        [start.question_key]: "2030-04-12",
        [transport.question_key]: [transport.options[0].option_key],
      },
    ),
    example(
      ["AV technician experience", "خبرة فني الصوت والصورة"],
      [
        "Tell us about your live sound experience and any current safety training.",
        "أخبرنا عن خبرتك في الصوت المباشر وأي تدريب حالي على السلامة.",
      ],
      { status: "published", usage_scope: "role" },
      {
        questions: [years, mixers, backup, trained, certificate],
        groups: [
          {
            key: certificateGroup,
            match_mode: "all",
            conditions: [
              {
                source_key: trained.question_key,
                operator: "equals",
                comparison_value: true,
              },
            ],
          },
          {
            key: preferenceGroup,
            match_mode: "all",
            conditions: [
              {
                source_key: years.question_key,
                operator: "gte",
                comparison_value: 2,
              },
            ],
          },
        ],
        eligibility: [
          {
            group: preferenceGroup,
            is_strict: false,
            failure_message_en:
              "Two years of live sound experience is preferred.",
            failure_message_ar: "يُفضّل وجود سنتين من الخبرة في الصوت المباشر.",
          },
        ],
      },
      {
        [years.question_key]: 3,
        [mixers.question_key]: mixers.options
          .slice(0, 2)
          .map((choice) => choice.option_key),
        [backup.question_key]:
          "I moved the presenter to a spare wireless channel and checked the sound during the next break.",
        [trained.question_key]: true,
      },
    ),
    example(
      ["Guest services language skills", "المهارات اللغوية لخدمات الزوار"],
      [
        "Choose the languages you can use with visitors and tell us how you would assist them.",
        "اختر اللغات التي يمكنك استخدامها مع الزوار واشرح كيف ستساعدهم.",
      ],
      { status: "draft", usage_scope: "job" },
      { questions: [greeting, confidence, exampleReply] },
      {
        [greeting.question_key]: greeting.options
          .slice(0, 2)
          .map((choice) => choice.option_key),
        [confidence.question_key]: [confidence.options[0].option_key],
        [exampleReply.question_key]:
          "I would check the entrance shown on their ticket and point out the nearest signs.",
      },
    ),
  ];
}
