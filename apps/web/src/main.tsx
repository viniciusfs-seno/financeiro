import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import {PwaStatus} from './pwa/Pwa';
import './styles.css';
import './pwa/mobile.css';

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><PwaStatus/><App /></BrowserRouter></StrictMode>);
