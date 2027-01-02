import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {runStorageVersionMigrationOnce} from './utils/storageMigration';

runStorageVersionMigrationOnce();

createRoot(document.getElementById('root')!).render(<App />);
