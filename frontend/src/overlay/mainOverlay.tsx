import { createRoot } from 'react-dom/client'
import Overlay from './Overlay'
import '../anki/editor.css'
import './reader.css'

createRoot(document.getElementById('root')!).render(<Overlay />)
