import React, { useState, useEffect, useRef } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { RecipeCard } from '../components/RecipeCard';
import { RecipeModal } from '../components/RecipeModal';

const CUISINES = ['All Cuisines', 'American', 'Mexican', 'Italian', 'Asian', 'Indian', 'Mediterranean', 'French', 'Greek', 'Other'];
const SORTS = [
  { label: 'By Cuisine', value: 'by-cuisine' },
  { label: 'Newest', value: 'newest' },
  { label: 'Top Rated', value: 'top-rated' },
  { label: 'A–Z', value: 'a-z' },
  { label: 'Cook Time', value: 'cook-time' },
];
const PROTEIN_TYPES = [
  { label: 'All Proteins', value: 'all' },
  { label: 'Chicken', value: 'chicken', keywords: ['chicken'] },
  { label: 'Beef', value: 'beef', keywords: ['beef', 'steak', 'brisket', 'sirloin', 'ground beef', 'chuck'] },
  { label: 'Pork', value: 'pork', keywords: ['pork', 'bacon', 'ham', 'sausage', 'chorizo', 'prosciutto', 'pancetta', 'salami'] },
  { label: 'Fish & Seafood', value: 'seafood', keywords: ['fish', 'salmon', 'tuna', 'shrimp', 'crab', 'lobster', 'cod', 'tilapia', 'halibut', 'scallop', 'clam', 'mussel', 'oyster', 'mahi', 'snapper', 'bass', 'trout', 'anchovy', 'sardine'] },
  { label: 'Turkey', value: 'turkey', keywords: ['turkey'] },
  { label: 'Lamb', value: 'lamb', keywords: ['lamb', 'mutton'] },
  { label: 'Tofu / Tempeh', value: 'tofu', keywords: ['tofu', 'tempeh'] },
];
const MEAT_KEYWORDS = ['chicken', 'beef', 'steak', 'brisket', 'sirloin', 'pork', 'bacon', 'ham', 'sausage', 'chorizo', 'prosciutto', 'pancetta', 'salami', 'fish', 'salmon', 'tuna', 'shrimp', 'crab', 'lobster', 'cod', 'tilapia', 'halibut', 'scallop', 'clam', 'mussel', 'oyster', 'mahi', 'snapper', 'bass', 'trout', 'anchovy', 'sardine', 'turkey', 'lamb', 'mutton', 'duck', 'venison', 'veal', 'pepperoni', 'prawn'];
const DAIRY_EGG_KEYWORDS = ['milk', 'cheese', 'butter', 'cream', 'yogurt', 'egg', 'whey', 'ghee', 'mozzarella', 'parmesan', 'cheddar', 'brie', 'feta', 'ricotta', 'half and half', 'sour cream', 'heavy cream', 'creme fraiche'];
const TIME_BUCKETS = [
  { label: 'Under 30 min', test: t => t < 30 },
  { label: 'Under 45 min', test: t => t >= 30 && t < 45 },
  { label: 'Under 60 min', test: t => t >= 45 && t < 60 },
  { label: 'Over 60 min',  test: t => t >= 60 },
];

async function aiSearch(query, recipes) {
  const response = await fetch('/api/claude', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1000,
      system: `You are a recipe search assistant. Given a natural language query and a list of saved recipes, return a JSON array of recipe IDs that best match the query. Only return IDs from the provided list. If none match well, return an empty array. Return ONLY a valid JSON array of strings, no markdown, no explanation.`,
      messages: [{ role: 'user', content: `Query: "${query}"\n\nRecipes:\n${JSON.stringify(recipes.map(r => ({ id: r.id, title: r.title, description: r.description, cuisine: r.cuisine, cook_time: r.cook_time, tags: r.tags, ingredients: (r.ingredients || []).slice(0, 5).map(i => i.name) })))}` }],
    }),
  });
  const data = await response.json();
  const result = data.content[0].text.trim();
  try {
    const clean = result.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(clean);
  } catch (e) {
    return [];
  }
}

export function RecipeBookPage({ refreshTrigger, showToast, onAddToPlan, isLoggedIn }) {
  const [recipes, setRecipes] = useState([]);
  const [wishlist, setWishlist] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [cuisineFilter, setCuisineFilter] = useState('All Cuisines');
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [aiResults, setAiResults] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [sortBy, setSortBy] = useState('by-cuisine');
  const [pantryItems, setPantryItems] = useState([]);
  const [pantryFilter, setPantryFilter] = useState(false);
  const [proteinFilter, setProteinFilter] = useState('all');
  const [vegetarianFilter, setVegetarianFilter] = useState(false);
  const [veganFilter, setVeganFilter] = useState(false);

  useEffect(() => { fetchRecipes(); fetchWishlist(); fetchPantry(); }, [refreshTrigger]);

  async function fetchRecipes() {
    setLoading(true);
    const { data } = await supabase.from('recipes').select('*').order('created_at', { ascending: false });
    setRecipes(data || []);
    setLoading(false);
  }

  async function fetchWishlist() {
    const { data } = await supabase.from('wishlist').select('recipe_id');
    setWishlist(new Set((data || []).map(w => w.recipe_id)));
  }

  async function fetchPantry() {
    const { data } = await supabase.from('pantry_staples').select('name');
    setPantryItems((data || []).map(p => p.name.toLowerCase()));
  }

  function hasAllIngredients(recipe) {
    const ingredients = recipe.ingredients || [];
    if (ingredients.length === 0) return false;
    return ingredients.every(ing => {
      if (!ing.name) return true;
      const name = ing.name.toLowerCase();
      return pantryItems.some(p => name.includes(p) || p.includes(name));
    });
  }

  function recipeHasProtein(recipe, keywords) {
    // Only check ingredients categorized as Protein — avoids condiments like fish sauce, oyster sauce, etc.
    const proteinNames = (recipe.ingredients || [])
      .filter(i => i.category === 'Protein')
      .map(i => (i.name || '').toLowerCase());
    return proteinNames.some(n => keywords.some(k => n.includes(k)));
  }

  function isVegetarian(recipe) {
    const proteinNames = (recipe.ingredients || [])
      .filter(i => i.category === 'Protein')
      .map(i => (i.name || '').toLowerCase());
    return !proteinNames.some(n => MEAT_KEYWORDS.some(k => n.includes(k)));
  }

  function isVegan(recipe) {
    const allNames = (recipe.ingredients || []).map(i => (i.name || '').toLowerCase());
    const proteinNames = (recipe.ingredients || [])
      .filter(i => i.category === 'Protein')
      .map(i => (i.name || '').toLowerCase());
    // Meat check: Protein category only (avoids fish sauce etc.)
    // Dairy/egg check: all categories since butter/milk/eggs appear across categories
    return !proteinNames.some(n => MEAT_KEYWORDS.some(k => n.includes(k))) &&
           !allNames.some(n => DAIRY_EGG_KEYWORDS.some(k => n.includes(k)));
  }

  async function handleRate(id, rating) {
    await supabase.from('recipes').update({ rating }).eq('id', id);
    setRecipes(prev => prev.map(r => r.id === id ? { ...r, rating } : r));
    showToast('Rating saved', 'success');
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this recipe?')) return;
    const { error } = await supabase.from('recipes').delete().eq('id', id);
    if (!error) {
      setRecipes(prev => prev.filter(r => r.id !== id));
      showToast('Recipe deleted');
    }
  }

  async function handleWishlist(recipe) {
    if (wishlist.has(recipe.id)) {
      await supabase.from('wishlist').delete().eq('recipe_id', recipe.id);
      setWishlist(prev => { const s = new Set(prev); s.delete(recipe.id); return s; });
      showToast('Removed from wishlist');
    } else {
      await supabase.from('wishlist').insert([{ recipe_id: recipe.id, recipe_title: recipe.title }]);
      setWishlist(prev => new Set([...prev, recipe.id]));
      showToast('Saved to wishlist ♥', 'success');
    }
  }

  async function handleAiSearch() {
    if (!query.trim() || recipes.length === 0) return;
    setAiLoading(true);
    try {
      const ids = await aiSearch(query.trim(), recipes);
      setAiResults(ids);
      if (ids.length === 0) showToast('No matches found — try different wording');
    } catch (e) {
      showToast('Search failed, try again', 'error');
    }
    setAiLoading(false);
  }

  function clearSearch() { setQuery(''); setAiResults(null); }

  let filtered = recipes;
  if (aiResults !== null) {
    filtered = recipes.filter(r => aiResults.includes(r.id));
  } else if (query.trim()) {
    filtered = recipes.filter(r =>
      r.title.toLowerCase().includes(query.toLowerCase()) ||
      r.description?.toLowerCase().includes(query.toLowerCase())
    );
  }
  if (cuisineFilter !== 'All Cuisines') filtered = filtered.filter(r => r.cuisine === cuisineFilter);
  if (pantryFilter) filtered = filtered.filter(r => hasAllIngredients(r));
  if (proteinFilter !== 'all') {
    const pt = PROTEIN_TYPES.find(p => p.value === proteinFilter);
    if (pt) filtered = filtered.filter(r => recipeHasProtein(r, pt.keywords));
  }
  if (veganFilter) filtered = filtered.filter(r => isVegan(r));
  else if (vegetarianFilter) filtered = filtered.filter(r => isVegetarian(r));

  if (sortBy === 'top-rated') {
    filtered = [...filtered].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (sortBy === 'a-z') {
    filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortBy === 'cook-time') {
    filtered = [...filtered].sort((a, b) => {
      const tA = (a.prep_time || 0) + (a.cook_time || 0);
      const tB = (b.prep_time || 0) + (b.cook_time || 0);
      return tA - tB;
    });
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Recipe Book</h1>
        <p className="page-subtitle">{recipes.length} saved recipe{recipes.length !== 1 ? 's' : ''}{wishlist.size > 0 ? ` · ${wishlist.size} wishlisted` : ''}</p>
      </div>

      <div className="sticky-controls">
        <div style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-faint)' }} />
              <input className="input"
                placeholder='Try "quick chicken dinner" or "1 pot beef" or "fancy anniversary dinner"...'
                value={query}
                onChange={e => { setQuery(e.target.value); if (aiResults) setAiResults(null); }}
                onKeyDown={e => e.key === 'Enter' && handleAiSearch()}
                style={{ paddingLeft: 36, paddingRight: query ? 36 : 14 }} />
              {query && (
                <button onClick={clearSearch} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', display: 'flex' }}>
                  <X size={14} />
                </button>
              )}
            </div>
            <button className="btn btn-primary" onClick={handleAiSearch} disabled={aiLoading || !query.trim()} style={{ whiteSpace: 'nowrap' }}>
              {aiLoading ? <span className="spinner" /> : <><Sparkles size={15} /> Search</>}
            </button>
          </div>
          {aiResults !== null && (
            <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--terracotta)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={12} />
              AI found {filtered.length} match{filtered.length !== 1 ? 'es' : ''} for "{query}"
              <button onClick={clearSearch} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', fontSize: '0.82rem', textDecoration: 'underline' }}>Clear</button>
            </div>
          )}
        </div>

        <div className="filter-row" style={{ display: 'flex', gap: 10, marginBottom: 0, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="filter-dropdowns">
          <select className="input" value={cuisineFilter} onChange={e => setCuisineFilter(e.target.value)} style={{ width: 'auto' }}>
            {CUISINES.map(c => <option key={c}>{c}</option>)}
          </select>
          <select className="input" value={proteinFilter} onChange={e => setProteinFilter(e.target.value)} style={{ width: 'auto' }}>
            {PROTEIN_TYPES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </div>
        <div className="filter-toggles">
          <button
            onClick={() => { setVegetarianFilter(v => !v); setVeganFilter(false); }}
            className={vegetarianFilter ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            style={{ whiteSpace: 'nowrap' }}
          >
            Vegetarian
          </button>
          <button
            onClick={() => { setVeganFilter(v => !v); setVegetarianFilter(false); }}
            className={veganFilter ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            style={{ whiteSpace: 'nowrap' }}
          >
            Vegan
          </button>
          <button
            onClick={() => setPantryFilter(p => !p)}
            className={pantryFilter ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
            style={{ whiteSpace: 'nowrap' }}
            title="Show only recipes you can make with your pantry"
          >
            Ready to cook
          </button>
        </div>
        <select className="input sort-select" value={sortBy} onChange={e => setSortBy(e.target.value)} style={{ width: 'auto', marginLeft: 'auto' }}>
          {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        </div>
      </div>

      <div style={{ marginTop: 20 }}>
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}><span className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>{recipes.length === 0 ? 'No recipes yet' : 'No results'}</h3>
          <p>{recipes.length === 0 ? 'Add your first recipe to get started' : 'Try different search terms or filters'}</p>
        </div>
      ) : sortBy === 'by-cuisine' ? (
        <>
          {(() => {
            const groups = {};
            filtered.forEach(r => {
              const key = r.cuisine || 'Other';
              if (!groups[key]) groups[key] = [];
              groups[key].push(r);
            });
            return Object.entries(groups)
              .sort(([a], [b]) => {
                if (a === 'Other') return 1;
                if (b === 'Other') return -1;
                return a.localeCompare(b);
              })
              .map(([cuisine, group]) => (
                <div key={cuisine} style={{ marginBottom: 32 }}>
                  <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
                    {cuisine} <span style={{ fontWeight: 400, opacity: 0.6 }}>({group.length})</span>
                  </h3>
                  <div className="recipe-grid">
                    {group.map(r => (
                      <RecipeCard key={r.id} recipe={r}
                        onRate={handleRate}
                        onDelete={isLoggedIn ? handleDelete : null}
                        onView={setSelectedRecipe}
                        onWishlist={handleWishlist}
                        onAddToPlan={onAddToPlan}
                        isWishlisted={wishlist.has(r.id)}
                      />
                    ))}
                  </div>
                </div>
              ));
          })()}
        </>
      ) : sortBy === 'cook-time' ? (
        <>
          {TIME_BUCKETS.map(bucket => {
            const group = filtered.filter(r => bucket.test((r.prep_time || 0) + (r.cook_time || 0)));
            if (group.length === 0) return null;
            return (
              <div key={bucket.label} style={{ marginBottom: 32 }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 14 }}>
                  {bucket.label}
                </h3>
                <div className="recipe-grid">
                  {group.map(r => (
                    <RecipeCard key={r.id} recipe={r}
                      onRate={handleRate}
                      onDelete={isLoggedIn ? handleDelete : null}
                      onView={setSelectedRecipe}
                      onWishlist={handleWishlist}
                      onAddToPlan={onAddToPlan}
                      isWishlisted={wishlist.has(r.id)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </>
      ) : (
        <div className="recipe-grid">
          {filtered.map(r => (
            <RecipeCard key={r.id} recipe={r}
              onRate={handleRate}
              onDelete={isLoggedIn ? handleDelete : null}
              onView={setSelectedRecipe}
              onWishlist={handleWishlist}
              onAddToPlan={onAddToPlan}
              isWishlisted={wishlist.has(r.id)}
            />
          ))}
        </div>
      )}
      </div>

      {selectedRecipe && <RecipeModal
        recipe={selectedRecipe}
        onClose={() => setSelectedRecipe(null)}
        showToast={showToast}
        isLoggedIn={isLoggedIn}
        onSaved={(updated) => {
          setRecipes(prev => prev.map(r => r.id === updated.id ? updated : r));
          setSelectedRecipe(updated);
        }}
      />}
    </div>
  );
}
