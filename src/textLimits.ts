// Keep existing work editable even if an old build saved it above today's limit.
// Reject an over-limit change as a whole; never save a partial paste.
export function allowsTextChange(current: number, next: number, limit: number) {
  return next <= limit || (current > limit && next <= current);
}
