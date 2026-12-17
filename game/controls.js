// Keep native click targets (including their position in a sorted list) intact
// from press through click. Only the latest paint of each panel is needed.
let pressed, releaseTimer
const pending = new Map()
export function paintWhenIdle(paint, value) {
  if (pressed != null) pending.set(paint, value)
  else paint(value)
}
function releasePress() {
  clearTimeout(releaseTimer)
  pressed = null
  const paints = [...pending]
  pending.clear()
  for (const [paint, value] of paints) paint(value)
}
function press(e, key) {
  if (!e.target.closest?.('button:enabled')) return
  clearTimeout(releaseTimer)
  pressed = key
}
function releaseAfterClick(key, delay = 0) {
  // Also cover releases outside the button that won't dispatch a click.
  if (pressed === key) releaseTimer = setTimeout(releasePress, delay)
}
document.addEventListener('pointerdown', (e) => {
  if (e.isPrimary && e.button === 0) press(e, e.pointerId)
}, true)
window.addEventListener('pointerup', (e) => releaseAfterClick(e.pointerId, e.pointerType === 'touch' ? 350 : 0), true)
window.addEventListener('pointercancel', (e) => {
  if (pressed === e.pointerId) releasePress()
}, true)
document.addEventListener('keydown', (e) => {
  if (!e.repeat && e.code === 'Space') press(e, 'Space')
}, true)
window.addEventListener('keyup', (e) => releaseAfterClick(e.code), true)
window.addEventListener('click', releasePress)
window.addEventListener('blur', releasePress)
document.addEventListener('visibilitychange', releasePress)

let active
export function closeList() {
  if (!active) return
  const { button, list } = active
  button.setAttribute('aria-expanded', 'false')
  button.removeAttribute('aria-activedescendant')
  list.remove()
  active = null
}

function highlight(index) {
  const { button, list } = active
  const options = list.children
  const i = Math.max(0, Math.min(options.length - 1, index))
  options[active.index]?.classList.remove('highlight')
  options[i].classList.add('highlight')
  active.index = i
  button.setAttribute('aria-activedescendant', options[i].id)
  options[i].scrollIntoView({ block: 'nearest' })
}

function choose(index) {
  const { select, button } = active
  closeList()
  button.focus({ preventScroll: true })
  if (index === select.selectedIndex) return
  select.selectedIndex = index
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
}

function expand(button, select) {
  closeList()
  const list = document.createElement('div')
  list.setAttribute('role', 'listbox')
  list.className = 'choiceList'
  list.id = 'choiceList'
  for (const option of select.options) {
    const row = document.createElement('div')
    row.setAttribute('role', 'option')
    row.id = 'choice-' + option.index
    row.textContent = option.label
    row.setAttribute('aria-selected', option.selected)
    row.onclick = () => choose(option.index)
    list.append(row)
  }
  button.setAttribute('aria-expanded', 'true')
  document.body.append(list)
  const rect = button.getBoundingClientRect()
  const up = innerHeight - rect.bottom < 245 && rect.top > innerHeight - rect.bottom
  list.style.minWidth = rect.width + 'px'
  list.style.maxHeight = Math.min(325, (up ? rect.top : innerHeight - rect.bottom) - 14) + 'px'
  list.style.left = Math.max(6, Math.min(rect.left, innerWidth - list.offsetWidth - 8)) + 'px'
  list.style.top = (up ? rect.top - list.offsetHeight - 5 : rect.bottom + 5) + 'px'
  active = { button, select, list, index: -1 }
  highlight(select.selectedIndex)
}

function makeChoice(select) {
  const wrap = document.createElement('span')
  wrap.className = 'choice'
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('role', 'combobox')
  button.setAttribute(
    'aria-label',
    select.getAttribute('aria-label') || select.closest('label')?.firstElementChild.textContent,
  )
  button.setAttribute('aria-expanded', 'false')
  button.setAttribute('aria-controls', 'choiceList')
  button.innerHTML = '<span></span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>'
  select.before(wrap)
  wrap.append(button, select)
  select.hidden = true
  select.addEventListener('input', () => syncControl(select))
  syncControl(select)
  button.onclick = () => (active?.button === button ? closeList() : expand(button, select))
  let prefix = '',
    last = 0
  button.onkeydown = (e) => {
    const { key } = e
    if (key === 'Tab') return closeList()
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (key === 'Escape') {
      if (!active) return
      closeList()
    } else if (key === 'Enter' || key === ' ') {
      if (active) choose(active.index)
      else expand(button, select)
    } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) {
      if (!active) expand(button, select)
      highlight(
        key === 'Home'
          ? 0
          : key === 'End'
            ? select.length - 1
            : active.index + (key === 'ArrowUp' ? -1 : 1),
      )
    } else if (key.length === 1) {
      if (!active) expand(button, select)
      prefix = (performance.now() - last < 700 ? prefix : '') + key.toLowerCase()
      last = performance.now()
      const option = Array.from(select.options).find((o) => o.label.toLowerCase().startsWith(prefix))
      if (option) highlight(option.index)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
}

document.addEventListener(
  'pointerdown',
  (e) => {
    if (active && !active.list.contains(e.target) && !active.button.contains(e.target)) closeList()
  },
  true,
)
window.addEventListener('resize', closeList)
document.addEventListener(
  'scroll',
  (e) => {
    if (active && e.target !== active.list) closeList()
  },
  true,
)

export function syncControl(input) {
  if (input.type === 'range') {
    const pct = ((input.valueAsNumber - input.min) / (input.max - input.min)) * 100
    input.style.setProperty('--fill', pct + '%')
    if (input.nextElementSibling) input.nextElementSibling.textContent = input.value + '%'
  } else if (input.matches('select[hidden]')) {
    input.previousElementSibling.firstChild.textContent = input.selectedOptions[0]?.label || ''
  }
}

export function setupControls(root) {
  closeList()
  for (const field of root.querySelectorAll('select:not([hidden])')) makeChoice(field)
  for (const range of root.querySelectorAll('input[type=range]')) syncControl(range)
}
