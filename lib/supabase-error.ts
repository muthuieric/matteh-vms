const FRIENDLY: Record<string, string> = {
  "22P02": "Invalid input syntax (check the value format).",
  "23503": "Referenced record not found (foreign key).",
  "23505": "Duplicate value — a record with this value already exists.",
  "23514": "Check constraint failed.",
  "42501": "Permission denied.",
  "42P01": "Table does not exist — run the migration.",
  "42703": "Column does not exist — run the migration.",
  PGRST116: "Record not found.",
  PGRST301: "Row-level security blocked this request.",
};

export function friendlySupabaseError(code?: string, message?: string): string {
  if (code && FRIENDLY[code]) return FRIENDLY[code];
  if (message) return message;
  return "A database error occurred.";
}

export function isMissingColumnError(message?: string): boolean {
  if (!message) return false;
  return /column .* does not exist/i.test(message);
}