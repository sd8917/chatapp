import { useEffect, useState } from 'react'
import { displayName } from '../../api'
import { sendText } from '../../store/chatThunks'
import { toReplyPreview } from '../../store/messagesSlice'
import { momentClosed } from '../../store/uiSlice'
import { selectConversationById, selectMe } from '../../store/selectors'
import { useAppDispatch, useAppSelector } from '../../store/withTypes'
import { CelebrateScene, LetterScene, ProposalScene, RideScene, RoseScene, type SceneProps } from './Scenes'
import CustomScene from './CustomScene'
import { ChristmasScene, NewYearScene } from './FestiveScenes'
import { SYSTEM_SENDER } from '../../festive/celebrations'
import './moments.css'

const SCENES: Record<string, (p: SceneProps) => React.JSX.Element> = {
  rose: RoseScene,
  letter: LetterScene,
  ride: RideScene,
  proposal: ProposalScene,
  celebrate: CelebrateScene,
  christmas: ChristmasScene,
  newyear: NewYearScene,
  custom: CustomScene,
}

/** Plays the current special moment full-screen, over the whole app. */
export default function MomentPlayer() {
  const dispatch = useAppDispatch()
  const message = useAppSelector((s) => s.ui.playingMoment)
  const me = useAppSelector(selectMe)
  const conversation = useAppSelector((s) => selectConversationById(s, message?.conversation ?? null))
  const [run, setRun] = useState(0) // bump to replay

  useEffect(() => {
    if (!message) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dispatch(momentClosed())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [message, dispatch])

  if (!message?.moment || !me) return null

  const fromMe = message.sender === me.id
  const fromApp = message.sender === SYSTEM_SENDER
  const otherName = displayName(conversation?.other)
  const Scene = SCENES[message.moment.kind] ?? RoseScene

  function answerYes() {
    if (!message) return
    dispatch(sendText({ conversationId: message.conversation, text: 'YES! 💍❤️', replyTo: toReplyPreview(message) }))
  }

  return (
    <div className="moment-overlay" role="dialog" aria-label="Special moment">
      <Scene
        key={run}
        moment={message.moment}
        toName={fromApp ? me.name : fromMe ? otherName : me.name}
        fromName={fromApp ? 'everyone at Chat 💚' : fromMe ? 'you' : otherName}
        isRecipient={!fromMe && !fromApp}
        onYes={answerYes}
      />
      <div className="moment-controls">
        <button type="button" onClick={() => setRun((r) => r + 1)} aria-label="Play again">
          ↻ Replay
        </button>
        <button type="button" onClick={() => dispatch(momentClosed())} aria-label="Close">
          ✕
        </button>
      </div>
    </div>
  )
}
