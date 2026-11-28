export function latestAdultBirthDate(today = new Date()): string {
  const year = today.getFullYear() - 18;
  const month = today.getMonth();
  const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDayOfMonth);
  return [year, month + 1, day].map((part) => String(part).padStart(2, "0")).join("-");
}
