import { createContext } from "react"

// Pages can read the theme without bundling the layout's styles a second time.
export const Theme = createContext({ dark: true, toggle: () => {} })
