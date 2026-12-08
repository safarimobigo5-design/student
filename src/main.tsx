import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

(window as unknown as {__ALFEWZ_MOUNTED?: boolean}).__ALFEWZ_MOUNTED = true;
createRoot(document.getElementById('root')!).render(<App />);
