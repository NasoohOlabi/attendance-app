import assert from "node:assert/strict";
import test from "node:test";
import { createStudentSearch } from "../../src/student-search.mjs";
import { createEnrollmentSearch } from "../../src/renderer/enrollment-search.mjs";
import { readCourseRoster, searchRoster } from "../../src/course-roster.mjs";
import { attendancePriors } from "../../src/attendance-storage.mjs";

const row = (studentId, studentName, extra = {}) => ({ studentId, key: studentId, studentName, ...extra });
const ids = results => results.map(student => student.studentId);

test("Ashbal name matching uses literal short queries, Arabic normalization and physical keys", () => {
  const search = createStudentSearch([
    row("1", "سَلْمى إبراهيم"), row("2", "John Smith"), row("3", "جمعة"), row("4", "بلال"),
    row("5", "كريم طه يوسف"), row("6", "منى كيوان"), row("7", "كمال ياسين محمود"),
  ]);
  for (const [query, expected] of [
    ["سلمى إبر", ["1"]], ["ابرا سل", ["1"]], ["سل", ["1"]], ["سص", []],
    ["jhon", ["2"]], ["smi jo", ["2"]], ["[lum", ["3"]], ["fbg", ["4"]],
    ["كيو", ["6", "5"]], ["كيوا", ["6"]], [";d,hk", ["6"]], ["+ - ()", []], ["smith smith", []],
  ]) assert.deepEqual(ids(search(query)), expected, query);
});

test("exact names outrank past choices, qualifiers and numeric terms distinguish duplicate names", () => {
  const search = createStudentSearch([
    row("a", "Salma Ibrahim", { nameQualifier: "Leila, 2005" }),
    row("b", "Salma Ibrahim", { nameQualifier: "Nour, 2006" }),
    row("c", "Salma Ibrahim Saleh"),
  ]);
  assert.deepEqual(ids(search("Salma Ibrahim", { preference: id => Number(id === "c") })), ["a", "b", "c"]);
  assert.deepEqual(ids(search("salma leila")), ["a"]);
  assert.deepEqual(ids(search("salma 2006")), ["b"]);
  assert.deepEqual(ids(search("salma 2007")), []);
});

test("offline groups retain legacy keys, avoid duplicate linked students and scope learned choices", () => {
  const a = "446008a3-4f52-4306-9d06-b9ff6b7191fd";
  const b = "ba484dec-0e0a-43f8-918e-d9afe2da86a9";
  const c = "6a4ef641-f8e1-4e16-a3ec-e27aae61ff3e";
  const local = [row("legacy", "Old Name", { printCount: 2, ashbalStudentId: a }), row(a, "Mira Ali")];
  const alice = { id: a, name: "Mira Ali", nameQualifier: "Sami", enrolled: true };
  const students = [alice, alice, { id: b, name: "Mira Ziad", enrolled: true }, { id: c, name: "Mira", enrolled: false }];
  const snapshot = readCourseRoster({ courseId: "one", students }, "one");
  assert.equal(snapshot.length, 3);
  assert.equal(readCourseRoster({ courseId: "two", students }, "one"), undefined);
  assert.equal(readCourseRoster({ courseId: "one", students: [...students, { ...alice, enrolled: false }] }, "one"), undefined);
  const rows = searchRoster(snapshot, local, student => student.printCount ?? 0, () => 0.5);
  const data = { students: rows.map(row => row.choice), scope: "one", courseRoster: true };
  const search = createEnrollmentSearch(data, "en");
  const first = search("mira");
  assert.deepEqual(ids(first.enrolled), [a, b]);
  assert.deepEqual(ids(first.remaining), [c]);
  assert.equal(search("sami").enrolled[0].key, "legacy");
  assert.equal(first.enrolled[0].printCount, 2);
  first.select(b);
  assert.deepEqual(ids(search("MIRA").enrolled), [b, a]);
  assert.deepEqual(ids(createEnrollmentSearch({ ...data, scope: "two" }, "en")("mira").enrolled), [a, b]);
});

test("attendance weights use five previous local session days for the same owner and course", () => {
  const mark = (studentId, day) => ({ studentId, owner: "one", courseId: "a", kind: "present", at: `2026-10-${day}T08:00:00Z` });
  const prior = attendancePriors([
    mark("old", "08"), ...["09", "10", "11", "12", "13"].map(day => mark("regular", day)),
    { ...mark("other", "12"), owner: "two" }, { ...mark("elsewhere", "13"), courseId: "b" },
    { ...mark("undo", "12"), kind: "absent" }, mark("today", "14"),
  ], "one", "a", new Date("2026-10-14T12:00:00Z"));
  assert.equal(prior("regular"), 6 / 7);
  for (const id of ["old", "other", "elsewhere", "undo", "today"]) assert.equal(prior(id), 0.5);
});

test("offline fallback retains distinct linked identities with the same name", () => {
  const a = "446008a3-4f52-4306-9d06-b9ff6b7191fd";
  const b = "ba484dec-0e0a-43f8-918e-d9afe2da86a9";
  const rows = searchRoster(undefined, [
    row(a, "Same Name"), row(b, "Same Name"), row("bouty:1", "Same   Name"),
    row("bouty:2", "Linked alias", { ashbalStudentId: a }), row("bouty:3", "Other Name"),
  ], () => 0, () => 0.5);
  assert.deepEqual(rows.map(item => item.choice.studentId), [a, b, "bouty:1", "bouty:3"]);
  assert.deepEqual(rows.map(item => Boolean(item.choice.ambiguous)), [true, true, true, false]);
});
