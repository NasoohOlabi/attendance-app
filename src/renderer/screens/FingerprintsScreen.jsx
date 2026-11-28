import { Button } from "../ui.jsx";

export function FingerprintsScreen() {
  return (
    <section id="prints" hidden>
      <div class="hero">
        <h1 data-i18n="Fingerprints">Fingerprints</h1>
        <p class="detail" id="prints-detail" data-i18n="Remove one student's fingerprints from this computer.">Remove one student's fingerprints from this computer.</p>
      </div>
      <label>
        <span data-i18n="Search students">Search students</span>
        <input id="prints-search" type="search" aria-keyshortcuts="Control+F" data-i18n-placeholder="Type a name" placeholder="Type a name" autocomplete="off" />
      </label>
      <p id="prints-empty" data-i18n="No fingerprints stored" hidden>No fingerprints stored</p>
      <ul id="prints-list"></ul>
    </section>
  );
}
