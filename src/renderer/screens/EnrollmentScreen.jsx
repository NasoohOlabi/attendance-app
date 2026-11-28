import { Button } from "../ui.jsx";

export function EnrollmentScreen() {
  return (
    <section id="pending" hidden>
      <div class="hero">
        <div class="pending-title">
          <h1 data-i18n="New fingerprint">New fingerprint</h1>
          <Button id="discard-scans" class="ghost" type="button" data-i18n="Cancel">Cancel</Button>
        </div>
        <p class="detail" id="pending-detail" data-i18n="Choose who this print belongs to.">Choose who this print belongs to.</p>
        <div id="prints-pending" class="prints pending-gallery" hidden>
          <Button id="more-scans" class="print-add" type="button" data-i18n-aria="Add more scans" aria-label="Add more scans">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Button>
        </div>
      </div>
      <label>
        <span data-i18n="Search students">Search students</span>
        <input id="search" type="search" aria-keyshortcuts="Control+F" data-i18n-placeholder="Type a name" placeholder="Type a name" autocomplete="off" />
      </label>
      <p id="empty" data-i18n="No matching students" hidden>No matching students</p>
      <details id="new-student" hidden>
        <summary data-i18n="Add a local student">Add a local student</summary>
        <form id="new-student-form">
          <label><span data-i18n="Student name">Student name</span><input type="text" name="studentName" required maxlength="120" dir="auto" /></label>
          <label><span data-i18n="Student ID">Student ID</span><input type="text" name="studentId" required maxlength="40" dir="ltr" /></label>
          <Button class="primary" type="submit" data-i18n="Save student and fingerprint">Save student and fingerprint</Button>
        </form>
      </details>
      <ul id="list"></ul>
    </section>
  );
}
