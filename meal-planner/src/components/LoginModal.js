import React, { useState } from 'react';
import { X } from 'lucide-react';

const CORRECT_PIN = '5224';

export function LoginModal({ onClose, onSuccess }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    if (pin === CORRECT_PIN) {
      onSuccess();
    } else {
      setError('Incorrect PIN. Try again.');
      setPin('');
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 320 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ fontFamily: 'Playfair Display, serif' }}>Enter PIN</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-light)', display: 'flex' }}>
            <X size={20} />
          </button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <label className="label" htmlFor="pin-input">PIN</label>
          <input
            id="pin-input"
            aria-label="PIN"
            className="input"
            type="password"
            inputMode="numeric"
            maxLength={6}
            placeholder="PIN"
            value={pin}
            onChange={e => { setPin(e.target.value); setError(''); }}
            autoFocus
            style={{ textAlign: 'center', letterSpacing: 8, fontSize: '1.2rem' }}
          />
          {!pin && !error && <p className="helper-text" style={{ textAlign: 'center', margin: 0 }}>Enter your PIN to enable Unlock.</p>}
          {error && <p style={{ color: '#C0392B', fontSize: '0.85rem', margin: 0, textAlign: 'center' }}>{error}</p>}
          <button className="btn btn-primary" type="submit" disabled={!pin} title={!pin ? 'Enter your PIN to unlock' : undefined}>
            Unlock
          </button>
        </form>
      </div>
    </div>
  );
}
