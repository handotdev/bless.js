// This module must run before react-dom/client initializes.
import Refresh from 'react-refresh/runtime'
Refresh.injectIntoGlobalHook(globalThis)
globalThis.__blessRefresh = {
  register(component, key, signature) {
    Refresh.register(component, key)
    Refresh.setSignature(component, signature)
  },
  perform: Refresh.performReactRefresh
}
