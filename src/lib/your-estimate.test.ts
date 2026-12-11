import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import raw from '../data/your-estimate.json'
import { estimateVideo, readEstimateVideo } from './your-estimate'

const ready = {
  ready: true,
  title: 'While we work out your estimate',
  src: '/video/your-estimate.mp4',
  poster: '/video/your-estimate.jpg',
  captions: '/video/your-estimate.vtt',
  width: 1080,
  height: 1350,
}

describe('the video on /your-estimate/', () => {
  it('shows nothing until it is marked ready', () => {
    expect(readEstimateVideo({ ...ready, ready: false })).toBeNull()
  })

  it('needs the video, the poster and the captions as files on this site', () => {
    expect(readEstimateVideo(ready)).toEqual(ready)
    expect(readEstimateVideo({ ...ready, captions: '' })).toBeNull()
    expect(readEstimateVideo({ ...ready, poster: 'https://example.com/a.jpg' })).toBeNull()
    expect(readEstimateVideo({ ...ready, src: '//example.com/a.mp4' })).toBeNull()
  })

  it('when ready, its files exist in public/ and it is 4:5', () => {
    if (!raw.ready) return
    expect(estimateVideo).not.toBeNull()
    for (const p of [raw.src, raw.poster, raw.captions]) expect(existsSync(`public${p}`)).toBe(true)
    expect(raw.width / raw.height).toBeCloseTo(0.8, 2)
  })
})
