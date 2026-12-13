import { useState, type FormEvent } from 'react'
import { startConversation } from '../store/conversationsSlice'
import { openConversation } from '../store/chatThunks'
import { dialogClosed } from '../store/uiSlice'
import { useAppDispatch } from '../store/withTypes'
import Modal from './Modal'

export default function NewChatDialog() {
  const dispatch = useAppDispatch()
  const onClose = () => dispatch(dialogClosed())
  const [identifier, setIdentifier] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const conversation = await dispatch(startConversation(identifier)).unwrap()
      dispatch(dialogClosed())
      dispatch(openConversation(conversation.id))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Modal title="New chat" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="muted">Enter the email or phone number your friend signed up with.</p>
        <label className="field">
          <span>Email or phone number</span>
          <input
            autoFocus
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="friend@example.com or +91 98765 43210"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || !identifier.trim()}>
          {busy ? 'Finding…' : 'Start chat'}
        </button>
      </form>
    </Modal>
  )
}
