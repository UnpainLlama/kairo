import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';
import './styles-menu.css';
import { AccountProvider } from './lib/AccountProvider';
import { SettingsProvider } from './lib/SettingsProvider';
import './styles-viewing-profiles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <SettingsProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </SettingsProvider>
    </AccountProvider>
  </React.StrictMode>,
);
