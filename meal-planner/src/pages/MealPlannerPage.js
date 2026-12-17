import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, ChevronUp, ShoppingCart, Bookmark, Eye, ArrowLeft, Shuffle, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { swapMeal, buildGroceryList } from '../lib/ai';
import { useGame } from '../hooks/useGame';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STORAGE_KEY = 'mise-meal-plan-v1';

// Returns the Date object for each day of the current Mon–Sun week
function getWeekDates() {
  const today = new Date();
  const dow = today.getDay(); // 0=Sun, 1=Mon, …
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1));
  monday.setHours(0, 0, 0, 0);
  return DAYS.map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function formatDayLabel(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); // "Dec 3"
}

function loadMeals() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}

function persistMeals(meals) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(meals)); } catch {}
}

export function MealPlannerPage({ showToast, pendingRecipe, onPendingClear }) {
  const { award } = useGame();
  const [savedRecipes, setSavedRecipes] = useState([]);
  const [pantryStaples, setPantryStaples] = useState([]);
  const [wishlistRecipes, setWishlistRecipes] = useState([]);

  // meals = [{...recipe, day:'Monday', _uid:'...', targetServings:2, from_saved:true, saved_recipe_id}]
  const [meals, setMeals] = useState(loadMeals);

  const [showGrocery, setShowGrocery] = useState(false);
  const [groceryList, setGroceryList] = useState({});
  const [checkedItems, setCheckedItems] = useState({});

  // Week dates — computed once per render cycle, refreshes on page revisit
  const WEEK_DATES = useMemo(() => getWeekDates(), []);

  // Picker modal
  const [pickingFor, setPickingFor] = useState(null); // day name string
  const [recipeSearch, setRecipeSearch] = useState('');
  const [viewingRecipe, setViewingRecipe] = useState(null);

  // Card state
  const [expandedMeal, setExpandedMeal] = useState(null); // _uid
  const [swapping, setSwapping] = useState(null); // _uid

  // Drag and drop
  const [draggingUid, setDraggingUid] = useState(null);
  const [dragOverDay, setDragOverDay] = useState(null);

  function moveMeal(mealUid, newDay) {
    setMeals(prev => prev.map(m => m._uid === mealUid ? { ...m, day: newDay } : m));
  }

  // Persist on every change
  useEffect(() => { persistMeals(meals); }, [meals]);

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

  // Add from recipe book — find the least-booked day and slot it in
  useEffect(() => {
    if (!pendingRecipe) return;
    const dayCounts = DAYS.map(d => ({ day: d, count: meals.filter(m => m.day === d).length }));
    const target = dayCounts.sort((a, b) => a.count - b.count)[0].day;
    addMealToDay(pendingRecipe, target);
    showToast(`Added to ${target}`, 'success');
    onPendingClear && onPendingClear();
  }, [pendingRecipe]); // eslint-disable-line

  function uid() { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }

  function addMealToDay(recipe, day) {
    award('plan', null, `plan:${WEEK_DATES[0].toDateString()}:${recipe.id || recipe.title}`);
    setMeals(prev => [...prev, {
      ...recipe,
      day,
      _uid: uid(),
      from_saved: true,
      saved_recipe_id: recipe.id,
      targetServings: recipe.servings || 2,
    }]);
    if (recipe.id) clearWishlistItem(recipe.id);
  }

  function removeMeal(mealUid) {
    setMeals(prev => prev.filter(m => m._uid !== mealUid));
    if (expandedMeal === mealUid) setExpandedMeal(null);
  }

  function updateServings(mealUid, val) {
    setMeals(prev => prev.map(m => m._uid === mealUid ? { ...m, targetServings: Math.max(1, val) } : m));
  }

  function handlePickerAdd(recipe) {
    if (!pickingFor) return;
    addMealToDay(recipe, pickingFor);
    showToast(`Added to ${pickingFor}`, 'success');
  }

  function handleRemoveOneFromPicker(recipeId) {
    setMeals(prev => {
      const idx = [...prev].map(m => m.saved_recipe_id).lastIndexOf(recipeId);
      return idx === -1 ? prev : prev.filter((_, i) => i !== idx);
    });
  }

  function closePicker() {
    setPickingFor(null);
    setRecipeSearch('');
    setViewingRecipe(null);
  }

  async function handleSwapAI(mealUid) {
    const meal = meals.find(m => m._uid === mealUid);
    if (!meal) return;
    setSwapping(mealUid);
    try {
      const newMeal = await swapMeal({ currentMeal: meal, filters: {}, savedRecipes, pantryStaples });
      setMeals(prev => prev.map(m => m._uid === mealUid
        ? { ...newMeal, day: meal.day, _uid: uid(), targetServings: newMeal.servings || 2 }
        : m
      ));
    } catch (e) {
      showToast(e.message?.includes('timeout') ? 'Request timed out' : 'Swap failed — try again.', 'error');
    }
    setSwapping(null);
  }

  function buildList(evt) {
    award('grocery', evt, `grocery:${WEEK_DATES[0].toDateString()}`);
    setGroceryList(buildGroceryList(meals, pantryStaples));
    setCheckedItems({});
    setShowGrocery(true);
  }

  function toggleChecked(key) {
    setCheckedItems(prev => ({ ...prev, [key]: !prev[key] }));
  }

  async function saveMealPlan(evt) {
    try {
      const week = new Date().toISOString().split('T')[0];
      // Delete existing rows for this week before inserting to prevent duplicates
      await supabase.from('meal_plans').delete().eq('week_of', week);
      if (meals.length > 0) {
        await supabase.from('meal_plans').insert(
          meals.map(m => ({
            week_of: week,
            day: m.day,
            meal_type: 'dinner',
            recipe_title: m.title,
            recipe_id: m.saved_recipe_id || null,
            servings: m.targetServings,
          }))
        );
      }
      showToast('Meal plan saved!', 'success');
      award('save', evt, `save:${WEEK_DATES[0].toDateString()}`);
    } catch {
      showToast('Could not save plan.', 'error');
    }
  }

  const totalMeals = meals.length;

  // Bonus (and confetti) for ticking off every item on the grocery list
  const groceryTotal = Object.values(groceryList).flat().length;
  const groceryChecked = Object.values(checkedItems).filter(Boolean).length;
  useEffect(() => {
    if (showGrocery && groceryTotal > 0 && groceryChecked === groceryTotal) {
      award('shopDone', null, `shop:${WEEK_DATES[0].toDateString()}`);
    }
  }, [showGrocery, groceryTotal, groceryChecked]); // eslint-disable-line

  // ─── GROCERY VIEW ───────────────────────────────────────────────────────────
  if (showGrocery) {
    const allItems = Object.values(groceryList).flat();
    const checkedCount = Object.values(checkedItems).filter(Boolean).length;
    return (
      <div>
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="page-title">Grocery List</h1>
            <p className="page-subtitle">{checkedCount} of {allItems.length} items checked</p>
          </div>
          <button className="btn btn-secondary" onClick={() => setShowGrocery(false)}>← Back to plan</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {Object.entries(groceryList).map(([category, items]) => (
            <div key={category} className="card grocery-category">
              <div className="grocery-category-title">{category}</div>
              {items.map((item, i) => {
                const key = `${category}-${i}`;
                return (
                  <div key={key} className={`grocery-item ${checkedItems[key] ? 'checked' : ''}`}
                    onClick={() => toggleChecked(key)} style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={!!checkedItems[key]}
                      onChange={() => toggleChecked(key)} onClick={e => e.stopPropagation()} />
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

  // ─── WEEKLY PLAN ────────────────────────────────────────────────────────────
  return (
    <div>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title">This Week's Meals</h1>
          <p className="page-subtitle">
            {formatDayLabel(WEEK_DATES[0])} – {formatDayLabel(WEEK_DATES[6])}
            {totalMeals > 0 && ` · ${totalMeals} meal${totalMeals !== 1 ? 's' : ''} planned`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {totalMeals > 0 && (
            <>
              <button className="btn btn-secondary" onClick={saveMealPlan}>Save plan</button>
              <button className="btn btn-primary" onClick={buildList}>
                <ShoppingCart size={16} /> Grocery List
              </button>
            </>
          )}
        </div>
      </div>

      {/* Wishlist banner */}
      {wishlistRecipes.length > 0 && (
        <div className="card" style={{ marginBottom: 16, background: 'var(--terracotta-pale)', border: '1px solid var(--terracotta-light)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Bookmark size={14} style={{ color: 'var(--terracotta)' }} />
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--terracotta)' }}>
              {wishlistRecipes.length} recipe{wishlistRecipes.length !== 1 ? 's' : ''} on your wishlist — add them to a day!
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {wishlistRecipes.map(r => (
              <span key={r.id} style={{ fontSize: '0.8rem', background: 'white', padding: '3px 10px', borderRadius: 20, color: 'var(--terracotta)' }}>{r.title}</span>
            ))}
          </div>
        </div>
      )}

      {/* 7-day grid */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10 }}>
          {DAYS.map((day, dayIdx) => {
            const dayMeals = meals.filter(m => m.day === day);
            const isToday = new Date().toLocaleDateString('en-US', { weekday: 'long' }) === day;
            const dateLabel = formatDayLabel(WEEK_DATES[dayIdx]);
            const isDragTarget = dragOverDay === day && draggingUid !== null;
            const draggingMeal = meals.find(m => m._uid === draggingUid);
            const isDraggingFromThisDay = draggingMeal?.day === day;

            return (
              <div key={day}
                onDragOver={e => { e.preventDefault(); setDragOverDay(day); }}
                onDragEnter={e => { e.preventDefault(); setDragOverDay(day); }}
                onDragLeave={e => {
                  // Only clear if leaving the column entirely (not entering a child)
                  if (!e.currentTarget.contains(e.relatedTarget)) setDragOverDay(null);
                }}
                onDrop={e => {
                  e.preventDefault();
                  const uid = e.dataTransfer.getData('meal_uid');
                  if (uid && !isDraggingFromThisDay) moveMeal(uid, day);
                  setDraggingUid(null);
                  setDragOverDay(null);
                }}
                style={{
                  background: isDragTarget && !isDraggingFromThisDay
                    ? 'var(--sage-pale, #eef4ee)'
                    : isToday ? 'var(--terracotta-pale, #fdf6f3)' : 'var(--cream)',
                  border: `${isDragTarget && !isDraggingFromThisDay ? '2px' : '1px'} solid ${
                    isDragTarget && !isDraggingFromThisDay
                      ? 'var(--sage, #6a9b6a)'
                      : isToday ? 'var(--terracotta-light)' : 'var(--border)'
                  }`,
                  borderRadius: 12, padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 120,
                  transition: 'background 0.15s, border-color 0.15s',
                }}>
                {/* Day label */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase', color: isToday ? 'var(--terracotta)' : 'var(--ink-faint)' }}>
                      {day.slice(0, 3)}{isToday ? ' · Today' : ''}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: isToday ? 'var(--terracotta)' : 'var(--ink-faint)', marginTop: 1, opacity: 0.8 }}>
                      {dateLabel}
                    </div>
                  </div>
                  {dayMeals.length > 0 && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--ink-faint)' }}>{dayMeals.length}</span>
                  )}
                </div>

                {/* Meal cards */}
                {dayMeals.map(meal => (
                  <div key={meal._uid}
                    draggable
                    onDragStart={e => {
                      e.dataTransfer.setData('meal_uid', meal._uid);
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggingUid(meal._uid);
                    }}
                    onDragEnd={() => { setDraggingUid(null); setDragOverDay(null); }}
                    style={{
                      background: 'white', borderRadius: 8, padding: '8px 10px',
                      border: '1px solid var(--border)', fontSize: '0.82rem',
                      cursor: 'grab', opacity: draggingUid === meal._uid ? 0.45 : 1,
                      transition: 'opacity 0.15s',
                    }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 4 }}>
                      <span style={{ fontWeight: 600, lineHeight: 1.3, flex: 1 }}>{meal.title}</span>
                      <button onClick={() => removeMeal(meal._uid)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', padding: '0 0 0 4px', flexShrink: 0, lineHeight: 1 }}>
                        <X size={12} />
                      </button>
                    </div>

                    {meal.cuisine && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--ink-faint)' }}>{meal.cuisine}{meal.cook_time ? ` · ${meal.cook_time}m` : ''}</span>
                    )}

                    {/* Expand toggle */}
                    <button className="btn btn-ghost btn-sm"
                      onClick={() => setExpandedMeal(expandedMeal === meal._uid ? null : meal._uid)}
                      style={{ color: 'var(--ink-faint)', fontSize: '0.72rem', padding: '2px 0', marginTop: 4, gap: 3 }}>
                      {expandedMeal === meal._uid ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                      {expandedMeal === meal._uid ? 'Less' : 'Details'}
                    </button>

                    {expandedMeal === meal._uid && (
                      <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                        {/* Servings */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                          <span style={{ fontSize: '0.72rem', color: 'var(--ink-faint)' }}>Servings:</span>
                          <button className="btn btn-ghost btn-sm" style={{ padding: '1px 6px', fontSize: '0.8rem' }}
                            onClick={() => updateServings(meal._uid, (meal.targetServings || 2) - 1)}>−</button>
                          <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{meal.targetServings || 2}</span>
                          <button className="btn btn-ghost btn-sm" style={{ padding: '1px 6px', fontSize: '0.8rem' }}
                            onClick={() => updateServings(meal._uid, (meal.targetServings || 2) + 1)}>+</button>
                        </div>

                        {/* Ingredients */}
                        {meal.ingredients?.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', marginBottom: 6 }}>
                            {meal.ingredients.map((ing, j) => (
                              <span key={j} style={{ fontSize: '0.72rem', color: 'var(--ink-light)' }}>
                                {ing.amount} {ing.unit} {ing.name}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* AI Swap */}
                        <button className="btn btn-ghost btn-sm"
                          onClick={() => handleSwapAI(meal._uid)}
                          disabled={!!swapping}
                          style={{ color: 'var(--ink-faint)', fontSize: '0.72rem', padding: '2px 0', gap: 3 }}>
                          {swapping === meal._uid ? <span className="spinner" style={{ width: 10, height: 10 }} /> : <Shuffle size={11} />}
                          Suggest something else
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {/* Add button */}
                <button
                  onClick={() => { setPickingFor(day); setRecipeSearch(''); setViewingRecipe(null); }}
                  style={{ marginTop: 'auto', background: 'none', border: `1px dashed ${isToday ? 'var(--terracotta-light)' : 'var(--border)'}`, borderRadius: 8, padding: '7px 0', cursor: 'pointer', fontSize: '0.8rem', color: isToday ? 'var(--terracotta)' : 'var(--ink-faint)', fontWeight: 500 }}>
                  + Add meal
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Picker modal */}
      {pickingFor !== null && (() => {
        const searchActive = recipeSearch.trim().length > 0;
        const searchResults = searchActive
          ? savedRecipes.filter(r => r.title.toLowerCase().includes(recipeSearch.toLowerCase()))
          : [];

        // Group saved recipes by cuisine (sorted); uncategorised go last
        const cuisineGroups = (() => {
          const groups = {};
          savedRecipes.forEach(r => {
            const key = r.cuisine || 'Other';
            if (!groups[key]) groups[key] = [];
            groups[key].push(r);
          });
          return Object.entries(groups).sort(([a], [b]) => {
            if (a === 'Other') return 1;
            if (b === 'Other') return -1;
            return a.localeCompare(b);
          });
        })();

        const dayMealCount = meals.filter(m => m.day === pickingFor).length;

        return (
          <div className="modal-overlay" onClick={closePicker}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>

              {viewingRecipe ? (
                /* ── Recipe detail ── */
                <>
                  <div className="modal-header">
                    <button className="btn btn-ghost btn-sm" onClick={() => setViewingRecipe(null)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ArrowLeft size={14} /> Back
                    </button>
                    <button className="btn btn-ghost" onClick={closePicker}>✕</button>
                  </div>
                  <div style={{ overflowY: 'auto', flex: 1 }}>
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
                      onClick={() => { handlePickerAdd(viewingRecipe); setViewingRecipe(null); }}>
                      + Add to {pickingFor}
                    </button>
                  </div>
                </>
              ) : (
                /* ── Recipe picker ── */
                <>
                  <div className="modal-header" style={{ flexShrink: 0 }}>
                    <div>
                      <h2 className="modal-title">Add to {pickingFor}</h2>
                      {dayMealCount > 0 && (
                        <p style={{ fontSize: '0.8rem', color: 'var(--terracotta)', margin: '2px 0 0', fontWeight: 600 }}>
                          {dayMealCount} meal{dayMealCount !== 1 ? 's' : ''} already on this day
                        </p>
                      )}
                    </div>
                    <button className="btn btn-ghost" onClick={closePicker}>✕</button>
                  </div>

                  <input className="input" placeholder="Search recipes…" value={recipeSearch}
                    onChange={e => setRecipeSearch(e.target.value)} style={{ marginBottom: 12, flexShrink: 0 }} autoFocus />

                  <div style={{ overflowY: 'auto', flex: 1 }}>
                    {savedRecipes.length === 0 ? (
                      <p style={{ color: 'var(--ink-faint)' }}>No saved recipes yet.</p>
                    ) : searchActive ? (
                      /* ── Search results: flat list ── */
                      searchResults.length === 0
                        ? <p style={{ color: 'var(--ink-faint)', fontSize: '0.85rem' }}>No matches.</p>
                        : <>
                            <p style={{ fontSize: '0.75rem', color: 'var(--ink-faint)', marginBottom: 8 }}>{searchResults.length} result{searchResults.length !== 1 ? 's' : ''}</p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {searchResults.map(r => {
                                const count = meals.filter(m => m.saved_recipe_id === r.id).length;
                                return (
                                  <RecipeRow key={r.id} recipe={r} count={count} palette="sage"
                                    onAdd={() => handlePickerAdd(r)}
                                    onRemove={() => handleRemoveOneFromPicker(r.id)}
                                    onView={() => setViewingRecipe(r)} />
                                );
                              })}
                            </div>
                          </>
                    ) : (
                      /* ── Grouped by cuisine ── */
                      <>
                        {/* Wishlist first */}
                        {wishlistRecipes.length > 0 && (
                          <div style={{ marginBottom: 20 }}>
                            <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--terracotta)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>♥ Wishlist</p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {wishlistRecipes.map(r => {
                                const count = meals.filter(m => m.saved_recipe_id === r.id).length;
                                return (
                                  <RecipeRow key={r.id} recipe={r} count={count} palette="terracotta"
                                    onAdd={() => handlePickerAdd(r)}
                                    onRemove={() => handleRemoveOneFromPicker(r.id)}
                                    onView={() => setViewingRecipe(r)} />
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Cuisine groups */}
                        {cuisineGroups.map(([cuisine, recipes]) => (
                          <div key={cuisine} style={{ marginBottom: 20 }}>
                            <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-faint)', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: 8 }}>
                              {cuisine} <span style={{ fontWeight: 400, opacity: 0.6 }}>({recipes.length})</span>
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {recipes.map(r => {
                                const count = meals.filter(m => m.saved_recipe_id === r.id).length;
                                return (
                                  <RecipeRow key={r.id} recipe={r} count={count} palette="sage"
                                    onAdd={() => handlePickerAdd(r)}
                                    onRemove={() => handleRemoveOneFromPicker(r.id)}
                                    onView={() => setViewingRecipe(r)} />
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </>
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

// ── Shared recipe row component ───────────────────────────────────────────────
function RecipeRow({ recipe, count, palette, onAdd, onRemove, onView }) {
  const active = count > 0;
  const color = palette === 'terracotta' ? 'var(--terracotta)' : 'var(--sage)';
  const bg = palette === 'terracotta' ? 'var(--terracotta-pale)' : 'var(--sage-pale, #f0f4f0)';
  const border = palette === 'terracotta' ? 'var(--terracotta-light)' : 'var(--border)';

  return (
    <div style={{ background: active ? bg : 'var(--cream)', border: `1px solid ${active ? color : border}`, borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, cursor: 'pointer', minWidth: 0 }} onClick={onAdd}>
        <div style={{ fontWeight: 500, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{recipe.title}</div>
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-faint)' }}>
          {recipe.cuisine}{recipe.cuisine && ((recipe.prep_time || 0) + (recipe.cook_time || 0)) > 0 ? ' · ' : ''}{((recipe.prep_time || 0) + (recipe.cook_time || 0)) > 0 ? `${(recipe.prep_time || 0) + (recipe.cook_time || 0)}m` : ''}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <button onClick={onView} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', padding: 4, display: 'flex' }} title="View recipe">
          <Eye size={14} />
        </button>
        {active ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button onClick={e => { e.stopPropagation(); onRemove(); }}
              style={{ width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--border)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', lineHeight: 1 }}>−</button>
            <span style={{ minWidth: 18, textAlign: 'center', fontWeight: 700, fontSize: '0.9rem', color }}>{count}</span>
            <button onClick={onAdd}
              style={{ width: 26, height: 26, borderRadius: '50%', border: 'none', background: color, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem', color: 'white', lineHeight: 1 }}>+</button>
          </div>
        ) : (
          <button onClick={onAdd}
            style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--ink-light)', fontSize: '0.78rem', cursor: 'pointer' }}>
            + Add
          </button>
        )}
      </div>
    </div>
  );
}
