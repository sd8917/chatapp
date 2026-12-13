interface Props {
  /** Height of the app icon in pixels; the wordmark scales with it. */
  size?: number
  /** Show the "Chat" name next to the icon. */
  wordmark?: boolean
  className?: string
}

/** The app icon (public/logo.svg) with the "Chat" wordmark. */
export default function Logo({ size = 32, wordmark = true, className = '' }: Props) {
  return (
    <span className={`logo ${className}`} style={{ fontSize: size * 0.72 }}>
      <img src="/logo.svg" width={size} height={size} alt={wordmark ? '' : 'Chat'} />
      {wordmark && <span className="logo-word">Chat</span>}
    </span>
  )
}
