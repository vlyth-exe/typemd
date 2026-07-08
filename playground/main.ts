import { Typemd } from '../packages/core/src'
import '../packages/core/styles/typemd.css'

const mirror = document.getElementById('mirror')

const ta = Typemd.mount('#note', {
  theme: 'dark',
  onChange: (md) => {
    console.log('[textarea]', md)
    if (mirror) mirror.textContent = md
  },
})

new Typemd(document.getElementById('editor') as HTMLElement, {
  initialValue: '# From a div\n\nEdit me.',
  theme: 'light',
  onChange: (md) => console.log('[div]', md),
})

// Seed the mirror with the initial value.
if (mirror) mirror.textContent = ta.getValue()
