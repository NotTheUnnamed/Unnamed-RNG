export const archiveProgressKey = 'unnamed-archive-902'

const logs = {
  fault: [
    'Transfer log 01 · 2025-01-15',
    'The migration copied the owned titles. It dropped the second line of every early receipt.',
    'I checked one receipt twice. The title still equipped. The date was gone both times.',
  ],
  experiment: [
    'Lab note E–25M',
    'The Experiment recordings label their surviving tags with 902. The unlabelled control image shows one disk split between day and night. The corresponding 1 in 25,000,000 rarity is Equinox.',
    'When there are two copies of the same name, match the recording by its count.',
  ],
  overlap: [
    'Calendar repair · two clocks',
    'After the annual dates were set, the holiday test returned two valid headers. The egg was still active when the prank’s audio replaced the menu cue.',
    'Verify the shared date in MM-DD. Either calendar can be checked from the version button.',
  ],
  last: [
    'Hand-off · unsigned',
    'The archive can keep one record from the last import. The first word of each line survived.',
    'Keep the owner’s spelling.\nEvery missing date stays blank.\nEach copy keeps its roll.\nPreserve the original receipt.',
    'Seal the file with the four surviving initials.',
  ],
  preserved: [
    'Receipt 902 · sealed',
    'I left the duplicate in the cabinet. Both have the same name. One was rolled while the prank was running. That is the difference.',
    'The next inspection is scheduled for April. The archive can tell the two rolls apart now.',
  ],
}
const required = { fault: 0, experiment: 1, overlap: 2, last: 3, preserved: 4 }
const hints = [
  'Read the frequency in signal. Type trace followed by the number.',
  'Read archive experiment. Align with the title named in the control note.',
  'Read archive overlap and check the annual calendar. Type verify MM-DD.',
  'Read archive last. Type seal and the four initials.',
  'Read archive preserved.',
]
export const archiveHelp = [
  ['signal', 'Read the unanswered carrier.'],
  ['archive [file]', 'List or read recovered logs.'],
  ['trace <frequency>', 'Follow a carrier.'],
  ['align <title>', 'Match a recording to a title.'],
  ['verify <MM-DD>', 'Check the shared event date.'],
  ['seal <initials>', 'Commit the reconstructed receipt.'],
  ['hint', 'See a clue for the current step.'],
]
export class Archive {
  constructor(storage) {
    this.storage = storage
    this.stage = 0
    try {
      const step = Number(storage.getItem(archiveProgressKey))
      if (Number.isInteger(step) && step >= 0 && step <= 4) this.stage = step
    } catch {}
  }
  advance(stage, text) {
    if (stage > this.stage) {
      this.stage = stage
      try {
        this.storage.setItem(archiveProgressKey, String(stage))
      } catch {}
    }
    return text
  }
  run(command, text) {
    const key = text.toLowerCase()
    switch (command) {
      case 'signal':
        return 'Receiver on line. One unanswered carrier at 902. The request was filed with the original save transfer.'
      case 'archive':
        if (!key)
          return Object.keys(logs)
            .filter((k) => required[k] <= this.stage)
            .join('  ·  ')
        if (!Object.hasOwn(logs, key)) return 'File not found.'
        if (required[key] > this.stage) return 'That recording has not been reconstructed.'
        return logs[key].join('\n\n')
      case 'trace':
        return key === '902'
          ? this.advance(
              1,
              'Carrier 902 found. Read archive experiment. The recording needs its title before the calendar index can be loaded.',
            )
          : 'No return on that frequency.'
      case 'align':
        if (this.stage < 1) return 'Trace the carrier first.'
        return key === 'equinox'
          ? this.advance(
              2,
              'Equinox matched. The attached receipt carries two active holiday headers. Read archive overlap.',
            )
          : 'The control image does not match that title.'
      case 'verify':
        if (this.stage < 2) return 'Align the control recording first.'
        return ['04-01', '04/01', 'april 1'].includes(key)
          ? this.advance(
              3,
              'Both headers are valid on April 1. Read archive last and recover its initials.',
            )
          : 'The two event windows do not meet on that UTC date.'
      case 'seal':
        if (this.stage < 3) return 'Verify the event date first.'
        return key === 'keep'
          ? this.advance(4, 'Receipt sealed. Read archive preserved.')
          : 'Those initials do not match the hand-off.'
      case 'hint':
        return hints[this.stage]
    }
  }
}
