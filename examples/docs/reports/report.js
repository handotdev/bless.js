// Start decoding the embedded faces and set the theme before parsing the body.
;(() => {
  if (document.fonts) {
    Promise.allSettled([
      document.fonts.load("530 1em Sora"),
      document.fonts.load("440 1em Inter"),
      document.fonts.load("500 1em Paper Mono")
    ])
  }
  const root = document.documentElement
  let light = false
  try { light = localStorage.getItem("bless-theme") === "light" } catch {}
  function applyTheme() {
    root.classList.toggle("light", light)
    root.classList.toggle("night", !light)
  }
  applyTheme()
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme")
    function label() {
      button.setAttribute("aria-label", "Switch to " + (light ? "dark" : "light") + " mode")
    }
    function toggle() {
      light = !light
      applyTheme()
      label()
      try { localStorage.setItem("bless-theme", light ? "light" : "dark") } catch {}
    }
    label()
    button.addEventListener("click", toggle)
    window.addEventListener("keydown", e => {
      if (e.key === "t" && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey &&
          !e.target.closest("input,textarea,select,[contenteditable]")) toggle()
    })

    // Keep the landing page's benchmark artwork still while reading the charts.
    import("./field.js").then(({ benchmark, initialTime }) => {
      const observer = new ResizeObserver(entries => {
        for (const { target } of entries) {
          const context = target.getContext("2d")
          if (context && target.clientWidth) benchmark(target, context)(initialTime)
        }
      })
      for (const canvas of document.querySelectorAll("canvas.report-art")) observer.observe(canvas)
    })
  })
})()
