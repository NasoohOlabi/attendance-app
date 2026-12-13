import { memo } from "react";
import { Text } from "../ui.tsx";
import { fingerCue } from "../view.ts";

type ScanFeedback = "kept" | "matched" | "saved";
type FingerCueProps = {
  trace: unknown;
  feedback?: ScanFeedback | null;
};

const prompts = {
  wait: ["Waiting", "One moment"],
  now: ["Ready", "Place your finger"],
  hold: ["Scanning", "Hold still"],
  retry: ["Try again", "Lift and place your finger again"],
  kept: ["Complete", "Scan kept"],
  matched: ["Complete", "Matched"],
  saved: ["Complete", "Fingerprint saved"],
} satisfies Record<ReturnType<typeof fingerCue> | ScanFeedback, [status: string, instruction: string]>;

const Reader = memo(function Reader() {
  return (
    <><svg className="scene" viewBox="0 0 210 172" aria-hidden="true">
      <defs>
        <linearGradient id="reader-frame" x2="0" y2="1">
          <stop stopColor="#59666a" />
          <stop offset="1" stopColor="#212c31" />
        </linearGradient>
        <linearGradient id="reader-metal">
          <stop stopColor="#172127" />
          <stop offset=".18" stopColor="#465055" />
          <stop offset=".5" stopColor="#263337" />
          <stop offset=".9" stopColor="#3d494d" />
          <stop offset="1" stopColor="#111d20" />
        </linearGradient>
        <linearGradient id="reader-glass" x2=".2" y2="1">
          <stop stopColor="#176459" />
          <stop offset="1" stopColor="#4ee8a3" />
        </linearGradient>
        <radialGradient id="reader-drop">
          <stop stopColor="#1b4339" stopOpacity=".28" />
          <stop offset="1" stopColor="#1b4339" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g transform="translate(0 9)">
        <ellipse cx="105" cy="148" rx="86" ry="15" fill="url(#reader-drop)" />
        <path d="M47 98H163L173 126V133Q173 150 151 151H59Q37 150 37 133V126Z" fill="url(#reader-metal)" stroke="#141e22" strokeWidth="1.5" />
        <path d="M72 71H138Q150 71 155 82L172 120Q177 136 153 137H57Q33 136 38 120L55 82Q60 71 72 71Z" fill="url(#reader-frame)" stroke="#142026" strokeWidth="2" />
        <path d="M48 132Q51 134 63 134H147Q159 134 162 132" fill="none" stroke="#7d898a" />
        <path d="M76 78H134Q144 78 146 86L155 113Q158 123 143 123H67Q52 123 55 113L64 86Q66 78 76 78Z" fill="#121d20" stroke="#78827f" />
        <path d="M79 83H131Q139 83 140 89L146 111Q147 116 138 116H72Q63 116 64 111L70 89Q71 83 79 83Z" className="sensor-glass" fill="url(#reader-glass)" stroke="#78e6b3" strokeWidth="1.5" />
        <path d="M79 85H120L77 114H70Q66 114 66 111L72 89Q73 85 79 85" fill="#fff" opacity=".14" />
        <rect x="97" y="128" width="16" height="3" rx="1.5" className="sensor-light" fill="#7ef5ba" />
        <ellipse cx="105" cy="105" rx="30" ry="9" fill="url(#reader-drop)" />
      </g>
    </svg>
      <svg className="scene contact" viewBox="0 0 210 172" aria-hidden="true">
        <defs>
          <radialGradient id="reader-aura">
            <stop stopColor="#9affc4" />
            <stop offset="1" stopColor="#29fbaa" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="105" cy="113" rx="61" ry="29" fill="url(#reader-aura)" />
      </svg>
      <div className="reader-hand" aria-hidden="true">
        <svg className="digit" viewBox="0 0 210 172">
          <defs>
            <linearGradient id="reader-skin">
              <stop stopColor="#c78059" />
              <stop offset=".21" stopColor="#eaa87e" />
              <stop offset=".64" stopColor="#ffceaa" />
              <stop offset="1" stopColor="#dd936e" />
            </linearGradient>
            <linearGradient id="reader-nail" x2=".2" y2="1">
              <stop stopColor="#ffdfc6" />
              <stop offset="1" stopColor="#f2ae93" />
            </linearGradient>
          </defs>
          <g transform="translate(0 9)">
            <path d="M81 -6Q80 41 83 83C84 112 126 112 127 83Q130 40 129 -6" fill="url(#reader-skin)" stroke="#c0805b" strokeWidth="1.35" />
            <path d="M90 43Q104 47 120 43M94 48Q103 50 114 48" stroke="#b87752" opacity=".46" strokeLinecap="round" fill="none" />
            <path d="M90 72Q90 60 105 60Q120 60 120 72L119 87Q118 95 105 95Q92 95 91 87Z" fill="url(#reader-nail)" stroke="#ce8765" strokeWidth="1.2" />
            <path d="M93 87Q105 91 117 87Q116 93 105 93Q94 93 93 87" fill="#fff1df" opacity=".93" />
            <path d="M114 66Q117 68 116 78" stroke="white" opacity=".6" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      </div>
    </>
  );
});

function Success() {
  return <svg className="scan-success" viewBox="0 0 110 110" aria-hidden="true">
    <circle cx="55" cy="55" r="54" fill="#abebce" opacity=".4" />
    <circle cx="55" cy="55" r="43" fill="#14855e" />
    <path d="M32 56L48 72L79 39" stroke="white" fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function FingerCue({ trace, feedback }: FingerCueProps) {
  const cue = fingerCue(trace);
  const completed = cue === "wait" ? feedback : undefined;
  const [status, prompt] = prompts[completed || cue];
  return <div id="place" className="place" data-cue={cue} data-complete={completed}>
    <div className="panel-heading">
      <h2><Text>Scanner</Text></h2>
      <span className="reader-status"><Text>{status}</Text></span>
    </div>
    <div className="reader-stage">{completed ? <Success /> : <Reader />}</div>
    <span id="place-label" className="place-label" role="status"><Text>{prompt}</Text></span>
  </div>;
}
