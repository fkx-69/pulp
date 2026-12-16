import type { PointerEvent, KeyboardEvent } from 'react'
type Point = { x: number; y: number }
const clamp = (x: number, max = 0.23) => Math.min(max, Math.max(-max, x))
function distance(pts: Point[]) {
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
}
export class Controller {
  pointers = new Map<number, Point>()
  yaw = 0
  pitch = 0
  vx = 0
  vy = 0
  panX = 0
  panY = 0
  zoom = 1
  rx = 0
  ry = 0
  x = 0
  y = 0
  scale = 1
  scroll = 0
  boundary = 1
  direction = 1
  time = 0
  reduced = false
  moving = false
  reset = () => {
    this.yaw = this.pitch = this.panX = this.panY = this.vx = this.vy = 0
    this.zoom = 1
    this.time = performance.now()
  }
  magnify = (factor: number) => {
    this.zoom = Math.min(2.3, Math.max(0.6, this.zoom * factor))
    this.time = performance.now()
  }
  down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.time = performance.now()
    this.vx = this.vy = 0
  }
  move = (e: PointerEvent<HTMLDivElement>) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) return
    const before = [...this.pointers.values()]
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    const now = performance.now(),
      dt = Math.max(10, now - this.time) / 1000
    const multi = before.length === 2
    if (multi) this.magnify(distance([...this.pointers.values()]) / Math.max(1, distance(before)))
    const stage = e.currentTarget.parentElement!
    if (multi || this.moving || e.buttons === 2 || e.shiftKey) {
      this.panX = clamp(this.panX + dx / stage.clientWidth / (multi ? 2 : 1))
      this.panY = clamp(this.panY - dy / stage.clientHeight / (multi ? 2 : 1))
    } else {
      const factor = 7 / stage.clientHeight
      this.yaw += dx * factor
      this.pitch += dy * factor
      this.vx = clamp((dx * factor) / dt, 9)
      this.vy = clamp((dy * factor) / dt, 9)
    }
    this.time = now
  }
  up = (e: PointerEvent<HTMLDivElement>) => {
    this.pointers.delete(e.pointerId)
    if (performance.now() - this.time > 80 || this.reduced) this.vx = this.vy = 0
    this.time = performance.now()
  }
  key = (e: KeyboardEvent) => {
    const sign = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
    if (e.key === '+' || e.key === '=') this.magnify(1.15)
    else if (e.key === '-') this.magnify(1 / 1.15)
    else if (e.key === 'Home' || e.key === '0') this.reset()
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (this.moving || e.shiftKey) this.panY = clamp(this.panY - 0.05 * sign)
      else this.pitch += sign * 0.32
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (this.moving || e.shiftKey) this.panX = clamp(this.panX + 0.05 * sign)
      else this.yaw += sign * 0.32
    } else return
    this.time = performance.now()
    e.preventDefault()
  }
}
