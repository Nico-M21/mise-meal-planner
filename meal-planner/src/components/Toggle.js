import React, { useState } from 'react';

// Switch with a squash-and-stretch thumb. Two identical keyframe animations
// alternate on each tap so the squash replays without remounting the thumb
// (which would cancel the slide transition).
export function Toggle({ checked, onChange, label, title }) {
  const [pulse, setPulse] = useState(0);

  function flip() {
    setPulse(p => p + 1);
    onChange(!checked);
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`toggle ${checked ? 'on' : ''}`}
      onClick={flip}
      title={title}
    >
      <span className="toggle-track">
        <span className={`toggle-thumb ${pulse ? `squash-${pulse % 2}` : ''}`} />
      </span>
      <span className="toggle-label">{label}</span>
    </button>
  );
}
