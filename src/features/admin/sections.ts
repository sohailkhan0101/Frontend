import { UsersRound, Network, Database, ClipboardCheck, CalendarDays, Inbox, CalendarClock, Star, Wallet, ChartColumn, ListChecks } from "lucide-react";

export const adminSections = [
  { slug: "staff", name: ["Staff access", "حسابات الموظفين"], icon: UsersRound, scope: ["Business admin accounts and assigned roles", "حسابات الإدارة والأدوار المعيّنة"] },
  { slug: "workers", name: ["Worker accounts", "حسابات العاملين"], icon: UsersRound, scope: ["Manage worker sign-in access and inspect account history", "إدارة وصول العاملين ومراجعة سجل الحساب"] },
  { slug: "policies", hideFromSidebar: true, name: ["Policies", "السياسات"], icon: ClipboardCheck, scope: ["Policy versions and publication", "إصدارات السياسات ونشرها"] },
  { slug: "privacy-cases", hideFromSidebar: true, name: ["Privacy cases","طلبات الخصوصية"], icon: ClipboardCheck, scope:["Request handling and outcomes","إدارة الطلبات ونتائجها"] },
  { slug: "retention-rules", hideFromSidebar: true, name: ["Retention rules","قواعد الاحتفاظ"], icon: ClipboardCheck, scope:["Review periods for personal data","مدد مراجعة البيانات الشخصية"] },
  { slug: "record-holds", hideFromSidebar: true, name: ["Record holds","حفظ السجلات"], icon: ClipboardCheck, scope:["Preservation and release of records","إدارة حفظ السجلات ورفع الحفظ"] },
  { slug: "taxonomy", name: ["Taxonomy", "التصنيف"], icon: Network, scope: ["Categories, subcategories, roles and related skills", "الفئات والفئات الفرعية والأدوار والمهارات المرتبطة بها"] },
  { slug: "reviews", name: ["Profile & role reviews", "مراجعات الملفات والأدوار"], icon: ClipboardCheck, scope: ["Submissions, evidence and review decisions", "الطلبات والأدلة وقرارات المراجعة"] },
  { slug: "events-jobs", name: ["Events & jobs", "الفعاليات والوظائف"], icon: CalendarDays, scope: ["Event planning, job publishing and application windows", "تخطيط الفعاليات ونشر الوظائف وفترات التقديم"] },
  { slug: "applications", name: ["Applicants & invitations", "المتقدمون والدعوات"], icon: Inbox, scope: ["Invitations, shortlists, proposals and selection", "الدعوات والقوائم المختصرة والعروض والاختيار"] },
  { slug: "assignments", name: ["Assignments & rosters", "التكليفات والجداول"], icon: CalendarClock, scope: ["Dated shifts, confirmed bookings and staffing changes", "الورديات والحجوزات المؤكدة وتغييرات التوظيف"] },
  { slug: "assessments", name: ["Worker assessments", "تقييمات العاملين"], icon: Star, scope: ["Post-assignment performance and behaviour reviews", "مراجعات الأداء والسلوك بعد التكليف"] },
  { slug: "payments", name: ["Payment records", "سجلات المدفوعات"], icon: Wallet, scope: ["External payments, revisions and receipts", "المدفوعات الخارجية والتعديلات والإيصالات"] },
  { slug: "reports", name: ["Reports", "التقارير"], icon: ChartColumn, scope: ["Financial and operational reports and exports", "التقارير المالية والتشغيلية وتصديرها"] },
  { slug: "master-data", name: ["Master data", "البيانات المرجعية"], icon: Database, scope: ["Shared choices, banks and document rules", "الخيارات المشتركة والبنوك وقواعد المستندات"] },
  { slug: "forms", name: ["Forms & question bank", "النماذج وبنك الأسئلة"], icon: ListChecks, scope: ["Role and job forms, branching and reusable questions", "نماذج الأدوار والوظائف والأسئلة الشرطية والقابلة لإعادة الاستخدام"] },
] as const;
