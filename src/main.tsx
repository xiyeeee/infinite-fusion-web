import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { AppErrorBoundary } from './app/error-boundary';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('找不到应用挂载节点。');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
