// 正交木廊的两层落点。floor 从下往上量，top 是台面中心相对地板的高度。
const deck = { floor: .325, left: .57, right: .97, top: .215, depth: .07 }
const turnStart = .26, turnEnd = 1.08
// 前掌触地时身体还在落点后方。肩肘折起，躯干前移，刚好抵消前掌收回的距离。
const landingReach = land => 20 * (1 - ease(land, -.045, .112))
const scenery = document.getElementById('scenery')
// 台上的猫要给竖起的尾尖和工具栏留出余量。
const verandaScale = () => min(width / 360, height / 328, max(1, height * (1 - deck.floor - deck.top) - 58) / 126)

class Ledge {
  constructor() {
    this.high = false
    this.target = true
    this.auto = true
    this.wait = .38
    this.clock = 0
    this.elapsed = null
  }
  choose(high) {
    this.auto = false
    this.target = high
    this.wait = 0
  }
  // 动作时间与仿真时间分开。上跳多留一点伸展时间，追光时加快垫步，蹬地前收回到腾空速度。
  get flight() {
    return this.high ? .49 : .56
  }
  advanceJump(dt, chasing = false) {
    const gather = chasing ? 1.04 * (1 - ease(this.elapsed, .30, .62)) : 0
    this.elapsed += dt * ((this.high ? 1.92 : 1.8) + gather)
  }
  step(dt) {
    this.clock += dt
    if (this.elapsed === null) {
      this.wait -= dt
      if (this.wait > 0 || this.target === this.high) return
      this.elapsed = 0
    }
    this.advanceJump(dt)
    if (this.elapsed >= .72 + this.flight + turnEnd) {
      this.elapsed = null
      this.high = !this.high
      if (this.auto) {
        this.wait = this.high ? .84 : .58
        this.target = !this.high
      }
    }
  }
  // 独立演示沿画面横轴往返。陪伴只复用腾空和落脚的时序，路线由房间决定。
  frame(elapsed = this.elapsed) {
    const up = !this.high, dir = up ? 1 : -1
    const start = up ? -127 : 67, end = up ? 67 : -127
    const edge = up ? -79 : 40
    const { p, approach, u, arc, land, remaining } = this.motion(elapsed, [0, 0, dir * (edge - start)])
    // 水平位移相对台沿，垂直位移拆成两层之间的插值和额外的腾空高度。
    const x = start + (edge - start) * approach + (end - edge) * u - dir * remaining
    const y = (up ? 32 : 17) * arc
    const turn = land > turnStart
      ? turningPose(p, { delta: -dir * 2.82, gaze: 0 }, clamp((land - turnStart) / (turnEnd - turnStart), 0, 1))
      : { p, center: 0, bend: 0 }
    const facing = dir * (1.25 + .32 * approach) + turn.center
    return { x, y, facing, p: turn.p, bend: turn.bend, level: up ? u : 1 - u, air: arc }
  }
  motion(elapsed = this.elapsed, stride = [0, 0, 0]) {
    const up = !this.high
    const t = (elapsed ?? 0) - .72
    const u = clamp(t / this.flight, 0, 1)
    const land = t - this.flight
    const approach = ease(t, -.7, -.212)
    const p = this.pose(up, t, u, land, stride, approach)
    const remaining = u * landingReach(max(0, land))
    return { p, approach, u, arc: 4 * u * (1 - u), land, remaining }
  }
  pose(up, t, u, land, stride, approach) {
    const p = controls('stand', this.clock, 0, [0, 0], 0)
    const inAir = sin(Math.PI * u)
    const load = hold(t, -.42, -.19, -.16, .02)
    const push = hold(t, -.14, .028, .055, .27)
    const reach = hold(t, -.15, .10, .29, .47)
    const catchPaw = hold(land, -.028, .082, .094, .31)
    const catchHip = hold(land, .067, .191, .205, .34)
    const amount = ease(Math.hypot(...stride), 0, 32)
    const run = amount * hold(t, -.71, -.57, -.36, -.21)
    const alert = hold(t, -.72, -.51, -.18, .15)
    const stretch = up ? 1 : -1
    const bend = 5 * load + 3.5 * catchHip
    p.hip = [0, 40.5 - 11 * load - 9 * catchHip + 6 * push - stretch * 8 * inAir, -21 - 7 * inAir + bend]
    p.chest = [0, 41 - 9 * load - 12 * catchPaw + stretch * (9 * push + 8 * inAir), 19 + 6 * inAir + 4.5 * catchPaw]
    p.spine = [bend - 3 * inAir]
    const dive = hold(t, -.4, -.18, .45, .73)
    p.head = add(p.chest, [0, 38.3 - 9 * run - (up ? 12 : 19) * dive,
    7 + 11 * run + (up ? 17 : 21) * dive])
    p.angles = [0, -.075 + (up ? -.24 : .42) * alert + .28 * inAir + .13 * catchPaw, 0]
    p.pupils = [0, (up ? 1.5 : -1.6) * alert - inAir]
    p.squint = [.83 * hold(land, .005, .047, .061, .15)]
    p.ears = [push, .72 * push + .6 * catchPaw]
    p.cloth = [2.7 * inAir - 3 * catchPaw, -11 * inAir]
    p.travel = [max(run, dive)]
    // 对角换步。脚掌从原站位迈到起跳点，扣掉身体已经走过的距离，退步同理。
    const stepTo = (leg, side, length) => {
      const start = side < 0 ? -.70 : -.49
      const step = ease(t, start, start + .278)
      const v = add(leg[1], scaleBy(stride, step - approach))
      v[1] = length * (1 - unit(leg.at(-1))[1]) + 8 * amount * sin(Math.PI * step)
      return v
    }
    const extend = ease(land, -.26, -.115) * landingReach(land)
    const rear = hold(land, -.32, -.15, -.02, .125)
    for (const side of [-1, 1]) {
      const fore = side < 0 ? p.foreL : p.foreR
      const hind = side < 0 ? p.hindL : p.hindR
      const pad = stepTo(fore, side, frontPawLength)
      const toe = stepTo(hind, -side, hindPawLength)
      const lead = hold(t, -.135 + side * .018, .02, .11, .35)
      // 先伸前掌，后脚最后离地。前掌先着地，肩和髋分两次吸收冲击。
      fore[1] = add(pad, [0, (up ? 19 : 6) * lead + (up ? 10 : 1) * reach + (up ? 11 : 0) * hold(t, -.07, .04, .11, .21),
      (up ? 21 * ease(t, .045, .17) : 14) * lead + 20 * reach + extend + side * 3 * inAir])
      fore[0] = add(p.chest, [side * 10, -3 + lead * 4, .37 * (fore[1][2] - p.chest[2])])
      fore[2] = mix(fore[2], [side, -3, 4], lead)
      hind[0] = add(p.hip, [side * 12, -1, 0])
      hind[1] = add(toe, [0, 9 * inAir + 15 * rear + (up ? 0 : 10) * hold(t, .03, .125, .24, .34),
      -16 * hold(t, 0, .10, .13, .27) + 14 * rear])
      hind[2] = [0, 11, -3 - 5 * rear]
      hind[3] = mix(hind[3], [0, -5, -2], ease(t, 0, .1) * min(1, push + inAir))
    }
    const stream = hold(t, -.62, -.25, .55, .97)
    p.tail = p.tail.map((v, i) => {
      const d = i / 5
      const wave = 13 * sin(7 * t - 3 * d) * d
      return mix(v, add(p.hip, [0, 6 + d * (14 - stretch * 29 * inAir + wave), -10 - d * 54]), stream)
    })
    return p
  }
}

// 只更新空气里的浮尘和落点提示，静态绘景不需要逐帧重画。
function drawVeranda(scale, climbing) {
  const c = scenery.getContext('2d')
  const t = climbing ? ledge.clock : companion.clock
  c.setTransform(ratio, 0, 0, ratio, 0, 0)
  c.clearRect(0, 0, width, height)
  c.fillStyle = '#ffefb2'
  for (let i = 1; i <= 45; i++) {
    const phase = t * (.45 + i % 5 * .09) + i * 17
    const x = (.12 + (i * .317 % .76) + .026 * sin(phase)) * width
    const y = (.07 + (i * .243 % .56) + .045 * cos(phase * .62)) * height
    c.globalAlpha = .62 * (.5 + .5 * sin(phase))
    c.beginPath()
    c.arc(x, y, .65 + (i % 4) * .32, 0, TAU)
    c.fill()
  }
  c.globalAlpha = 1
  if (!climbing || ledge.elapsed !== null || ledge.target === ledge.high) return
  const high = ledge.target
  const x = width * deck.left + (high ? 67 : -127) * scale
  const y = height - floorY() - (high ? height * deck.top : 0) - (10 + 2 * sin(6 * t)) * scale
  c.translate(x, y)
  c.scale(scale, scale)
  c.strokeStyle = '#9a5329'
  c.lineWidth = 1.1
  const glint = new Path2D('M0 9Q1 2 8 0Q1 -2 0 -9Q-1 -2 -8 0Q-1 2 0 9')
  c.fill(glint)
  c.stroke(glint)
}
