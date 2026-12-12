import { Fingerprint, Images } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Card, PageHeading, SearchInput, StudentLabel, Text } from "../ui.tsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { useStudentSearch } from "../controller.js";

const searchPrints = (query) => window.attendance.listPrints(query, document.documentElement.lang);

function FingerprintPhoto({ url, alt = "", lazy = false }) {
  return <span className="print-photo" aria-hidden={lazy || undefined}>
    <Fingerprint aria-hidden="true" />
    {url && <img src={url} alt={alt} loading={lazy ? "lazy" : undefined}
      onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}

function PrintGallery({ student, onClose }) {
  const dialog = useRef(null);
  const t = useTranslation();
  useLayoutEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="print-gallery" aria-labelledby="print-gallery-title" onClose={onClose}>
    <header>
      <h2 id="print-gallery-title" dir="auto">{student.name}</h2>
      <form method="dialog"><Button type="submit"><Text>Close</Text></Button></form>
    </header>
    <div className="print-gallery-images">
      {student.photos.map((url) => <FingerprintPhoto key={url} url={url} alt={t("Scanned finger")} />)}
    </div>
  </dialog>;
}

function LinkFingerprint({ student, onClose }) {
  const [query, setQuery] = useState(student.studentName);
  const [matches, setMatches] = useState(null);
  const [busy, setBusy] = useState(false);

  async function search(event) {
    event.preventDefault();
    setBusy(true);
    setMatches(null);
    try {
      const result = await runAction(() => window.attendance.searchPrintLink(student.key, query));
      if (result?.ok) setMatches(result.students);
    } finally { setBusy(false); }
  }

  async function link(match) {
    if (!await askConfirm({
      title: "Link this fingerprint to Ashbal?",
      name: match.name,
      detail: "Future check-ins for this fingerprint will use the selected Ashbal student.",
      confirmLabel: "Link fingerprint",
      tone: "primary",
    })) return;
    const result = await runAction(() => window.attendance.linkPrintToAshbal(student.key, match.id));
    if (result?.ok) onClose();
  }

  return <Card className="results-card">
    <h2 dir="auto">{student.name}</h2>
    <form onSubmit={search}>
      <label className="field" htmlFor="print-link-search"><Text>Search Ashbal students</Text>
        <SearchInput id="print-link-search" value={query} minLength={2} maxLength={120} disabled={busy}
          onChange={(event) => { setQuery(event.target.value); setMatches(null); }} />
      </label>
      <div className="actions">
        <Button type="submit" disabled={busy || query.trim().length < 2}><Text>Search Ashbal</Text></Button>
        <Button onClick={() => { void runAction(() => window.attendance.cancelPrintLink()); onClose(); }}><Text>Cancel</Text></Button>
      </div>
    </form>
    {busy && <p className="detail" role="status"><Text>Approve roster search in your browser.</Text></p>}
    {matches?.length ? <ul className="student-list">
      {matches.map((match) => <li key={match.id}>
        <Button variant="ghost" className="student-row" onClick={() => link(match)}>
          <bdi>{match.name}{match.nameQualifier && <> · {match.nameQualifier}</>}</bdi>
        </Button>
      </li>)}
    </ul> : matches && <p className="empty" role="status"><Text>No matching students</Text></p>}
  </Card>;
}

export function FingerprintsScreen({ detail, canLink }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [linking, setLinking] = useState(null);
  const [gallery, setGallery] = useState(null);
  const result = useStudentSearch(searchPrints, query, 1, 0, revision);
  const students = Array.isArray(result) ? result : [];
  async function remove(key, name) {
    if (deleting) return;
    const accepted = await askConfirm({
      title: "Delete this student's fingerprints?",
      name,
      detail: "Remove this student's saved fingerprints from this computer.",
      confirmLabel: "Delete fingerprints",
    });
    if (!accepted) return;
    setDeleting(true);
    try {
      await runAction(() => window.attendance.deleteStudentPrints(key),
        "Close the app and open it again, then delete the fingerprints.");
      setRevision((value) => value + 1);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section id="prints" className="screen narrow-screen">
      <PageHeading title="Fingerprints" detail={detail || "Browse the fingerprints saved on this computer."} />
      {gallery && <PrintGallery student={gallery} onClose={() => setGallery(null)} />}
      {linking ? <LinkFingerprint student={linking} onClose={() => {
        setLinking(null);
        setRevision((value) => value + 1);
      }} /> : <>
      <label className="field" htmlFor="prints-search"><Text>Search students</Text>
        <SearchInput id="prints-search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <Card className="results-card">
        {students.length > 0 ? <ul id="prints-list" className="student-list">
          {students.map((student) => {
            const name = student.key.startsWith("file:")
              ? t("Unlinked fingerprint")
              : student.studentName || t("Student");
            const photo = student.photos?.[0];
            return <li key={student.key} className="student-row print-row">
              <div className="print-student">
                {photo ? <button type="button" className="print-preview" title={t("View fingerprint photos")}
                  aria-label={`${t("View fingerprint photos")} · ${name}`}
                  onClick={() => setGallery({ ...student, name })}>
                  <FingerprintPhoto url={photo} lazy />
                  <Images className="print-preview-icon" aria-hidden="true" />
                </button> : <span className="print-preview" title={t("No fingerprint photo saved")}>
                  <FingerprintPhoto lazy />
                </span>}
                <StudentLabel student={{ studentName: name }} count={Number(student.count) || 0} />
              </div>
              <div className="actions">
                {canLink && student.canLink && <Button disabled={deleting} onClick={() => setLinking({ ...student, name })}>
                  <Text>{student.linked ? "Change Ashbal link" : "Link to Ashbal"}</Text>
                </Button>}
                <Button variant="danger" disabled={deleting} onClick={() => remove(student.key, name)}><Text>Delete</Text></Button>
              </div>
            </li>;
          })}
        </ul> : <div className="empty-state" role="status">
          <Fingerprint aria-hidden="true" />
          <p id="prints-empty">{t(!result ? "Searching students…" : result.error ||
            (query.trim() ? "No matching students" : "No fingerprints stored"))}</p>
        </div>}
      </Card>
      </>}
    </section>
  );
}
