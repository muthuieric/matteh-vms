// Made-up cards only. Never add the text of a real card here.
import assert from "node:assert/strict";
import { test } from "node:test";

const { parseKenyanId, describeMissingNumber } = await import(
  process.env.ID_CARD_TEXT ?? "../lib/visitors/id-card-text.ts"
);

const SERIAL = "234567891";
const ID = "12345678";
const HEIGHT = 24;

/** Lines of [text, x, y, confidence], as words with corners. `bend` maps each corner. */
function card(lines, bend = (x, y) => [x, y]) {
  return [["REPUBLIC OF KENYA", 300, 0], ...lines].flatMap(([text, left, y, confidence = 0.99]) => {
    let x = left;
    return text.split(" ").map((word) => {
      const right = x + word.length * 14;
      const corners = [
        [x, y],
        [right, y],
        [right, y + HEIGHT],
        [x, y + HEIGHT],
      ].map(([cx, cy]) => {
        const [bx, by] = bend(cx, cy);
        return { x: bx, y: by };
      });
      x = right + 10;
      return { text: word, confidence, corners };
    });
  });
}

const DETAILS = [
  ["FULL NAMES", 420, 170],
  ["TEST SAMPLE PERSON", 420, 205],
  ["DATE OF BIRTH", 420, 280],
  ["01.01. 1990", 420, 315],
  ["DATE OF ISSUE", 420, 500],
  ["02.02.2012", 420, 535],
];

const turn = (degrees) => (x, y) => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};
// A photo from an angle: lines at the top slope more than lines at the bottom.
const angled = (x, y) => [x, y + x * 0.09 * (1 - y / 600)];

const found = {
  "ID number beside its label": [["ID NUMBER:", 700, 80], [ID, 850, 80]],
  "ID number far beside its label": [["ID NUMBER", 500, 80], [ID, 940, 80]],
  "ID number below its label": [["ID NUMBER", 700, 60], [ID, 700, 95]],
  "ID number lower and to the side": [["ID NUMBER", 700, 60], [ID, 870, 105]],
  "ID number half a line lower": [["ID NUMBER:", 700, 75], [ID, 850, 90]],
  "document number beside its label": [["DOCUMENT NUMBER:", 600, 80], [ID, 830, 80]],
  "document number far beside its label": [["DOCUMENT NUMBER", 500, 80], [ID, 980, 80]],
  "document number below its label": [["DOCUMENT NUMBER", 700, 60], [ID, 700, 110]],
  "document number lower and to the side": [["DOCUMENT NUMBER", 600, 60], [ID, 850, 105]],
  "DOC NUMBER": [["DOC NUMBER", 700, 60], [ID, 700, 95]],
  "DOCUMENT NO. joined to the number": [[`DOCUMENT NO.${ID}`, 700, 80]],
  "DOC. NO": [["DOC. NO", 700, 80], [ID, 820, 80]],
};
const serials = {
  "serial beside": [["SERIAL NUMBER:", 0, 80], [SERIAL, 210, 80]],
  "serial below": [["SERIAL NUMBER", 0, 60], [SERIAL, 0, 95]],
};
const views = { straight: undefined, "at an angle": angled, sideways: turn(90), tilted: turn(-12) };

for (const [name, lines] of Object.entries(found)) {
  for (const [serialName, serial] of Object.entries(serials)) {
    for (const [view, bend] of Object.entries(views)) {
      test(`${name}, ${serialName}, ${view}`, () => {
        const words = card([...serial, ...lines, ...DETAILS], bend);
        // The order in which the service returns the words must not matter.
        for (const input of [words, [...words].reverse()]) {
          assert.equal(parseKenyanId(input)?.id_number, ID, describeMissingNumber(input));
        }
      });
    }
  }
}

const cases = {
  "both labels above both numbers": [
    [["SERIAL NUMBER", 0, 60], ["ID NUMBER", 700, 60], [SERIAL, 30, 100], [ID, 730, 100]], ID],
  "one column: serial, then document number": [
    [["SERIAL NUMBER", 0, 40], [SERIAL, 0, 75], ["DOCUMENT NUMBER", 0, 115], [ID, 0, 150]], ID],
  "one column: document number, then serial": [
    [["DOCUMENT NUMBER", 0, 40], [ID, 0, 75], ["SERIAL NUMBER", 0, 115], [SERIAL, 0, 150]], ID],
  "9-digit ID number in groups": [
    [["SERIAL NUMBER", 0, 60], [SERIAL, 0, 95], ["ID NUMBER", 700, 60], ["123 456 789", 700, 95]],
    "123456789"],
  "9-digit document number is the only candidate": [
    [["DOCUMENT NUMBER", 700, 60], ["123456789", 700, 95]], "123456789"],
  "ID label goes before document label": [
    [["ID NUMBER", 0, 60], [ID, 0, 95], ["DOCUMENT NUMBER", 700, 60], ["345678912", 700, 95]], ID],

  "serial number alone": [[["SERIAL NUMBER:", 0, 80], [SERIAL, 210, 80]], ""],
  "ID number was not read, serial beside": [
    [["ID NUMBER", 0, 60], ["SERIAL NUMBER:", 0, 95], [SERIAL, 210, 95]], ""],
  "ID number was not read, serial below": [
    [["ID NUMBER", 400, 60], ["SERIAL NUMBER", 700, 60], [SERIAL, 700, 95]], ""],
  "ID number was not read, serial label misread": [
    [["ID NUMBER", 0, 60], ["SEPIAI NUMBFR:", 0, 95], [SERIAL, 210, 95]], ""],
  "9 digits far from the ID label, no serial label read": [
    [["ID NUMBER", 0, 80], [SERIAL, 500, 80]], ""],
  "9-digit document number, 8-digit number without a label": [
    [["DOCUMENT NUMBER", 0, 60], ["345678912", 0, 95], [ID, 900, 400]], ""],
  "9-digit document number, ID number not read": [
    [["ID NUMBER", 700, 60], ["DOCUMENT NUMBER", 0, 60], ["345678912", 0, 95]], ""],
  "numbers without labels": [[[SERIAL, 0, 80], [ID, 700, 80]], ""],
  "date below the ID label": [[["ID NUMBER", 700, 60], ["01 01 1990", 700, 95]], ""],
  "date without points below its label": [[["DATE OF EXPIRY", 700, 60], ["01012034", 700, 95]], ""],
  "unclear ID number": [[["ID NUMBER:", 700, 80], [ID, 850, 80, 0.4]], ""],
  "ID number with a letter": [[["ID NUMBER:", 700, 80], [`${ID}A`, 850, 80]], ""],
  "ID number with a slash": [[["ID NUMBER:", 700, 80], [`${ID}/9`, 850, 80]], ""],
  "too many digits": [[["ID NUMBER:", 700, 80], ["1234567890", 850, 80]], ""],
  "two different ID numbers": [
    [["ID NUMBER:", 0, 80], [ID, 150, 80], ["ID NUMBER:", 700, 80], ["87654321", 850, 80]], ""],
};
for (const [name, [lines, expected]] of Object.entries(cases)) {
  for (const [view, bend] of Object.entries(views)) {
    test(`${name}, ${view}`, () => {
      const words = card([...lines, ...DETAILS], bend);
      assert.equal(parseKenyanId(words)?.id_number, expected, describeMissingNumber(words));
    });
  }
}

test("the log line holds nothing from the card", () => {
  const line = describeMissingNumber(
    card([["ID NUMBER", 0, 60], [`X${ID}`, 700, 95], [SERIAL, 0, 400], ...DETAILS])
  );
  assert.match(line, /A########/);
  for (const secret of [ID, SERIAL, "1990", "SAMPLE"]) assert.ok(!line.includes(secret));
});
