import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

// Menu that grows out of the exact point you clicked (origin-aware): the
// transform-origin is set from the pointer position, and it flips upward
// when there is no room below.
export function Dropdown({ value, options, onChange, ariaLabel, className = '', align = 'left' }) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState({ x: '50%', y: '0%', up: false });
  const [active, setActive] = useState(0);
  const wrapRef = useRef(null);
  const menuRef = useRef(null);

  const selected = options.find(o => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    function onDown(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); }
    function onKey(e) { if (e.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function toggle(e) {
    if (open) { setOpen(false); return; }
    const rect = wrapRef.current.getBoundingClientRect();
    const menuH = Math.min(options.length * 40 + 12, 320);
    const up = window.innerHeight - rect.bottom < menuH + 16 && rect.top > menuH;
    // Pointer position inside the trigger; keyboard opens (detail 0) use the centre
    const px = e.detail === 0 ? rect.width / 2 : e.clientX - rect.left;
    const x = align === 'right' ? `calc(100% - ${Math.max(0, rect.width - px)}px)` : `${Math.max(0, px)}px`;
    setOrigin({ x, y: up ? '100%' : '0%', up });
    setActive(Math.max(0, options.findIndex(o => o.value === value)));
    setOpen(true);
  }

  function choose(o) {
    onChange(o.value);
    setOpen(false);
  }

  function onMenuKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (i + 1) % options.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (i - 1 + options.length) % options.length); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(options[active]); }
  }

  useEffect(() => { if (open && menuRef.current) menuRef.current.focus(); }, [open]);

  return (
    <div className={`dropdown ${className}`} ref={wrapRef}>
      <button type="button" className="input dropdown-trigger" onClick={toggle}
        aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}>
        <span>{selected.label}</span>
        <ChevronDown size={15} className={`dropdown-chevron ${open ? 'open' : ''}`} />
      </button>
      {open && (
        <div ref={menuRef} tabIndex={-1} role="listbox" onKeyDown={onMenuKey}
          className={`dropdown-menu ${origin.up ? 'up' : ''} ${align === 'right' ? 'right' : ''}`}
          style={{ transformOrigin: `${origin.x} ${origin.y}` }}>
          {options.map((o, i) => (
            <button type="button" key={o.value} role="option" aria-selected={o.value === value}
              className={`dropdown-item ${i === active ? 'active' : ''} ${o.value === value ? 'selected' : ''}`}
              onMouseEnter={() => setActive(i)} onClick={() => choose(o)}
              style={{ animationDelay: `${i * 18}ms` }}>
              {o.label}
              {o.value === value && <Check size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
