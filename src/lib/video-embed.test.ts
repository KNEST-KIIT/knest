import { describe, expect, it } from 'vitest'
import { toVideoEmbed } from './video-embed'

const yt = (id: string) => ({ provider: 'youtube', src: `https://www.youtube-nocookie.com/embed/${id}` })

describe('toVideoEmbed', () => {
  it('accepts the usual YouTube link shapes and serves them from the privacy-enhanced domain', () => {
    expect(toVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://youtube.com/watch?v=dQw4w9WgXcQ&t=42')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://youtu.be/dQw4w9WgXcQ?si=abc')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://m.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://www.youtube.com/embed/dQw4w9WgXcQ')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual(yt('dQw4w9WgXcQ'))
    expect(toVideoEmbed('https://www.youtube.com/live/dQw4w9WgXcQ')).toEqual(yt('dQw4w9WgXcQ'))
  })

  it('accepts Vimeo links', () => {
    const vimeo = { provider: 'vimeo', src: 'https://player.vimeo.com/video/76979871' }
    expect(toVideoEmbed('https://vimeo.com/76979871')).toEqual(vimeo)
    expect(toVideoEmbed('https://player.vimeo.com/video/76979871?h=abc')).toEqual(vimeo)
  })

  it('refuses every other site, even one that looks similar', () => {
    for (const bad of [
      'https://evil.example/watch?v=dQw4w9WgXcQ',
      'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
      'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com.evil.example/embed/dQw4w9WgXcQ',
      'https://vimeo.com.evil.example/76979871',
      'https://dailymotion.com/video/x7tgad0',
    ]) {
      expect(toVideoEmbed(bad), bad).toBeNull()
    }
  })

  it('refuses anything that is not https, and anything that is not a URL', () => {
    expect(toVideoEmbed('http://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(toVideoEmbed('javascript:alert(1)')).toBeNull()
    expect(toVideoEmbed('//www.youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull()
    expect(toVideoEmbed('not a url')).toBeNull()
    expect(toVideoEmbed('')).toBeNull()
    expect(toVideoEmbed(null)).toBeNull()
    expect(toVideoEmbed(undefined)).toBeNull()
  })

  it('refuses a video id that could carry anything but an id', () => {
    for (const bad of [
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ"onload="x',
      'https://www.youtube.com/watch?v=../../etc/passwd',
      'https://www.youtube.com/watch?v=dQw4w9WgXc%20',
      'https://youtu.be/dQw4w9WgXcQextra',
      'https://vimeo.com/abc',
      'https://vimeo.com/123',
      'https://player.vimeo.com/video/76979871abc',
    ]) {
      expect(toVideoEmbed(bad), bad).toBeNull()
    }
  })

  it('never puts the pasted text into the result', () => {
    const result = toVideoEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLsecret&autoplay=1')
    expect(result?.src).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  })
})
