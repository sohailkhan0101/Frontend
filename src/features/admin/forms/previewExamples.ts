import {
  blankBlueprint,
  importQuestion,
  newQuestion,
  type BankDetail,
  type Blueprint,
  type Category,
  type FormDetail,
  type Option,
  type Question,
  type Scope,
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

function createFormExamples(eveningBankQuestion: BankDetail) {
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

export function createFormsFixtures() {
  function category(
    name: BilingualText,
    description: BilingualText,
    usage_scope: Scope,
  ): Category {
    return {
      id: crypto.randomUUID(),
      name_en: name[0],
      name_ar: name[1],
      description_en: description[0],
      description_ar: description[1],
      usage_scope,
      is_active: true,
    };
  }

  const availability = category(
    ["Event availability", "التفرغ للفعاليات"],
    [
      "Dates and shifts a worker can cover.",
      "التواريخ والورديات التي يمكن للعامل تغطيتها.",
    ],
    "both",
  );
  const experience = category(
    ["Role experience", "خبرة الدور"],
    [
      "Previous duties and experience relevant to a role.",
      "المهام السابقة والخبرة ذات الصلة بالدور.",
    ],
    "role",
  );
  const guestServices = category(
    ["Guest services", "خدمات الزوار"],
    [
      "Visitor communication and on-site assistance.",
      "التواصل مع الزوار وتقديم المساعدة في الموقع.",
    ],
    "job",
  );
  const safety = category(
    ["Safety and training", "السلامة والتدريب"],
    [
      "Training, site safety and incident reporting.",
      "التدريب والسلامة في الموقع والإبلاغ عن الحوادث.",
    ],
    "both",
  );
  const travel = category(
    ["Travel and check-in", "التنقل وتسجيل الحضور"],
    [
      "Transport, arrival and venue entry.",
      "وسائل النقل والوصول ودخول الموقع.",
    ],
    "both",
  );
  const team = category(
    ["Team coordination", "تنسيق الفريق"],
    [
      "Briefings, handovers and team leadership.",
      "الإحاطات وتسليم المهام وقيادة الفرق.",
    ],
    "both",
  );
  const equipment = category(
    ["Equipment setup", "إعداد المعدات"],
    ["Equipment checks and technical setup.", "فحص المعدات والإعداد التقني."],
    "role",
  );

  const bank: BankDetail[] = [];
  function add(
    text: BilingualText,
    usage_scope: Scope,
    categories: Category[],
    fields: Partial<Question>,
    status: BankDetail["status"] = "published",
  ) {
    const entry: BankDetail = {
      created_at: new Date(Date.UTC(2026, 0, 1, 0, bank.length)).toISOString(),
      id: crypto.randomUUID(),
      version_id: crypto.randomUUID(),
      usage_scope,
      status,
      version_number: 1,
      row_version: 1,
      text_en: text[0],
      text_ar: text[1],
      question_type: fields.question_type ?? "short_text",
      question: {
        ...newQuestion(),
        ...fields,
        text_en: text[0],
        text_ar: text[1],
      },
      settings: {
        row_version: 1,
        category_ids: categories.map((item) => item.id),
        is_active: true,
      },
    };
    bank.push(entry);
    return entry;
  }

  const evening = add(
    ["Can you work evening shifts?", "هل يمكنك العمل في الورديات المسائية؟"],
    "both",
    [availability],
    { question_type: "boolean" },
  );
  add(
    [
      "What should the team know about your experience?",
      "ما الذي ينبغي للفريق معرفته عن خبرتك؟",
    ],
    "both",
    [],
    { question_type: "paragraph" },
  );
  const weekend = add(
    ["Can you work on weekends?", "هل يمكنك العمل في عطلة نهاية الأسبوع؟"],
    "both",
    [availability],
    { question_type: "boolean", is_required: true },
  );
  const firstDate = add(
    ["What is your earliest start date?", "ما أقرب تاريخ يمكنك البدء فيه؟"],
    "both",
    [availability],
    { question_type: "date", is_required: true },
  );
  const arrival = add(
    [
      "How early can you arrive before a shift?",
      "كم دقيقة يمكنك الوصول قبل بدء الوردية؟",
    ],
    "both",
    [availability, travel],
    {
      question_type: "integer",
      is_required: true,
      validation_rules: { minimum: 0, maximum: 180 },
      help_en: "Enter the number of minutes.",
      help_ar: "أدخل عدد الدقائق.",
    },
  );
  const transport = add(
    ["How will you get to the venue?", "كيف ستصل إلى موقع الفعالية؟"],
    "both",
    [travel],
    {
      question_type: "single_select",
      is_required: true,
      options: [
        option("Own transport", "مواصلات خاصة", "own"),
        option("Public transport", "النقل العام", "public"),
        option("Carpool", "مشاركة السيارة", "carpool"),
      ],
    },
  );
  const area = add(
    ["Which area will you travel from?", "من أي منطقة ستنطلق؟"],
    "both",
    [travel],
    { question_type: "short_text", validation_rules: { max_length: 100 } },
  );
  const induction = add(
    [
      "Have you completed a venue safety briefing?",
      "هل حضرت إحاطة السلامة الخاصة بالموقع؟",
    ],
    "both",
    [safety],
    { question_type: "boolean", is_required: true },
  );
  const emergency = add(
    [
      "Who would you contact if an exit was blocked?",
      "بمن ستتصل إذا كان أحد المخارج مسدودًا؟",
    ],
    "both",
    [safety, team],
    {
      question_type: "paragraph",
      is_required: true,
      validation_rules: { max_length: 300 },
    },
  );
  const firstAid = add(
    [
      "When did you last complete first aid training?",
      "متى أكملت آخر تدريب على الإسعافات الأولية؟",
    ],
    "role",
    [safety, experience],
    { question_type: "date" },
  );
  const visitors = add(
    [
      "Which visitor services have you provided?",
      "ما خدمات الزوار التي سبق لك تقديمها؟",
    ],
    "job",
    [guestServices],
    {
      question_type: "multi_select",
      is_required: true,
      validation_rules: { min_items: 1 },
      options: [
        option("Ticket checks", "التحقق من التذاكر", "tickets"),
        option("Wayfinding", "إرشاد الزوار", "directions"),
        option("Accessibility assistance", "دعم الوصول", "accessibility"),
      ],
    },
  );
  const accessibility = add(
    [
      "How would you guide a visitor to an accessible entrance?",
      "كيف سترشد زائرًا إلى مدخل مهيأ للوصول؟",
    ],
    "job",
    [guestServices, travel],
    { question_type: "paragraph", validation_rules: { max_length: 350 } },
  );
  const briefed = add(
    [
      "Have you led a pre-shift team briefing?",
      "هل قدت إحاطة للفريق قبل الوردية؟",
    ],
    "role",
    [experience, team],
    { question_type: "boolean", is_required: true },
  );
  const teamSize = add(
    [
      "What is the largest team you have coordinated?",
      "ما أكبر فريق توليت تنسيقه؟",
    ],
    "role",
    [team, experience],
    {
      question_type: "integer",
      validation_rules: { minimum: 0, maximum: 200 },
    },
  );
  const handover = add(
    [
      "What would you include in a shift handover?",
      "ما المعلومات التي ستشاركها عند تسليم الوردية؟",
    ],
    "both",
    [team],
    {
      question_type: "paragraph",
      is_required: true,
      validation_rules: { max_length: 400 },
    },
  );
  const equipmentCheck = add(
    [
      "Which equipment can you test before doors open?",
      "ما المعدات التي يمكنك فحصها قبل فتح الأبواب؟",
    ],
    "role",
    [equipment],
    {
      question_type: "multi_select",
      is_required: true,
      validation_rules: { min_items: 1 },
      options: [
        option("Radios", "أجهزة الاتصال", "radios"),
        option("Microphones", "الميكروفونات", "microphones"),
        option("Playback systems", "أنظمة التشغيل الصوتي", "playback"),
      ],
    },
  );
  const cableSafety = add(
    [
      "How do you secure cables in a pedestrian area?",
      "كيف تثبّت الكابلات في ممر للمشاة؟",
    ],
    "role",
    [equipment, safety],
    {
      question_type: "paragraph",
      is_required: true,
      validation_rules: { max_length: 350 },
    },
  );
  add(
    [
      "What would help you feel prepared for your first shift?",
      "ما الذي يساعدك على الاستعداد لوردِيتك الأولى؟",
    ],
    "both",
    [],
    { question_type: "paragraph" },
    "draft",
  );

  function fromBank(
    name: BilingualText,
    instructions: BilingualText,
    fields: Pick<FormDetail, "status" | "usage_scope">,
    entries: readonly (readonly [BankDetail, Answers[string]])[],
  ) {
    const questions = entries.map(([source]) => importQuestion(source));
    const answers = Object.fromEntries(
      questions.map((item, index) => [item.question_key, entries[index][1]]),
    );
    return example(name, instructions, fields, { questions }, answers);
  }

  return {
    categories: [
      availability,
      experience,
      guestServices,
      safety,
      travel,
      team,
      equipment,
    ],
    bank,
    examples: [
      ...createFormExamples(evening),
      fromBank(
        ["Venue arrival and check-in", "الوصول إلى الموقع وتسجيل الحضور"],
        [
          "Tell the event team how you plan to arrive so they can organize check-in.",
          "أخبر فريق الفعالية بخطة وصولك ليتمكن من تنظيم تسجيل الحضور.",
        ],
        { status: "published", usage_scope: "job" },
        [
          [transport, [transport.question.options[0].option_key]],
          [arrival, 30],
          [area, "Al Malqa"],
        ],
      ),
      fromBank(
        ["Safety readiness", "الجاهزية للسلامة"],
        [
          "Share your training and how you would report an on-site hazard.",
          "شارك معلومات تدريبك واشرح كيف ستبلغ عن خطر في الموقع.",
        ],
        { status: "published", usage_scope: "role" },
        [
          [induction, true],
          [firstAid, "2029-10-21"],
          [
            emergency,
            "I would inform the floor supervisor and direct visitors away from the exit.",
          ],
        ],
      ),
      fromBank(
        ["Team lead briefing", "إحاطة قائد الفريق"],
        [
          "Describe the teams you have led and how you keep the next shift informed.",
          "صف الفرق التي قدتها وكيف تطلع فريق الوردية التالية على المستجدات.",
        ],
        { status: "draft", usage_scope: "role" },
        [
          [briefed, true],
          [teamSize, 12],
          [
            handover,
            "I would share outstanding tasks, current incidents, and the supervisor’s contact details.",
          ],
        ],
      ),
      fromBank(
        ["Visitor support experience", "خبرة دعم الزوار"],
        [
          "Tell us which visitor services you can support and when you can start.",
          "أخبرنا بخدمات الزوار التي يمكنك دعمها ومتى يمكنك البدء.",
        ],
        { status: "published", usage_scope: "job" },
        [
          [
            visitors,
            visitors.question.options.slice(1).map((item) => item.option_key),
          ],
          [
            accessibility,
            "I would confirm the nearest step-free route and offer to guide the visitor there.",
          ],
          [firstDate, "2030-04-12"],
        ],
      ),
      fromBank(
        ["Equipment and weekend setup", "المعدات وتجهيزات عطلة نهاية الأسبوع"],
        [
          "Tell us what you can set up safely and whether you can work weekends.",
          "أخبرنا بما يمكنك إعداده بأمان وما إذا كنت تستطيع العمل في عطلة نهاية الأسبوع.",
        ],
        { status: "published", usage_scope: "role" },
        [
          [equipmentCheck, [equipmentCheck.question.options[1].option_key]],
          [
            cableSafety,
            "I would route them away from foot traffic or use a secured cable cover.",
          ],
          [weekend, true],
        ],
      ),
    ],
  };
}
