import React, { useState } from 'react';
import './index.css';
import { BookOpen, Calendar, PlusCircle, Home, Lock, LockOpen } from 'lucide-react';
import { RecipeBookPage } from './pages/RecipeBookPage';
import { AddRecipePage } from './pages/AddRecipePage';
import { MealPlannerPage } from './pages/MealPlannerPage';
import { MyPantryPage } from './pages/MyPantryPage';
import { LoginModal } from './components/LoginModal';
import { useToast, Toast } from './hooks/useToast';
import { GameProvider, GameHud } from './hooks/useGame';

const NAV_ITEMS = [
  { key: 'recipes', label: 'Recipes', icon: BookOpen },
  { key: 'planner', label: 'Planner', icon: Calendar },
  { key: 'add', label: 'Add Recipe', icon: PlusCircle, requiresAuth: true },
  { key: 'settings', label: 'My Pantry', icon: Home },
];

export default function App() {
  const [page, setPage] = useState('recipes');
  const [recipeRefresh, setRecipeRefresh] = useState(0);
  const [pendingRecipe, setPendingRecipe] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(() => sessionStorage.getItem('mp_auth') === 'true');
  const [showLogin, setShowLogin] = useState(false);
  const { toast, showToast } = useToast();

  function handlePinSuccess() {
    sessionStorage.setItem('mp_auth', 'true');
    setIsLoggedIn(true);
    setShowLogin(false);
    showToast('Welcome back, friend!', 'success');
  }

  function handleSignOut() {
    sessionStorage.removeItem('mp_auth');
    setIsLoggedIn(false);
    setPage('recipes');
    showToast('See you later!');
  }

  function handleRecipeSaved() {
    setRecipeRefresh(n => n + 1);
    setPage('recipes');
  }

  function handleAddToPlan(recipe) {
    setPendingRecipe(recipe);
    setPage('planner');
    showToast(`Taking ${recipe.title} to your plan`, 'success');
  }

  const visibleNavItems = NAV_ITEMS.filter(item => !item.requiresAuth || isLoggedIn);

  return (
    <GameProvider>
    <div className="app-shell">
      <nav className="nav">
        <div className="nav-logo">
          <img src="/logo.png" alt="Mise logo" className="nav-logo-img" />
          <div>
            Monroig
            <span>meal planner</span>
          </div>
        </div>
        <GameHud />
        <div className="nav-links">
          {visibleNavItems.map(({ key, label, icon: Icon }) => (
            <button key={key} className={`nav-link ${page === key ? 'active' : ''}`} onClick={() => setPage(key)}>
              <Icon size={16} />
              <span className="nav-label">{label}</span>
            </button>
          ))}
          <button
            className="nav-link"
            onClick={isLoggedIn ? handleSignOut : () => setShowLogin(true)}
            title={isLoggedIn ? 'Sign out' : 'Sign in'}
            style={{ marginLeft: 4 }}
          >
            {isLoggedIn ? <LockOpen size={18} /> : <Lock size={18} />}
          </button>
        </div>
      </nav>

      <main className="main-content">
        {page === 'recipes' && <RecipeBookPage refreshTrigger={recipeRefresh} showToast={showToast} onAddToPlan={handleAddToPlan} isLoggedIn={isLoggedIn} />}
        {page === 'planner' && <MealPlannerPage showToast={showToast} pendingRecipe={pendingRecipe} onPendingClear={() => setPendingRecipe(null)} />}
        {page === 'add' && isLoggedIn && <AddRecipePage onSaved={handleRecipeSaved} showToast={showToast} />}
        {page === 'settings' && <MyPantryPage showToast={showToast} isLoggedIn={isLoggedIn} />}
      </main>

      <footer className="app-footer">
        <img src="/logo.png" alt="Mise" className="footer-logo" />
      </footer>

      {showLogin && <LoginModal onClose={() => setShowLogin(false)} onSuccess={handlePinSuccess} />}
      <Toast toast={toast} />
    </div>
    </GameProvider>
  );
}
