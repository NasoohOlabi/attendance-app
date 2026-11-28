import { parse } from "parse5";
import { boutyProfileId, canonicalPrintStudentId, canonicalStudentId } from "./store.mjs";

function walk(node, test, out = []) {
  if (test(node)) out.push(node);
  for (const child of node.childNodes || []) walk(child, test, out);
  return out;
}
function attr(node, name) { return node.attrs?.find((item) => item.name === name)?.value || ""; }
function hasAttr(node, name) { return node.attrs?.some((item) => item.name === name); }
function content(node) { return node.nodeName === "#text" ? node.value : (node.childNodes || []).map(content).join(" "); }
function plainText(node) { return content(node).replace(/\s+/g, " ").trim(); }
function document(html) { return parse(html); }

function attendanceStatuses(row, nativeRow) {
  const choices = walk(row, (node) => hasAttr(node, "data-offline-attendance-choice"));
  const selects = walk(row, (node) => node.tagName === "select" && (!nativeRow || hasAttr(node, "data-offline-attendance-select")));
  const options = selects.flatMap((select) => walk(select, (node) => node.tagName === "option"));
  const ids = { present: new Set(), absent: new Set() };
  for (const control of [...choices, ...options]) {
    const statusId = Number(attr(control, "data-attendance-status-id") || attr(control, "value"));
    if (!Number.isSafeInteger(statusId) || statusId < 1) continue;
    const labels = [plainText(control), attr(control, "aria-label"), attr(control, "title")].map((label) => label.trim().toLowerCase());
    if (labels.some((label) => ["present", "حاضر"].includes(label))) ids.present.add(statusId);
    if (labels.some((label) => ["absent", "غائب"].includes(label))) ids.absent.add(statusId);
  }
  return {
    present: ids.present.size === 1 ? [...ids.present][0] : undefined,
    absent: ids.absent.size === 1 ? [...ids.absent][0] : undefined,
  };
}

function component(html, name) {
  for (const node of walk(document(html), (entry) => Boolean(attr(entry, "wire:snapshot")))) {
    const snapshot = attr(node, "wire:snapshot");
    const value = JSON.parse(snapshot);
    if (value.memo?.name === name) return { snapshot, value };
  }
  throw new Error("Bouty page changed.");
}
function tableRows(tree) {
  const rows = new Map();
  for (const row of walk(tree, (node) => node.tagName === "tr")) {
    const button = walk(row, (node) => /^edit\(\d+\)$/.test(attr(node, "wire:click")))[0];
    if (!button) continue;
    const id = Number(attr(button, "wire:click").match(/\d+/)[0]);
    rows.set(id, walk(row, (node) => node.tagName === "td").map((cell) => {
      const name = walk(cell, (node) => attr(node, "class").split(" ").includes("student-inline__name"))[0];
      return plainText(name || cell);
    }));
  }
  return rows;
}
function sourceIds(notes) {
  const marker = "معرف المصدر:";
  return String(notes || "").split(/\r?\n/).filter((line) => line.includes(marker))
    .flatMap((line) => line.split(marker)[1].split(","))
    .map((value) => value.trim().replace(/\s+/g, " "))
    .filter((value) => /^\d+(?: \d+)*$/.test(value));
}

/** Roster IDs use grouped zero padding; imported Bouty source IDs are numeric. */
export function normalizeBoutySourceId(value) {
  const id = canonicalStudentId(value).replace(/\s+/g, "");
  return id.replace(/^0+(?=\d)/, "");
}

/** A legacy ID can be migrated only when one profile claims it and that profile has one source ID. */
export function boutySourceLinks(profiles) {
  const claims = new Map();
  for (const profile of profiles || []) {
    const ids = new Set((profile.sourceIds || []).map(normalizeBoutySourceId).filter(Boolean));
    for (const id of ids) {
      const studentId = `bouty:${profile.id}`;
      claims.set(id, !claims.has(id) && ids.size === 1 && boutyProfileId(studentId) ? studentId : null);
    }
  }
  return claims;
}

export function migrateBoutyPrintLinks(index, profiles) {
  const links = boutySourceLinks(profiles);
  const candidates = new Map();
  const occupied = new Set(Object.values(index.students).map((student) => student.studentId));
  for (const [key, student] of Object.entries(index.students)) {
    const id = links.get(normalizeBoutySourceId(student.studentId));
    if (!id || occupied.has(id)) continue;
    candidates.set(id, candidates.has(id) ? null : [key, student]);
  }
  let changed = false;
  for (const [id, candidate] of candidates) {
    if (!candidate || Object.hasOwn(index.students, id)) continue;
    const [key, student] = candidate;
    index.students[id] = { ...student, studentId: id };
    delete index.students[key];
    changed = true;
  }
  return changed;
}

export function boutyStudentChoices(profiles, localStudents) {
  const local = new Map(Object.values(localStudents || {}).map((student) => [student.studentId, student]));
  return (profiles || []).filter((profile) => profile.studentName && boutyProfileId(`bouty:${profile.id}`))
    .map((profile) => {
      const studentId = `bouty:${profile.id}`;
      const saved = local.get(studentId);
      return { siteId: profile.id, studentId, studentName: profile.studentName,
        templateFile: saved?.templateFile || "", capturedAt: saved?.capturedAt || "" };
    });
}

/** A slower lookup must never replace the card for a later scan. */
export function applyBoutyProfile(match, at, studentId, profile, destination) {
  if (destination !== "bouty" || match?.at !== at || canonicalPrintStudentId(match.studentId) !== canonicalPrintStudentId(studentId)) return null;
  return { ...match, studentName: profile.studentName, fields: profile.fields, profileStatus: "",
    profileId: profile.id, phoneMissing: Boolean(match.scanId && profile.phoneMissing) };
}

const studentPhoneLabel = "هاتف الطالب";
const parentPhoneLabels = ["هاتف الأب", "هاتف الأم", "هاتف المنزل"];

function recordedPhone(value) {
  return /[\d٠-٩۰-۹xX*•]{3}/.test(String(value ?? "").replace(/[\s().-]/g, ""));
}

export function normalizeContactPhone(value) {
  if (typeof value !== "string" || value.length > 40) return "";
  const digits = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
  const phone = value.replace(/[٠-٩۰-۹]/g, (digit) => String(digits.indexOf(digit) % 10)).replace(/[\s().-]/g, "");
  const international = phone.replace(/^00/, "+");
  if (international.startsWith("+")) return /^\+[1-9]\d{6,14}$/.test(international) ? international : "";
  // Bouty's entry field defaults to Syria when a country code is omitted.
  return /^0?[1-9]\d{6,11}$/.test(phone) ? `+963${phone.replace(/^0/, "")}` : "";
}

export function withStudentPhone(profile, phone) {
  return { ...profile, phoneMissing: false, fields: [...profile.fields.filter((field) => field.label !== studentPhoneLabel),
    { label: studentPhoneLabel, value: phone, kind: "phone" }] };
}

function siteProfile(data, html, studentNumber = "") {
  const fields = [];
  const add = (label, value, kind = "chip") => {
    const text = String(value ?? "").trim();
    if (text) fields.push({ label, value: text, kind });
  };
  const tree = document(html);
  function optionText(id, value) {
    if (!value) return "";
    const select = walk(tree, (node) => attr(node, "id") === id)[0];
    const option = select && walk(select, (node) => node.tagName === "option" && attr(node, "value") === String(value))[0];
    return option ? plainText(option) : "";
  }
  add("رقم الطالب", studentNumber);
  add("المرحلة الدراسية", optionText("student-grade-level", data.grade_level_id));
  add("تاريخ الميلاد", data.birth_date);
  add("ولي الأمر", optionText("student-parent", data.parent_id), "line");
  add("المدرسة", data.school_name, "line");
  const hasStudentPhone = recordedPhone(data.student_phone);
  if (hasStudentPhone) add(studentPhoneLabel, data.student_phone, "phone");
  add("الجزء الحالي", data.quran_current_juz_number);
  add("الأجزاء المحفوظة سابقاً", data.external_memorized_juz_input, "line");
  add("الجنس", ({ male: "ذكر", female: "أنثى" })[data.gender] || data.gender);
  add("الحالة", ({ active: "نشط", inactive: "غير نشط", graduated: "متخرج", blocked: "موقوف" })[data.status] || data.status);
  add("تاريخ الانضمام", data.joined_at);
  add("ملاحظات", data.notes, "line");
  const parentId = Number(data.parent_id) || null;
  return { studentName: [data.first_name, data.last_name].filter(Boolean).join(" ").trim(), fields, parentId,
    phoneMissing: !hasStudentPhone && !parentId };
}

/** Resolves only exact source IDs and an active enrolment in the site's default course. */
export function createBoutyResolver({ origin, page, csrf }) {
  const groupCache = new Map();
  async function load(path, name) {
    const html = await (await page(path)).text();
    const tree = document(html);
    const script = walk(tree, (node) => Boolean(attr(node, "data-update-uri")))[0];
    if (!script) throw new Error("Bouty page changed.");
    const url = new URL(attr(script, "data-update-uri"), origin);
    if (url.origin !== origin) throw new Error("Bouty returned an unexpected update URL.");
    const found = component(html, name);
    return { html, snapshot: found.snapshot, data: found.value.data, url: url.href };
  }
  async function call(ctx, method, updates = {}, params = []) {
    const { pathname, search } = new URL(ctx.url);
    const response = await page(pathname + search, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "X-Livewire": "true" },
      body: JSON.stringify({ _token: csrf(), components: [{ snapshot: ctx.snapshot, updates, calls: method ? [{ path: "", method, params }] : [] }] }),
    });
    const value = await response.json();
    const updated = value.components?.[0];
    if (!updated?.snapshot) throw new Error("Bouty did not return the page state.");
    ctx.snapshot = updated.snapshot;
    const snapshot = JSON.parse(updated.snapshot);
    ctx.data = snapshot.data;
    ctx.html = updated.effects?.html || ctx.html;
    return snapshot.memo?.errors;
  }
  function hasNextPage(tree) {
    return walk(tree, (node) => /^nextPage\(/.test(attr(node, "wire:click")) &&
      !node.attrs.some((item) => item.name === "disabled")).length > 0;
  }
  async function roster(query, pageNumber, includeProfiles = false) {
    const ctx = await load("/students", "students.index");
    const updates = query ? { search: query } : {};
    if (pageNumber > 1) await call(ctx, "gotoPage", updates, [pageNumber, "page"]);
    else if (query) await call(ctx, null, updates);
    const tree = document(ctx.html);
    const students = [...tableRows(tree)].map(([id, cells]) => ({ id, studentName: cells[0], studentNumber: cells[1] || "" }));
    const hasNext = hasNextPage(tree);
    if (!includeProfiles) return { students, hasNext };
    const profiles = [];
    for (const student of students) {
      const profile = await editStudent(ctx, student.id, student.studentNumber);
      profiles.push({ ...profile, rosterName: student.studentName });
    }
    return { students: profiles, hasNext };
  }
  async function editStudent(ctx, id, studentNumber) {
    await call(ctx, "edit", {}, [id]);
    if (Number(ctx.data.editingId) !== id || !ctx.data.first_name) throw new Error("Bouty student information is unavailable.");
    return { id, studentNumber, sourceIds: sourceIds(ctx.data.notes), ...siteProfile(ctx.data, ctx.html, studentNumber) };
  }
  async function studentsFor(query) {
    if (!query?.trim()) return [];
    const ctx = await load("/students", "students.index");
    await call(ctx, null, { search: query });
    const tree = document(ctx.html);
    if (hasNextPage(tree)) throw new Error("Bouty search is ambiguous.");
    const profiles = [];
    for (const [id, cells] of tableRows(tree)) profiles.push(await editStudent(ctx, id, cells[1] || ""));
    return profiles;
  }
  async function studentById(id, studentNumber = "") {
    const ctx = await load("/students", "students.index");
    const number = tableRows(document(ctx.html)).get(id)?.[1] || studentNumber;
    return editStudent(ctx, id, number);
  }
  async function withParentPhones(profile) {
    if (!profile.parentId) return profile;
    const ctx = await load("/parents", "parents.index");
    const action = new RegExp(`^(?:openChildrenModal|viewAccount|edit)\\(${profile.parentId}\\)$`);
    for (let pageNumber = 1; ; pageNumber += 1) {
      const tree = document(ctx.html);
      for (const table of walk(tree, (node) => node.tagName === "table")) {
        const headers = walk(table, (node) => node.tagName === "th").map(plainText);
        if (!parentPhoneLabels.slice(0, 2).every((label) => headers.includes(label))) continue;
        const row = walk(table, (node) => node.tagName === "tr").find((entry) =>
          walk(entry, (node) => action.test(attr(node, "wire:click"))).length);
        if (!row) continue;
        const cells = walk(row, (node) => node.tagName === "td").map(plainText);
        if (cells.length !== headers.length) throw new Error("Bouty parent information is unavailable.");
        const phones = parentPhoneLabels.map((label) => ({ label, value: cells[headers.indexOf(label)], kind: "phone" }))
          .filter((field) => recordedPhone(field.value));
        return { ...profile, fields: [...profile.fields, ...phones],
          phoneMissing: !phones.length && !profile.fields.some((field) => field.kind === "phone") };
      }
      if (!hasNextPage(tree)) throw new Error("Bouty parent information is unavailable.");
      await call(ctx, "gotoPage", {}, [pageNumber + 1, "page"]);
    }
  }
  async function withContactPhones(profile) {
    try { return await withParentPhones(profile); }
    catch (error) {
      if (error?.code === "BOUTY_SESSION_EXPIRED") throw error;
      return profile;
    }
  }
  async function saveMissingPhone(id, phone, studentNumber) {
    const ctx = await load("/students", "students.index");
    const before = await withParentPhones(await editStudent(ctx, id, studentNumber));
    if (!before.phoneMissing) return before;
    const form = walk(document(ctx.html), (node) => node.tagName === "form" && attr(node, "wire:submit") === "save")[0];
    if (!form) throw new Error("Bouty student editing is unavailable.");
    function checkValidation(errors) {
      if (!Object.keys(errors ?? {}).length) return;
      const code = Object.hasOwn(errors, "student_phone") ? "BOUTY_PHONE_REJECTED" : "BOUTY_PROFILE_REJECTED";
      throw Object.assign(new Error("Bouty rejected the student form."), { code });
    }
    // Bouty's phone field updates its Livewire state before the form submits.
    checkValidation(await call(ctx, null, { student_phone: phone }));
    checkValidation(await call(ctx, "save"));
    const saved = await studentById(id, studentNumber);
    const field = saved.fields.find((entry) => entry.label === studentPhoneLabel);
    if (normalizeContactPhone(field?.value) !== phone) {
      throw Object.assign(new Error("Bouty did not confirm the phone number."), { code: "BOUTY_PHONE_UNCONFIRMED" });
    }
    return withStudentPhone(before, field.value);
  }
  async function student({ studentId, studentName, studentNumber }) {
    const id = boutyProfileId(studentId);
    if (id) return studentById(id, studentNumber);
    const wanted = normalizeBoutySourceId(studentId);
    if (!wanted) throw new Error("Bouty student identity is missing or ambiguous.");
    const queries = [...new Set([String(studentName || "").trim(), wanted].filter(Boolean))];
    for (const query of queries) {
      const matched = (await studentsFor(query)).filter((profile) => profile.sourceIds.some((id) => normalizeBoutySourceId(id) === wanted));
      if (matched.length > 1) throw new Error("Bouty student identity is missing or ambiguous.");
      if (matched.length === 1) {
        if (!matched[0].studentName) throw new Error("Bouty student information is unavailable.");
        return matched[0];
      }
    }
    throw new Error("Bouty student identity is missing or ambiguous.");
  }
  async function enrollment(matched) {
    const enrollments = await load("/enrollments", "enrollments.index");
    await call(enrollments, null, { search: matched.studentName });
    const tree = document(enrollments.html);
    if (hasNextPage(tree)) throw new Error("Bouty search is ambiguous.");
    const found = [];
    for (const [id, cells] of tableRows(tree)) {
      await call(enrollments, "edit", {}, [id]);
      if (String(enrollments.data.student_id) === String(matched.id) && enrollments.data.status === "active") {
        found.push({ id, group: cells[2], course: cells[3], enrolledAt: enrollments.data.enrolled_at });
      }
    }
    if (found.length !== 1) throw new Error("Bouty active enrolment is missing or ambiguous.");
    return found[0];
  }
  async function resolve({ studentId, studentName, date, kind }) {
    const attendance = await load("/attendance", "attendance.index");
    const course = String(attendance.data.course_id || "");
    await call(attendance, "openCreateModal", { search: date });
    const tree = document(attendance.html);
    const select = walk(tree, (node) => attr(node, "id") === "attendance-day-course")[0];
    const option = select && walk(select, (node) => node.tagName === "option" && attr(node, "value") === course)[0];
    const courseName = option && content(option).replace(/\s+/g, " ").trim();
    if (!courseName) throw new Error("Bouty default course is unavailable.");
    const formatted = date.split("-").reverse().join("-");
    const rows = walk(tree, (node) => node.tagName === "tr");
    const days = [];
    for (const row of rows) {
      const cells = walk(row, (node) => node.tagName === "td").map((cell) => content(cell).replace(/\s+/g, " ").trim());
      if (!cells.some((cell) => cell.includes(formatted)) || !cells.includes(courseName)) continue;
      for (const link of walk(row, (node) => node.tagName === "a")) {
        const match = attr(link, "href").match(/\/attendance\/days\/students\/(\d+)(?:[?#]|$)/);
        if (match) days.push(Number(match[1]));
      }
    }
    if (!days.length) throw new Error("Bouty has no attendance day for this date.");
    if (days.length > 1) throw new Error("Bouty attendance day is missing or ambiguous.");
    const detail = await (await page(`/attendance/days/students/${days[0]}`)).text();
    const links = walk(document(detail), (node) => node.tagName === "a").map((node) => attr(node, "href").match(/\/student-attendance\/groups\/(\d+)(?:[?#]|$)/)?.[1]).filter(Boolean);
    if (!links.length) throw new Error("Bouty has no group sessions for this attendance day. Add the groups in Bouty to sync queued marks.");
    const matched = await student({ studentId, studentName });
    const enrolled = await enrollment(matched);
    const matches = [];
    for (const group of new Set(links)) {
      let cached = groupCache.get(group);
      if (!cached || cached.until <= Date.now()) {
        const tree = document(await (await page(`/student-attendance/groups/${group}`)).text());
        const root = walk(tree, (node) => hasAttr(node, "data-offline-attendance-root"))[0];
        const body = walk(tree, (node) => node.tagName === "body")[0];
        const syncUrl = (root && attr(root, "data-sync-url")) || attr(body, "data-attendance-sync-url");
        const entries = new Map();
        for (const row of walk(root || tree, (node) => attr(node, "data-attendance-type") === "student" && attr(node, "data-attendance-entity-id"))) {
          const id = attr(row, "data-attendance-entity-id");
          const nativeRow = hasAttr(row, "data-offline-attendance-row");
          const dayId = Number(attr(row, "data-attendance-day-id"));
          const invalidDay = nativeRow && (!Number.isSafeInteger(dayId) || dayId < 1);
          entries.set(id, entries.has(id) || invalidDay ? null : { dayId, statuses: attendanceStatuses(row, nativeRow) });
        }
        // ponytail: short cache avoids loading every group for every scan; expiry refreshes changes.
        cached = { until: Date.now() + 30000, entries, syncUrl };
        groupCache.set(group, cached);
      }
      if (cached.entries.has(String(enrolled.id))) {
        const entry = cached.entries.get(String(enrolled.id));
        const statusId = entry?.statuses[kind === "absent" ? "absent" : "present"];
        matches.push(statusId ? { dayId: entry.dayId || days[0], statusId, syncUrl: cached.syncUrl } : null);
      }
    }
    const [match] = matches;
    if (matches.length !== 1 || !match) throw new Error("Bouty enrolment is not in the attendance day.");
    const { dayId, statusId, syncUrl } = match;
    return { dayId, enrollmentId: enrolled.id, statusId, ...(syncUrl && { syncUrl }) };
  }
  async function withEnrollment(profile) {
    try {
      const current = await enrollment(profile);
      if (current.group) profile.fields.push({ label: "المجموعة", value: current.group, kind: "chip" });
      if (current.course) profile.fields.push({ label: "الدورة", value: current.course, kind: "chip" });
      if (current.enrolledAt) profile.fields.push({ label: "تاريخ التسجيل", value: current.enrolledAt, kind: "chip" });
    } catch { /* The profile remains useful if no unique active enrolment is available. */ }
    return profile;
  }
  resolve.student = async (input) => withEnrollment(await withContactPhones(await student(input)));
  resolve.studentById = async (id, studentNumber) => withEnrollment(await studentById(id, studentNumber));
  resolve.roster = roster;
  resolve.rosterProfiles = (pageNumber) => roster("", pageNumber, true);
  resolve.studentsFor = studentsFor;
  resolve.saveMissingPhone = saveMissingPhone;
  return resolve;
}
