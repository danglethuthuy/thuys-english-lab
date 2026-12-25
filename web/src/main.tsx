import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import { BrowserRouter } from 'react-router-dom';
import '@fontsource/be-vietnam-pro/400.css'; import '@fontsource/be-vietnam-pro/500.css'; import '@fontsource/be-vietnam-pro/600.css'; import '@fontsource/be-vietnam-pro/700.css'; import '@fontsource/playfair-display/600.css'; import '@fontsource/playfair-display/700.css'; import './index.css';
import { App } from './App'; import { UiProvider } from './ui';
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><UiProvider><App /></UiProvider></BrowserRouter></StrictMode>);
