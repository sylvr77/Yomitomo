import { codes, languages, type Preferences, type Source } from './languages'

export function LanguageSelect({ label, value, change, automatic }: {
  label: string, value: Source, change: (code: Source) => void, automatic?: string
}) {
  return <label>{label}<select value={value} onChange={e => change(e.target.value as Source)}>
    {automatic && <option value="auto">{automatic}</option>}
    {codes.map(code => <option key={code} value={code}>{languages[code].name}</option>)}
  </select></label>
}

export function LanguageSettings({ value, change }: { value: Preferences, change: (value: Preferences) => void }) {
  return <div className="languages">
    <LanguageSelect label="Learning language" automatic="Auto-detect" value={value.learning}
      change={learning => change({ ...value, learning, reading: value.reading === 'hangul' && learning !== 'ko' ? 'auto' : value.reading })} />
    <LanguageSelect label="Explanations" value={value.explanation}
      change={explanation => explanation !== 'auto' && change({ ...value, explanation })} />
    <LanguageSelect label="Translations" value={value.translation}
      change={translation => translation !== 'auto' && change({ ...value, translation })} />
    <LanguageSelect label="Pronunciation" automatic="Match language" value={value.voice}
      change={voice => change({ ...value, voice })} />
    <label>Reading system<select value={value.reading} onChange={e => change({ ...value, reading: e.target.value as Preferences['reading'] })}>
      <option value="auto">{value.learning === 'auto' ? 'Automatic' : 'Auto · ' + languages[value.learning].reading}</option>
      {value.learning === 'ko' && <option value="hangul">Hangul</option>}
      <option value="ipa">IPA</option>
      <option value="none">None</option>
    </select></label>
  </div>
}
