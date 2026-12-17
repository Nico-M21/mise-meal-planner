import React, { useState, useEffect, useRef } from 'react';
import { Plus, X, Loader, Trash2, CheckSquare, Square } from 'lucide-react';
import { supabase } from '../lib/supabase';

const CATEGORIES = ['Oils & Fats', 'Spices & Herbs', 'Condiments & Sauces', 'Baking', 'Grains & Pasta', 'Canned & Broths', 'Produce Basics', 'Dairy Basics', 'Other'];

const DEFAULT_STAPLES = [
  { name: 'olive oil', category: 'Oils & Fats' },
  { name: 'vegetable oil', category: 'Oils & Fats' },
  { name: 'butter', category: 'Oils & Fats' },
  { name: 'salt', category: 'Spices & Herbs' },
  { name: 'black pepper', category: 'Spices & Herbs' },
  { name: 'cumin', category: 'Spices & Herbs' },
  { name: 'paprika', category: 'Spices & Herbs' },
  { name: 'oregano', category: 'Spices & Herbs' },
  { name: 'bay leaves', category: 'Spices & Herbs' },
  { name: 'red pepper flakes', category: 'Spices & Herbs' },
  { name: 'garlic powder', category: 'Spices & Herbs' },
  { name: 'onion powder', category: 'Spices & Herbs' },
  { name: 'soy sauce', category: 'Condiments & Sauces' },
  { name: 'hot sauce', category: 'Condiments & Sauces' },
  { name: 'worcestershire sauce', category: 'Condiments & Sauces' },
  { name: 'flour', category: 'Baking' },
  { name: 'sugar', category: 'Baking' },
  { name: 'baking powder', category: 'Baking' },
  { name: 'baking soda', category: 'Baking' },
  { name: 'chicken broth', category: 'Canned & Broths' },
  { name: 'beef broth', category: 'Canned & Broths' },
  { name: 'garlic', category: 'Produce Basics' },
  { name: 'onion', category: 'Produce Basics' },
];

async function detectCategory(ingredientName) {
  const response = await fetch('/api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1000,
      system: `You categorize pantry ingredients. Given an ingredient name, return ONLY one of these exact category names, nothing else:
Oils & Fats
Spices & Herbs
Condiments & Sauces
Baking
Grains & Pasta
Canned & Broths
Produce Basics
Dairy Basics
Other`,
      messages: [{ role: 'user', content: ingredientName }],
    }),
  });
  const data = await response.json();
  const result = data.content[0].text.trim();
  return CATEGORIES.includes(result) ? result : 'Other';
}

export function MyPantryPage({ showToast, isLoggedIn }) {
  const [staples, setStaples] = useState([]);
  const [newStaple, setNewStaple] = useState('');
  const [newCategory, setNewCategory] = useState('Other');
  const [detecting, setDetecting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [duplicateWarning, setDuplicateWarning] = useState('');
  const [search, setSearch] = useState('');
  // Multi-select state
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => { fetchStaples(); }, []);

  // Auto-detect category as user types (debounced)
  useEffect(() => {
    if (!newStaple.trim() || newStaple.trim().length < 3) return;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setDetecting(true);
      try {
        const cat = await detectCategory(newStaple.trim());
        setNewCategory(cat);
      } catch (e) {
        // silently fail, keep current category
      }
      setDetecting(false);
    }, 600);
    return () => clearTimeout(debounceRef.current);
  }, [newStaple]);

  async function fetchStaples() {
    const { data } = await supabase.from('pantry_staples').select('*').order('category').order('name');
    setStaples(data || []);
    setLoading(false);
  }

  function toTitleCase(str) {
    return str.trim().replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }

  async function addStaple(name) {
    const titled = toTitleCase(name);
    if (!titled) return;
    if (staples.find(s => s.name.toLowerCase() === titled.toLowerCase())) {
      setDuplicateWarning(`"${titled}" is already in your pantry.`);
      return;
    }
    setDuplicateWarning('');
    const { data, error } = await supabase.from('pantry_staples').insert([{ name: titled, category: newCategory }]).select();
    if (!error) {
      setStaples(prev => [...prev, data[0]].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
      showToast(`Added ${titled} to ${newCategory}`, 'success');
    }
    setNewStaple('');
    setNewCategory('Other');
  }

  async function confirmAndDelete() {
    if (!confirmDelete) return;
    await supabase.from('pantry_staples').delete().eq('id', confirmDelete.id);
    setStaples(prev => prev.filter(s => s.id !== confirmDelete.id));
    showToast(`Removed ${confirmDelete.name}`);
    setConfirmDelete(null);
  }

  function toggleSelect(id) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitBulkMode() {
    setBulkMode(false);
    setSelected(new Set());
    setConfirmBulkDelete(false);
  }

  async function deleteSelected() {
    if (selected.size === 0) return;
    const ids = [...selected];
    await supabase.from('pantry_staples').delete().in('id', ids);
    setStaples(prev => prev.filter(s => !ids.includes(s.id)));
    showToast(`Removed ${ids.length} ingredient${ids.length !== 1 ? 's' : ''}`);
    exitBulkMode();
  }

  async function addDefaults() {
    const existing = new Set(staples.map(s => s.name));
    const toAdd = DEFAULT_STAPLES.filter(s => !existing.has(s.name));
    if (toAdd.length === 0) { showToast('All defaults already added'); return; }
    const { data, error } = await supabase.from('pantry_staples').insert(toAdd).select();
    if (!error) {
      setStaples(prev => [...prev, ...data].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
      showToast(`Added ${data.length} staples`, 'success');
    }
  }

  const searchTerm = search.trim().toLowerCase();
  const filtered = searchTerm
    ? staples.filter(s => s.name.toLowerCase().includes(searchTerm))
    : staples;

  const grouped = filtered.reduce((acc, s) => {
    const cat = s.category || 'Other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(s);
    return acc;
  }, {});

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">My Pantry</h1>
        <p className="page-subtitle">Manage your pantry — these won't appear on grocery lists</p>
      </div>

      <div className="card" style={{ maxWidth: 600 }}>
        <div className="sticky-controls" style={{ background: 'var(--warm-white)', borderRadius: 'var(--radius) var(--radius) 0 0', marginTop: -24, marginLeft: -24, marginRight: -24, padding: '14px 24px 12px', marginBottom: 16 }}>
        {/* Add new */}
        {isLoggedIn && !bulkMode && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              className="input"
              aria-label="Add an ingredient to your pantry"
              placeholder="Type an ingredient..."
              value={newStaple}
              onChange={e => { setNewStaple(e.target.value); setDuplicateWarning(''); }}
              onKeyDown={e => e.key === 'Enter' && !detecting && addStaple(newStaple)}
              style={{ flex: 1 }}
            />
            <div style={{ position: 'relative' }}>
              <select
                className="input"
                value={newCategory}
                onChange={e => setNewCategory(e.target.value)}
                style={{ width: 'auto', paddingRight: detecting ? 32 : 14 }}
              >
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
              {detecting && (
                <div style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}>
                  <span className="spinner" style={{ width: 14, height: 14 }} />
                </div>
              )}
            </div>
            <button className="btn btn-primary" onClick={() => addStaple(newStaple)} disabled={!newStaple.trim() || detecting} title={!newStaple.trim() ? 'Type an ingredient to enable Add' : detecting ? 'Working out the category…' : undefined}>
              <Plus size={16} />
            </button>
          </div>
        )}

        {duplicateWarning && (
          <p style={{ fontSize: '0.85rem', color: '#C0392B', marginTop: -16, marginBottom: 12 }}>
            ⚠ {duplicateWarning}
          </p>
        )}
        {!duplicateWarning && detecting && (
          <p style={{ fontSize: '0.8rem', color: 'var(--ink-faint)', marginTop: -16, marginBottom: 12 }}>
            Detecting category...
          </p>
        )}

        {/* Search + bulk controls */}
        {staples.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            {!bulkMode && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="input"
                  aria-label="Search pantry"
              placeholder="Search pantry..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{ flex: 1 }}
                />
                {isLoggedIn && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => { setBulkMode(true); setSearch(''); }}
                    title="Remove multiple ingredients"
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    <Trash2 size={13} /> Remove Multiple
                  </button>
                )}
              </div>
            )}

            {!bulkMode && searchTerm && (
              <p style={{ fontSize: '0.8rem', color: 'var(--ink-faint)', marginTop: 6 }}>
                {filtered.length === 0 ? 'No matches' : `${filtered.length} result${filtered.length !== 1 ? 's' : ''}`}
                {' · '}
                <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', color: 'var(--terracotta)', cursor: 'pointer', padding: 0, fontSize: '0.8rem' }}>
                  Clear
                </button>
              </p>
            )}

            {bulkMode && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--sage-light)', borderRadius: 8, gap: 10 }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--sage)', fontWeight: 600 }}>
                  {selected.size === 0 ? 'Tap ingredients to select' : `${selected.size} selected`}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setConfirmBulkDelete(true)}
                    disabled={selected.size === 0}
                    style={{ background: '#C0392B', opacity: selected.size === 0 ? 0.5 : 1 }}
                  >
                    <Trash2 size={13} /> Remove {selected.size > 0 ? `(${selected.size})` : ''}
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={exitBulkMode}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 20 }}><span className="spinner" /></div>
        ) : staples.length === 0 ? (
          <p style={{ color: 'var(--ink-faint)', fontSize: '0.9rem' }}>No ingredients added yet. Add some above or use the defaults.</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--ink-faint)', fontSize: '0.9rem' }}>Nothing in your pantry matches "{search}".</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '1.5px', textTransform: 'uppercase', color: 'var(--ink-faint)', marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                  {category} <span style={{ color: 'var(--border)', fontWeight: 400 }}>({items.length})</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {items.map(s => {
                    const isSelected = selected.has(s.id);
                    return (
                      <div
                        key={s.id}
                        onClick={bulkMode ? () => toggleSelect(s.id) : undefined}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: bulkMode && isSelected ? 'var(--sage)' : 'var(--sage-light)',
                          color: bulkMode && isSelected ? '#fff' : 'var(--sage)',
                          padding: '4px 10px 4px 12px',
                          borderRadius: 20,
                          fontSize: '0.85rem',
                          cursor: bulkMode ? 'pointer' : 'default',
                          border: bulkMode ? `2px solid ${isSelected ? 'var(--sage)' : 'transparent'}` : 'none',
                          transition: 'background 0.15s, color 0.15s',
                          userSelect: 'none',
                        }}
                      >
                        {s.name}
                        {/* Single-remove X (non-bulk mode only) */}
                        {isLoggedIn && !bulkMode && (
                          <button
                            onClick={() => setConfirmDelete({ id: s.id, name: s.name })}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sage)', display: 'flex', alignItems: 'center', padding: 0 }}
                          >
                            <X size={12} />
                          </button>
                        )}
                        {/* Checkmark indicator in bulk mode */}
                        {bulkMode && (
                          <span style={{ display: 'flex', alignItems: 'center', marginLeft: 2 }}>
                            {isSelected
                              ? <CheckSquare size={13} />
                              : <Square size={13} style={{ opacity: 0.5 }} />
                            }
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Single-remove confirm modal */}
      {confirmDelete && (
        <div className="modal-overlay" onClick={() => setConfirmDelete(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h3 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 10 }}>Remove ingredient?</h3>
            <p style={{ color: 'var(--ink-light)', marginBottom: 20, fontSize: '0.9rem' }}>
              Remove <strong>{confirmDelete.name}</strong> from your pantry? It will start appearing on grocery lists.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={confirmAndDelete} style={{ background: '#C0392B' }}>Remove Ingredient</button>
              <button className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk-remove confirm modal */}
      {confirmBulkDelete && (
        <div className="modal-overlay" onClick={() => setConfirmBulkDelete(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <h3 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 10 }}>Remove {selected.size} ingredient{selected.size !== 1 ? 's' : ''}?</h3>
            <p style={{ color: 'var(--ink-light)', marginBottom: 12, fontSize: '0.9rem' }}>
              These will be removed from your pantry and start appearing on grocery lists:
            </p>
            <ul style={{ fontSize: '0.85rem', color: 'var(--ink-light)', marginBottom: 20, paddingLeft: 20, maxHeight: 180, overflowY: 'auto' }}>
              {staples.filter(s => selected.has(s.id)).map(s => (
                <li key={s.id}>{s.name}</li>
              ))}
            </ul>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary" onClick={deleteSelected} style={{ background: '#C0392B' }}>Remove Ingredients</button>
              <button className="btn btn-secondary" onClick={() => setConfirmBulkDelete(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
