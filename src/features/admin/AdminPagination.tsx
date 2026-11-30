import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { usePreferences } from "../../stores/preferences";

export function AdminPagination({ page, pages, onChange }: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
}) {
  const { locale } = usePreferences();
  const ar = locale === "ar";
  const firstNumber = Math.max(1, Math.min(page - 1, pages - 2));
  const numbers = Array.from({ length: Math.min(3, pages) }, (_, i) => firstNumber + i);

  return (
    <nav className="admin-pagination" aria-label={ar ? "ترقيم الصفحات" : "Pagination"}>
      <button type="button" aria-label={ar ? "الصفحة الأولى" : "First page"} disabled={page <= 1} onClick={() => onChange(1)}>
        <ChevronsLeft size={16} />
      </button>
      <button type="button" aria-label={ar ? "الصفحة السابقة" : "Previous page"} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft size={16} />
      </button>
      {numbers.map(number => (
        <button key={number} type="button" aria-current={number === page ? "page" : undefined}
          aria-label={`${ar ? "الصفحة" : "Page"} ${number.toLocaleString(locale)}`} onClick={() => onChange(number)}>
          {number.toLocaleString(locale)}
        </button>
      ))}
      <button type="button" aria-label={ar ? "الصفحة التالية" : "Next page"} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        <ChevronRight size={16} />
      </button>
      <button type="button" aria-label={ar ? "الصفحة الأخيرة" : "Last page"} disabled={page >= pages} onClick={() => onChange(pages)}>
        <ChevronsRight size={16} />
      </button>
    </nav>
  );
}
