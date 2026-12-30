import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/libertinus-serif/400.css';
import '@fontsource/libertinus-serif/400-italic.css';
import '@fontsource/libertinus-serif/700.css';
import '@fontsource/libertinus-serif/700-italic.css';
import 'katex/dist/katex.min.css';
import './style.css';
import './paper.css';

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
