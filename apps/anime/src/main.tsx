import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';
import './miruro-overrides.css';
import './anime-theme.css';
import { applyAnimeTheme, getAnimePreferences } from './lib/preferences';

// Apply persisted appearance before React paints the first Anime screen.
const initialPreferences = getAnimePreferences();
applyAnimeTheme(initialPreferences.theme, initialPreferences.accentColor);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename="/anime">
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
