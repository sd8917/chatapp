import { displayName } from '../api'
import type { User } from '../types'

const COLORS = ['#e17076', '#7bc862', '#65aadd', '#a695e7', '#ee7aae', '#6ec9cb', '#faa774', '#5b8def']

interface Props {
  user: Partial<User> | null | undefined
  size?: number
  online?: boolean
}

export default function Avatar({ user, size = 40, online }: Props) {
  const name = displayName(user)
  const initials = name
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'
  const color = COLORS[[...(user?.id || name)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]

  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {user?.avatarUrl ? (
        <img src={user.avatarUrl} alt="" />
      ) : (
        <span className="avatar-initials" style={{ background: color }}>
          {initials}
        </span>
      )}
      {online && <span className="online-dot" />}
    </span>
  )
}
