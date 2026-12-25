import { useEffect, useState } from "react"

export function useActiveSection(sections: { id: string }[]) {
  const [active, setActive] = useState(sections[0].id)
  useEffect(() => {
    const targets = sections.map(({id}) => document.getElementById(id)!)
    let frame = 0
    function update() {
      frame = 0
      const line = Math.min(160, window.innerHeight / 5)
      let current = targets[0]
      for (const section of targets) {
        if (section.getBoundingClientRect().top > line) break
        current = section
      }
      // Short final sections cannot always reach the reading line. On tall
      // screens more than one anchor may land at the same end position.
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        const linked = targets.find(section => "#" + section.id === location.hash)
        if (linked && linked.getBoundingClientRect().top >= 0) current = linked
        else if (window.scrollY > 0) current = targets[targets.length - 1]
      }
      setActive(current.id)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    targets.forEach(section => resize.observe(section))
    window.addEventListener("scroll", schedule, {passive:true})
    window.addEventListener("resize", schedule)
    window.addEventListener("hashchange", schedule)
    update()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      window.removeEventListener("hashchange", schedule)
    }
  }, [sections])
  return active
}
