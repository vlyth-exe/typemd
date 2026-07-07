import { Typemd } from '../packages/core/src'
import '../packages/core/styles/typemd.css'

Typemd.mount('#note', {
  theme: 'dark',
  onChange: (md) => console.log('[textarea]', md),
})

new Typemd(document.getElementById('editor') as HTMLElement, {
  initialValue: '# From a div\n\nEdit me.',
  theme: 'light',
})
