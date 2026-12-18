import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { Experimento } from './Experimento';

createRoot(document.getElementById('root')!).render(<StrictMode><Experimento /></StrictMode>);
