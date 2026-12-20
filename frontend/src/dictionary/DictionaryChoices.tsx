import { languageName } from '../languages'
import type { useDictionary } from './useDictionary'

type Props = { dictionary: ReturnType<typeof useDictionary>, chooseWord: (word: string) => void }

export function DictionaryChoices({ dictionary, chooseWord }: Props) {
  const { current, codes, selected, matches, setChoice, chooseLanguage } = dictionary
  if (!current) return <p role="status">Searching offline…</p>
  if (!matches.length) return <div className="dictionaryChoices">
    <p>{current.message || (current.words.length ? 'Choose a word from this passage.' : 'No offline match for this selection.')}</p>
    {current.words.map((word,i) => <button key={i} onClick={() => chooseWord(word)}>{word}</button>)}
  </div>
  return <>
    {codes.length > 1 && <div className="dictionaryChoices">
      {!selected && <p>Choose the language of this word.</p>}
      {codes.map(code => <button key={code} aria-pressed={selected?.language === code}
        onClick={() => chooseLanguage(code)}>{languageName(code)}</button>)}
    </div>}
    {selected && matches.filter(m => m.language === selected.language).length > 1 &&
      <label className="senses">Dictionary entries
        <select value={matches.indexOf(selected)} onChange={e => setChoice(matches[Number(e.target.value)])}>
          {matches.map((m,i) => m.language === selected.language &&
            <option key={i} value={i}>{m.custom ? 'Personal · ' : ''}{m.reading || m.head} · {m.meaning.slice(0,75)}</option>)}
        </select>
      </label>}
  </>
}
