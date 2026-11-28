import { ScanTrace, Today } from "./AttendancePanels.jsx";
import { Button } from "../ui.jsx";

export function AttendanceScreen(props) {
  return (
    <section id="ready" class="hero">
      <div class="cue">
      <h1 id="headline" data-i18n="Place a finger">Place a finger</h1>
      <p class="detail"><span class="dot"></span><span id="detail" data-i18n="Listening">Listening</span></p>
      <div id="place" class="place" data-cue="wait">
        <svg class="scene" viewBox="0 0 120 96" width="132" height="106" aria-hidden="true">
          <g class="scanner">
            <rect class="body" x="16" y="70" width="88" height="20" rx="7"/>
            <rect class="pad" x="40" y="74" width="40" height="12" rx="3"/>
            <ellipse class="contact" cx="60" cy="80" rx="10" ry="3.2"/>
          </g>
          <g class="digit">
            <path class="skin" d="M48 0h24v34c0 16-24 16-24 0z"/>
            <path class="nail" d="M54 28c0-6 12-6 12 0v10c0 4-12 4-12 0z"/>
            <path class="crease" d="M52 14h16"/>
          </g>
        </svg>
        <span id="place-label" class="place-label" data-i18n="One moment">One moment</span>
      </div>
      <div class="manual-search">
        <label for="manual-search" data-i18n="Mark without a finger">Mark without a finger</label>
        <div class="manual-search-controls">
          <input id="manual-search" type="search" aria-keyshortcuts="Control+F" data-i18n-placeholder="Type a name" placeholder="Type a name" autocomplete="off" />
          <Button id="mark-manual" class="secondary" type="button" data-i18n="Search">Search</Button>
        </div>
      </div>
      <div id="manual-pick" hidden>
        <p id="manual-empty" class="detail" aria-live="polite" hidden></p>
        <ul id="manual-list"></ul>
        <div id="roster-actions" class="actions" hidden>
          <Button id="roster-prev" class="secondary" type="button" data-i18n="Previous">Previous</Button>
          <Button id="roster-next" class="secondary" type="button" data-i18n="Next">Next</Button>
        </div>
      </div>
      <img id="finger-ready" class="finger" data-i18n-alt="Scanned finger" alt="Scanned finger" hidden />
      <div id="prints-ready" class="prints" hidden></div>
      <div id="enroll-actions" class="actions" hidden>
        <Button id="enroll-done" class="primary" type="button" data-i18n="Done">Done</Button>
        <Button id="enroll-cancel" class="secondary" type="button" data-i18n="Cancel">Cancel</Button>
      </div>
      </div>
      <div class="result">
        <article id="last" class="card" hidden>
          <p class="label" data-i18n="Student details">Student details</p>
          <strong id="last-name" dir="auto"></strong>
          <p id="last-meta" class="profile-meta"></p>
        </article>
        <ScanTrace />
      </div>
      <Today onUndo={props.onUndo} />
    </section>
  );
}
