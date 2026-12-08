/** Max length for citizen / staff ticket comments (plain text after strip). */
export const MAX_COMMENT_LENGTH = 4000;
export const MIN_COMMENT_LENGTH = 1;

/**
 * Strip tags and decode common entities so public/citizen comments stay plain text.
 * Matches the spirit of the signed-in comment flow (no HTML stored for citizen replies).
 */
export function sanitizeCommentContent(raw: string): string {
  let text = raw ?? "";
  text = text.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "");
  text = text.replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "");
  text = text.replace(/<[^>]+>/g, "");
  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  text = text.replace(/\u0000/g, "");
  return text.replace(/\r\n/g, "\n").trim();
}

export function assertValidCommentContent(raw: string): string {
  const content = sanitizeCommentContent(raw);
  if (content.length < MIN_COMMENT_LENGTH) {
    throw new Error("Comment cannot be empty");
  }
  if (content.length > MAX_COMMENT_LENGTH) {
    throw new Error(`Comment must be at most ${MAX_COMMENT_LENGTH} characters`);
  }
  return content;
}
