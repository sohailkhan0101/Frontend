// Leave partial input intact while the user edits a date.
export function displayDate(value: string) {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3-$2-$1");
}

export function toIsoDate(value: string) {
  return value.replace(/^(\d{2})-(\d{2})-(\d{4})$/, "$3-$2-$1");
}
