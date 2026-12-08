import { SWITCH_STEPS } from '../lib/switch';

export function SwitchSteps() {
  return (
    <ol className="steps-list">
      {SWITCH_STEPS.map((s, i) => (
        <li key={s} className="step-item reveal">
          <span className="step-num" aria-hidden>{i + 1}</span>
          <span className="step-text">{s}</span>
        </li>
      ))}
    </ol>
  );
}
