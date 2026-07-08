/**
 * A line of source text with its character offsets.
 *
 * `start` is the offset of the first character (inclusive).
 * `end` is the offset after the last character (exclusive, before the `\n`).
 * The `\n` (if present) is at index `end` — it is NOT part of the line.
 */
export interface Line {
  start: number
  end: number
  text: string
}

/**
 * Split text into lines, tracking each line's [start, end) offsets.
 *
 * For `"a\nb"` the result is `[{0,1,"a"}, {2,3,"b"}]` — the `\n` at index 1
 * is between the two lines and belongs to neither.
 *
 * For `"a\n"` the result is `[{0,1,"a"}, {2,2,""}]` — a trailing empty line
 * after the final `\n`.
 */
export function splitLines(text: string): Line[] {
  const lines: Line[] = []
  let lineStart = 0

  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      // '\n'
      lines.push({ start: lineStart, end: i, text: text.slice(lineStart, i) })
      lineStart = i + 1
    }
  }

  // Final line (no trailing \n, or empty content after the last \n)
  lines.push({ start: lineStart, end: text.length, text: text.slice(lineStart) })

  return lines
}

/** Whether a line is blank (empty or whitespace-only). */
export function isBlankLine(line: Line): boolean {
  return line.text.trim().length === 0
}
