import '@fontsource/rye/400.css'
import '@fontsource/pirata-one/400.css'
import '@fontsource/gelasio/400.css'
import '@fontsource/pinyon-script/400.css'
import '@fontsource/creepster/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600-italic.css'
import '@fontsource-variable/dm-sans/index.css'
import './styles/tokens.css'
import './styles/base.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
