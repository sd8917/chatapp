// Your original WebRTC video call, now tied to a chat (room id = conversation id)
// and rendered with React state instead of manual DOM manipulation.
import { useEffect, useRef, useState } from 'react'
import { getSocket } from '../store/socketMiddleware'

/** RTCPeerConnection plus ICE candidates that arrived before the remote description. */
type PeerConnection = RTCPeerConnection & { pendingCandidates: RTCIceCandidateInit[] }

type SignalData = { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }

const ICE_CONFIG: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }

function RemoteVideo({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream
  }, [stream])
  return <video ref={ref} autoPlay playsInline />
}

interface Props {
  roomId: string
  title: string
  onClose: () => void
}

export default function VideoRoom({ roomId, title, onClose }: Props) {
  const localRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const pcs = useRef(new Map<string, PeerConnection>()) // peerId -> connection
  const [remotes, setRemotes] = useState<Array<{ peerId: string; stream: MediaStream }>>([])
  const [muted, setMuted] = useState(false)
  const [camOff, setCamOff] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const maybeSocket = getSocket()
    if (!maybeSocket) return
    const socket: NonNullable<typeof maybeSocket> = maybeSocket
    let cancelled = false
    const peers = pcs.current

    function createPc(peerId: string, isOfferer: boolean): PeerConnection {
      const existing = peers.get(peerId)
      if (existing) return existing
      const pc = Object.assign(new RTCPeerConnection(ICE_CONFIG), { pendingCandidates: [] as RTCIceCandidateInit[] })
      const local = streamRef.current!
      local.getTracks().forEach((t) => pc.addTrack(t, local))

      pc.ontrack = (e) => {
        const stream = e.streams[0]
        setRemotes((prev) => [...prev.filter((r) => r.peerId !== peerId), { peerId, stream }])
      }
      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('call:signal', { to: peerId, data: { candidate: e.candidate } })
      }
      peers.set(peerId, pc)

      if (isOfferer) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => socket.emit('call:signal', { to: peerId, data: { sdp: pc.localDescription } }))
          .catch(console.error)
      }
      return pc
    }

    async function flushCandidates(pc: PeerConnection) {
      for (const c of pc.pendingCandidates.splice(0)) await pc.addIceCandidate(c).catch(console.error)
    }

    const onPeers = (peerIds: string[]) => peerIds.forEach((id) => createPc(id, true))
    const onPeerJoined = ({ peerId }: { peerId: string }) => createPc(peerId, false)
    const onSignal = async ({ from, data }: { from: string; data: SignalData }) => {
      const pc = peers.get(from) ?? (data.sdp?.type === 'offer' ? createPc(from, false) : null)
      if (!pc) return
      try {
        if (data.sdp) {
          await pc.setRemoteDescription(data.sdp)
          await flushCandidates(pc)
          if (data.sdp.type === 'offer') {
            await pc.setLocalDescription(await pc.createAnswer())
            socket.emit('call:signal', { to: from, data: { sdp: pc.localDescription } })
          }
        } else if (data.candidate) {
          // candidates can arrive before the remote description – queue them
          if (pc.remoteDescription) await pc.addIceCandidate(data.candidate)
          else pc.pendingCandidates.push(data.candidate)
        }
      } catch (err) {
        console.error(err)
      }
    }
    const onPeerLeft = (peerId: string) => {
      peers.get(peerId)?.close()
      peers.delete(peerId)
      setRemotes((prev) => prev.filter((r) => r.peerId !== peerId))
    }
    const onCallError = (msg: string) => setError(msg)

    ;(async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (localRef.current) localRef.current.srcObject = stream
        socket.on('call:peers', onPeers)
        socket.on('call:peer-joined', onPeerJoined)
        socket.on('call:signal', onSignal)
        socket.on('call:peer-left', onPeerLeft)
        socket.on('call:error', onCallError)
        socket.emit('call:join', roomId)
      } catch (err) {
        setError(
          window.isSecureContext
            ? `Could not access camera/microphone: ${(err as Error).message}`
            : 'Camera needs HTTPS (or localhost). Open the app through https/ngrok.',
        )
      }
    })()

    return () => {
      cancelled = true
      socket.emit('call:leave')
      socket.off('call:peers', onPeers)
      socket.off('call:peer-joined', onPeerJoined)
      socket.off('call:signal', onSignal)
      socket.off('call:peer-left', onPeerLeft)
      socket.off('call:error', onCallError)
      peers.forEach((pc) => pc.close())
      peers.clear()
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      setRemotes([])
    }
  }, [roomId])

  function replaceVideoTrack(track: MediaStreamTrack) {
    const stream = streamRef.current
    if (!stream) return
    const old = stream.getVideoTracks()[0]
    if (old) {
      stream.removeTrack(old)
      old.stop()
    }
    stream.addTrack(track)
    if (localRef.current) localRef.current.srcObject = stream
    pcs.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video' || s.track === old)
      sender?.replaceTrack(track)
    })
  }

  async function toggleShare() {
    if (!streamRef.current) return
    try {
      if (sharing) {
        const cam = await navigator.mediaDevices.getUserMedia({ video: true })
        replaceVideoTrack(cam.getVideoTracks()[0])
        setSharing(false)
      } else {
        const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
        const track = screen.getVideoTracks()[0]
        track.onended = async () => {
          const cam = await navigator.mediaDevices.getUserMedia({ video: true })
          replaceVideoTrack(cam.getVideoTracks()[0])
          setSharing(false)
        }
        replaceVideoTrack(track)
        setSharing(true)
      }
    } catch (err) {
      console.error('Screen sharing failed:', err)
    }
  }

  function toggleMute() {
    streamRef.current?.getAudioTracks().forEach((t) => (t.enabled = muted))
    setMuted(!muted)
  }

  function toggleCam() {
    streamRef.current?.getVideoTracks().forEach((t) => (t.enabled = camOff))
    setCamOff(!camOff)
  }

  return (
    <div className="call-overlay">
      <header className="call-header">
        <span>📹 {title}</span>
        <span className="muted">{remotes.length ? 'Connected' : 'Waiting for the other person to join…'}</span>
      </header>
      {error && <div className="call-error">{error}</div>}
      <div className={`call-grid count-${remotes.length + 1}`}>
        {remotes.map((r) => (
          <div className="call-tile" key={r.peerId}>
            <RemoteVideo stream={r.stream} />
          </div>
        ))}
        <div className={`call-tile local ${remotes.length ? 'pip' : ''}`}>
          <video ref={localRef} autoPlay muted playsInline />
          <span className="tile-label">You{sharing ? ' (sharing screen)' : ''}</span>
        </div>
      </div>
      <div className="call-controls">
        <button className={`round-btn ${muted ? 'off' : ''}`} onClick={toggleMute} title="Microphone">
          {muted ? '🔇' : '🎤'}
        </button>
        <button className={`round-btn ${camOff ? 'off' : ''}`} onClick={toggleCam} title="Camera">
          {camOff ? '🚫' : '📷'}
        </button>
        <button className={`round-btn ${sharing ? 'on' : ''}`} onClick={toggleShare} title="Share screen">
          🖥️
        </button>
        <button className="round-btn hangup" onClick={onClose} title="Leave call">
          ✆
        </button>
      </div>
    </div>
  )
}
