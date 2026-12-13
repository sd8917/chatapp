import { describe, expect, it } from 'vitest'
import { buildSceneDocument } from './sceneDocument'

const BASE = 'https://chat.example.com/app'
const scene = `<!DOCTYPE html><html><head><style>h1{color:red}</style></head><body><img src="{{PHOTO}}" alt=""><h1>Hi</h1></body></html>`

describe('AI scene document', () => {
  it('puts the security policy first, before anything else in <head>', () => {
    const doc = buildSceneDocument(scene, '/media/messages/u1/p.jpg?exp=1&sig=a', BASE)
    const head = doc.slice(doc.indexOf('<head>'))
    expect(head.indexOf('Content-Security-Policy')).toBeLessThan(head.indexOf('<style>h1'))
    expect(doc).toContain("script-src 'none'")
    expect(doc).toContain("default-src 'none'")
  })

  it('only lets images load from where the photo lives', () => {
    const doc = buildSceneDocument(scene, '/media/messages/u1/p.jpg?exp=1&sig=a', BASE)
    expect(doc).toContain('img-src data: https://chat.example.com;')
    expect(doc).toContain('src="https://chat.example.com/media/messages/u1/p.jpg?exp=1&amp;sig=a"')
    const s3 = buildSceneDocument(scene, 'https://bucket.s3.ap-south-1.amazonaws.com/x.jpg?X-Amz=1', BASE)
    expect(s3).toContain('img-src data: https://bucket.s3.ap-south-1.amazonaws.com;')
  })

  it('hides the photo slot and blocks all images when there is no photo', () => {
    const doc = buildSceneDocument(scene, null, BASE)
    expect(doc).toContain("img-src data: 'none'")
    expect(doc).toContain('img{display:none!important}')
    expect(doc).not.toContain('{{PHOTO}}')
  })

  it('wraps a fragment that has no <html> in a full document', () => {
    const doc = buildSceneDocument('<svg><circle r="4"/></svg>', null, BASE)
    expect(doc.startsWith('<!DOCTYPE html><html><head>')).toBe(true)
    expect(doc).toContain('<svg><circle r="4"/></svg>')
  })
})
