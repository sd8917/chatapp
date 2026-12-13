import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, prepareImage, uploadImage } from '../api'
import type { User } from '../types'
import { profileUpdated } from '../store/authSlice'
import { selectMe } from '../store/selectors'
import { useAppDispatch, useAppSelector } from '../store/withTypes'
import Avatar from './Avatar'

interface Props {
  onSaved?: () => void
  submitLabel?: string
}

export default function ProfileForm({ onSaved, submitLabel = 'Save' }: Props) {
  const dispatch = useAppDispatch()
  const me = useAppSelector(selectMe)!
  const [name, setName] = useState(me.name || '')
  const [about, setAbout] = useState(me.about || '')
  const [preview, setPreview] = useState<string | null>(null) // local preview of a new photo
  const [avatarKey, setAvatarKey] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setBusy(true)
    try {
      const { blob, contentType } = await prepareImage(file, 512)
      setPreview(URL.createObjectURL(blob))
      setAvatarKey(await uploadImage(blob, contentType, 'avatar'))
    } catch (err) {
      setError((err as Error).message)
      setPreview(null)
    } finally {
      setBusy(false)
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { user } = await api<{ user: User }>('/users/me', {
        method: 'PATCH',
        body: { name, about, ...(avatarKey !== undefined ? { avatarKey } : {}) },
      })
      dispatch(profileUpdated(user))
      onSaved?.()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="profile-form">
      <button type="button" className="avatar-picker" onClick={() => fileRef.current?.click()} title="Change photo">
        <Avatar user={{ ...me, name, avatarUrl: preview || me.avatarUrl }} size={96} />
        <span className="avatar-picker-label">📷 {preview || me.avatarUrl ? 'Change' : 'Add'} photo</span>
      </button>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pickPhoto} />

      <label className="field">
        <span>Your name</span>
        <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sudhanshu" />
      </label>
      <label className="field">
        <span>About (optional)</span>
        <input value={about} maxLength={140} onChange={(e) => setAbout(e.target.value)} placeholder="Hey there! I'm using Chat." />
      </label>
      <p className="muted small">Signed in as {me.email || me.phone}</p>
      {error && <p className="error">{error}</p>}
      <button className="btn primary block" disabled={busy || !name.trim()}>
        {busy ? 'Please wait…' : submitLabel}
      </button>
    </form>
  )
}
