import type { Settings, SettingsPageFieldId, SettingsPatch } from '../../shared/types'
import type { LyricPreference } from '../../shared/lyrics/sources'
import { SETTINGS_FIELDS } from '../../shared/settingsSchema'
import type { SettingsController } from '../settings/settingsController'
import { SETTINGS_SECTIONS } from '../settings/settingsPageModel'
import type { SettingsRowModel } from '../settings/settingsPageModel'

export interface SettingsViewDeps {
  controller: SettingsController
  getLyricPreference(): LyricPreference
  subscribeLyricPreference(listener: (preference: LyricPreference) => void): () => void
}

interface ControlHandle {
  element: HTMLElement
  setValue(settings: Settings | null, preference: LyricPreference): void
  setBusy(busy: boolean): void
}

export class SettingsView {
  readonly element: HTMLDivElement
  private readonly deps: SettingsViewDeps
  private readonly controls = new Map<SettingsPageFieldId, ControlHandle>()
  private readonly busyFields = new Set<SettingsPageFieldId>()
  private readonly status: HTMLParagraphElement
  private readonly unsubscribeLyrics: () => void
  private requestId = 0

  constructor(deps: SettingsViewDeps) {
    this.deps = deps
    this.element = document.createElement('div')
    this.element.className = 'settings-view'

    for (const section of SETTINGS_SECTIONS) {
      const sectionElement = document.createElement('section')
      sectionElement.className = 'settings-section'

      const title = document.createElement('h3')
      title.className = 'settings-section__title'
      title.textContent = section.title

      const rows = document.createElement('div')
      rows.className = 'settings-section__rows'

      for (const row of section.rows) rows.append(this.createRow(row))

      sectionElement.append(title, rows)
      this.element.append(sectionElement)
    }

    this.status = document.createElement('p')
    this.status.className = 'settings-status'
    this.status.setAttribute('role', 'status')
    this.status.setAttribute('aria-live', 'polite')
    this.element.append(this.status)

    this.unsubscribeLyrics = deps.subscribeLyricPreference((preference) => {
      this.controls.get('lyricPreference')?.setValue(this.deps.controller.getCurrent(), preference)
    })

    this.render(null)
  }

  refresh(): void {
    void this.loadAndRender()
  }

  destroy(): void {
    this.unsubscribeLyrics()
  }

  private async loadAndRender(): Promise<void> {
    const id = ++this.requestId
    const current = this.deps.controller.getCurrent()
    if (current) this.render(current)

    const settings = await this.deps.controller.load()
    if (id !== this.requestId) return

    if (!settings) {
      this.render(this.deps.controller.getCurrent())
      this.setStatus('Couldn’t load settings.', true)
      return
    }

    this.render(settings)
    this.setStatus('')
  }

  private createRow(row: SettingsRowModel): HTMLElement {
    const rowElement = document.createElement('div')
    rowElement.className = 'settings-row'
    rowElement.dataset.setting = row.field

    const text = document.createElement('div')
    text.className = 'settings-row__text'

    const labelId = `setting-${row.field}-label`
    const descriptionId = `setting-${row.field}-description`

    const label = document.createElement('span')
    label.className = 'settings-row__label'
    label.id = labelId
    label.textContent = row.label

    const description = document.createElement('p')
    description.className = 'settings-row__description'
    description.id = descriptionId
    description.textContent = row.description

    text.append(label, description)

    const control = document.createElement('div')
    control.className = 'settings-row__control'

    const handle =
      row.control.type === 'toggle'
        ? this.createToggle(row, labelId, descriptionId)
        : this.createRadioGroup(row, labelId, descriptionId)
    control.append(handle.element)
    this.controls.set(row.field, handle)

    rowElement.append(text, control)
    return rowElement
  }

  private createToggle(
    row: SettingsRowModel,
    labelId: string,
    descriptionId: string
  ): ControlHandle {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'settings-toggle'
    button.setAttribute('role', 'switch')
    button.setAttribute('aria-checked', 'true')
    button.setAttribute('aria-labelledby', labelId)
    button.setAttribute('aria-describedby', descriptionId)
    button.addEventListener('click', () => {
      const checked = button.getAttribute('aria-checked') === 'true'
      void this.commit(row.field, !checked)
    })

    return {
      element: button,
      setValue: (settings) => {
        const value = settings ? settings[row.field] : SETTINGS_FIELDS[row.field].defaultValue
        button.setAttribute('aria-checked', String(value === true))
      },
      setBusy: (busy) => {
        button.disabled = busy
      }
    }
  }

  private createRadioGroup(
    row: SettingsRowModel,
    labelId: string,
    descriptionId: string
  ): ControlHandle {
    const group = document.createElement('div')
    group.className = 'settings-radio-group'
    group.setAttribute('role', 'radiogroup')
    group.setAttribute('aria-labelledby', labelId)
    group.setAttribute('aria-describedby', descriptionId)

    if (row.control.type !== 'radio')
      return { element: group, setValue: () => {}, setBusy: () => {} }

    const inputs: HTMLInputElement[] = []
    for (const option of row.control.options) {
      const optionLabel = document.createElement('label')
      optionLabel.className = 'settings-radio'

      const input = document.createElement('input')
      input.type = 'radio'
      input.name = `setting-${row.field}`
      input.value = option.value
      input.addEventListener('change', () => {
        if (input.checked) void this.commit(row.field, option.value)
      })

      const text = document.createElement('span')
      text.textContent = option.label

      optionLabel.append(input, text)
      group.append(optionLabel)
      inputs.push(input)
    }

    return {
      element: group,
      setValue: (_settings, preference) => {
        for (const input of inputs) input.checked = input.value === preference
      },
      setBusy: (busy) => {
        for (const input of inputs) input.disabled = busy
      }
    }
  }

  private async commit(field: SettingsPageFieldId, value: string | boolean): Promise<void> {
    if (this.busyFields.has(field)) return

    const control = this.controls.get(field)
    if (!control) return

    this.busyFields.add(field)
    control.setBusy(true)
    this.setStatus('')

    const patch = { [field]: value } as SettingsPatch
    const result = await this.deps.controller.update(patch)

    control.setBusy(false)
    this.busyFields.delete(field)

    if (result.ok) {
      this.render(result.settings)
      return
    }

    this.render(this.deps.controller.getCurrent())
    this.setStatus(
      result.reason === 'invalid' ? 'That setting is not valid.' : 'Couldn’t save that setting.',
      true
    )
  }

  private render(settings: Settings | null): void {
    const preference = this.deps.getLyricPreference()
    for (const control of this.controls.values()) control.setValue(settings, preference)
  }

  private setStatus(message: string, error = false): void {
    this.status.textContent = message
    this.status.classList.toggle('settings-status--error', error)
  }
}
