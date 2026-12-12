import assert from "node:assert/strict";
import test from "node:test";
import { createStudentSearch } from "../../src/student-search.mjs";
import { createEnrollmentSearch } from "../../src/renderer/enrollment-search.mjs";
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
  const local = [
    row("legacy", "Mira Ali", { printCount: 2, ashbalStudentId: "a" }),
    row("b", "Mira Ziad", { printCount: 1 }),
    row("c", "Mira"),
  ];
  const remote = [row("a", "Mira Ali", { nameQualifier: "Sami" }), row("d", "Mira Jamil")];
  const search = createEnrollmentSearch(local, remote, "en", 1);
  const first = search("mira");
  assert.deepEqual(ids(first.enrolled), ["legacy", "b"]);
  assert.deepEqual(ids(first.remaining), ["c", "d"]);
  assert.equal(search("sami").enrolled[0].key, "legacy");
  first.select("b");
  assert.deepEqual(ids(search("MIRA").enrolled), ["b", "legacy"]);
  assert.deepEqual(ids(createEnrollmentSearch(local, remote, "en", 2)("mira").enrolled), ["legacy", "b"]);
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
