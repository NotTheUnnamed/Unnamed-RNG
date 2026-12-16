// Render only visible rows plus two rows of overscan. Keep a moving origin
// for tracks longer than a browser's maximum scroll height.
export class WindowList {
  constructor(box, render) {
    this.box = box
    this.root = box.firstElementChild
    this.render = render
    this.rows = new Map()
    this.draw = this.draw.bind(this)
    box.onscroll = this.draw
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(box)
  }
  destroy() {
    this.observer.disconnect()
    this.box.onscroll = null
  }
  set(count, width, height, start) {
    this.count = count
    this.width = width
    this.height = height
    this.resize(start)
  }
  resize(start) {
    if (!this.height) return
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    const cols = Math.max(1, Math.floor(this.root.clientWidth / (rem * this.width)))
    const h = Math.ceil(this.height * rem)
    if (cols !== this.cols || h !== this.h) {
      this.cols = cols
      this.h = h
      this.root.style.setProperty('--height', h + 'px')
      this.root.style.setProperty('--cols', cols)
      this.rows.clear()
      this.root.replaceChildren()
    }
    this.total = Math.ceil(this.count / cols)
    this.maxRows = Math.min(this.total, 20000)
    this.root.style.height = this.maxRows * h + 'px'
    if (start !== undefined) this.jump(start)
    else this.draw()
  }
  jump(i) {
    const row = Math.floor(Math.max(0, Math.min(i, this.count - 1)) / this.cols)
    this.origin = Math.max(0, Math.min(this.total - this.maxRows, row - 10000))
    this.box.scrollTop = (row - this.origin) * this.h
    this.draw()
  }
  draw() {
    this.origin ??= 0
    const top = Math.floor(this.box.scrollTop / this.h)
    if (
      (this.origin > 0 && top < 20) ||
      (this.origin + this.maxRows < this.total && top > this.maxRows - 30)
    ) {
      const delta =
        top < 20
          ? -Math.min(this.origin, 10000)
          : Math.min(10000, this.total - this.maxRows - this.origin)
      this.origin += delta
      this.box.scrollTop -= delta * this.h
      return this.draw()
    }
    const first = Math.max(0, top - 2),
      last = Math.min(this.maxRows, top + Math.ceil(this.box.clientHeight / this.h) + 2)
    for (const [i, row] of this.rows)
      if (i < first || i >= last) {
        row.remove()
        this.rows.delete(i)
      }
    if (!this.count) {
      this.root.innerHTML = '<p class="muted">No entries yet.</p>'
      return
    }
    if (!this.rows.size) this.root.replaceChildren()
    for (let i = first; i < last; i++) {
      let row = this.rows.get(i)
      if (!row) {
        row = document.createElement('div')
        row.className = 'batch'
        row.style.top = i * this.h + 'px'
        this.rows.set(i, row)
        this.root.insertBefore(row, this.rows.get(i + 1) || null)
      }
      const from = (i + this.origin) * this.cols
      let html = ''
      for (let j = from; j < Math.min(this.count, from + this.cols); j++) html += this.render(j)
      if (row.source !== html) {
        const focus = [...row.children].indexOf(document.activeElement)
        row.innerHTML = row.source = html
        if (focus >= 0) row.children[focus]?.focus({ preventScroll: true })
      }
    }
  }
}
