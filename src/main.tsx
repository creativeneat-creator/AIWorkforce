import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {GlobalFeedbackHost} from './components/GlobalFeedbackHost.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <GlobalFeedbackHost />
  </>,
);
