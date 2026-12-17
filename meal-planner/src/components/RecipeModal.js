import React, { useState, useEffect } from 'react';
import { X, Pencil, Plus, Save, FileText } from 'lucide-react';
import { supabase } from '../lib/supabase';

const CATEGORIES = ['Produce', 'Protein', 'Dairy', 'Pantry', 'Frozen', 'Bakery', 'Beverages', 'Other'];
const CUISINES = ['American', 'Mexican', 'Italian', 'Asian', 'Indian', 'Mediterranean', 'French', 'Greek', 'Other'];

function scaleAmount(amount, scale) {
  const num = parseFloat(amount);
  if (isNaN(num)) return amount;
  const scaled = num * scale;
  if (scaled % 1 === 0) return String(scaled);
  return String(Math.round(scaled * 100) / 100);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function openRecipeCard(recipe, servings, scale, isLoggedIn) {
  const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);

  // Build scaled ingredients list
  const ingredients = (recipe.ingredients || []);

  // Build grocery list: group by category, all ingredients included
  const groceryMap = {};
  ingredients.forEach(ing => {
    if (!ing.name) return;
    const cat = ing.category || 'Other';
    if (!groceryMap[cat]) groceryMap[cat] = [];
    const scaledAmt = scaleAmount(ing.amount, scale);
    const label = [scaledAmt, ing.unit, ing.name].filter(Boolean).join(' ');
    groceryMap[cat].push(label);
  });

  const groceryCatOrder = ['Produce', 'Protein', 'Dairy', 'Pantry', 'Frozen', 'Bakery', 'Beverages', 'Other'];
  const groceryCategories = groceryCatOrder.filter(c => groceryMap[c] && groceryMap[c].length > 0);
  const extraCats = Object.keys(groceryMap).filter(c => !groceryCatOrder.includes(c));
  const allGroceryCats = [...groceryCategories, ...extraCats];

  const hasGrocery = allGroceryCats.length > 0;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(recipe.title)} — Recipe Card</title>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :root {
      --terracotta: #C0533A;
      --cream: #FAF7F2;
      --ink: #2C2825;
      --ink-light: #5A524A;
      --ink-faint: #9C8F84;
      --border: #E8E0D8;
      --white: #FFFFFF;
    }

    body {
      font-family: 'Inter', sans-serif;
      background: var(--cream);
      color: var(--ink);
      padding: 32px 24px;
      max-width: 820px;
      margin: 0 auto;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* ── Header ── */
    .card-header {
      border-bottom: 2px solid var(--terracotta);
      padding-bottom: 16px;
      margin-bottom: 24px;
    }

    .card-title {
      font-family: 'Playfair Display', serif;
      font-size: 2rem;
      font-weight: 700;
      color: var(--ink);
      line-height: 1.2;
      margin-bottom: 10px;
    }

    .card-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .meta-label {
      font-size: 0.65rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--terracotta);
    }

    .meta-value {
      font-size: 0.95rem;
      font-weight: 500;
      color: var(--ink);
    }

    /* ── Two-column body ── */
    .card-body {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-bottom: 32px;
    }

    @media (max-width: 600px) {
      .card-body { grid-template-columns: 1fr; }
    }

    .section-title {
      font-family: 'Playfair Display', serif;
      font-size: 1.1rem;
      font-weight: 600;
      color: var(--ink);
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
      margin-bottom: 14px;
    }

    /* ── Ingredients ── */
    .ingredient-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .ingredient-list li {
      font-size: 0.88rem;
      color: var(--ink-light);
      display: flex;
      gap: 8px;
      align-items: baseline;
      line-height: 1.4;
    }

    .ingredient-list li::before {
      content: '●';
      color: var(--terracotta);
      font-size: 0.6rem;
      flex-shrink: 0;
      margin-top: 2px;
    }

    .ingredient-list strong {
      color: var(--ink);
    }

    /* ── Steps ── */
    .step-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .step-list li {
      display: flex;
      gap: 10px;
      font-size: 0.88rem;
      color: var(--ink-light);
      line-height: 1.55;
    }

    .step-num {
      color: var(--terracotta);
      font-weight: 700;
      flex-shrink: 0;
      font-size: 0.82rem;
      padding-top: 1px;
      min-width: 18px;
    }

    /* ── Grocery list ── */
    .grocery-section {
      border-top: 2px solid var(--border);
      padding-top: 24px;
    }

    .grocery-title {
      font-family: 'Playfair Display', serif;
      font-size: 1.3rem;
      font-weight: 700;
      margin-bottom: 20px;
      color: var(--ink);
    }

    .grocery-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 20px;
    }

    .grocery-cat-title {
      font-size: 0.65rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--terracotta);
      margin-bottom: 8px;
    }

    .grocery-items {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .grocery-items li {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      font-size: 0.85rem;
      color: var(--ink-light);
      line-height: 1.4;
    }

    .grocery-items li::before {
      content: '☐';
      color: var(--ink-faint);
      flex-shrink: 0;
      font-size: 1rem;
      line-height: 1.1;
    }

    /* Interactive checkboxes (logged-in) */
    .grocery-items.interactive li {
      cursor: pointer;
      border-radius: 4px;
      padding: 2px 4px;
      margin: 0 -4px;
      transition: background 0.1s;
    }
    .grocery-items.interactive li:hover { background: rgba(0,0,0,0.04); }
    .grocery-items.interactive li::before { content: none; }
    .grocery-items.interactive .cb {
      flex-shrink: 0;
      font-size: 1rem;
      line-height: 1.1;
      color: var(--ink-faint);
      transition: color 0.15s;
      user-select: none;
    }

    /* ── Print ── */
    @media print {
      body { padding: 16px; background: white; }
      .no-print { display: none !important; }
    }

    /* ── Print button ── */
    .print-btn {
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: var(--terracotta);
      color: white;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-family: 'Inter', sans-serif;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0,0,0,0.18);
    }

    .print-btn:hover { background: #a84530; }

    @media print {
      .print-btn { display: none; }
    }
  </style>
</head>
<body>

  <button class="print-btn no-print" onclick="window.print()">🖨 Print / Save PDF</button>

  <!-- Header -->
  <div class="card-header">
    <h1 class="card-title">${escapeHtml(recipe.title)}</h1>
    <div class="card-meta">
      <div class="meta-item">
        <span class="meta-label">Servings</span>
        <span class="meta-value">${servings}</span>
      </div>
      ${recipe.prep_time ? `<div class="meta-item">
        <span class="meta-label">Prep</span>
        <span class="meta-value">${recipe.prep_time} min</span>
      </div>` : ''}
      ${recipe.cook_time ? `<div class="meta-item">
        <span class="meta-label">Cook</span>
        <span class="meta-value">${recipe.cook_time} min</span>
      </div>` : ''}
      ${totalTime > 0 ? `<div class="meta-item">
        <span class="meta-label">Total</span>
        <span class="meta-value">${totalTime} min</span>
      </div>` : ''}
      ${recipe.cuisine ? `<div class="meta-item">
        <span class="meta-label">Cuisine</span>
        <span class="meta-value">${escapeHtml(recipe.cuisine)}</span>
      </div>` : ''}
    </div>
  </div>

  <!-- Ingredients + Steps -->
  <div class="card-body">
    <div>
      <h2 class="section-title">Ingredients</h2>
      <ul class="ingredient-list">
        ${ingredients.map(ing => {
          const scaledAmt = scaleAmount(ing.amount, scale);
          const qty = [scaledAmt, ing.unit].filter(Boolean).join(' ');
          return `<li><span><strong>${escapeHtml(qty)}</strong>${qty ? ' ' : ''}${escapeHtml(ing.name)}</span></li>`;
        }).join('\n        ')}
      </ul>
    </div>
    <div>
      <h2 class="section-title">Steps</h2>
      <ol class="step-list">
        ${(recipe.steps || []).sort((a, b) => a.order - b.order).map((step, i) => `<li>
          <span class="step-num">${i + 1}.</span>
          <span>${escapeHtml(step.instruction)}</span>
        </li>`).join('\n        ')}
      </ol>
    </div>
  </div>

  ${hasGrocery ? `<!-- Grocery List -->
  <div class="grocery-section">
    <h2 class="grocery-title">Grocery List</h2>
    ${isLoggedIn ? `<p style="font-size:0.78rem;color:var(--ink-faint);margin-bottom:16px;margin-top:-8px;">Tap an item to mark off what you already have.</p>` : ''}
    <div class="grocery-grid">
      ${allGroceryCats.map(cat => `<div>
        <div class="grocery-cat-title">${escapeHtml(cat)}</div>
        <ul class="grocery-items${isLoggedIn ? ' interactive' : ''}">
          ${groceryMap[cat].map(item => isLoggedIn
            ? `<li onclick="toggle(this)"><span class="cb">☐</span><span class="item-text">${escapeHtml(item)}</span></li>`
            : `<li>${escapeHtml(item)}</li>`
          ).join('\n          ')}
        </ul>
      </div>`).join('\n      ')}
    </div>
  </div>` : ''}

  ${isLoggedIn ? `<script>
function toggle(el) {
  var on = el.dataset.on === '1';
  el.dataset.on = on ? '0' : '1';
  var cb = el.querySelector('.cb');
  var txt = el.querySelector('.item-text');
  if (!on) {
    cb.textContent = '✗';
    cb.style.color = '#C0533A';
    txt.style.textDecoration = 'line-through';
    txt.style.opacity = '0.45';
  } else {
    cb.textContent = '☐';
    cb.style.color = '';
    txt.style.textDecoration = '';
    txt.style.opacity = '';
  }
}
</script>` : ''}
</body>
</html>`;

  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    // Popup was blocked — fall back to a blob URL the user can open themselves
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export function RecipeModal({ recipe, onClose, onSaved, showToast, isLoggedIn: isLoggedInProp }) {
  const isLoggedIn = isLoggedInProp ?? (sessionStorage.getItem('mp_auth') === 'true');
  const [servings, setServings] = useState(recipe?.servings || 2);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState('');
  const [generatingCard, setGeneratingCard] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);

  async function handleSourcePdfUpload(e) {
    const file = e.target.files[0];
    if (!file || file.type !== 'application/pdf') return;
    setUploadingPdf(true);
    try {
      const filename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error } = await supabase.storage.from('recipe-pdfs').upload(filename, file, { contentType: 'application/pdf' });
      if (error) throw error;
      const { data: { publicUrl } } = supabase.storage.from('recipe-pdfs').getPublicUrl(filename);
      setDraft(d => ({ ...d, source_url: publicUrl }));
      showToast('PDF uploaded!', 'success');
    } catch (err) {
      showToast('Upload failed — make sure the recipe-pdfs bucket exists in Supabase.', 'error');
    } finally {
      setUploadingPdf(false);
      e.target.value = '';
    }
  }

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  if (!recipe) return null;

  const baseServings = recipe.servings || servings;
  const scale = servings / baseServings;
  const totalTime = (recipe.prep_time || 0) + (recipe.cook_time || 0);

  function startEdit() {
    setDraft({ ...recipe, ingredients: recipe.ingredients || [], steps: recipe.steps || [] });
    setEditing(true);
  }

  async function handleRecipeCard() {
    setGeneratingCard(true);
    try {
      await openRecipeCard(recipe, servings, scale, isLoggedIn);
    } catch (e) {
      showToast('Could not open recipe card.', 'error');
    }
    setGeneratingCard(false);
  }

  function updateIngredient(i, field, val) {
    const updated = [...draft.ingredients];
    updated[i] = { ...updated[i], [field]: val };
    setDraft({ ...draft, ingredients: updated });
  }

  function addIngredient() {
    setDraft({ ...draft, ingredients: [...draft.ingredients, { name: '', amount: '', unit: '', category: 'Other' }] });
  }

  function removeIngredient(i) {
    setDraft({ ...draft, ingredients: draft.ingredients.filter((_, idx) => idx !== i) });
  }

  function updateStep(i, val) {
    const updated = [...draft.steps];
    updated[i] = { ...updated[i], instruction: val };
    setDraft({ ...draft, steps: updated });
  }

  function addStep() {
    setDraft({ ...draft, steps: [...draft.steps, { order: draft.steps.length + 1, instruction: '' }] });
  }

  function removeStep(i) {
    setDraft({ ...draft, steps: draft.steps.filter((_, idx) => idx !== i).map((s, idx) => ({ ...s, order: idx + 1 })) });
  }

  async function saveEdit() {
    if (!draft.title.trim()) { setTitleError('Enter a title for the recipe, then press Save Changes.'); showToast('Add a recipe title to save', 'error'); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from('recipes').update({
        title: draft.title,
        description: draft.description,
        prep_time: parseInt(draft.prep_time) || null,
        cook_time: parseInt(draft.cook_time) || null,
        servings: parseInt(draft.servings) || null,
        cuisine: draft.cuisine,
        tags: draft.tags,
        source_url: draft.source_url,
        ingredients: draft.ingredients,
        steps: draft.steps,
      }).eq('id', recipe.id);
      if (error) throw error;
      showToast('Recipe saved!', 'success');
      setEditing(false);
      onSaved && onSaved({ ...recipe, ...draft });
    } catch (e) {
      showToast("Couldn't save your changes. Check your connection and try again. Your edits are still on screen.", 'error');
    }
    setSaving(false);
  }

  // EDIT MODE
  if (editing && draft) {
    return (
      <div className="modal-overlay" onClick={() => setEditing(false)}>
        <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 700 }}>
          <div className="modal-header">
            <h2 className="modal-title">Edit Recipe</h2>
            <button className="btn btn-ghost" onClick={() => setEditing(false)}><X size={18} /></button>
          </div>

          {/* Basic info */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="label">Title *</label>
              <input className={`input${titleError ? ' has-error' : ''}`} aria-invalid={!!titleError} value={draft.title} onChange={e => { setDraft({ ...draft, title: e.target.value }); setTitleError(''); }} />
              {titleError && <p className="field-error" role="alert">{titleError}</p>}
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="label">Description</label>
              <textarea className="input" rows={2} value={draft.description || ''} onChange={e => setDraft({ ...draft, description: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">Prep Time (min)</label>
              <input className="input" type="number" value={draft.prep_time || ''} onChange={e => setDraft({ ...draft, prep_time: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">Cook Time (min)</label>
              <input className="input" type="number" value={draft.cook_time || ''} onChange={e => setDraft({ ...draft, cook_time: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">Servings</label>
              <input className="input" type="number" value={draft.servings || ''} onChange={e => setDraft({ ...draft, servings: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="label">Cuisine</label>
              <select className="input" value={draft.cuisine || ''} onChange={e => setDraft({ ...draft, cuisine: e.target.value })}>
                <option value="">Select...</option>
                {CUISINES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="label">Source (optional)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input className="input" placeholder="Instagram, YouTube, website URL, or any reference…" value={draft.source_url || ''} onChange={e => setDraft({ ...draft, source_url: e.target.value })} style={{ flex: 1 }} />
                <label title="Upload a PDF" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, flexShrink: 0, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--warm-white)', cursor: uploadingPdf ? 'wait' : 'pointer', color: 'var(--terracotta)' }}>
                  {uploadingPdf ? <span className="spinner" /> : <FileText size={16} />}
                  <input type="file" accept="application/pdf" onChange={handleSourcePdfUpload} style={{ display: 'none' }} disabled={uploadingPdf} />
                </label>
              </div>
              {draft.source_url && draft.source_url.includes('recipe-pdfs') && (
                <p style={{ fontSize: '0.78rem', color: 'var(--ink-faint)', marginTop: 4 }}>📄 PDF attached</p>
              )}
            </div>
          </div>

          {/* Ingredients */}
          <div style={{ marginBottom: 16 }}>
            <h4 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 8 }}>Ingredients</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '90px 90px 1fr 110px 28px', gap: 6, marginBottom: 4 }}>
              {['Amount', 'Unit', 'Ingredient', 'Category', ''].map((h, i) => (
                <span key={i} style={{ fontSize: '0.72rem', color: 'var(--ink-faint)', fontWeight: 600, textTransform: 'uppercase' }}>{h}</span>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {draft.ingredients.map((ing, i) => (
                <div key={i} className="ingredient-row" style={{ display: 'grid', gridTemplateColumns: '90px 90px 1fr 110px 28px', gap: 6, alignItems: 'center' }}>
                  <input className="input" aria-label={`Ingredient ${i + 1} amount`} placeholder="1.5" value={ing.amount} onChange={e => updateIngredient(i, 'amount', e.target.value)} style={{ fontSize: '0.85rem' }} />
                  <input className="input" aria-label={`Ingredient ${i + 1} unit`} placeholder="cup" value={ing.unit} onChange={e => updateIngredient(i, 'unit', e.target.value)} style={{ fontSize: '0.85rem' }} />
                  <input className="input" aria-label={`Ingredient ${i + 1} name`} placeholder="ingredient" value={ing.name} onChange={e => updateIngredient(i, 'name', e.target.value)} style={{ fontSize: '0.85rem' }} />
                  <select className="input" aria-label={`Ingredient ${i + 1} category`} value={ing.category || 'Other'} onChange={e => updateIngredient(i, 'category', e.target.value)} style={{ fontSize: '0.82rem' }}>
                    {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select>
                  <button onClick={() => removeIngredient(i)} style={{ background: 'none', border: 'none', color: 'var(--ink-faint)', cursor: 'pointer' }}>
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button className="btn btn-ghost btn-sm" onClick={addIngredient} style={{ marginTop: 8 }}>
              <Plus size={14} /> Add ingredient
            </button>
          </div>

          {/* Steps */}
          <div style={{ marginBottom: 20 }}>
            <h4 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 8 }}>Steps</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {draft.steps.map((step, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--terracotta)', fontWeight: 700, minWidth: 20, paddingTop: 10, fontSize: '0.85rem' }}>{i + 1}.</span>
                  <textarea className="input" rows={2} value={step.instruction} onChange={e => updateStep(i, e.target.value)} style={{ flex: 1, fontSize: '0.88rem' }} />
                  <button onClick={() => removeStep(i)} style={{ background: 'none', border: 'none', color: 'var(--ink-faint)', cursor: 'pointer', paddingTop: 10 }}>
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
            <button className="btn btn-ghost btn-sm" onClick={addStep} style={{ marginTop: 8 }}>
              <Plus size={14} /> Add step
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={saveEdit} disabled={saving} title={saving ? 'Saving…' : undefined}>
              {saving ? <span className="spinner" /> : <><Save size={15} /> Save Changes</>}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // VIEW MODE
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 660 }}>
        <div className="modal-header">
          <div style={{ flex: 1 }}>
            <h2 className="modal-title">{recipe.title}</h2>
            <div style={{ display: 'flex', gap: 12, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {recipe.prep_time && <span style={{ fontSize: '0.82rem', color: 'var(--ink-faint)' }}>Prep: {recipe.prep_time}m</span>}
              {recipe.cook_time && <span style={{ fontSize: '0.82rem', color: 'var(--ink-faint)' }}>Cook: {recipe.cook_time}m</span>}
              {totalTime > 0 && <span style={{ fontSize: '0.82rem', color: 'var(--ink-faint)' }}>Total: {totalTime}m</span>}
            </div>
          </div>
          <div className="modal-actions" style={{ display: 'flex', gap: 4 }}>
            <button className="btn btn-secondary btn-sm" onClick={handleRecipeCard} disabled={generatingCard}
              title="Open recipe card in new tab">
              <FileText size={13} /> {generatingCard ? 'Loading…' : 'Recipe Card'}
            </button>
            {isLoggedIn && (
              <button className="btn btn-secondary btn-sm" onClick={startEdit}>
                <Pencil size={13} /> Edit
              </button>
            )}
            <button className="btn btn-ghost" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        {recipe.description && (
          <p className="readable" style={{ color: 'var(--ink-light)', fontSize: '0.9rem', lineHeight: 1.6, marginBottom: 16 }}>
            {recipe.description}
          </p>
        )}

        {/* Servings scaler */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--cream)', borderRadius: 8, padding: '10px 14px', marginBottom: 20 }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--ink-light)' }}>Servings:</span>
          <button onClick={() => setServings(s => Math.max(1, s - 1))}
            style={{ background: 'var(--warm-white)', border: '1px solid var(--border)', borderRadius: 6, width: 28, height: 28, cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
          <span style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.2rem', minWidth: 24, textAlign: 'center' }}>{servings}</span>
          <button onClick={() => setServings(s => s + 1)}
            style={{ background: 'var(--warm-white)', border: '1px solid var(--border)', borderRadius: 6, width: 28, height: 28, cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
          {scale !== 1 && <span style={{ fontSize: '0.78rem', color: 'var(--terracotta)', marginLeft: 4 }}>{Math.round(scale * 10) / 10}× recipe</span>}
          {scale !== 1 && (
            <button onClick={() => setServings(recipe.servings || 2)}
              style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--ink-faint)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
              Reset
            </button>
          )}
        </div>

        <div className="recipe-view-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          <div>
            <h4 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 12 }}>Ingredients</h4>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 7 }}>
              {(recipe.ingredients || []).map((ing, i) => (
                <li key={i} style={{ fontSize: '0.88rem', color: 'var(--ink-light)', display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <span style={{ color: 'var(--terracotta)', fontSize: '0.7rem', flexShrink: 0 }}>●</span>
                  <span><strong>{scaleAmount(ing.amount, scale)} {ing.unit}</strong> {ing.name}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 style={{ fontFamily: 'Playfair Display, serif', marginBottom: 12 }}>Steps</h4>
            <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(recipe.steps || []).sort((a, b) => a.order - b.order).map((step, i) => (
                <li key={i} style={{ fontSize: '0.85rem', color: 'var(--ink-light)', lineHeight: 1.5, display: 'flex', gap: 10 }}>
                  <span style={{ color: 'var(--terracotta)', fontWeight: 700, flexShrink: 0, fontSize: '0.82rem' }}>{i + 1}.</span>
                  <span className="readable">{step.instruction}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {recipe.source_url && (
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <a href={recipe.source_url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: '0.82rem', color: 'var(--ink-faint)', textDecoration: 'none' }}>
              View original recipe ↗
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
