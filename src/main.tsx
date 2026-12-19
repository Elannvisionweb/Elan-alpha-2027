import '@fontsource/rye/400.css'
import '@fontsource/pirata-one/400.css'
import '@fontsource/gelasio/400.css'
import '@fontsource/creepster/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600-italic.css'
import '@fontsource-variable/dm-sans/index.css'
import './styles/tokens.css'
import './styles/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

// Landing on the home page: start its loading now, beside React's own start, instead of after the lazy Home page has
// loaded and mounted: the hero's images and fonts first, then the 3D stage's chunk (three.js and the stage, which
// asks for its models, HDR and textures). Home picks up the same promise; other pages never ask for any of it.
if (location.pathname === '/') {
  void import('./pages/homeLoad').then((m) => m.loadHero())
  void import('./pages/Home')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
