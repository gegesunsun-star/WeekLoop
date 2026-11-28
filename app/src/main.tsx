import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { init } from './db/repo';
import './styles.css';

async function bootstrap() {
  await init();
  const rootEl = document.getElementById('root')!;
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

bootstrap();
