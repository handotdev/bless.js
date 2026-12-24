// Install Refresh before the renderer. App modules are imported only after
// this bootstrap has made the same React instances available to them.
import './refresh.mjs'
import React from 'react'
import ReactDOM from 'react-dom'
import ReactDOMClient from 'react-dom/client'

globalThis.__blessRefresh.dependencies = { React, ReactDOM, ReactDOMClient }
