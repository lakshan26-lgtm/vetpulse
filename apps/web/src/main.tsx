import './auth/links'
import './operations'
import { ThemeProvider } from '@vetpulse/ui/components/theme'
import { lazy, Suspense } from 'react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/nunito-sans/index.css'
import '@vetpulse/ui/globals.css'
import { Welcome } from './welcome'
const Showcase = import.meta.env.DEV ? lazy(() => import('./showcase')) : null
const AuthRoutes = lazy(() => import('./auth/routes'))
const client = new QueryClient()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            {Showcase && (
              <Route
                path="/design-system"
                element={
                  <Suspense fallback={<p>Loading…</p>}>
                    <Showcase />
                  </Suspense>
                }
              />
            )}
            <Route path="/" element={<Welcome />} />
            <Route
              path="*"
              element={
                <Suspense fallback={<p>Loading…</p>}>
                  <AuthRoutes />
                </Suspense>
              }
            />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
)
