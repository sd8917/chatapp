import { useMemo } from 'react'
import type { SceneProps } from './Scenes'
import { buildSceneDocument } from './sceneDocument'

/**
 * Plays an AI-generated scene. The iframe is sandboxed with no permissions at all:
 * no scripts, no forms, no pop-ups, no access to the app or its login (opaque origin).
 */
export default function CustomScene({ moment }: Pick<SceneProps, 'moment'>) {
  const srcDoc = useMemo(() => buildSceneDocument(moment.html ?? '', moment.imageUrl), [moment.html, moment.imageUrl])
  return (
    <div className="m-scene m-custom">
      <iframe
        className="m-custom-frame"
        title="Animated moment"
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={srcDoc}
      />
    </div>
  )
}
