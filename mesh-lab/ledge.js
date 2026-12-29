// 小院长凳的两层落点。floor 从下往上量，top 是台面中心相对地板的高度。
const deck = { floor: .325, left: .57, right: .97, top: .215, depth: .07 }
const onBench = (u, v) => u >= deck.left && u <= yardBounds.bench[2] / 12
  && Math.abs(v - deck.floor - deck.top) <= deck.depth + .01

// Blender 中的 12×10 是取景基准。外侧仍有院子，视口变宽或变高时展示更多。
function yardFraming(w, h) {
  const unit = min(w / 12, h / 10)
  const side = max(0, w - 12 * unit) / 2, extra = max(0, h - 10 * unit)
  return { side, top: extra * .38, bottom: extra * .62 }
}
const jumpRecovery = .46
const turnStart = jumpRecovery, turnEnd = turnStart + .82
// 骨架沿用原来的动作刻度。重力按模型单位 / 秒² 计算。
const poseRate = 1.8, gravity = 4800
// 最后一对爪子踩实，身体才压到第一个低点。
const strideStart = -.71, strideEnd = -.43
// 前掌触地时身体还在落点后方。肩肘折起，躯干前移，刚好抵消前掌收回的距离。
const landingReach = land => 18 * (1 - clamp(land / .165, 0, 1)) ** 2
// 垫步停稳时先试探性地蹲一下，回到半屈，第二次才把体重坐到后脚上。
const crouch = (t, dip) => .29 * ease(t, -.62, -.43)
  + dip * hold(t, -.61, -.43, -.42, -.302) + .71 * ease(t, -.302, -.195)
// height 是 10 个小院单位在屏幕上的高度。缩放时猫与道具的相对大小保持不变。
const yardScale = () => height / 328

class Ledge {
  constructor(wall = false) {
    this.wall = wall
    this.high = false
    this.target = true
    this.auto = true
    this.wait = .38
    this.clock = 0
    this.elapsed = null
  }
  get airborne() {
    return this.elapsed !== null && this.elapsed >= .72 && this.elapsed < .72 + this.flight + .24
  }
  choose(high) {
    this.auto = false
    this.target = high
    this.wait = 0
  }
  // 普通跳跃只需在接触点对齐姿势。攀墙的大部分时间有爪子支撑，按换脚节奏走。
  get flight() {
    if (this.wall && !this.high) return 1.54
    return poseRate * (this.wall ? .32 : this.high ? .20 : .235)
  }
  advanceJump(dt, chasing = false) {
    const t = this.elapsed - .72, land = t - this.flight
    let rate = poseRate
    if (t < 0) {
      // 蹲稳了再估距离。前身先展开，最后才放开后脚。
      const aim = hold(t, -.52, -.36, -.185, -.105)
      const prepare = chasing ? 1.22 - .22 * aim : .91 - .4 * aim
      rate = prepare + (poseRate - prepare) * ease(t, -.09, 0)
    } else if (land >= 0) {
      // 触地的第一下接得快，胸腹保持低位，等后脚接住再慢慢回身。
      rate -= .55 * ease(land, 0, .11) + .44 * hold(land, .12, .23, .42, .6)
    } else if (this.wall && !this.high) {
      // 够到墙面后，换脚与抓沿承重各占一拍。
      rate -= .43 * ease(t, .16, .31) + .36 * hold(t, .46, .61, .74, .91)
    }
    this.elapsed += dt * rate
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
    const start = up ? -116 : 58, end = up ? 58 : -116
    const edge = up ? -79 : 40
    const t = (elapsed ?? 0) - .72
    // 前爪接墙后，轨迹由墙面支点接管。离地前保留一小段重叠来接住蓄力姿态。
    if (this.wall && up && t >= -.21 && t < this.flight) {
      const load = t < -.12 ? this.pose(true, t, 0, t - this.flight, [0,0,0], 1) : null
      return climbWall(t, load)
    }
    const { p, approach, u, arc, land, remaining, y } = this.motion(elapsed, [0, 0, dir * (edge - start)])
    // 水平位移相对台沿，垂直位移拆成两层之间的插值和额外的腾空高度。
    const x = start + (edge - start) * approach + (end - edge) * u - dir * remaining
    const turn = land > turnStart
      ? turningPose(p, { delta: -dir * 2.82, gaze: 0 }, clamp((land - turnStart) / (turnEnd - turnStart), 0, 1))
      : { p, center: 0, bend: 0 }
    const facing = dir * (1.25 + .32 * approach) + turn.center
    const level = up ? u : 1 - u
    return { x, y, facing, p: turn.p, bend: turn.bend, level, air: arc }
  }
  motion(elapsed = this.elapsed, stride = [0, 0, 0]) {
    const up = !this.high
    const t = (elapsed ?? 0) - .72
    const u = clamp(t / this.flight, 0, 1)
    const land = t - this.flight
    const approach = ease(t, strideStart, strideEnd)
    if (this.wall && up && land >= 0) {
      const p = controls('stand', 0, 0, [0, 0], 0)
      wallTail(p, t)
      return { p, approach, u, arc: 0, land, remaining: 0, y: 0 }
    }
    const p = this.pose(up, t, u, land, stride, approach)
    const remaining = u * landingReach(land)
    const arc = 4 * u * (1 - u)
    // 直线连接起落点，再叠加恒定重力下的竖向位移。水平方向不在最高点减速。
    const seconds = this.flight / poseRate
    const y = .5 * gravity * seconds ** 2 * u * (1 - u)
    return { p, approach, u, arc, land, remaining, y }
  }
  pose(up, t, u, land, stride, approach) {
    const p = controls('stand', this.clock, 0, [0, 0], 0)
    const inAir = sin(Math.PI * u)
    // 先沉肩，稍后屈髋坐回后脚。蹬地时头胸已在上升，后脚仍然踩住原点。
    const bow = crouch(t, .38) * (1 - ease(t, -.187, -.028))
    const load = crouch(t - .032, .30) * (1 - ease(t, -.15, 0))
    // 飞行时肩髋绕着中点反向伸展，重心交给抛物线。前掌提前探出，接触后再屈肘。
    const push = t < 0 ? ease(t, -.155, 0) : 1 - u
    const reach = ease(t, -.18, .075) * (1 - ease(land, -.28, -.035))
    const impact = up ? 1 : 1.12
    const catchPaw = impact * (1 - (1 - clamp(land / .14, 0, 1)) ** 2) * (1 - ease(land, .19, .425))
    const catchHip = impact * hold(land, .066, .21, .26, jumpRecovery)
    const noseDown = land < 0 ? u : 1 - ease(land, .044, .18)
    const settle = hold(land, .265, .37, .39, .55)
    const amount = ease(Math.hypot(...stride), 0, 32)
    const run = amount * hold(t, -.71, -.62, -.57, -.4)
    const alert = hold(t, -.72, -.43, -.1, .15)
    const stretch = up ? 1 : -1
    const bend = 6 * load + 5 * catchHip
    const back = 6 * bow + 3 * load
    p.hip = [0, 40.5 - 17 * load - 15 * catchHip + 6 * push - stretch * 7 * inAir + (up ? 9 : 16) * noseDown,
      -21 - back + 6 * push - 6 * inAir + 8 * catchHip]
    p.chest = [0, 41 - 15 * bow - 13.4 * catchPaw + (up ? 12 : -3) * push + stretch * 7 * inAir - 3 * noseDown + settle,
      19 - back + 6 * push + 6 * inAir + 4 * catchPaw]
    p.spine = [bend - 3 * inAir + 2.5 * noseDown]
    const dive = hold(t, -.64, -.42, this.flight+.15, this.flight+.44)
    const low = hold(land, -.12, .12, .21, .44)
    p.head = add(p.chest, [0, 38.3 - 9 * run - (up ? 12 : 16) * dive - 7 * low + 4 * push,
      7 + 11 * run + (up ? 17 : 21) * dive + 6 * low])
    // 瞄准高墙时多抬一点头，肩髋回弹时视线仍朝向墙沿。
    const aim = up ? (this.wall ? -.47 : -.31) : .42
    p.angles = [0, -.075 + aim * alert + .23 * inAir + .24 * noseDown + .15 * catchPaw, 0]
    p.pupils = [0, (up ? 1.5 : -1.6) * alert - inAir]
    p.expression[1] = .9 * alert
    p.squint = [.8 * hold(land, .012, .062, .077, .172)]
    p.ears = [push, .7 * push + .64 * catchPaw]
    p.cloth = [2.7 * inAir - 4 * catchPaw, -11 * inAir + 5 * catchHip]
    p.travel = [max(run, dive)]
    // 对角换步。脚掌从原站位迈到起跳点，扣掉身体已经走过的距离，退步同理。
    const stepTo = (leg, side, length) => {
      const step = side < 0 ? ease(t, strideStart, strideStart + .19) : ease(t, strideEnd - .19, strideEnd)
      const v = add(leg[1], scaleBy(stride, step - approach))
      v[1] = length * (1 - unit(leg.at(-1))[1]) + 8 * amount * sin(Math.PI * step)
      return v
    }
    const extend = ease(land, -.26, -.095) * landingReach(land)
    const rear = hold(land, -.3, -.08, .043, .18)
    for (const side of [-1, 1]) {
      const fore = side < 0 ? p.foreL : p.foreR
      const hind = side < 0 ? p.hindL : p.hindR
      const pad = stepTo(fore, side, frontPawLength)
      const toe = stepTo(hind, -side, hindPawLength)
      const lead = hold(t, -.18 + side * .014, .04, .087, .335)
      // 先探前掌。落地后腕部沿前进方向抵消身体位移，跗关节再收至腹下。
      const late = side > 0 ? .026 : 0
      const brace = hold(land, -.18, -.055, -.032, late)
      fore[1] = add(pad, [0, (up ? 25 : 7) * lead + (up ? 12 : 3) * reach + 5 * brace,
        (up ? 12 * ease(t, .035, .16) : 10) * lead + 20 * reach + extend + side * 3 * inAir])
      fore[0] = add(p.chest, [side * 10, -2 + lead * 3, .39 * (fore[1][2] - p.chest[2])])
      fore[2] = mix(fore[2], [side, -3, 4], lead)
      hind[0] = add(p.hip, [side * 12, -1, 0])
      // 高处跳下时在越沿途中就要收脚，不能等离地面只剩最后一小段才收。
      const fold = hold(land, -.76 * this.flight, -.28 * this.flight, .034 + late, .153 + late)
      const trail = hold(t, 0, .10, .13, .27)
      hind[1] = add(toe, [0, 9 * inAir + (up ? 22 : 29) * fold + 7 * hold(land,-.23,-.07,.09,.15+late),
        -10 * trail + 10 * rear + side * inAir * 3])
      hind[2] = [0, 11, -3 - 5 * rear]
      hind[3] = mix(hind[3], [0, -5, -2], ease(t, 0, .1) * (1 - ease(land, -.21, -.035)))
    }
    // 尾根先随骨盆，落地的向上甩动延迟传到末端。
    const clear = this.wall && !up ? hold(land,-.37,-.155,-.06,.21) : 0
    p.tail = p.tail.map((v, i) => {
      const d = i / 5, lag = .11 * d
      const stream = hold(t-lag, -.69, -.245, this.flight + .1, this.flight + .52)
      const flick = hold(land-lag,-.18,.018,.08,.34)
      const wave = 10 * sin(7 * t - 3 * d) + (up ? 24 : 32) * flick
      const tail = add(p.hip, [0, 6 + d * (7 - 22 * bow - stretch * 23 * inAir + wave + 16*clear), -10 - d * (57 - 23*clear)])
      tail[1] = max(7,tail[1])
      return mix(v,tail,stream)
    })
    return p
  }
}
