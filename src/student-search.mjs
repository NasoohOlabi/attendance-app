import Fuse from "fuse.js";

// Ashbal 0240d40: shared/studentSearch.ts, src/studentSearch.ts and
// src/rankedStudentSearch.ts, using the attendance (name-only) search mode.
export function normalizeSearchText(value) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[أإآٱ]/g, "ا")
    .toLocaleLowerCase().trim().replace(/\s+/g, " ");
}

const legacyFatherSuffix = /\s+\(([^()]+)\)$/;

export function attendanceStudentName(student) {
  const { studentName: name, firstName, lastName } = student;
  const legacy = legacyFatherSuffix.exec(name);
  const qualifier = student.nameQualifier?.trim();
  if (!legacy && !qualifier) return name;
  const base = name.slice(0, legacy?.index).replace(/\s+/g, " ");
  const year = /(?:^|,\s*)(\d{4})$/.exec(qualifier ?? "");
  const father = qualifier?.slice(0, year?.index).trim() || legacy?.[1].trim();
  const suffix = year ? `, ${year[1]}` : "";
  if (!father) return base + suffix;
  const family = lastName?.replace(legacyFatherSuffix, "");
  if (firstName && family && `${firstName} ${family}`.replace(/\s+/g, " ") === base) {
    return `${firstName} ${father} ${family}${suffix}`;
  }
  const split = base.lastIndexOf(" ");
  return split < 0 ? `${base} ${father}${suffix}` : `${base.slice(0, split)} ${father}${base.slice(split)}${suffix}`;
}

const wordsIn = text => text.match(/[\p{L}\p{N}]+/gu) ?? [];
const arabicKeys = {
  "`": "ذ", q: "ض", w: "ص", e: "ث", r: "ق", t: "ف", y: "غ", u: "ع", i: "ه", o: "خ", p: "ح", "[": "ج", "]": "د",
  a: "ش", s: "س", d: "ي", f: "ب", g: "ل", h: "ا", j: "ت", k: "ن", l: "م", ";": "ك", "'": "ط",
  z: "ئ", x: "ء", c: "ؤ", v: "ر", b: "لا", n: "ى", m: "ة", ",": "و", ".": "ز", "/": "ظ",
};

function transposedPrefix(word, term) {
  if (term.length < 4 || word.length < term.length) return false;
  let i = 0;
  while (i < term.length && word[i] === term[i]) i++;
  return i < term.length - 1 && word[i] === term[i + 1] && word[i + 1] === term[i] &&
    word.startsWith(term.slice(i + 2), i + 2);
}

function wordPrefixCost(words, terms, longestFirst) {
  if (terms.length === 1) {
    if (words.some(word => word.startsWith(terms[0]))) return 0.06;
    return words.some(word => transposedPrefix(word, terms[0])) ? 0.26 : Infinity;
  }
  if (terms.length > words.length) return Infinity;
  let matched = 0;
  for (const word of words) {
    if (word.startsWith(terms[matched])) matched++;
    if (matched === terms.length) return 0.08;
  }
  // Don't let a short prefix consume a longer prefix's only matching word.
  const used = new Set();
  for (const term of longestFirst) {
    const index = words.findIndex((word, i) => !used.has(i) && word.startsWith(term));
    if (index === -1) return Infinity;
    used.add(index);
  }
  return 0.12;
}

const bounded = value => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

export function createStudentSearch(students) {
  const entries = students.map(student => {
    const name = student.studentName || "";
    const label = normalizeSearchText(attendanceStudentName({ ...student, studentName: name }));
    return {
      student, label, words: wordsIn(label), name: normalizeSearchText(name),
      previousLabel: normalizeSearchText(student.nameQualifier ? `${name} (${student.nameQualifier})` : name),
    };
  });
  let fuse;
  function matches(term) {
    const terms = wordsIn(term);
    if (!terms.length) return [];
    const longestFirst = [...terms].sort((a, b) => b.length - a.length);
    const numbers = terms.filter(word => /^\p{N}+$/u.test(word));
    const scores = new Map();
    if (term.length >= 3) {
      fuse ??= new Fuse(entries.map(entry => entry.label), {
        ignoreLocation: true, threshold: 0.34, includeScore: true,
        ignoreFieldNorm: true, isCaseSensitive: true, shouldSort: false,
      });
      for (const { refIndex, score } of fuse.search(term)) scores.set(refIndex, score);
    }
    const hits = [];
    for (const [index, { student, name, label, previousLabel, words }] of entries.entries()) {
      const exact = name === term || label === term || previousLabel === term;
      const position = label.indexOf(term);
      let cost = Infinity;
      if (exact) cost = 0;
      else if (position === 0) cost = 0.025;
      else if (position > 0) cost = label[position - 1] === " " ? 0.06 : 0.12;
      else if (term.length >= 3 && numbers.every(number => words.some(word => word.includes(number)))) {
        cost = wordPrefixCost(words, terms, longestFirst);
        if (scores.has(index)) cost = Math.min(cost, 0.22 + scores.get(index) * 0.8);
      }
      if (Number.isFinite(cost)) hits.push({ student, exact, cost });
    }
    return hits;
  }
  return (query, { preference, attendance } = {}) => {
    if (!query.trim()) return students;
    const term = normalizeSearchText(query);
    let hits = matches(term);
    if (!hits.length && /[a-z]/.test(term)) {
      hits = matches(normalizeSearchText(term.replace(/./gu, key => arabicKeys[key] ?? key)));
    }
    for (const hit of hits) {
      const id = hit.student.studentId;
      hit.cost -= 0.16 * bounded(preference?.(id)) + 0.04 * bounded(attendance?.(id));
    }
    hits.sort((a, b) => Number(b.exact) - Number(a.exact) || a.cost - b.cost);
    return hits.map(hit => hit.student);
  };
}
