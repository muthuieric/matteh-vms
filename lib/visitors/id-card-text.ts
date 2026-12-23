/** An empty string means that the value could not be read. */
export type ScannedId = { full_name: string; id_number: string };

type Vertex = { x?: number; y?: number };
/** A word as Cloud Vision returns it. Corners start at the top left of the upright text. */
export type VisionWord = {
  boundingBox?: { vertices?: Vertex[] };
  symbols?: { text?: string; confidence?: number }[];
};

type Word = {
  text: string;
  left: number;
  right: number;
  y: number;
  height: number;
  /** Of the least certain character. */
  confidence: number;
};
type Row = Word[];

const ID_LABEL = /\bI ?D (NUMBER|NO|NAMBA)\b|\bNAMBARI YA KITAMBULISHO\b/;
const ID_LABEL_AT_END = new RegExp(`(${ID_LABEL.source})$`);
const SERIAL_LABEL = /\bSERIAL\b|\bMFULULIZO\b/;
const FULL_NAME_LABEL = /\bFULL NAMES?\b|\bJINA KAMILI\b|\bMAJINA KAMILI\b/;
const SURNAME_LABEL = /\bSURNAME\b|\bJINA LA UKOO\b/;
const GIVEN_NAME_LABEL = /\b(GIVEN|OTHER) NAMES?\b/;
/** Words that belong to the card itself, never to a name. */
const CARD_WORD =
  /\b(NAMES?|SURNAME|GIVEN|JINA|MAJINA|UKOO|DATE|BIRTH|TAREHE|KUZALIWA|SEX|JINSIA|DISTRICT|PLACE|ISSUE|NUMBER|NAMBARI|SERIAL|NATIONALITY|URAIA|KENYA|KITAMBULISHO|IDENTITY|SIGNATURE|HOLDER|EXPIRY)\b/;
/** Below this, Vision itself doubts a digit. Typing the number is safer. */
const MIN_DIGIT_CONFIDENCE = 0.6;

const plain = (words: Word[]) =>
  words
    .map((word) => word.text)
    .join(" ")
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const isPunctuation = (word: Word) => !/[\p{L}\p{N}]/u.test(word.text);

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

/** Turns the words upright, whatever way the card was held, and sorts them into rows. */
function readRows(input: VisionWord[]): Row[] {
  const boxes = input.flatMap((word) => {
    const text = (word.symbols ?? []).map((symbol) => symbol.text ?? "").join("");
    // Vision leaves out a coordinate that is 0.
    const corners = (word.boundingBox?.vertices ?? []).map(({ x = 0, y = 0 }) => ({ x, y }));
    if (!text || corners.length !== 4) return [];
    const confidence = Math.min(...(word.symbols ?? []).map((symbol) => symbol.confidence ?? 1));
    return [{ text, corners, confidence }];
  });
  if (boxes.length === 0) return [];

  // Long words show the direction of the text best.
  const longest = [...boxes].sort((a, b) => b.text.length - a.text.length).slice(0, 9);
  const directions = longest.map(({ corners: [a, b] }) => Math.atan2(b.y - a.y, b.x - a.x));
  // Measured from the first one, because angles jump at 180 degrees.
  const offsets = directions.map((d) => {
    const difference = d - directions[0];
    return Math.atan2(Math.sin(difference), Math.cos(difference));
  });
  const angle = directions[0] + median(offsets);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];

  const words: Word[] = boxes.map(({ text, corners, confidence }) => {
    const xs = corners.map(({ x, y }) => x * cos + y * sin);
    const ys = corners.map(({ x, y }) => y * cos - x * sin);
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    return {
      text,
      confidence,
      left: Math.min(...xs),
      right: Math.max(...xs),
      y: (top + bottom) / 2,
      height: Math.max(bottom - top, 1),
    };
  });

  const rows: Row[] = [];
  for (const word of words.sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    const near =
      row &&
      Math.abs(word.y - row.reduce((sum, w) => sum + w.y, 0) / row.length) <
        0.5 * Math.max(word.height, ...row.map((w) => w.height));
    if (near) row.push(word);
    else rows.push([word]);
  }
  return rows.map((row) => row.sort((a, b) => a.left - b.left));
}

/** Splits a row where there is a gap, so that columns side by side stay apart. */
function columns(row: Row): Word[][] {
  const parts: Word[][] = [];
  for (const word of row) {
    const last = parts.at(-1)?.at(-1);
    if (last && word.left - last.right <= Math.max(last.height, word.height)) {
      parts.at(-1)!.push(word);
    } else {
      parts.push([word]);
    }
  }
  return parts;
}

const overlaps = (a: Word[], b: Word[]) =>
  a[0].left < b.at(-1)!.right && b[0].left < a.at(-1)!.right;

/** Whether two rows are close enough for a label and its value. */
const isNext = (upper: Row, lower: Row) =>
  lower[0].y - upper[0].y <= 3 * Math.max(...upper.concat(lower).map((word) => word.height));

/** Runs of digits in a row. A number that is printed in groups counts as one. */
function numbersIn(row: Row): { start: number; words: Word[] }[] {
  const found: { start: number; words: Word[] }[] = [];
  row.forEach((word, index) => {
    if (!/^\d+$/.test(word.text)) return;
    const run = found.at(-1);
    const last = run?.words.at(-1);
    if (run && last === row[index - 1] && last && word.left - last.right < 0.8 * word.height) {
      run.words.push(word);
    } else {
      found.push({ start: index, words: [word] });
    }
  });
  return found;
}

/**
 * The number beside or below a printed ID label. Its length cannot tell it from the serial
 * number, as both may have 9 digits, so a number without its own ID label is never used.
 * An empty field is better than a wrong number, which would also miss the restriction list.
 */
function findIdNumber(rows: Row[]): string {
  const accepted = new Set<string>();

  rows.forEach((row, rowIndex) => {
    const numbers = numbersIn(row);
    numbers.forEach(({ start, words }, position) => {
      const digits = words.map((word) => word.text).join("");
      const isDate = words.map((word) => word.text.length).join() === "2,2,4";
      if (!/^\d{6,9}$/.test(digits) || isDate) return;
      // Part of something longer, such as 12345678/9 or 12345678A.
      const next = row[start + words.length];
      if (next && next.left - words.at(-1)!.right < 0.3 * next.height) return;
      if (Math.min(...words.map((word) => word.confidence)) < MIN_DIGIT_CONFIDENCE) return;

      // What is printed between the previous number and this one.
      const previous = numbers[position - 1];
      const before = row.slice(previous ? previous.start + previous.words.length : 0, start);
      const beside = before.filter((word) => !isPunctuation(word));
      const closeBy =
        beside.length > 0 && words[0].left - beside.at(-1)!.right < 6 * words[0].height;
      const label = closeBy ? plain(beside) : "";
      if (ID_LABEL_AT_END.test(label)) {
        accepted.add(digits);
        return;
      }
      // Another label's number.
      if (SERIAL_LABEL.test(label) || /\b(NUMBER|NO|NAMBARI)$/.test(label)) return;

      const above = rows[rowIndex - 1];
      if (!above || !isNext(above, row)) return;
      const text = plain(columns(above).filter((part) => overlaps(part, words)).flat());
      if (ID_LABEL.test(text) && !SERIAL_LABEL.test(text)) accepted.add(digits);
    });
  });

  return accepted.size === 1 ? [...accepted][0] : "";
}

function cleanName(words: Word[]): string {
  const name = words
    .map((word) => word.text)
    .join(" ")
    .normalize("NFC")
    // Vision returns punctuation as separate words.
    .replace(/\s*(['’-])\s*/g, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[\s:.-]+|[\s:.-]+$/g, "");
  return name.length >= 2 && name.length <= 160 && /^\p{L}[\p{L}\p{M} .'’-]*$/u.test(name)
    ? name
    : "";
}

/** The name printed beside or below a label. */
function findValue(rows: Row[], label: RegExp): string {
  for (const [index, row] of rows.entries()) {
    const parts = columns(row);
    const at = parts.findIndex((part) => label.test(plain(part)));
    if (at === -1) continue;
    const labelPart = parts[at];

    // On the same row, after a colon: "FULL NAMES: JANE DOE".
    const colon = labelPart.findIndex((word) => word.text.endsWith(":"));
    const sameRow = colon === -1 ? [] : [...labelPart.slice(colon + 1), ...(parts[at + 1] ?? [])];
    if (sameRow.length > 0 && !CARD_WORD.test(plain(sameRow))) return cleanName(sameRow);

    // Below it. The label may be repeated in Swahili on a row of its own.
    for (let below = index + 1; below <= index + 2 && below < rows.length; below++) {
      if (!isNext(rows[below - 1], rows[below])) break;
      const value = columns(rows[below])
        .filter((part) => overlaps(part, labelPart))
        .flat();
      if (value.length === 0) break;
      const text = plain(value);
      if (/\b(JINA|MAJINA)\b/.test(text)) continue;
      return CARD_WORD.test(text) ? "" : cleanName(value);
    }
  }
  return "";
}

/** Null when the text is not that of the front of a Kenyan national ID. */
export function parseKenyanId(words: VisionWord[]): ScannedId | null {
  const rows = readRows(words);
  const all = rows.map(plain).join(" ");
  if (!/\bKENYA\b|\bKITAMBULISHO\b/.test(all) || /\bPASSPORT\b|\bDRIVING\b|\bLICEN[CS]E\b/.test(all)) {
    return null;
  }

  const surname = findValue(rows, SURNAME_LABEL);
  const givenNames = findValue(rows, GIVEN_NAME_LABEL);
  return {
    // Half a name looks complete, so it is left out.
    full_name:
      findValue(rows, FULL_NAME_LABEL) ||
      (surname && givenNames ? `${givenNames} ${surname}` : ""),
    id_number: findIdNumber(rows),
  };
}
