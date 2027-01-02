/* global document, window, location, getComputedStyle, Node, NodeFilter, MutationObserver, addEventListener, HTMLElement, CSS */
/**
 * What the walk sees inside a page. `eyes` is handed to the browser as text, so it uses nothing from
 * this file. It only measures and waits; it never presses, writes or sends.
 */
export function eyes() {
  const GROUP_LIMIT = 3
  const PRESSABLE =
    'button, [role="button"], summary, input[type="submit"], input[type="button"], [role="tab"], [role="switch"], a[href="#"]'
  const TOUCHABLE = `${PRESSABLE}, a[href], input:not([type="hidden"]), select, textarea`

  const style = (node) => getComputedStyle(node)
  const squeeze = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
  const foreign = (node) => Boolean(node.closest('nextjs-portal, iframe, object'))

  /** Shown to a person: not hidden, not see-through, not one of those dots only a screen reader meets. */
  function seen(node) {
    if (!node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    for (let up = node; up && up !== document.body; up = up.parentElement) {
      const box = up.getBoundingClientRect()
      const look = style(up)
      if (look.display === 'contents') continue
      if ((box.width <= 1 || box.height <= 1) && look.overflow !== 'visible') return false
      if (/^(inset\((50|100)%|circle\(0)/.test(look.clipPath)) return false
      if (look.clip !== 'auto' && look.position === 'absolute' && box.width <= 1) return false
    }
    const box = node.getBoundingClientRect()
    return box.width > 1 && box.height > 1
  }

  const words = (node) =>
    squeeze(node.getAttribute('aria-label') || node.innerText || node.value || node.title)

  /** A name for a thing on the page that stays the same when only its look changes. */
  function placesOf(nodes) {
    const times = new Map()
    return nodes.map((node) => {
      const name = `${node.tagName.toLowerCase()} "${words(node).slice(0, 48)}"`
      const at = (times.get(name) ?? 0) + 1
      times.set(name, at)
      return at === 1 ? name : `${name} ${at}`
    })
  }

  const clips = (look, side) =>
    /^(hidden|clip)$/.test(side === 'x' ? look.overflowX : look.overflowY)
  const scrolls = (look, side) =>
    /^(auto|scroll)$/.test(side === 'x' ? look.overflowX : look.overflowY)

  /** Is a part of this text cut away by something around it that cannot be scrolled? */
  function isCut(text) {
    const range = document.createRange()
    range.selectNodeContents(text)
    const lines = [...range.getClientRects()].filter((line) => line.width > 1 && line.height > 1)
    if (lines.length === 0) return false
    const open = { x: true, y: true }
    for (let up = text.parentElement; up && up !== document.body; up = up.parentElement) {
      const look = style(up)
      if (look.display === 'inline' || look.display === 'contents') continue
      const box = up.getBoundingClientRect()
      if (open.x && clips(look, 'x')) {
        if (look.textOverflow.includes('ellipsis')) open.x = false
        else if (
          lines.some(
            (line) =>
              (line.right > box.right + 2 && line.left < box.right - 2) ||
              (line.left < box.left - 2 && line.right > box.left + 2)
          )
        )
          return true
      }
      if (open.y && clips(look, 'y')) {
        if (look.webkitLineClamp !== 'none') open.y = false
        else if (
          lines.some((line) => {
            // Letters stand in a box that is taller than they are.
            const room = line.height * 0.3
            return (
              (line.bottom - room > box.bottom && line.top + room < box.bottom) ||
              (line.top + room < box.top && line.bottom - room > box.top)
            )
          })
        )
          return true
      }
      if (scrolls(look, 'x')) open.x = false
      if (scrolls(look, 'y')) open.y = false
      if (look.position === 'fixed') break
    }
    return false
  }

  const canScrollSideways = (node) => {
    for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) {
      const look = style(up)
      if (scrolls(look, 'x') || clips(look, 'x')) return true
    }
    return false
  }

  /** Does this thing paint over what is behind it? */
  function paints(node, until) {
    for (let up = node; up && !up.contains(until); up = up.parentElement) {
      if (/^(IMG|CANVAS|VIDEO|INPUT|TEXTAREA|SELECT)$/.test(up.tagName)) return true
      const look = style(up)
      const clear = /,\s*([\d.]+)\)$/.exec(look.backgroundColor)
      const solid = look.backgroundColor.startsWith('rgba') ? Number(clear?.[1] ?? 1) > 0.4 : true
      if (solid && look.backgroundColor !== 'transparent') return true
      if (look.backgroundImage !== 'none') return true
    }
    return false
  }

  const related = (one, other) => one === other || one.contains(other) || other.contains(one)

  function isCovered(node, touch, box) {
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return false
    const top = document.elementFromPoint(x, y)
    if (!top || related(top, node) || foreign(top)) return false
    if (touch) {
      // A label belongs to its field, and a frame around a field may sit on top of it.
      if (top.closest('label')?.control === node) return false
      return true
    }
    return paints(top, node)
  }

  const textNodes = () => {
    const found = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode
      const around = text.parentElement
      if (!/[\p{L}\p{N}]/u.test(text.data) || !around || foreign(around)) continue
      if (around.closest('script, style, noscript, template, [aria-hidden="true"], svg')) continue
      if (seen(around)) found.push(text)
    }
    return found
  }

  /** Faults a person can see without touching anything. */
  function faults(width) {
    const found = []
    const say = (kind, where) => found.push({ kind, where })
    const texts = textNodes()
    for (const text of texts) if (isCut(text)) say('cut', `"${squeeze(text.data).slice(0, 48)}"`)

    const touch = [...document.querySelectorAll(TOUCHABLE)].filter(
      (node) => !foreign(node) && seen(node)
    )
    const names = placesOf(touch)
    const things = [
      ...touch.map((node, at) => ({ node, name: names[at], touch: true })),
      ...texts.map((text) => ({
        node: text.parentElement,
        text,
        name: `"${squeeze(text.data).slice(0, 48)}"`,
        touch: false,
      })),
    ]
    for (const { node, name } of things) {
      const box = node.getBoundingClientRect()
      const over = box.right > width + 2 && box.left < width - 2
      const under = box.left < -2 && box.right > 2
      if ((over || under) && !canScrollSideways(node)) say('outside', name)
    }
    if (document.documentElement.scrollWidth > width + 1) say('outside', 'the whole page')

    for (const { node, text, name, touch: isTouch } of things.slice(0, 600)) {
      if (isTouch && (node.disabled || style(node).pointerEvents === 'none')) continue
      // A small field with a drawn one on top of it.
      if (isTouch && /^(radio|checkbox|range|file)$/.test(node.type)) continue
      node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      let box = isTouch ? node.getClientRects()[0] : null
      if (text) {
        const range = document.createRange()
        range.selectNodeContents(text)
        box = range.getClientRects()[0]
      }
      if (box && isCovered(node, isTouch, box)) say('covered', name)
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })

    const ids = (hash) => {
      try {
        return document.getElementById(decodeURIComponent(hash)) !== null
      } catch {
        return false
      }
    }
    for (const link of document.querySelectorAll('a[href*="#"]')) {
      const to = new URL(link.href, location.href)
      if (to.origin === location.origin && to.pathname === location.pathname && to.hash.length > 1)
        if (!ids(to.hash.slice(1))) say('link', to.hash)
    }
    const once = new Map(found.map((one) => [`${one.kind} ${one.where}`, one]))
    return [...once.values()]
  }

  /** Every text a person can read on the page. */
  const texts = () => [...new Set(textNodes().map((text) => squeeze(text.data)))]

  /** Addresses of our own pages this page leads to. */
  const links = () =>
    [
      ...new Set(
        [...document.querySelectorAll('a[href]')]
          .map((link) => new URL(link.href, location.href))
          .filter((to) => to.origin === location.origin)
          .map((to) => to.pathname + to.search)
      ),
    ].filter((to) => !/^\/(api|r|shared|auth\/signout)(\/|$)/.test(to))

  const pressable = () =>
    [...document.querySelectorAll(PRESSABLE)].filter((node) => !foreign(node) && seen(node))

  /** The buttons worth pressing: of many alike only the first few, and none that is already chosen. */
  function buttons() {
    const nodes = pressable()
    const names = placesOf(nodes)
    const groups = new Map()
    return nodes.flatMap((node, at) => {
      if (node.disabled || node.getAttribute('aria-disabled') === 'true') return []
      if (/^(true|page|date|step)$/.test(node.getAttribute('aria-current') ?? '')) return []
      if (['aria-selected', 'aria-checked'].some((one) => node.getAttribute(one) === 'true'))
        return []
      if (node.getAttribute('aria-pressed') === 'true' && node.closest('[role="group"], fieldset'))
        return []
      const group = `${node.tagName} ${node.className} ${node.parentElement?.className}`
      const many = (groups.get(group) ?? 0) + 1
      groups.set(group, many)
      return many <= GROUP_LIMIT ? [names[at]] : []
    })
  }

  const find = (name) => {
    const nodes = pressable()
    return nodes[placesOf(nodes).indexOf(name)] ?? null
  }

  /** Brings a button into view and says where to press it. */
  function aim(name) {
    const node = find(name)
    if (!node) return null
    node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    const box = node.getClientRects()[0]
    return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
  }

  let change = false
  let stop = () => undefined
  /** From now on anything that moves, opens or gets the focus counts as an answer to the press. */
  function listen(name) {
    stop()
    change = false
    const node = find(name)
    // What moves all the time is not an answer.
    const restless = new Set()
    let calm = false
    const spot = (one) => `${one.type} ${one.attributeName ?? ''}`
    const watch = new MutationObserver((list) => {
      for (const one of list) {
        if (!calm) restless.add(one.target).add(spot(one))
        else if (!(restless.has(one.target) && restless.has(spot(one)))) change = true
      }
    })
    watch.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
      attributeOldValue: false,
    })
    const hear = (event) => {
      if (!calm) return
      if (event.type === 'focusin' && (event.target === node || node?.contains(event.target)))
        return
      change = true
    }
    const kinds = [
      'scroll',
      'focusin',
      'invalid',
      'popstate',
      'hashchange',
      'toggle',
      'beforeunload',
    ]
    for (const kind of kinds) addEventListener(kind, hear, true)
    setTimeout(() => (calm = true), 250)
    stop = () => {
      watch.disconnect()
      for (const kind of kinds) removeEventListener(kind, hear, true)
    }
  }
  const answered = () => change

  // ── What a way looks like ─────────────────────────────────────────────────

  const colour = (text) => {
    const [r = 0, g = 0, b = 0, a = 1] = (text.match(/[\d.]+/g) ?? []).map(Number)
    return { r, g, b, a }
  }
  const light = ({ r, g, b }) => {
    const [x, y, z] = [r, g, b].map((one) => {
      const part = one / 255
      return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * x + 0.7152 * y + 0.0722 * z
  }
  const mix = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
    a: 1,
  })

  /** Everything about a button or link that leads to asking, sign-in or payment. */
  function measure(node, name) {
    const box = node.getBoundingClientRect()
    const look = style(node)
    const layers = []
    let opacity = 1
    let picture = 'none'
    for (let up = node; up; up = up.parentElement) {
      const one = style(up)
      opacity *= Number(one.opacity)
      if (picture === 'none' && one.backgroundImage !== 'none') picture = one.backgroundImage
      layers.push(colour(one.backgroundColor))
    }
    const ground = layers.reverse().reduce((under, top) => mix(top, under), {
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    })
    const letters = mix(colour(look.color), ground)
    const [high, low] = [light(letters), light(ground)].sort((a, b) => b - a)
    node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    const now = node.getClientRects()[0]
    const covered = now ? isCovered(node, true, now) : true
    return {
      name,
      words: words(node),
      seen: true,
      covered,
      x: Math.round(box.left + window.scrollX),
      y: Math.round(box.top + window.scrollY),
      width: Math.round(box.width),
      height: Math.round(box.height),
      contrast: Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100,
      look: [
        look.color,
        look.backgroundColor,
        picture.replace(/url\([^)]*\)/g, 'picture').slice(0, 200),
        look.fontSize,
        look.fontWeight,
        look.borderTopColor,
        look.borderTopWidth,
        Math.round(opacity * 100) / 100,
        look.filter,
        look.pointerEvents,
      ].join(' | '),
    }
  }

  /** All links that `isWay` (a pattern as text) knows, with their measures. */
  function wayLinks(pattern) {
    const isWay = new RegExp(pattern)
    const links = [...document.querySelectorAll('a[href]')].filter((node) => !foreign(node))
    const ways = links.filter((node) => {
      const to = new URL(node.href, location.href)
      return to.origin === location.origin && isWay.test(to.pathname + to.search)
    })
    const names = placesOf(ways)
    const top = window.scrollY
    const found = ways.map((node, at) => {
      const to = new URL(node.href, location.href)
      const target = to.pathname + to.search + to.hash
      if (!seen(node)) return { name: names[at], words: words(node), seen: false, target }
      window.scrollTo({ top: 0, behavior: 'instant' })
      return { ...measure(node, names[at]), target }
    })
    window.scrollTo({ top, behavior: 'instant' })
    return found
  }

  function wayButton(name) {
    const node = find(name)
    window.scrollTo({ top: 0, behavior: 'instant' })
    return node ? measure(node, name) : null
  }

  /** Changes whenever something comes, goes or moves the page. */
  const shape = () =>
    [
      document.querySelectorAll('*').length,
      document.documentElement.scrollHeight,
      document.body?.innerText.length ?? 0,
    ].join(' ')

  window.__eyes = {
    shape,
    faults,
    links,
    texts,
    buttons,
    aim,
    listen,
    answered,
    wayLinks,
    wayButton,
    alive: () =>
      [...document.querySelectorAll('button, a')].some((node) =>
        Object.keys(node).some((key) => key.startsWith('__reactProps$'))
      ),
  }
}
