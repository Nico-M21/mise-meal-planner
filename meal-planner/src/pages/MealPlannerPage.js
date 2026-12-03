import React, { useState, useEffect } from 'react';
import { Shuffle, BookOpen, Check, ChevronDown, ChevronUp, ShoppingCart, Bookmark, Eye, ArrowLeft } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { suggestMeals, swapMeal, buildGroceryList } from '../lib/ai';
import { RecipeModal } from '../components/RecipeModal';

const PROTEINS = ['Any', 'Chicken', 'Beef', 'Pork', 'Fish', 'Shrimp', 'Vegetarian', 'Vegan'];
const CUISINES = ['Any', 'American', 'Mexican', 'Italian', 'Asian', 'Thai', 'Chinese', 'Japanese', 'Indian', 'Mediterranean'];
const COOK_TIMES = [{ label: 'Any', value: '' }, { label: 'Under 30 min', value: 30 }, { label: 'Under 45 min', value: 45 }, { label: 'Under 60 min', value: 60 }];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function MealPlannerPage({ showToast, pendingRecipe, onPendingClear }) {
  const [savedRecipes, setSavedRecipes] = useState([]);
  const [pantryStaples, setPantryStaples] = useState([]);
  const [wishlistRecipes, setWishlistRecipes] = useState([]);
  const [step, setStep] = useState('form');
  const [recipeSearch, setRecipeSearch] = useState('');

  const [mealCount, setMealCount] = useState(5);
  const [selectedDays, setSelectedDays] = useState([]);
  const [protein, setProtein] = useState('Any');
  const [cuisine, setCuisine] = useState('Any');
  const [cookTime, setCookTime] = useState('');

  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [swapping, setSwapping] = useState(null);

  const [groceryList, setGroceryList] = useState({});
  const [checkedItems, setCheckedItems] = useState({});

  const [pickingFor, setPickingFor] = useState(null); // index or 'add'
  const [expandedMeal, setExpandedMeal] = useState(null);
  const [addMode, setAddMode] = useState(false); // adding vs swapping
  const [pickerCuisine, setPickerCuisine] = useState('All');
  const [viewingRecipe, setViewingRecipe] = useState(null);

  useEffect(() => {
    supabase.from('recipes').select('*').then(({ data }) => setSavedRecipes(data || []));
    supabase.from('pantry_staples').select('name').then(({ data }) => setPantryStaples((data || []).map(d => d.name)));
    fetchWishlist();
  }, []);

  async function fetchWishlist() {
    const { data } = await supabase.from('wishlist').select('recipe_id, recipes(*)');
    setWishlistRecipes((data || []).map(w => w.recipes).filter(Boolean));
  }

  async function clearWishlistItem(recipeId) {
    await supabase.from('wishlist').delete().eq('recipe_id', recipeId);
    setWishlistRecipes(prev => prev.filter(r => r.id !== recipeId));
  }

  function toggleDay(day) {
    setSelectedDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  }

  async function generatePlan() {
    setLoading(true);
    try {
      const filters = {
        count: mealCount,
        days: selectedDays.length ? selectedDays : null,
        protein: protein !== 'Any' ? protein : null,
        cuisine: cuisine !== 'Any' ? cuisine : null,
        cookTime: cookTime || null,
        savedRecipes,
        pantryStaples,
        wishlistRecipes,
      };
      const suggested = await suggestMeals(filters);
      const withServings = suggested.map(m => ({ ...m, targetServings: m.servings || 2 }));
      setMeals(withServings);
      setStep('plan');
    } catch (e) {
      showToast(e.message?.includes('timeout') ? 'Request timed out — try fewer meals or simpler filters' : 'Failed to generate meal plan. Try again.', 'error');
    }
    setLoading(false);
  }

  async function handleSwapAI(index) {
    setSwapping(index);
    try {
      const filters = { protein: protein !== 'Any' ? protein : null, cuisine: cuisine !== 'Any' ? cuisine : null, cookTime: cookTime || null };
      const newMeal = await swapMeal({ currentMeal: meals[index], filters, savedRecipes, pantryStaples });
      const updated = [...meals];
      updated[index] = { ...newMeal, targetServings: newMeal.servings || 2 };
      setMeals(updated);
    } catch (e) {
      showToast(e.message?.includes('timeout') ? 'Request timed out — try again' : 'Swap failed. Try again.', 'error');
    }
    setSwapping(null);
  }

  function handleSwapSaved(index, recipe) {
    const updated = [...meals];
    updated[index] = { ...recipe, from_saved: true, saved_recipe_id: recipe.id, targetServings: recipe.servings || 2 };
    setMeals(updated);
    setPickingFor(null);
    clearWishlistItem(recipe.id);
    showToast(`Added ${recipe.title}`, 'success');
  }

  function handleAddFromPicker(recipe) {
    setMeals(prev => [...prev, { ...recipe, from_saved: true, saved_recipe_id: recipe.id, targetServings: recipe.servings || 2 }]);
    // Keep picker open in addMode so user can keep adding
    if (!addMode) setPickingFor(null);
    clearWishlistItem(recipe.id);
    showToast(`Added ${recipe.title}`, 'success');
  }

  function handleRemoveOneFromPicker(recipeId) {
    setMeals(prev => {
      const idx = [...prev].map(m => m.saved_recipe_id).lastIndexOf(recipeId);
      if (idx === -1) return prev;
      return prev.filter((_, i) => i !== idx);
    });
  }

  function closePicker() {
    setPickingFor(null);
    setRecipeSearch('');
    setPickerCuisine('All');
    setViewingRecipe(null);
  }

  function handlePickYourOwn() {
    setMeals([]);
    setStep('plan');
    setAddMode(true);
    setPickingFor('add');
    setRecipeSearch('');
    setPickerCuisine('All');
    setViewingRecipe(null);
  }

  // Add pending recipe from recipe book
  useEffect(() => {
    if (pendingRecipe && step === 'plan') {
      handleAddFromPicker(pendingRecipe);
      onPendingClear && onPendingClear();
    } else if (pendingRecipe && step === 'form') {
      showToast('Generate a plan first, then add recipes from your book', 'error');
      onPendingClear && onPendingClear();
    }
  }, [pendingRecipe]);

  function updateServings(index, val) {
    const updated = [...meals];
    updated[index] = { ...updated[index], targetServings: Math.max(1, val) };
    setMeals(updated);
  }

  function removeMeal(index) {
    setMeals(prev => prev.filter((_, i) => i !== index));
  }

  async function buildList() {
    const list = buildGroceryList(meals, pantryStaples);
    setGroceryList(list);
    setCheckedItems({});
    setStep('grocery');
    // Save grocery list to Supabase so it persists
    try {
      const week = new Date().toISOString().split('T')[0];
      await supabase.from('grocery_lists').upsert([{
        week_of: week,
        items: list,
        meal_titles: meals.map(m => m.title),
      }], { onConflict: 'week_of' });
    } catch (e) {
      // Non-critical — list still shows even if save fails
    }
  }

  function toggleChecked(key) {
    setCheckedItems(prev => ({ ...prev, [key]: !prev[key] }));
  }

  async function saveMealPlan() {
    try {
      const week = new Date().toISOString().split('T')[0];
      await supabase.from('meal_plans').insert(
        meals.map((m, i) => ({
          week_of: week,
          day: selectedDays[i] || DAYS[i] || `Meal ${i + 1}`,
          meal_type: 'dinner',
          recipe_title: m.title,
          recipe_id: m.saved_recipe_id || null,
          servings: m.targetServings,
        }))
      );
      // Clear wishlist items that were used
      for (const meal of meals) {
        if (meal.saved_recipe_id) await clearWishlistItem(meal.saved_recipe_id);
      }
      showToast('Meal plan saved!', 'success');
    } catch (e) {
      showToast('Could not save plan.', 'error');
    }
  }

  const pickerRecipes = addMode ? savedRecipes : savedRecipes;
  const wishlisted = wishlistRecipes.length > 0;

  // FORM
  if (step === 'form') {
    return (
      <div>
        <div className="page-header">
          <h1 className="page-title">Plan Your Week</h1>
          <p className="page-subtitle">Tell us what you need and we'll suggest meals</p>
        </div>

        {wishlisted && (
          <div className="card" style={{ marginBottom: 16, background: 'var(--terracotta-pale)', border: '1px solid var(--terracotta-light)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Bookmark size={14} style={{ color: 'var(--terracotta)' }} />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--terracotta)' }}>
                {wishlistRecipes.length} wishlisted recipe{wishlistRecipes.length !== 1 ? 's' : ''} — will be prioritized in suggestions
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {wishlistRecipes.map(r => (
                <span key={r.id} style={{ fontSize: '0.8rem', background: 'white', padding: '3px 10px', borderRadius: 20, color: 'var(--terracotta)' }}>{r.title}</span>
              ))}
            </div>
          </div>
        )}

        <div className="card" style={{ maxWidth: 560 }}>
          <div className="form-group" style={{ marginBottom: 20 }}>
            <label className="label">How many meals do you need? *</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setMealCount(m => Math.max(1, m - 1))}>−</button>
              <span style={{ fontSize: '1.4rem', fontFamily: 'Playfair Display, serif', minWidth: 32, textAlign: 'center' }}>{mealCount}</span>
              <button className="btn btn-secondary btn-sm" onClick={() => setMealCount(m => Math.min(14, m + 1))}>+</button>
            </div>
          </div>

          <div className="divider" />
          <p style={{ fontSize: '0.8rem', color: 'var(--ink-faint)', marginBottom: 16, letterSpacing: '1px', textTransform: 'uppercase' }}>Optional filters</p>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="label">Days</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DAYS.map(d => (
                <button key={d} onClick={() => toggleDay(d)} className="btn btn-sm"
                  style={{ background: selectedDays.includes(d) ? 'var(--terracotta)' : 'var(--cream)', color: selectedDays.includes(d) ? 'white' : 'var(--ink-light)', border: '1px solid var(--border)' }}>
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
            <div className="form-group">
              <label className="label">Protein</label>
              <select className="input" value={protein} onChange={e => setProtein(e.target.value)}>
                {PROTEINS.map(p => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="label">Cuisine</label>
              <select className="input" value={cuisine} onChange={e => setCuisine(e.target.value)}>
                {CUISINES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
              <label className="label">Max Cook Time</label>
              <select className="input" value={cookTime} onChange={e => setCookTime(e.target.value)}>
                {COOK_TIMES.map(t => <option key={t.label} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          <button className="btn btn-primary" onClick={generatePlan} disabled={loading} style={{ width: '100%', justifyContent: 'center', padding: '12px' }}>
            {loading ? <><span className="spinner" /> Generating plan...</> : 'Generate Meal Plan'}
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-faint)' }}>or</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
          </div>
          <button className="btn btn-secondary" onClick={handlePickYourOwn} style={{ width: '100%', justifyContent: 'center', padding: '12px' }}>
            <BookOpen size={16} /> Pick from your recipes
          </button>
        </div>
      </div>
    );
  }

  // MEAL PLAN
  if (step === 'plan') {
    return (
      <div>
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="page-title">Your Meal Plan</h1>
            <p className="page-subtitle">{meals.length} meals · Swap or adjust servings</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary" onClick={() => setStep('form')}>← Back</button>
            <button className="btn btn-secondary" onClick={() => { setAddMode(true); setPickingFor('add'); setPickerCuisine('All'); setViewingRecipe(null); }}>+ Add meal</button>
            <button className="btn btn-primary" onClick={buildList}><ShoppingCart size={16} /> Grocery List</button>
          </div>
        </div>

        <div className="meal-plan-grid">
          {meals.map((meal, i) => (
            <div key={i} className="card fade-in">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 4 }}>
                    {selectedDays[i] || `Meal ${i + 1}`}
                    {meal.from_saved && <span style={{ marginLeft: 8, color: 'var(--sage)', fontWeight: 600 }}>· Saved</span>}
                    {wishlistRecipes.find(w => w.id === meal.saved_recipe_id) && <span style={{ marginLeft: 8, color: 'var(--terracotta)', fontWeight: 600 }}>· Wishlisted</span>}
                  </div>
                  <h3 style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.1rem', marginBottom: 6 }}>{meal.title}</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--ink-light)', lineHeight: 1.5, marginBottom: 8 }}>{meal.description}</p>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {meal.cuisine && <span className="tag tag-cuisine">{meal.cuisine}</span>}
                    {meal.cook_time && <span className="tag tag-time">{meal.cook_time}m</span>}
                    {meal.protein && meal.protein !== 'Any' && <span className="tag tag-protein">{meal.protein}</span>}
                  </div>
                </div>
                <div style={{ textAlign: 'center', flexShrink: 0 }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-faint)', marginBottom: 4 }}>Servings</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button className="btn btn-ghost btn-sm" style={{ padding: '2px 8px' }} onClick={() => updateServings(i, (meal.targetServings || 2) - 1)}>−</button>
                    <span style={{ fontWeight: 600, minWidth: 20, textAlign: 'center' }}>{meal.targetServings || 2}</span>
                    <button className="btn btn-ghost btn-sm" style={{ padding: '2px 8px' }} onClick={() => updateServings(i, (meal.targetServings || 2) + 1)}>+</button>
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setExpandedMeal(expandedMeal === i ? null : i)} style={{ color: 'var(--ink-faint)', fontSize: '0.8rem' }}>
                  {expandedMeal === i ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {expandedMeal === i ? 'Hide' : 'Show'} ingredients
                </button>
                {expandedMeal === i && (
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
                      {(meal.ingredients || []).map((ing, j) => (
                        <span key={j} style={{ fontSize: '0.82rem', color: 'var(--ink-light)' }}>{ing.amount} {ing.unit} {ing.name}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => handleSwapAI(i)} disabled={swapping === i}>
                  {swapping === i ? <span className="spinner" /> : <Shuffle size={13} />}
                  New suggestion
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => { setAddMode(false); setPickingFor(i); setPickerCuisine('All'); setViewingRecipe(null); }}>
                  <BookOpen size={13} /> Swap from saved
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => removeMeal(i)} style={{ color: '#C0392B', marginLeft: 'auto' }}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 20, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={buildList}><ShoppingCart size={16} /> Build Grocery List</button>
          <button className="btn btn-secondary" onClick={saveMealPlan}>Save Plan</button>
        </div>

        {/* Pick / Add modal */}
        {pickingFor !== null && (() => {
          const pickerCuisines = ['All', ...Array.from(new Set(savedRecipes.map(r => r.cuisine).filter(Boolean))).sort()];
          const filtered = savedRecipes.filter(r => {
            const matchesCuisine = pickerCuisine === 'All' || r.cuisine === pickerCuisine;
            const matchesSearch = !recipeSearch || r.title.toLowerCase().includes(recipeSearch.toLowerCase());
            return matchesCuisine && matchesSearch;
          });

          return (
            <div className="modal-overlay" onClick={closePicker}>
              <div className="modal" onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>

                {/* Recipe detail view */}
                {viewingRecipe ? (
                  <>
                    <div className="modal-header">
                      <button className="btn btn-ghost btn-sm" onClick={() => setViewingRecipe(null)} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <ArrowLeft size={14} /> Back
                      </button>
                      <button className="btn btn-ghost" onClick={closePicker}>✕</button>
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1, paddingBottom: 8 }}>
                      <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.3rem', marginBottom: 6 }}>{viewingRecipe.title}</h2>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                        {viewingRecipe.cuisine && <span className="tag tag-cuisine">{viewingRecipe.cuisine}</span>}
                        {viewingRecipe.cook_time && <span className="tag tag-time">{viewingRecipe.cook_time}m</span>}
                        {viewingRecipe.protein && <span className="tag tag-protein">{viewingRecipe.protein}</span>}
                        {viewingRecipe.servings && <span className="tag">{viewingRecipe.servings} servings</span>}
                      </div>
                      {viewingRecipe.description && (
                        <p style={{ fontSize: '0.88rem', color: 'var(--ink-light)', lineHeight: 1.6, marginBottom: 14 }}>{viewingRecipe.description}</p>
                      )}
                      {viewingRecipe.ingredients?.length > 0 && (
                        <>
                          <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-faint)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>Ingredients</p>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 16 }}>
                            {viewingRecipe.ingredients.map((ing, i) => (
                              <span key={i} style={{ fontSize: '0.85rem', color: 'var(--ink-light)' }}>· {ing.amount} {ing.unit} {ing.name}</span>
                            ))}
                          </div>
                        </>
                      )}
                      {viewingRecipe.instructions?.length > 0 && (
                        <>
                          <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-faint)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>Instructions</p>
                          <ol style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {viewingRecipe.instructions.map((step, i) => (
                              <li key={i} style={{ fontSize: '0.85rem', color: 'var(--ink-light)', lineHeight: 1.5 }}>{step}</li>
                            ))}
                          </ol>
                        </>
                      )}
                    </div>
                    <div style={{ paddingTop: 12, borderTop: '1px solid var(--border)', marginTop: 8 }}>
                      <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}
                        onClick={() => { addMode ? handleAddFromPicker(viewingRecipe) : handleSwapSaved(pickingFor, viewingRecipe); setViewingRecipe(null); }}>
                        + Add to plan
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Normal picker view */}
                    <div className="modal-header" style={{ flexShrink: 0 }}>
                      <div>
                        <h2 className="modal-title">{addMode ? 'Add Recipes' : 'Swap Recipe'}</h2>
                        {addMode && meals.length > 0 && (
                          <p style={{ fontSize: '0.8rem', color: 'var(--terracotta)', margin: '2px 0 0', fontWeight: 600 }}>
                            {meals.length} meal{meals.length !== 1 ? 's' : ''} added
                          </p>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        {addMode && (
                          <button className="btn btn-primary btn-sm" onClick={closePicker}>Done</button>
                        )}
                        <button className="btn btn-ghost" onClick={closePicker}>✕</button>
                      </div>
                    </div>

                    {/* Cuisine filter chips */}
                    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 10, flexShrink: 0, scrollbarWidth: 'none' }}>
                      {pickerCuisines.map(c => (
                        <button key={c} onClick={() => setPickerCuisine(c)}
                          style={{ flexShrink: 0, padding: '5px 12px', borderRadius: 20, border: `1px solid ${pickerCuisine === c ? 'var(--terracotta)' : 'var(--border)'}`, background: pickerCuisine === c ? 'var(--terracotta)' : 'var(--cream)', color: pickerCuisine === c ? 'white' : 'var(--ink-light)', fontSize: '0.8rem', cursor: 'pointer', fontWeight: pickerCuisine === c ? 600 : 400 }}>
                          {c}
                        </button>
                      ))}
                    </div>

                    <input
                      className="input"
                      placeholder="Search by name…"
                      value={recipeSearch}
                      onChange={e => setRecipeSearch(e.target.value)}
                      style={{ marginBottom: 12, flexShrink: 0 }}
                    />

                    <div style={{ overflowY: 'auto', flex: 1 }}>
                      {wishlistRecipes.length > 0 && !recipeSearch && pickerCuisine === 'All' && (
                        <div style={{ marginBottom: 16 }}>
                          <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--terracotta)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>
                            ♥ Your Wishlist
                          </p>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {wishlistRecipes.map(r => {
                              const count = meals.filter(m => m.saved_recipe_id === r.id).length;
                              return (
                                <div key={r.id} style={{ background: 'var(--terracotta-pale)', border: `1px solid ${count > 0 ? 'var(--terracotta)' : 'var(--terracotta-light)'}`, borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                  <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => addMode ? handleAddFromPicker(r) : handleSwapSaved(pickingFor, r)}>
                                    <div style={{ fontWeight: 500, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</div>
                                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-faint)' }}>{r.cuisine} · {(r.prep_time || 0) + (r.cook_time || 0)}m</div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                    <button onClick={() => setViewingRecipe(r)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', padding: 4, display: 'flex' }} title="View recipe">
                                      <Eye size={14} />
                                    </button>
                                    {addMode && count > 0 ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <button onClick={e => { e.stopPropagation(); handleRemoveOneFromPicker(r.id); }}
                                          style={{ width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--border)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', lineHeight: 1 }}>−</button>
                                        <span style={{ minWidth: 18, textAlign: 'center', fontWeight: 700, fontSize: '0.9rem', color: 'var(--terracotta)' }}>{count}</span>
                                        <button onClick={() => handleAddFromPicker(r)}
                                          style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: 'var(--terracotta)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', color: 'white', lineHeight: 1 }}>+</button>
                                      </div>
                                    ) : (
                                      <button onClick={() => addMode ? handleAddFromPicker(r) : handleSwapSaved(pickingFor, r)}
                                        style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--terracotta)', background: 'none', color: 'var(--terracotta)', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 600 }}>
                                        + Add
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="divider" />
                        </div>
                      )}

                      <p style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-faint)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>
                        {recipeSearch || pickerCuisine !== 'All' ? `Results (${filtered.length})` : `All Saved Recipes (${savedRecipes.length})`}
                      </p>
                      {savedRecipes.length === 0 ? (
                        <p style={{ color: 'var(--ink-faint)' }}>No saved recipes yet.</p>
                      ) : filtered.length === 0 ? (
                        <p style={{ color: 'var(--ink-faint)', fontSize: '0.85rem' }}>No matches.</p>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {filtered.map(r => {
                            const count = addMode ? meals.filter(m => m.saved_recipe_id === r.id).length : 0;
                            return (
                              <div key={r.id}
                                style={{ background: count > 0 ? 'var(--sage-pale, #f0f4f0)' : 'var(--cream)', border: `1px solid ${count > 0 ? 'var(--sage)' : 'var(--border)'}`, borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={() => addMode ? handleAddFromPicker(r) : handleSwapSaved(pickingFor, r)}>
                                  <div style={{ fontWeight: 500, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.title}</div>
                                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-faint)' }}>{r.cuisine} · {(r.prep_time || 0) + (r.cook_time || 0)}m</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                  <button onClick={() => setViewingRecipe(r)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', padding: 4, display: 'flex' }} title="View recipe">
                                    <Eye size={14} />
                                  </button>
                                  {addMode && count > 0 ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                      <button onClick={e => { e.stopPropagation(); handleRemoveOneFromPicker(r.id); }}
                                        style={{ width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--border)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', lineHeight: 1 }}>−</button>
                                      <span style={{ minWidth: 18, textAlign: 'center', fontWeight: 700, fontSize: '0.9rem', color: 'var(--sage)' }}>{count}</span>
                                      <button onClick={() => handleAddFromPicker(r)}
                                        style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: 'var(--sage)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', color: 'white', lineHeight: 1 }}>+</button>
                                    </div>
                                  ) : (
                                    <button onClick={() => addMode ? handleAddFromPicker(r) : handleSwapSaved(pickingFor, r)}
                                      style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--ink-light)', fontSize: '0.78rem', cursor: 'pointer' }}>
                                      {addMode ? '+ Add' : 'Swap'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // GROCERY LIST
  if (step === 'grocery') {
    const allItems = Object.values(groceryList).flat();
    const checkedCount = Object.values(checkedItems).filter(Boolean).length;

    return (
      <div>
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="page-title">Grocery List</h1>
            <p className="page-subtitle">{checkedCount} of {allItems.length} items checked</p>
          </div>
          <button className="btn btn-secondary" onClick={() => setStep('plan')}>← Back to plan</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {Object.entries(groceryList).map(([category, items]) => (
            <div key={category} className="card grocery-category">
              <div className="grocery-category-title">{category}</div>
              {items.map((item, i) => {
                const key = `${category}-${i}`;
                return (
                  <div key={key} className={`grocery-item ${checkedItems[key] ? 'checked' : ''}`} onClick={() => toggleChecked(key)} style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={!!checkedItems[key]} onChange={() => toggleChecked(key)} onClick={e => e.stopPropagation()} />
                    <span style={{ flex: 1 }}>
                      <strong>{item.totalAmount % 1 === 0 ? item.totalAmount : item.totalAmount.toFixed(1)} {item.unit}</strong> {item.name}
                    </span>
                    {item.meals?.length > 1 && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-faint)' }}>{item.meals.length} meals</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {pantryStaples.length > 0 && (
          <p style={{ marginTop: 16, fontSize: '0.82rem', color: 'var(--ink-faint)' }}>
            ✓ {pantryStaples.length} pantry staple{pantryStaples.length !== 1 ? 's' : ''} excluded
          </p>
        )}
      </div>
    );
  }

  return null;
}
