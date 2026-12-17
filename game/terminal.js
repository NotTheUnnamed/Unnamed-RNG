import { Archive, archiveHelp } from './archive.js'
import { findAura, operatorHelp, parseCommand } from './operator-lab.js'

const publicHelp = [
  ['help', 'Open this reference.'],
  ['console', 'Expand the terminal.'],
  ['min', 'Return to the compact prompt.'],
  ['exit', 'Close the terminal.'],
  ['clear', 'Clear the output.'],
  ['status', 'Show rolls, current season and events.'],
  ['catalogue <title>', 'Look up a title or rarity.'],
  ['admin', 'Sign in with Discord.'],
]
const reduce = () =>
  document.body.classList.contains('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches
const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text })

export class Terminal {
  constructor(hooks) {
    this.hooks = hooks
    this.el = document.querySelector('#terminal')
    this.help = document.querySelector('#terminalHelp')
    this.field = this.el.querySelector('input')
    this.form = this.el.querySelector('form')
    this.log = this.el.querySelector('.terminal-log')
    this.access = this.el.querySelector('.terminal-access')
    this.feedback = this.el.querySelector('.terminal-feedback')
    let saved
    try {
      saved = window.localStorage
    } catch {}
    this.archive = new Archive(saved)
    this.history = []
    this.position = -1
    this.role = 'guest'
    this.form.onsubmit = (event) => {
      event.preventDefault()
      void this.submit()
    }
    this.field.onkeydown = (event) => this.keys(event)
    this.el.querySelector('[data-terminal=min]').onclick = () => this.setSize(false)
    this.el.querySelector('[data-terminal=exit]').onclick = () => this.close()
    this.el.querySelector('[data-terminal=help]').onclick = () => this.showHelp()
    this.help.querySelector('button').onclick = () => this.help.close()
    this.help.onclose = () => {
      if (!this.el.hidden) this.field.focus({ preventScroll: true })
    }
    this.measure = () => {
      if (this.el.hidden || !window.visualViewport) return
      const v = window.visualViewport
      this.el.style.setProperty('--terminal-height', Math.round(v.height) + 'px')
      this.el.style.setProperty(
        '--keyboard-offset',
        Math.max(0, innerHeight - v.height - v.offsetTop) + 'px',
      )
    }
    window.visualViewport?.addEventListener('resize', this.measure)
    window.visualViewport?.addEventListener('scroll', this.measure)
    this.output('Receiver ready. Type signal to check the archive.')
  }
  get opened() {
    return !this.el.hidden
  }
  get expanded() {
    return this.el.classList.contains('expanded')
  }
  resetInput() {
    this.field.value = ''
    this.position = -1
  }
  setAccount(account) {
    this.role = account?.admin ? 'admin' : 'guest'
    this.access.textContent = account ? (account.admin ? 'Admin · ' : '') + account.username : 'Guest'
  }
  open() {
    if (!this.opened) {
      this.origin = document.activeElement
      this.el.classList.remove('expanded')
      this.el.querySelector('[data-terminal=min]').hidden = true
      this.el.setAttribute('aria-expanded', 'false')
      this.el.hidden = false
      this.resetInput()
      this.measure()
    }
    this.field.focus({ preventScroll: true })
  }
  close() {
    if (this.help.open) this.help.close()
    this.animation?.cancel()
    this.el.hidden = true
    this.feedback.textContent = ''
    this.resetInput()
    if (this.origin?.isConnected) this.origin.focus({ preventScroll: true })
  }
  setSize(expanded) {
    this.open()
    if (this.expanded === expanded) return
    this.animation?.cancel()
    const from = this.el.getBoundingClientRect()
    this.el.classList.toggle('expanded', expanded)
    this.el.querySelector('[data-terminal=min]').hidden = !expanded
    this.el.setAttribute('aria-expanded', String(expanded))
    const to = this.el.getBoundingClientRect()
    if (!reduce() && from.width && to.width && from.height && to.height)
      this.animation = this.el.animate(
        [
          {
            transformOrigin: 'top left',
            transform:
              'translate(' +
              (from.x - to.x) +
              'px,' +
              (from.y - to.y) +
              'px) scale(' +
              from.width / to.width +
              ',' +
              from.height / to.height +
              ')',
            opacity: 0.72,
          },
          { transformOrigin: 'top left', transform: 'none', opacity: 1 },
        ],
        { duration: 310, easing: 'cubic-bezier(.16,.82,.28,1)' },
      )
    this.log.scrollTop = this.log.scrollHeight
  }
  output(text, type = 'output') {
    const row = element('p', text)
    row.className = type
    this.log.append(row)
    while (this.log.children.length > 120) this.log.firstElementChild.remove()
    this.log.scrollTop = this.log.scrollHeight
    if (type !== 'echo') this.feedback.textContent = text.split('\n')[0]
  }
  keys(e) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (this.expanded) this.setSize(false)
      else this.close()
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !this.history.length)
      return
    e.preventDefault()
    if (e.key === 'ArrowUp') {
      if (this.position === -1) this.draft = this.field.value
      this.position = Math.min(this.history.length - 1, this.position + 1)
    } else this.position = Math.max(-1, this.position - 1)
    this.field.value = this.position === -1 ? this.draft : this.history.at(-1 - this.position)
  }
  showHelp() {
    const body = this.help.querySelector('.terminal-reference')
    body.replaceChildren()
    const section = (name, entries) => {
      const dl = element('dl', '')
      for (const [cmd, label] of entries) {
        const dt = element('dt', '')
        dt.append(element('code', cmd))
        dl.append(dt, element('dd', label))
      }
      body.append(element('h3', name), dl)
    }
    section('Console', publicHelp)
    section('Archive receiver', archiveHelp)
    if (this.role === 'admin') section('Admin commands', operatorHelp)
    if (!this.help.open) this.help.showModal()
  }
  async submit() {
    const line = this.field.value.trim()
    if (!line || this.busy) return
    this.field.value = ''
    this.position = -1
    this.draft = ''
    this.busy = true
    try {
      const [name, ...args] = parseCommand(line)
      const command = name.toLowerCase()
      const archive = this.archive.run(command, args.join(' '))
      const known =
        archive !== undefined ||
        ['help', 'console', 'min', 'exit', 'clear', 'status', 'catalogue', 'admin', 'logout'].includes(
          command,
        )
      if (this.role === 'guest' && !known) {
        this.output('Command unavailable. Type help.')
        return
      }
      this.history.push(line)
      if (this.history.length > 50) this.history.shift()
      switch (command) {
        case 'console':
          return this.setSize(true)
        case 'min':
          return this.setSize(false)
        case 'exit':
          return this.close()
        case 'clear':
          this.log.replaceChildren()
          this.feedback.textContent = ''
          return
        case 'help':
          return this.showHelp()
        case 'admin':
          if (this.role === 'admin') return this.output('Admin already active.')
          return await this.hooks.login()
        case 'logout':
          await this.hooks.logout()
          this.setAccount(null)
          return this.output('Logged out. Saved items kept.')
      }
      this.output('› ' + line, 'echo')
      if (archive !== undefined) this.output(archive)
      else if (command === 'status') this.output(this.hooks.status())
      else if (command === 'catalogue') {
        const t = findAura(args.join(' '))
        this.output(t ? t.name + ' · ' + t.r.type : 'Title or rarity not found.')
      } else if (this.role === 'admin') {
        if (command === 'preview') {
          const t = findAura(args[0], args.slice(1).join(' ')) || findAura(args.join(' '))
          if (!t) throw Error('Title or rarity not found.')
          this.hooks.preview(t)
          return this.output('Preview · ' + t.name)
        }
        const result = await this.hooks.operator(command, args)
        if (!result.error)
          this.access.textContent = result.simulation ? 'Admin · Simulation' : 'Admin · Live'
        this.output(result.text, result.error ? 'error' : 'output')
      } else this.output('Command unavailable. Type help.')
    } catch (e) {
      this.output(e.message, 'error')
    } finally {
      this.busy = false
    }
  }
}
