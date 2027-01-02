import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';
import './styles-menu.css';
import { AccountProvider } from './lib/AccountProvider';
import './styles-viewing-profiles.css';
import './styles-netflix-theme.css';
import { applyMoviesPreferences, getMoviesPreferences } from './lib/moviesPreferences';

// Apply the stored Movies appearance before React renders any page.
applyMoviesPreferences(getMoviesPreferences());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AccountProvider>
  </React.StrictMode>,
);
