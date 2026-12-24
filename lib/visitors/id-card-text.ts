import type { OcrWord } from "@/lib/visitors/ocr/types";

/** An empty string means that the value could not be read. */
export type ScannedId = { full_name: string; id_number: string };

type Word = {
  text: string;
  left: number;
  right: number;
  y: number;
  height: number;
  confidence: number;
};
type Row = Word[];

/**
 * The labels that a number can belong to. The first kind that fits is used. The I of "ID" is
 * often read as 1 or L. "other" is there so that its number is not taken for the ID number.
 */
const NUMBER_LABELS = new RegExp(
  [
    "(?<id>\\b[I1L] ?D ?(?:NUMBER|NUM|NO|NAMBA)\\b|\\bNAMBARI YA KITAMBULISHO\\b)",
    "(?<document>\\bDOC(?:UMENT)? ?(?:NUMBER|NUM|NO)\\b)",
    "(?<serial>\\bSERIAL(?: ?(?:NUMBER|NUM|NO))?\\b|\\bMFULULIZO\\b)",
    "(?<other>\\b(?:DATE|PLACE|DISTRICT) OF \\p{L}+|\\bTAREHE\\b|\\b(?:NUMBER|NUM|NO|NAMBARI|NAMBA)\\b)",
  ].join("|"),
  "gu"
);
const FULL_NAME_LABEL = /\bFULL NAMES?\b|\bJINA KAMILI\b|\bMAJINA KAMILI\b/;
const SURNAME_LABEL = /\bSURNAME\b|\bJINA LA UKOO\b/;
const GIVEN_NAME_LABEL = /\b(GIVEN|OTHER) NAMES?\b/;
/** Words that belong to the card itself, never to a name. */
const CARD_WORD =
  /\b(NAMES?|SURNAME|GIVEN|JINA|MAJINA|UKOO|DATE|BIRTH|TAREHE|KUZALIWA|SEX|JINSIA|DISTRICT|PLACE|ISSUE|DOCUMENT|NUMBER|NAMBARI|SERIAL|NATIONALITY|URAIA|KENYA|KITAMBULISHO|IDENTITY|SIGNATURE|HOLDER|EXPIRY)\b/;
/** Below this, the service itself doubts the number. Typing the number is safer. */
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

/**
 * Separates a number from what is printed against it, such as "NUMBER:12345678" or "NO.12345678",
 * and drops a full stop or comma after it. The corners are shared out by the number of characters.
 */
function splitNumber(word: OcrWord): OcrWord[] {
  const match = /^(.*[:.]|\p{L}{2,})?(\d{6,9})[.,:]?$/u.exec(word.text);
  const label = match?.[1];
  if (!match || word.corners.length !== 4) return [word];
  if (!label) return [{ ...word, text: match[2] }];
  // Digits before it make it part of something longer, such as a date.
  if (/\d/.test(label)) return [word];

  const share = label.length / word.text.length;
  const [topLeft, topRight, bottomRight, bottomLeft] = word.corners;
  const between = (a: OcrWord["corners"][0], b: OcrWord["corners"][0]) => ({
    x: a.x + (b.x - a.x) * share,
    y: a.y + (b.y - a.y) * share,
  });
  const [top, bottom] = [between(topLeft, topRight), between(bottomLeft, bottomRight)];
  return [
    { ...word, text: label, corners: [topLeft, top, bottom, bottomLeft] },
    { ...word, text: match[2], corners: [top, topRight, bottomRight, bottom] },
  ];
}

/** Turns the words upright, whatever way the card was held. */
function readUpright(input: OcrWord[]): Word[] {
  const boxes = input
    .filter((word) => word.text && word.corners.length === 4)
    .flatMap(splitNumber);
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

  return boxes.map(({ text, corners, confidence }) => {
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

}

function toRows(words: Word[]): Row[] {
  const rows: Row[] = [];
  for (const word of [...words].sort((a, b) => a.y - b.y)) {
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

/**
 * Words that follow each other closely on one line. This looks at each word's neighbours and not
 * at rows across the whole card, because a photo taken at an angle bends those.
 */
function readPhrases(words: Word[]): Word[][] {
  const pairs = words
    .flatMap((left) =>
      words.map((right) => {
        const height = Math.max(left.height, right.height);
        const gap = (right.left - left.right) / height;
        const fits =
          left !== right &&
          right.left > left.left &&
          gap > -0.5 &&
          gap < 1 &&
          Math.abs(right.y - left.y) < 0.5 * height;
        return { left, right, gap: fits ? Math.abs(gap) : Infinity };
      })
    )
    .filter((pair) => pair.gap < Infinity)
    .sort((a, b) => a.gap - b.gap);

  const next = new Map<Word, Word>();
  const taken = new Set<Word>();
  for (const { left, right } of pairs) {
    if (next.has(left) || taken.has(right)) continue;
    next.set(left, right);
    taken.add(right);
  }
  return words
    .filter((word) => !taken.has(word))
    .map((first) => {
      const phrase = [first];
      for (let word = next.get(first); word; word = next.get(word)) phrase.push(word);
      return phrase;
    });
}

type LabelKind = "id" | "document" | "serial" | "other";
type Label = { kind: LabelKind; words: Word[] };
type CardNumber = {
  digits: string;
  words: Word[];
  /** False for a number that is unclear, too long or part of something longer. */
  usable: boolean;
  /** Whether other text stands directly before it. */
  hasTextBefore: boolean;
};

function readLabels(phrase: Word[]): Label[] {
  let text = "";
  const ends = phrase.map((word) => {
    const part = plain([word]);
    if (part) text += (text && " ") + part;
    return text.length;
  });
  return [...text.matchAll(NUMBER_LABELS)].map((match) => {
    const from = match.index;
    const to = from + match[0].length;
    return {
      kind: (Object.keys(match.groups!) as LabelKind[]).find((kind) => match.groups![kind])!,
      words: phrase.filter(
        (word, i) => !isPunctuation(word) && ends[i] > from && (i === 0 ? 0 : ends[i - 1]) < to
      ),
    };
  });
}

function readNumbers(phrase: Word[]): CardNumber[] {
  const numbers: CardNumber[] = [];
  for (let start = 0; start < phrase.length; start++) {
    const isDigits = /^\d+$/.test(phrase[start].text);
    let end = start + 1;
    // A number that is printed in groups counts as one.
    while (
      isDigits &&
      end < phrase.length &&
      /^\d+$/.test(phrase[end].text) &&
      phrase[end].left - phrase[end - 1].right < 0.8 * phrase[end].height
    ) {
      end++;
    }
    const words = phrase.slice(start, end);
    const digits = words.map((word) => word.text.replace(/\D/g, "")).join("");
    const isDate =
      words.map((word) => word.text.length).join() === "2,2,4" ||
      /^\d{1,2}([./-])\d{1,2}\1/.test(words[0].text);
    if (digits.length >= 5 && !isDate) {
      const after = phrase[end];
      const goesOn =
        after &&
        !/^[.,:]$/.test(after.text) &&
        after.left - words.at(-1)!.right < 0.3 * after.height;
      numbers.push({
        digits,
        words,
        usable:
          isDigits &&
          /^\d{6,9}$/.test(digits) &&
          !goesOn &&
          words.every((word) => word.confidence >= MIN_DIGIT_CONFIDENCE),
        hasTextBefore: phrase.slice(0, start).some((word) => !isPunctuation(word)),
      });
    }
    start = end - 1;
  }
  return numbers;
}

/** Where a number stands, seen from a label, in text heights. */
function position(label: Label, number: CardNumber) {
  const [first, last] = [label.words[0], label.words.at(-1)!];
  const [start, end] = [number.words[0], number.words.at(-1)!];
  const height = Math.max(...label.words.concat(number.words).map((word) => word.height));
  // Follows the slope of the label, so that a number far to the right still counts as beside it.
  const centre = (word: Word) => (word.left + word.right) / 2;
  const slope = first === last ? 0 : (last.y - first.y) / (centre(last) - centre(first));
  const lineAt = (x: number) => last.y + slope * (x - centre(last));
  return {
    height,
    lineAt,
    right: (start.left - last.right) / height,
    /** 0 when one is above the other. */
    aside: Math.max(0, start.left - last.right, first.left - end.right) / height,
    down: (start.y - lineAt(centre(start))) / height,
  };
}

/** How badly a number fits a label; null when it cannot belong to it. */
function misfit(
  label: Label,
  number: CardNumber,
  words: Word[]
): { cost: number; isLoose: boolean } | null {
  const { height, lineAt, right, aside, down } = position(label, number);
  const [start, end] = [number.words[0], number.words.at(-1)!];
  const others = words.filter(
    (word) => !isPunctuation(word) && !label.words.includes(word) && !number.words.includes(word)
  );

  if (right > -0.5 && right < 20 && Math.abs(down) < 0.8) {
    const isBlocked = others.some((word) => {
      const x = (word.left + word.right) / 2;
      return (
        x > label.words.at(-1)!.right && x < start.left && Math.abs(word.y - lineAt(x)) < 0.6 * height
      );
    });
    if (!isBlocked) return { cost: Math.max(right, 0) / 2 + Math.abs(down), isLoose: right > 6 };
  }
  // Text before it is a label of its own, even when that could not be read.
  if (down > 0.6 && down < 5 && aside < 4 && !number.hasTextBefore) {
    const labelY = Math.max(...label.words.map((word) => word.y));
    const isBlocked = others.some(
      (word) =>
        word.y > labelY + 0.6 * height &&
        word.y < start.y - 0.6 * height &&
        word.left < end.right &&
        word.right > start.left
    );
    if (!isBlocked) return { cost: down + 2 * aside, isLoose: down > 3 || aside > 0 };
  }
  return null;
}

/**
 * The number beside or below a printed ID label. Its length cannot tell it from the serial
 * number, as both may have 9 digits, so a number without its own ID label is never used.
 * An empty field is better than a wrong number, which would also miss the restriction list.
 */
function findIdNumber(words: Word[]): string {
  const phrases = readPhrases(words);
  const labels = phrases.flatMap(readLabels);
  const numbers = phrases.flatMap(readNumbers);

  // Each label gets one number and each number one label, the best fit first.
  const matches = new Map<CardNumber, { label: Label; isLoose: boolean }>();
  const used = new Set<Label>();
  labels
    .flatMap((label) =>
      numbers.flatMap((number) => {
        const fit = misfit(label, number, words);
        return fit ? [{ label, number, ...fit }] : [];
      })
    )
    .sort((a, b) => a.cost - b.cost)
    .forEach(({ label, number, isLoose }) => {
      if (used.has(label) || matches.has(number)) return;
      used.add(label);
      matches.set(number, { label, isLoose });
    });

  const hasSerial = [...matches.values()].some(({ label }) => label.kind === "serial");
  const under = (kind: LabelKind) => {
    const found = [...matches].filter(([, match]) => match.label.kind === kind);
    const usable = found.filter(
      ([number, { isLoose }]) =>
        number.usable &&
        // Farther from its label, 9 digits may be a serial number whose label was not read.
        (!isLoose || number.digits.length < 9 || hasSerial)
    );
    const values = new Set(usable.map(([number]) => number.digits));
    return { isFound: found.length > 0, value: values.size === 1 ? [...values][0] : "" };
  };

  const id = under("id");
  if (id.isFound) return id.value;

  // On many ID cards the document number is that of the card, not of the person. 9 digits are
  // therefore only used when nothing else on the card can be the ID number.
  const { value } = under("document");
  const hasOther =
    labels.some((label) => label.kind === "id") ||
    numbers.some(
      (number) => number.digits !== value && matches.get(number)?.label.kind !== "serial"
    );
  return value.length === 9 && hasOther ? "" : value;
}

function cleanName(words: Word[]): string {
  const name = words
    .map((word) => word.text)
    .join(" ")
    .normalize("NFC")
    // Punctuation may come as separate words.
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

/**
 * Says for the server log why no ID number was found, without anything that is on the card:
 * every digit is shown as # and every letter as A. Positions are in text heights, to the right
 * and down from the label.
 */
export function describeMissingNumber(input: OcrWord[]): string {
  const words = readUpright(input);
  const phrases = readPhrases(words);
  const labels = phrases.flatMap(readLabels).filter((label) => label.kind !== "other");
  const numbers = phrases.flatMap(readNumbers).map((number) => {
    const shape = number.words
      .map((word) => word.text.replace(/\p{L}/gu, "A").replace(/\p{N}/gu, "#"))
      .join(" ");
    const confidence = Math.min(...number.words.map((word) => word.confidence)).toFixed(2);
    const places = labels.map((label) => {
      const { right, down } = position(label, number);
      return `${label.kind} ${right.toFixed(1)}/${down.toFixed(1)}`;
    });
    return `${shape} (${[confidence, ...places].join(", ")})`;
  });
  const kinds = labels.map((label) => label.kind).join(", ");
  return `Labels: ${kinds || "none"}; numbers: ${numbers.join("; ") || "none"}`;
}

/** Null when the text is not that of the front of a Kenyan national ID. */
export function parseKenyanId(words: OcrWord[]): ScannedId | null {
  const upright = readUpright(words);
  const rows = toRows(upright);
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
    id_number: findIdNumber(upright),
  };
}
