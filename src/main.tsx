import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/eczar/600.css';
import '@fontsource/eczar/700.css';
import '@fontsource/noto-serif-devanagari/400.css';
import '@fontsource/noto-serif-devanagari/500.css';
import '@fontsource/noto-serif-devanagari/700.css';
import '@fontsource/lora/400.css';
import '@fontsource/lora/400-italic.css';
import '@fontsource/lora/600.css';
import '@fontsource/lora/600-italic.css';
import '@fontsource/lora/700.css';
import '@fontsource/lora/700-italic.css';
import './styles/tokens.css';
import './styles/sketchbook.css';
import './styles/edition.css';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
