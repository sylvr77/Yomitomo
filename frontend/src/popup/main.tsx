import { createRoot } from 'react-dom/client'
import '../anki/editor.css'
import '../overlay/reader.css'
import Popup from '../Popup'

createRoot(document.getElementById('root')!).render(<Popup />)
