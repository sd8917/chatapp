// Two video players behind one small interface, so the sync logic doesn't care which one it drives:
//  - YouTube (videos and Shorts) through YouTube's official IFrame Player API
//  - a plain <video> element for direct .mp4 / .webm links

export type PlayerEvent = 'play' | 'pause' | 'seek'

export interface PlayerAdapter {
  play(): void
  pause(): void
  seek(seconds: number): void
  time(): number
  playing(): boolean
  destroy(): void
}

// ---------- YouTube ----------

interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getPlayerState(): number
  destroy(): void
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string
      width?: string
      height?: string
      playerVars?: Record<string, number | string>
      events?: {
        onReady?: () => void
        onStateChange?: (e: { data: number }) => void
        onError?: (e: { data: number }) => void
      }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytLoading: Promise<YTNamespace> | null = null

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  ytLoading ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT!)
    }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => {
      ytLoading = null
      reject(new Error("Couldn't load the YouTube player. Check your connection."))
    }
    document.head.appendChild(script)
  })
  return ytLoading
}

const YT_PLAYING = 1
const YT_PAUSED = 2
const YT_ENDED = 0

const YT_ERRORS: Record<number, string> = {
  2: "That YouTube link doesn't look right.",
  5: "This video can't be played here.",
  100: 'This video was removed or made private.',
  101: "The owner of this video doesn't allow it to be played outside YouTube.",
  150: "The owner of this video doesn't allow it to be played outside YouTube.",
}

export async function createYouTubePlayer(
  mount: HTMLElement,
  videoId: string,
  onEvent: (e: PlayerEvent) => void,
  onError: (message: string) => void,
): Promise<PlayerAdapter> {
  const YT = await loadYouTubeApi()
  const host = document.createElement('div')
  mount.appendChild(host)

  let player!: YTPlayer
  await new Promise<void>((resolve) => {
    player = new YT.Player(host, {
      videoId,
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => resolve(),
        onStateChange: (e) => {
          if (e.data === YT_PLAYING) onEvent('play')
          else if (e.data === YT_PAUSED || e.data === YT_ENDED) onEvent('pause')
        },
        onError: (e) => onError(YT_ERRORS[e.data] ?? "This video can't be played."),
      },
    })
  })

  // YouTube has no "seeked" event: notice jumps by comparing the clock every half second
  let last = player.getCurrentTime()
  let lastAt = Date.now()
  const poll = window.setInterval(() => {
    const now = Date.now()
    const t = player.getCurrentTime()
    const expected = last + (player.getPlayerState() === YT_PLAYING ? (now - lastAt) / 1000 : 0)
    if (Math.abs(t - expected) > 1.5) onEvent('seek')
    last = t
    lastAt = now
  }, 500)

  const resetClock = () => {
    last = player.getCurrentTime()
    lastAt = Date.now()
  }

  return {
    play: () => player.playVideo(),
    pause: () => player.pauseVideo(),
    seek: (s) => {
      player.seekTo(s, true)
      last = s
      lastAt = Date.now()
    },
    time: () => player.getCurrentTime() ?? 0,
    playing: () => player.getPlayerState() === YT_PLAYING,
    destroy: () => {
      window.clearInterval(poll)
      try {
        player.destroy()
      } catch {
        /* already gone */
      }
      host.remove()
      resetClock()
    },
  }
}

// ---------- plain <video> ----------

export function createFilePlayer(video: HTMLVideoElement, onEvent: (e: PlayerEvent) => void): PlayerAdapter {
  const onPlay = () => onEvent('play')
  const onPause = () => onEvent('pause')
  const onSeeked = () => onEvent('seek')
  video.addEventListener('play', onPlay)
  video.addEventListener('pause', onPause)
  video.addEventListener('seeked', onSeeked)
  return {
    play: () => {
      video.play().catch(() => {
        /* blocked until the user taps – the panel shows a "Tap to play" button */
      })
    },
    pause: () => video.pause(),
    seek: (s) => {
      video.currentTime = s
    },
    time: () => video.currentTime,
    playing: () => !video.paused && !video.ended,
    destroy: () => {
      video.removeEventListener('play', onPlay)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('seeked', onSeeked)
    },
  }
}
