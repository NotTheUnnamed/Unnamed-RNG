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

// One horizontal rail with a bounded local origin, even during overflow.
export class RewardRail {
  constructor(scroller, render) {
    this.box = scroller
    this.track = scroller.firstElementChild
    this.render = render
    this.origin = 0
    this.cards = new Map()
    this.draw = this.draw.bind(this)
    this.box.addEventListener('scroll', this.draw, { passive: true })
    this.box.addEventListener('keydown', this.onKey)
    this.box.addEventListener('wheel', this.onWheel, { passive: false })
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(scroller)
  }
  onWheel = (e) => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
    const edge = this.box.scrollWidth - this.box.clientWidth
    if (e.deltaY < 0 ? this.box.scrollLeft <= 0 : this.box.scrollLeft >= edge - 1) return
    e.preventDefault()
    this.box.scrollLeft += e.deltaY * [1, 20, this.box.clientWidth][e.deltaMode]
  }
  onKey = (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.target !== this.box) return
    event.preventDefault()
    this.step(event.key === 'ArrowLeft' ? -1 : 1)
  }
  destroy() {
    this.observer.disconnect()
    this.box.removeEventListener('keydown', this.onKey)
    this.box.removeEventListener('wheel', this.onWheel)
    this.box.removeEventListener('scroll', this.draw)
  }
  set(count, start) {
    this.count = count
    this.resize()
    if (start !== undefined) this.jump(start)
  }
  resize() {
    if (!this.count) return
    const start = this.origin + (this.stepSize ? Math.floor(this.box.scrollLeft / this.stepSize) : 0)
    const size = Math.min(
      195,
      Math.max(105, this.box.clientWidth / (this.box.clientWidth < 500 ? 2.8 : 5.4)),
    )
    const changed = this.stepSize !== size
    this.stepSize = size
    this.limit = Math.min(this.count, 8400)
    this.track.style.width = this.limit * size + 'px'
    if (changed) this.jump(start)
    else this.draw()
  }
  jump(index) {
    const target = Math.max(0, Math.min(this.count - 1, index))
    this.origin = Math.max(0, Math.min(this.count - this.limit, target - 4200))
    this.box.scrollLeft = (target - this.origin) * this.stepSize
    this.draw()
  }
  step(dir) {
    this.box.scrollBy({
      left: dir * Math.max(this.stepSize, this.box.clientWidth - this.stepSize),
      behavior: document.body.classList.contains('reduced') ? 'instant' : 'smooth',
    })
  }
  draw() {
    if (!this.stepSize) return
    const size = this.stepSize
    const index = Math.floor(this.box.scrollLeft / size)
    const offset =
      index < 16 && this.origin > 0
        ? -Math.min(this.origin, 4200)
        : index > this.limit - 16 && this.origin + this.limit < this.count
          ? Math.min(4200, this.count - this.limit - this.origin)
          : 0
    if (offset) {
      this.origin += offset
      this.box.scrollLeft -= offset * size
      return this.draw()
    }
    const first = this.origin + Math.max(0, index - 2)
    const last = this.origin + Math.min(this.limit, index + Math.ceil(this.box.clientWidth / size) + 3)
    for (const [i, node] of this.cards)
      if (i < first || i >= last) {
        node.remove()
        this.cards.delete(i)
      }
    for (let i = first; i < last; i++) {
      let node = this.cards.get(i)
      if (!node) {
        node = document.createElement('div')
        node.className = 'rail-tile'
        this.cards.set(i, node)
        // Index order also determines keyboard navigation through the rail.
        this.track.insertBefore(node, this.cards.get(i + 1) || null)
      }
      node.style.transform = 'translateX(' + (i - this.origin) * size + 'px)'
      node.style.width = size + 'px'
      const html = this.render(i + 1)
      if (html !== node.source) {
        const active = node.contains(document.activeElement)
        node.innerHTML = node.source = html
        if (active) node.querySelector('button').focus({ preventScroll: true })
      }
    }
  }
}
