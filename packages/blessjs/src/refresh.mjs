// This module must run before react-dom/client initializes.
import Refresh from 'react-refresh/runtime'
import { flushSync } from 'react-dom'
Refresh.injectIntoGlobalHook(globalThis)
let current = 0
globalThis.__blessRefresh = {
  register(component, key, signature, epoch) {
    // A late import from a superseded graph cannot undo a newer registration.
    if (epoch < current) return
    current = epoch
    Refresh.register(component, key)
    Refresh.setSignature(component, signature)
  },
  perform(render) {
    // Publish the component family and its new loader result together.
    // Refresh by itself can render the edited component with the old props.
    flushSync(() => {
      render()
      Refresh.performReactRefresh()
    })
  }
}
