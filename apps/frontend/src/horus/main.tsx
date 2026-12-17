import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { EstudoFrete } from './EstudoFrete';

createRoot(document.getElementById('root')!).render(<StrictMode><EstudoFrete /></StrictMode>);
