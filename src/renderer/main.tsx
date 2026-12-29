import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'
import { qc } from './lib/mp.ts'
import { App } from './app.tsx'
import './styles.css'
window.mp.on('data:changed', () => void qc.invalidateQueries())
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={qc}><HashRouter><App /></HashRouter></QueryClientProvider>)
