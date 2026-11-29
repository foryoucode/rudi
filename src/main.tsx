import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './PersonalApp.tsx';
import '@fontsource-variable/nunito';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
