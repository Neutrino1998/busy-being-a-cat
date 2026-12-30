// 揣手趴沿胸骨落地。先折后腿，再换边承重，把两只前掌依次翻到胸下。
const loafHaunch = fold => ease(fold, 0, .65)
function loafPose(time, fold, seated = false, [x, y] = [0, 0]) {
  const p = controls(seated ? 'sit' : 'stand', time, 0, [0, 0], 0)
  if (!seated) carryTail(p, time, 0, 0, 0)
  const haunch = loafHaunch(fold), chest = ease(fold, .17, .97)
  const breath = sin(2.1 * time)
  const shift = 2.4 * (hold(fold, .16, .34, .38, .57) - hold(fold, .43, .59, .64, .83))
  p.loaf = [fold]
  p.seated[0] *= 1 - haunch
  p.hip = mix(p.hip, [0, 19.6, -21], haunch)
  p.chest = mix(p.chest, [0, 20.5 + .4 * breath, 17], chest)
  p.chest[0] += shift
  p.head = mix(p.head, [0, 53 + .54 * breath, 34], chest)
  p.head[0] += shift
  p.angles = mix(p.angles, [0, -.12, 0], chest)
  if (x || y) aimFromNeck(p, .56 * x, -.12 - .5 * y, -.09 * x)
  p.pupils = [1.65 * x, 1.5 * y]
  for (const side of [-1, 1]) {
    const arm = side < 0 ? p.foreL : p.foreR
    const step = ease(fold, .33 + .12 * side, .71 + .12 * side)
    arm[0] = mix(arm[0], [side * 13, 21.5 + .4 * breath, 21], chest)
    arm[0][0] += shift
    arm[1] = mix(arm[1], [side * 11.5, 7.4, 35], step)
    arm[1][1] += 4 * sin(Math.PI * step)
    // 腕向前，趾尖沿弧线回勾；直接插值两条反向向量会让爪子突然翻面。
    arm[2] = yaw([0, -.85 + step, 4.15], side * (.41 - 2.79 * step))
    const leg = side < 0 ? p.hindL : p.hindR
    // 跗关节留在臀下，后掌从膝内侧向前收，避免在腹侧叠出第二个凸起。
    leg[0] = mix(leg[0], [side * 13, 19, -24.5], haunch)
    leg[1] = mix(leg[1], [side * 9.5, 6.65, -14.7], haunch)
    leg[2] = mix(leg[2], [side * 4, 1, -12], haunch)
    leg[3] = mix(leg[3], [-side * 2, -.6, 6], haunch)
  }
  const rest = [[0, 32, -33], [-12, 19, -42], [-24, 9, -39], [-29, 6.2, -27],
    [-30, 6.1, -14], [-27 + 1.4 * sin(1.6 * time), 6, -2]]
  p.tail = p.tail.map((v, i) => {
    const u = ease(fold, .035 * i, .65 + .07 * i)
    const point = mix(v, rest[i], u)
    point[0] -= (seated ? .42 : 1.1) * i ** 2 * sin(Math.PI * u)
    return point
  })
  return p
}

// 两次休息的时长错开。切换注视目标时的轻拍不要挤进已有的双拍。
function loafBeat(time) {
  const t = time % 24
  return t < 9 ? t - 2.8 : t - 13.4
}

function restingLoaf(time, look, tapAt) {
  const p = loafPose(time, 1, false, look)
  const lift = tapAt != null && Math.abs(loafBeat(tapAt)) > 1.9
    ? 6.4 * tailTap(time - tapAt, .34, .11) : 0
  const height = .78 * tailDoubleTap(loafBeat(time) / 1.17) + lift
  // 尾根贴着臀侧，只提末两节。尾尖向外让开后腿，抬高时沿弧线回收。
  p.tail[4] = add(p.tail[4], [-.12 * height, .31 * height, 0])
  p.tail[5] = add(p.tail[5], [-.48 * height, height, -.022 * height ** 2])
  return p
}

activities.loaf = (time, look, reaction) => {
  const p = restingLoaf(time, look)
  // 高处先看一眼脚下的球，再慢悠悠地四处看看。
  if (!p.pupils.some(Boolean)) listen(p, reaction?.perched ? max(0, time - 2.4) : time, .69)
  return p
}

// 先侧耳，随后歪头停一会儿，回正后换边。爪、肩和尾巴沿用端坐的支撑。
activities.tilt = (time, [x, y] = [0, 0]) => {
  const p = controls('sit', time, 0, [0, 0], 0)
  const t = time % 8.4
  const left = hold(t, .44, .97, 2.1, 2.76)
  const right = hold(t, 4.2, 4.64, 5.48, 6.12)
  p.ears[0] += .72 * hold(t, .19, .29, .34, .58)
  p.ears[1] += .65 * hold(t, 4, 4.09, 4.18, 4.39)
  p.pupils = [1.55 * x, 1.4 * y + .48 * left - .36 * right]
  aimFromNeck(p, .49 * x, -.075 - .4 * y - .07 * left + .1 * right, .34 * left - .26 * right)
  seatedTail(p, time, 0, 0, false)
  return p
}

// 以坐骨为支点，肩先落，脸颊最后贴住前爪。起身时沿同一条轨迹找回当前进度。
function sleepShape(time) {
  const lean = ease(time, .67, 1.76)
  const drop = ease(time, 1.24, 2.59)
  const fold = ease(time, 1.78, 2.95)
  const tuck = ease(time, 2, 3.48)
  const curl = .3 * lean + .48 * drop + .22 * fold
  return { lean, drop, tuck, curl }
}

activities.sleep = time => {
  const p = controls('sit', time, 0, [0, 0], 0)
  const breath = sin(2.1 * time)
  const { lean, drop, tuck, curl } = sleepShape(time)
  const turn = sleepingHipYaw * curl
  p.rest = [curl, tuck]
  p.hip = mix(p.hip, [-7, 15.9, -11], lean)
  p.chest = mix(p.chest, [12, 40, 4], lean)
  p.chest = mix(p.chest, [33, 16.9 + .38 * breath, 4.5], drop)
  p.chest[0] += 3.6 * sin(Math.PI * drop) - 2 * tuck

  // 从侧探到枕爪只走一条三次贝塞尔曲线。两个控制点引导方向，拐弯时仍在低头。
  const u = ease(time, .72, 3.3), v = 1 - u
  const reach = [31, 74, 10], dip = [42, 34, 27], cheek = [18.5, 26.5 + .32 * breath, 19]
  p.head = p.head.map((start, i) => v ** 3 * start + 3 * v * v * u * reach[i]
    + 3 * v * u * u * dip[i] + u ** 3 * cheek[i])
  p.pupils = [1.35 * hold(time, .42, .66, 1.22, 1.97), -1.48 * ease(time, .58, 1.28)]
  p.angles = [.1 * lean - 1.34 * ease(time, 1.22, 3.38),
    -.075 + .65 * ease(time, .7, 2.23) - .1 * tuck, -.54 * ease(time, .75, 2.32) + .13 * tuck]
  // 睡着后一直闭眼。两耳和尾尖各自计时，轻拍时只有最末两节离地。
  p.squint = [ease(time, 2.25, 2.55)]
  p.ears = [.74 * hold(time % 13.8, 4.24, 4.32, 4.36, 4.57), .55 * hold(time % 10.9, 9.48, 9.56, 9.61, 9.82)]
  const t = time % 17.8
  const lift = .78 * tailDoubleTap(t - 6.6)
  // 中段先向外扫，保留弧长。末段晚半拍勾回脸颊，拍地时向外让出空间。
  const sweep = hold(time, 1.1, 1.94, 2.02, 3.18)
  p.tail = [[-12, 20, -8], [-23, 16, -4], [-27, 8, 10], [-16, 6, 27],
    [5, 6.2 + .29 * lift, 51], [23 - .022 * lift ** 2, 6 + lift, 47 + .56 * lift]]
    .map((v, i) => {
      const point = mix(p.tail[i], v, ease(time, 1 + .05 * i, 2.55 + .1 * i))
      point[0] -= [0, 0, 2, 5, 3, 0][i] * sweep
      point[2] += [0, 0, 0, 1, 4, 6][i] * sweep
      return point
    })
  if (t >= 4 && t < 5.6) swayTip(p, t - 4, .065 * (1 - ease(t, 5, 5.6)))
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    // 右爪先向旁边撑开，左爪再收进下巴底下。
    const step = side > 0 ? ease(time, .71, 1.23) : ease(time, 1.29, 1.88)
    fore[0] = add(p.chest, mix([side * 8.5, -2.2, 12 + side * .5], [-7 + side * 5, 4.5 - side * 4, 7 + side * 5], curl))
    fore[1] = mix(fore[1], [14 + side * 8, 6.5, 25.5 - side], step)
    fore[1][1] += 4.6 * sin(Math.PI * step)
    fore[2] = mix(fore[2], [-5, -.25, 2.5], step)
    hind[0] = add(p.hip, yaw(mix([side * 13, 1, -4], [side * 9.5, -1, 0], curl), turn))
    hind[1] = mix(hind[1], add(p.hip, yaw([side * 9.2 - 9, 7.2 - p.hip[1], 14], turn)), curl)
    hind[2] = mix(hind[2], yaw([0, 1, -12], sleepingHipYaw), curl)
    hind[3] = mix(hind[3], yaw([0, -.5, 6], sleepingHipYaw), curl)
  }
  return p
}

// 先侧躺，再用后腿带动骨盆翻开。爪子在随躯干滚转的局部空间里收腕、蹬腿。
function bellyShape(t) {
  const low = hold(t, .06, .79, 6.55, 7.34)
  const twist = hold(t, .48, 1.45, 5.78, 6.7)
  return { low, twist }
}

activities.belly = time => {
  const t = time % 7.6
  const p = controls('stand', 0, 0, [0, 0], 0)
  // 侧卧从松弛的垂尾开始，翻正时尾尖仍贴近地面。
  carryTail(p, 0, 0, 0, 0)
  const { low, twist } = bellyShape(t)
  const back = hold(t, .4, 1.27, 5.9, 6.8)
  const rock = sin(4.6 * t) * (hold(t, 1.08, 1.56, 2.31, 3.06) + hold(t, 3.7, 4.3, 5.2, 5.95))
  const hips = -2.76 * twist + .23 * rock
  const ribs = -2.18 * back + .16 * rock
  p.recline = [low, hips, ribs, 0]
  p.hip = mix(p.hip, [6 + 5 * sin(hips), 19, -22], low)
  p.chest = mix(p.chest, [6 + 5 * sin(ribs), 19 + .58 * sin(3 * t), 15], low)
  p.spine = [-2.2 * back]
  const cheek = hold(t, .25, 1.09, 6.21, 7.1)
  p.head = mix(p.head, [-3 + 2 * rock, 27, 45], cheek)
  p.angles = mix(p.angles, [-1.22 + .09 * rock, -.04, -1.34 + .1 * sin(t * 3)], cheek)
  p.squint = [hold(t, .58, .71, 1.15, 1.36) + hold(t, 3.47, 3.61, 4.32, 4.58)]
  p.ears = [hold(t, 2.7, 2.78, 2.83, 3.02), .7 * hold(t, 4.94, 5.04, 5.08, 5.28)]
  p.pupils = [sin(2.4 * t), -.76 * cos(2.5 * t)]
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    const u = t - side * .16
    const reach = hold(u, 1.55, 1.85, 1.92, 2.28) + hold(u, 4.37, 4.65, 4.8, 5.29)
    const kick = hold(u, 1.27, 1.54, 1.61, 2.03) + hold(u, 3.81, 4.11, 4.18, 4.63)
    // 仰卧时肩根退到胸廓侧面，给下颌和前腿的厚度留出空间。
    fore[0] = mix(fore[0], add(p.chest, [side * 10, -2, -11.5]), low)
    const curl = hold(t, .58, 1.19, 6.16, 6.66)
    fore[1] = mix(fore[1], [side * (13 - 2 * reach), 7 - 13 * curl - 6 * reach, 18 + side + 1.5 * reach], low)
    fore[2] = mix(fore[2], [-side * 2, -3, -4 + 6 * reach], curl)
    hind[0] = mix(hind[0], add(p.hip, [side * 10, -2, 0]), low)
    const tuck = hold(t, .63, 1.23, 6.03, 6.61)
    hind[1] = mix(hind[1], [side * 14, 7 - 16 * tuck - 4 * kick, -22 - (7 + side * 10) * tuck - 8 * kick], low)
    hind[2] = mix(hind[2], [0, 10, -4], low)
    hind[3] = mix(hind[3], [-side, -5, 2], tuck)
  }
  const flick = sin(3 * t) + 1.5 * rock
  p.tail = [[4, 18, -32], [-10, 11, -38], [-25, 7, -49], [-40, 7, -47],
    [-52, 7, -34 + 2 * flick], [-53 + 4 * flick, 7.6 + 3 * max(0, flick), -17 + 4 * flick]]
    .map((v, i) => mix(p.tail[i], v, hold(t, .1, .86 + .09 * i, 6.26 + .07 * i, 7.28)))
  return p
}

// 从翻身后收腕的姿势展开，最后回到同一个支撑。胸廓先侧倒，后腿晚一点放松。
const bellyHold = 5.5
const bellyStretchDuration = 7.2
function bellyReach(p) {
  const front = max(p.foreL[1][2], p.foreR[1][2]) - p.chest[2]
  const back = p.hip[2] - min(p.hindL[1][2], p.hindR[1][2])
  return p.recline[0] * max(ease(front, 6, 29), ease(back, 26, 36))
}

// 伸展和中途切换动作共用收爪路线，肩和腕一起退到下巴后面。
function tuckForeleg(fore, amount) {
  fore[0][2] -= 4 * amount
  fore[1][2] -= 4 * amount
}

activities.bellyStretch = time => {
  const t = time % bellyStretchDuration
  const p = activities.belly(bellyHold)
  const reach = hold(t, .1, 1.36, 4.9, 6.28)
  const push = hold(t, .74, 2.28, 4.18, 6.1)
  // 伸爪时肩先滚向一侧，骨盆反向抵住。后腿蹬开才把髋带过来，胸口已经往回翻。
  const turn = hold(t, .36, 1.94, 1.94, 3.7)
  const counter = hold(t, .56, 1.56, 1.56, 2.89)
  const settle = hold(t, 1.78, 3.92, 4.86, 7.12)
  const extra = hold(t, 3.62, 4.54, 4.54, 5.58)
  p.recline[1] += 1.04 * settle - .29 * counter
  p.recline[2] += .56 * turn - .15 * hold(t, .02, .36, .36, 1.05) + .33 * extra
  // 后脑和后脚朝背侧展开，腰向腹侧顶出。反弓留在地面内。
  const arch = hold(t, .55, 2.42, 2.76, 5.72)
  p.recline[3] = -.63 * arch
  p.hip = add(p.hip, [2 * counter + 4 * arch, -1.6 * settle, -8 * push])
  const chest = p.chest
  p.chest = add(chest, [-3 * turn + settle, -turn, 2 * reach + 3 * arch])
  // 下巴先抬，头心绕颈根沿地面转。前爪伸直后再仰到最远。
  const lift = hold(t, .02, 1.02, 4.88, 6.22)
  const [x, , z] = yaw(difference(p.head, chest), .9 * reach + .15 * arch)
  const length = 1 + .08 * reach
  p.head = [p.chest[0] + length * x, p.head[1] + 1.6 * reach, p.chest[2] + length * z]
  p.angles[0] -= .13 * arch
  p.angles[1] -= .5 * lift + .34 * turn + .26 * arch
  p.angles[2] += .69 * turn + .16 * extra
  p.squint[0] = hold(t, .06, .23, 5.51, 5.83)
  p.ears = [.6 * reach, .53 * reach + .65 * hold(t, 4.8, 4.92, 4.98, 5.18)]
  for (const side of [-1, 1]) {
    const upper = side < 0
    const fore = upper ? p.foreL : p.foreR
    const hind = upper ? p.hindL : p.hindR
    // 胸口翻开时下侧前爪向外摊，上侧前爪再往前够一次。
    const arm = upper ? hold(t, .29, 1.68, 4.94, 5.86) : hold(t, .48, 1.91, 2.96, 3.82)
    const root = [side * 7, -16, 0]
    const wrist = upper ? [-2 - 8 * turn, -33 + 18 * arch, 34 + 4 * extra] : [12, -32 + 9 * arch, 33]
    fore[0] = add(p.chest, mix(difference(fore[0], chest), root, arm))
    fore[1] = mix(fore[1], add(p.chest, wrist), arm)
    tuckForeleg(fore, sin(Math.PI * arm))
    fore[2] = mix(fore[2], [side, -1 + 3 * arch, 6], arm)
    if (!upper) {
      const spread = hold(t, 2.68, 3.62, 3.86, 5.46)
      fore[1] = add(fore[1], scaleBy([19, -8, 10], spread))
      fore[2] = mix(fore[2], [0, 2, -5], hold(t, 3.74, 4.21, 4.38, 5.36))
    }
    const leg = hold(t - side * .12, .8, 2.32, 4.22, 6.14)
    hind[0] = add(p.hip, [side * 10, -2, -2 * leg])
    const ankle = upper ? mix([-22, -10, -36], [-12, 9, -38], settle)
      : mix([-3, -6, -38], [11, 3, -36], settle)
    hind[1] = mix(hind[1], add(p.hip, ankle), leg)
    hind[2] = mix(hind[2], [4, 0, 11], leg)
    hind[3] = mix(hind[3], [-3, 0, -6], leg)
  }
  // 趁后腿抬起，尾巴沿地面从臀侧扫到身后，尾尖迟一点跟上。
  const root = p.tail[0]
  p.tail = p.tail.map((v, i) => {
    const sweep = hold(t - .06 * i, .48, 2.22, 4.86, 6.84)
    return add(root, yaw(difference(v, root), -1.52 * sweep))
  })
  return p
}

// 在 IK 前对称翻转控制点，交换左右肢链。领巾仍按实际颈骨绑定。
function mirrorPose(p) {
  for (const v of [p.hip, p.chest, p.head, p.angles, p.pupils, ...p.foreL, ...p.foreR, ...p.hindL, ...p.hindR, ...p.tail]) {
    v[0] *= -1
  }
  p.angles[2] *= -1
  p.recline[1] *= -1
  p.recline[2] *= -1
  p.recline[3] *= -1
  p.ears.reverse()
  p.lift.reverse()
  Object.assign(p, { foreL: p.foreR, foreR: p.foreL, hindL: p.hindR, hindR: p.hindL })
}

// 陪伴和独立预览共用抚摸反应。t 从第一次触碰算起，released 从最后一次触碰算起。
function petHead(p, t, released, side, standing, clock) {
  const happy = 1 - ease(released, 1.04, 1.86)
  const nuzzle = happy * sin(t * 6)
  p.squint[0] = ease(t, 0, .085) * (1 - ease(released, 1.28, 1.42))
  p.expression = [0, .52 * happy]
  p.angles[1] -= .24 * happy
  p.angles[2] += .19 * side * happy + .066 * nuzzle
  p.head[0] += 2.6 * side * happy
  p.head[1] += 1.7 * happy + .9 * nuzzle
  p.ears = [happy * .6 + .26 * nuzzle, happy * .6 - .26 * nuzzle]
  const lift = ease(t, .04, .47) * happy
  if (standing) carryTail(p, clock, lift, 0, 0, { upright: lift })
  else p.tail[5][1] += 2.2 * lift * (1 + sin(7 * t))
}

// 保留卧姿的承重点。脸颊先迎向手，耳朵和尾尖稍晚跟上。
function petResting(p, t, released, direction, sleeping, view = -p.angles[0]) {
  const press = ease(t, 0, .19) * (1 - ease(released, .76, 1.53))
  const rock = sin(t * (sleeping ? 4.4 : 6.3))
  const lean = press * (.76 + .24 * rock)
  p.head = add(p.head, yaw([3.4 * direction * lean, (sleeping ? 4.2 : 2.5) * lean, 0], -view))
  p.angles[1] -= (sleeping ? .19 : .13) * lean
  p.angles[2] += (.17 * direction + .105 * rock) * press
  p.ears[0] += .52 * lean
  p.ears[1] += .42 * lean + .34 * hold(t, .22, .32, .4, .59)
  const flick = press * (.5 + .5 * sin(5.4 * t - 1.35))
  p.tail[4][1] += 1.5 * flick
  p.tail[5] = add(p.tail[5], [-3 * flick, 5 * flick, 3 * flick])
  if (sleeping) return

  // 肚皮朝上时交替收腕、轻蹬后脚，幅度跟随翻身程度。
  p.squint[0] = max(p.squint[0], ease(t, 0, .09) * (1 - ease(released, .97, 1.13)))
  const curl = press * ease(Math.abs(p.recline[2]), .8, 1.9) * (1 - bellyReach(p))
  p.recline[1] -= .17 * rock * curl
  p.recline[2] += .12 * sin(6.3 * t - .55) * curl
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    const squeeze = curl * (.65 + .35 * sin(6.3 * t - side * .8))
    fore[1] = add(fore[1], scaleBy([-side * 5, -3, -4], squeeze))
    fore[2][2] -= 3 * squeeze
    hind[1][2] -= 7 * curl * max(0, side * rock)
  }
}

// 预览只编排触碰和松手的时间。方向固定在猫的局部坐标里，旋转相机不会改变动作。
const rollAfter = 1.2
const touches = {
  pet: { period: 4, duration: .84 },
  dream: { period: 4.6, duration: 1.36 },
  rollover: { period: 10, duration: rollAfter },
  rub: { period: 5, duration: 2.22 }
}

function touchAt(name, time) {
  const { period, duration } = touches[name]
  const t = time % period - .42
  return { t, released: max(0, t - duration), alternate: Math.floor(time / period) % 2 === 1 }
}

activities.pet = time => {
  const { t, released, alternate: standing } = touchAt('pet', time)
  const stance = up => {
    const p = controls(up ? 'stand' : 'sit', time, 0, [0, 0], 0)
    if (up) carryTail(p, time, 0, 0, 0)
    return p
  }
  const p = stance(standing)
  if (t >= 0) {
    const side = (standing ? -.88 : .88) * (1 - ease(released, 1.04, 1.86))
    petHead(p, t, released, side, standing, time)
  }
  const change = t - 2.84
  if (change <= 0) return p
  const next = stance(!standing)
  changeStance(next, p, !standing, change)
  return next
}

activities.dream = time => {
  const p = activities.sleep(time + 4)
  const { t, released, alternate } = touchAt('dream', time)
  if (t >= 0) petResting(p, t, released, alternate ? .9 : -.9, true)
  return p
}

activities.rollover = time => {
  const { t, released } = touchAt('rollover', time)
  const sit = controls('sit', time, 0, [0, 0], 0)
  if (t < 0) return sit
  const rollTime = max(0, released - .32)
  if (rollTime > 7.08) {
    changeStance(sit, activities.belly(min(7.34, rollTime)), false, rollTime - 7.08)
    return sit
  }
  petHead(sit, min(t, rollAfter), 0, .8, false, time)
  if (!released) return sit
  const p = activities.belly(rollTime)
  if (rollTime < 1.55) petResting(p, t, released, .8, false)
  if (rollTime < .85) p.squint[0] = 1
  if (released < .66) changeStance(p, sit, true, released)
  return p
}

activities.rub = time => {
  // 保持在翻身后的仰卧段，让交替蹬腿和收腕完全由抚摸驱动。
  const p = activities.belly(bellyHold)
  const { t, released, alternate } = touchAt('rub', time)
  if (t >= 0) petResting(p, t, released, alternate ? -.76 : .76, false)
  return p
}

// 以趾垫为支点抬腕、提踵，再由 IK 解出逐渐伸直的肘和膝。
function riseOnToes(leg, length, amount, rotation = .36) {
  const pad = leg.at(-1)
  const from = scaleBy(unit(pad), length)
  const to = pitch(from, rotation * amount)
  leg[1] = add(leg[1], difference(from, to))
  leg[leg.length - 1] = to
}

const archDuration = 4.25, stretchDuration = 6.75
activities.arch = time => stretchPose(time % archDuration, false)
activities.stretch = (time, look) => stretchPose(time % stretchDuration, true, look)

// 每只前爪先向腹下收一步，下一步落回站位或直接向前伸。两次落点之间才抬爪。
function stretchStep(t, left, full) {
  const gather = left ? ease(t, .14, .51) : ease(t, .59, .98)
  const out = full
    ? (left ? ease(t, 2.06, 2.74) : ease(t, 2.83, 3.55))
    : (left ? ease(t, 2.86, 3.25) : ease(t, 3.35, 3.77))
  const home = full ? (left ? ease(t, 4.86, 5.4) : ease(t, 5.44, 6.04)) : 0
  const retract = sin(Math.PI * gather), stride = sin(Math.PI * (out - home))
  return {
    tucked: gather - out, reach: full ? out - home : 0,
    height: 5.4 * retract + (full ? 6.2 : 4.4) * stride,
    curl: -1.35 * retract + 1.3 * stride,
    load: (left ? hold(t, .03, .24, .33, .53) : hold(t, .46, .69, .81, 1.04)) + stride
  }
}

// 两种伸展共用起势。后掌不动，肩膀跟着两步往后收，前掌踩稳再把背顶高。
function stretchPose(t, full, look = [0, 0]) {
  const p = controls('stand', 0, 0, [0, 0], 0)
  const left = stretchStep(t, true, full), right = stretchStep(t, false, full)
  const gather = hold(t, .2, 1.03, full ? 2.07 : 2.85, full ? 3.16 : 3.82)
  const hips = hold(t, .37, 1.16, full ? 5.2 : 2.86, full ? 6.26 : 3.74)
  const lift = hold(t, .68, 1.32, full ? 2.03 : 2.76, full ? 2.86 : 3.66)
  const arch = hold(t, .74, 1.55, full ? 1.98 : 2.62, full ? 3.02 : 3.48)
  const reach = hold(t, .42, 1.56, full ? 2.22 : 2.6, full ? 3.06 : 3.83)
  const bow = full ? hold(t, 2.09, 3.77, 4.77, 6.14) : 0
  const press = full ? hold(t, 3.51, 4.07, 4.36, 4.81) : 0
  // 胸廓和骨盆上提时让肩关节、髋关节在身体内滑动，保持四肢的可达距离。
  // 后腿一次蹬起，前爪伸出时维持提踵。背峰靠近髋部，压胸时沿同一条曲线舒展。
  const balance = 3 * (left.load - right.load)
  const support = 6.2 * arch
  const crest = full ? hold(t, .74, 1.55, 2.08, 3.84) : arch
  p.hip = [-.33 * balance, 40.5 + 10.6 * hips + 10.5 * crest, -21 - 4 * hips - 2 * gather + bow]
  p.chest = [balance, 41 + 5 * lift + support - 17 * bow - 1.4 * press, 19 - 2 * lift + 3 * bow - 8 * gather]
  p.spine[0] = 6.6 * arch - 3.8 * bow - .4 * press
  p.arch[0] = reach
  p.bow[0] = bow
  // 下巴先探出，胸口在两爪之间沉下。收爪前先抬眼，再带起头颈。
  const release = full ? hold(t, 4.58, 5.04, 5.38, 6.18) : 0
  const neck = pitch([0, 38.3 + 1.1 * reach, 7 * (1 - reach)], 1.82 * reach)
  const forward = full ? hold(t, 2.12, 3.13, 4.82, 5.88) : 0
  // 肩胛下沉时让后颈连着背线，避免从拱背抬回站姿后再低头。
  const lowered = [-2, 20.5 - 1.8 * press + 4 * release, 19 + 2 * release]
  p.head = add(p.chest, mix(neck, lowered, forward))
  if (full) {
    const through = hold(t, 1.96, 2.31, 2.95, 3.61)
    p.head[1] += (46.6 - 2 * bow - p.head[1]) * through
  }
  p.angles = [-.42 * reach - .56 * bow - .34 * release + .18 * look[0] * bow,
    -.075 + .42 * reach + .13 * bow - .08 * release, .08 * reach + .11 * bow]
  p.pupils = [-1.25 * reach - 1.36 * release, -.94 * reach + .42 * release]
  p.squint[0] = hold(t, 1.18, 1.38, full ? 1.82 : 2.37, full ? 2.04 : 2.63)
    + (full ? hold(t, 3.25, 3.45, 4.47, 4.72) : 0)
  p.ears = [.47 * arch + .24 * press, .28 * arch + .31 * press]
  p.cloth = [8 * reach - bow, -5.5 * reach - 5 * bow]
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    riseOnToes(fore, frontPawLength, lift)
    riseOnToes(hind, hindPawLength, hips, .58)
    hind[2] = mix(hind[2], [0, 12, 1.35], hips)
    // 从固定的趾垫反推跗关节。膝盖留一点弯度，左右脚各自对准髋关节。
    const hock = add(hind[1], scaleBy(unit(hind[2]), 12))
    const extend = hindSegments[0] + hindSegments[1] - 3.1 + 1.6 * arch
    hind[0] = mix(add(p.hip, [side * 12.5, 0, 0]),
      [side * 14, hock[1] + extend, hock[2] + 2.4 + 2 * bow], hips)

    const step = side < 0 ? left : right
    fore[1] = mix(fore[1], [side * 9, 6.45, 60 + 1.45 * side], step.reach)
    fore[1] = add(fore[1], [-side * 1.6 * step.tucked, step.height, -12.5 * step.tucked])
    fore[2] = mix(fore[2], [.3 * side, -.74, 6], step.reach)
    fore[2][1] += step.curl
    fore[0] = add(p.chest, [side * (11 - bow), .65 - 3.5 * lift - support - 5.65 * bow, 5.35 * lift - 4 * step.tucked])
    const shoulder = fore[0], wrist = fore[1]
    const drop = shoulder[1] - wrist[1]
    // 肩胛随前掌前后滑动，留一点屈肘余量。
    const length = frontSegments[0] + frontSegments[1] - .4
    const span = Math.sqrt(max(0, length ** 2 - drop ** 2 - (shoulder[0] - wrist[0]) ** 2))
    shoulder[2] = clamp(shoulder[2], wrist[2] - span, wrist[2] + span)
  }

  // 臀部带起尾根，弯曲逐节传到尾梢。即使胸口压到底，尾梢也自然垂着。
  p.tail = [add(p.hip, [0, 8, -12 - 2 * hips])]
  for (const [i, rest] of restingSlopes.entries()) {
    const u = t - .075 * i
    const up = hold(u, .43, 1.31, full ? 4.97 : 2.51, full ? 5.93 : 3.46)
    const relax = full ? hold(u, 2.13, 3.68, 4.82, 5.92) : 0
    const crest = [-.19, -.29, -.9, -1.28, -.86][i]
    const drape = [.76, -.07, -.97, -1.54, -1.01][i]
    const slope = rest + (crest - rest) * up + (drape - crest) * relax
    const sway = (i / 4) ** 2 * (.24 + (.18 * sin(2 * u) - 1.21) * up)
    const span = 13.6 * cos(slope)
    const point = add(p.tail[i], [-span * sin(sway), 13.6 * sin(slope), -span * cos(sway)])
    point[1] = max(6.6, point[1])
    p.tail.push(point)
  }
  swayTip(p, t, .18 * hips)
  return p
}

// 追逐在压腿最低点接管。独立预览保持趴低，先收瞳再起身。
const stalkRelease = 1.24
activities.stalk = (time, [look] = [0], reaction) => {
  const p = controls('stand', 0, 0, [0, 0], 0)
  const t = time % 2.6
  const low = hold(t, .03, .41, 1.67, 2.36)
  const load = hold(t, .29, .51, 1.09, stalkRelease)
  const push = reaction?.state === 'play' ? ease(t, 1.07, stalkRelease) : 0
  // 后掌不挪窝，两边跗关节轮流压低，最后半拍收紧。肩和头只跟一点点。
  const u = t - .33
  const phase = TAU * u * (2.47 + .87 * u)
  const sway = load * sin(phase)
  const hips = 7.6 * sway
  // 左右后腿轮换承重，骨盆只横移，避免每次换边时整个腰背弹起。
  p.hip = [hips, 39 + 1.5 * low - 5 * push, -21 - 2 * low - 3 * push]
  p.chest = [.68 * sway, 36 - 12 * low - .55 * push, 19 - 2 * low - 2 * push]
  p.spine = [2 + 3.8 * low]
  p.head = [(13 - 8 * low) * look - .34 * sway, 60 - 30 * low - 1.3 * push, 44 + 8 * low - 1.7 * push]
  p.angles = [.9 * look, .18 - .11 * low, -.022 * sway]
  p.pupils = [1.65 * look, -.72 + .27 * low]
  p.expression[1] = 1.38 * hold(t, .04, .29, stalkRelease, 1.55)
  p.ears = [.28 * low + .24 * push, .32 * low + .33 * hold(t, .17, .23, .27, .36)]
  p.travel = [1]
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    // 伸得更远的那只前掌先收，落稳后另一只才离地。
    const retract = side < 0 ? 1.72 : 2.04
    const step = hold(t, .08 + .055 * side, .32 + .06 * side, retract, retract + .32)
    fore[0] = add(p.chest, [side * 12, .5, 3 + step])
    fore[1] = [side * (11 + (9 - 2 * side) * step), 6.75 + 4 * sin(Math.PI * step), 23 + (21 - 4 * side) * step]
    fore[2] = [side * 1.3, -.85, 6]
    hind[0] = add(p.hip, [side * 12, -2.8 * side * sway, 4 * side * sway])
    hind[2] = [sway * 4, 10 - 3 * side * sway, -5 - 3 * side * sway]
  }
  // 尾根跟着髋走，越到尾尖越迟，贴近地面向一侧扫开。
  p.keepTailLength[0] = 1
  const flick = low * sin(5.1 * t - 2.2)
  p.tail = p.tail.map((_, i) => {
    const f = i / 5
    return [hips * (1 - f) - (39 + 3 * flick) * f ** 2 + 6 * load * sin(phase - 3 * f) * f,
      p.hip[1] + 12 - (24 + 21 * low - 4 * push) * smooth(1.21 * f) + (5 + 4 * flick) * f ** 5,
      -32 - 58 * f + (27 - 9 * flick) * f ** 3]
  })
  return p
}

// 球前的试探。小院只演到收爪站稳，转台再留一点时间回到起始姿势。
const probes = {
  highPaw: { label: '抬爪试探', duration: 2.28 },
  lowPaw: { label: '低身连探', duration: 2.36 },
  rearUp: { label: '直身虚拍', duration: 3.36 }
}

function probeWithPaw(p, t, high) {
  const brace = hold(t, .06, .46, 1.72, 2.23)
  const lift = hold(t, .29, .6, 1.594, 2.12)
  // 肩先送，腕最后才松开。第一次虚探之后胸口已经往后收，第二下只够出前臂。
  const first = high ? 0 : hold(t, .771, .887, .902, 1.106)
  const lean = high ? hold(t, .48, 1.33, 1.34, 1.53) : hold(t, .53, .854, .88, 1.19)
  const tall = high ? hold(t, .36, 1.21, 1.262, 1.384) : 0
  const swipe = ease(t, 1.259, 1.369)
  const strike = swipe - ease(t, 1.414, 1.576)
  const offer = hold(t, 1.209, 1.34, 1.395, 1.61)
  const recoil = hold(t, 1.38, 1.671, 1.688, 2.196)
  const back = 5 * brace + 9 * recoil - 6 * lean - 2 * offer
  const low = high ? 0 : brace
  const peek = high ? 0 : hold(t, .9, 1.217, 1.265, 1.593)
  p.hip = [3 * brace, 39 - 3 * brace + 3 * low - 4 * recoil, -21 - 4 * brace - 7 * recoil + 3 * lean]
  p.chest = [5 * brace - 3 * offer, 37 - 5 * brace - 3 * low + 10 * tall - 2 * offer + 5 * recoil + 4 * peek, 19 - back]
  p.head = add(p.chest, [1.5 * brace, 25 - 4 * brace - 4 * low + 5 * tall + 5 * peek + 4 * recoil + 3 * offer, 22 + 5 * brace + 3 * lean - 8 * recoil])
  p.angles = [-.18 * brace, .38 - .08 * tall - .06 * lean + .12 * peek, -.16 * brace + .21 * recoil]
  p.ears = [.18 * brace + .77 * recoil, .25 * brace + .56 * recoil]
  p.spine[0] = 2 + 4 * brace + 3 * recoil
  p.cloth = [-1.8 * (first + strike), -6 * recoil]
  p.foreR[0] = add(p.chest, [10, -1, 3])

  const arm = p.foreL
  const tuck = hold(t, 1.417, 1.646, 1.663, 2.024)
  const reach = first * .65 + strike
  arm[0] = add(p.chest, [-11 - 10 * tall - 5 * offer, 2 + 6 * tall, 3 + 9 * tall + 7 * first + 11 * offer])
  let wrist, pad
  if (high) {
    // 胸前、下巴、眼侧。每次往后收腕都再抬高一点，放松时爪尖先往前探。
    const raise = .43 * ease(t, .42, .802) + .34 * ease(t, .734, 1.054) + .23 * ease(t, 1.023, 1.29)
    const curl = hold(t, .566, .761, .784, .93) + hold(t, .907, 1.037, 1.051, 1.196)
      + hold(t, 1.092, 1.283, 1.29, 1.35)
    const up = raise * (1 - ease(t, 1.367, 1.414))
    wrist = [-21 - 16 * up - 3 * curl, 24 + 37 * up + 2 * curl, 38 + 6 * up - 10 * curl]
    pad = [-1, -4 + 8 * up + 2 * curl, 5 - 4 * curl]
  } else {
    // 收半程便重新翻腕。两拍在空中划出不同的弧线。
    const arc = hold(t, .532, .749, .757, .896)
    const again = hold(t, .94, 1.116, 1.21, 1.38)
    wrist = [-19 - 7 * arc - 5 * again, 21 - 8 * first + 6 * arc + 9 * hold(t, 1.041, 1.263, 1.266, 1.39),
      36 + 5 * hold(t, .6, .825, .831, .914) + 6 * again]
    pad = [0, -5 + 3 * arc + 6 * again, 3]
  }
  wrist = mix(wrist, [-12, 18, 59], reach)
  wrist[0] -= 6 * sin(Math.PI * reach)
  // 出手绕过面颊，收回时从下巴下方走低弧。
  wrist[1] += (high ? 9 : 5) * sin(Math.PI * swipe) - 4 * first - 3 * tuck
  wrist[2] += (high ? 4 : 2) * sin(Math.PI * swipe) - 10 * tuck
  arm[1] = mix(arm[1], wrist, lift)
  arm[2] = mix(arm[2], mix(pad, [0, -1, 6], reach), lift)
  p.lift[1] = lift
  // 转台上的球先随爪垫让开，再滚一小段。小院里的球由实际接触驱动。
  p.toy[1] += 7 * hold(t, 1.396, 1.495, 2.05, 2.54) + 2 * hold(t, 1.495, 1.7, 2.05, 2.54)
}

function rearAndBat(p, t) {
  // 后掌踩稳，胸口靠到髋部后方。屈膝沉一下，盯住球，再送肩挥爪。
  const load = hold(t, .08, .39, 2.9, 3.3)
  const up = hold(t, .32, .88, 2.38, 2.9)
  const settle = hold(t, .74, 1.04, 1.16, 1.48)
  const peek = hold(t, .85, 1.1, 1.11, 1.36)
  const beat = TAU * ((t - 1.34) / .65 + .1 * (t - 1.48) ** 2)
  const wind = hold(t, 1.13, 1.46, 2.28, 2.65)
  const sway = wind * sin(beat - .38)
  p.hip = [1.1 * sway, 39 - 7 * load + 7 * up - 1.7 * settle, -21 - 6 * load + up]
  p.chest = [2.5 * sway, 37 - 4 * load + 39 * up - 2.3 * settle - 1.3 * sway ** 2, 19 - 9 * load - 40 * up - 2 * settle]
  const tuck = hold(t, .28, .695, 2.42, 2.927)
  p.head = add(p.chest, [-3 * sway, 25 + 10 * up, 22 - 22 * tuck - 5 * up + 2 * peek])
  p.angles = [-.1 + .065 * sway, .38 - .045 * up + .055 * peek, .08 * sway - .045 * peek]
  p.ears = [.28 * up - .16 * sway - .17 * peek, .35 * up + .16 * sway]
  p.spine[0] = 2 * (1 - up)
  for (const side of [-1, 1]) {
    const arm = side < 0 ? p.foreL : p.foreR
    const raised = hold(t, .36 + side * .045, .74 + side * .05, 2.44, 2.87 + side * .06)
    // 向上卷腕、向前伸、向下拍、沿胸前收回。两掌相差半圈，肘留在肋骨旁。
    const phase = beat + (side > 0 ? Math.PI : 0)
    const sweep = phase - .28 * cos(phase) // 前拍加速，折腕回收稍慢。
    const height = wind * cos(sweep), forward = wind * sin(sweep)
    arm[0] = add(p.chest, [side * (11 - up), -2.5 + 2 * up + 2.5 * height, 3 + 6 * up + 6 * forward + 2.5 * height])
    // 回程把腕收到肩前，沿脸颊外侧上卷，向前拍时再合拢。
    const fold = (wind - forward) * .5
    // 两腕先松垂，一只爪探出一点又收回来，顺势接上第一拍。
    const ready = up * (1 - wind)
    const lead = side < 0 ? peek : 0
    const wrist = [
      side * (13 + 2 * height + 7.5 * fold),
      5 + 16 * height - (7 + side * 2) * ready + 5 * lead,
      30.5 + 16.5 * forward + 1.5 * height - 5 * ready + 5 * lead
    ]
    arm[1] = mix(arm[1], add(p.chest, wrist), raised)
    arm[2] = mix(arm[2], [side * .5, 4 * height - 4 * forward - 4 * ready, 4.5 + 2.2 * forward + 1.1 * height], raised)
    p.lift[side > 0 ? 0 : 1] = raised
  }
}

for (const [name, { duration }] of Object.entries(probes)) {
  activities[name] = time => {
    const t = time % (duration + .55)
    const p = controls('stand', 0, 0, [0, 0], 0)
    p.toy[2] = 11
    p.travel[0] = 1
    if (name === 'rearUp') rearAndBat(p, t)
    else probeWithPaw(p, t, name === 'highPaw')
    p.pupils = [-.53, -1.38]
    p.expression[1] = .85 * hold(t, .05, .32, duration - .28, duration)
    for (const side of [-1, 1]) {
      const leg = side < 0 ? p.hindL : p.hindR
      leg[0] = add(p.hip, [side * 12.5, 0, 0])
    }
    carryTail(p, 0, 0, 0, 0)
    // 盯球时尾尖收住，撤肩或落爪时才甩开一点。
    const flick = name === 'rearUp' ? 2.35 : 1.44
    swayTip(p, t, .26 * hold(t, .14, .44, duration - .35, duration) +
      .54 * hold(t, flick, flick + .24, duration - .32, duration))
    return p
  }
  activities[name].frequencies = { foreL: 58, foreR: 58, angles: 26 }
}

const scratchDuration = 4.5
activities.scratch = time => {
  const t = time % scratchDuration
  const p = controls('sit', time, 0, [0, 0], 0)
  const brace = hold(t, .08, .49, 3.26, 3.69)
  const lean = hold(t, .16, .69, 3.08, 3.83)
  const tilt = hold(t, .33, .85, 2.44, 2.77)
  const lift = hold(t, .43, .89, 2.42, 2.87)
  // 先伸出同侧前掌，把重量交给前掌和另一侧臀部。甩完头再收掌。
  p.hip[0] -= 4 * lean
  const shift = [-4.5 * lean, -5.5 * lean, 4 * lean]
  p.chest = add(p.chest, shift)
  for (const limb of [p.foreL, p.foreR]) limb[0] = add(limb[0], shift)
  p.foreR[0][2] += 3 * brace
  p.foreR[1] = add(p.foreR[1], [5 * brace, 4.5 * sin(Math.PI * brace), 16 * brace])
  p.hindL[0][0] -= 4 * lean

  // 在耳根下画窄椭圆。向前时贴住脸颊，回程时脚尖向外让开。
  const progress = clamp((t - .87) / 1.55, 0, 1)
  const phase = TAU * 8.5 * progress + .48 * sin(3 * Math.PI * progress)
  const stroke = -cos(phase), press = sin(phase)
  const chin = hold(t, .43, 1.12, 2.92, 3.27)
  const pan = -.17 * tilt, nod = -.075 - .42 * chin, rollHead = -.62 * tilt
  p.head = add(p.head, [3 * tilt, -5 * lean - 9 * tilt + 2.5 * chin, 7 * lean])
  const leg = p.hindR
  const toe = [-3, 4, 1.8 + stroke]
  const radius = 35.5 + 2.9 * stroke - 2 * stroke ** 2
  const cheek = [radius - 1.3 * press, 4 - 6.5 * stroke, -6.5 + 9 * stroke]
  const target = add(p.head, yaw(roll(pitch(cheek, nod), rollHead), pan))
  leg[0] = add(leg[0], [lean, 2 * lean, 4 * lean])
  leg[1] = mix(leg[1], difference(target, scaleBy(unit(toe), hindPawLength)), lift)
  leg[1][0] += 10 * sin(Math.PI * lift)
  leg[2] = mix(leg[2], [-3, -10, -5 - 4 * stroke], lift)
  leg[3] = mix(leg[3], toe, lift)

  // 最后一划刚离开脸颊就甩头，耳尖滞后半拍，前掌仍然撑住。
  const shake = hold(t, 2.46, 2.55, 2.73, 2.98)
  const elapsed = t - 2.46
  const turn = TAU * elapsed * (6.7 - 2 * elapsed)
  const flick = shake * sin(turn - 1.2)
  p.angles = [
    pan + .52 * shake * sin(turn),
    nod + .065 * shake + .024 * stroke * tilt,
    rollHead + .038 * press - .29 * shake * sin(turn - .47)
  ]
  p.ears[0] += .74 * flick
  p.ears[1] += .54 * tilt + .32 * press - .74 * flick
  p.cloth = [-4 * tilt, -14 * tilt]
  p.squint[0] = hold(t, .71, .89, 2.98, 3.23)
  return p
}
// 连续蹭痒与甩头比普通转头快，只提高参与这些细节的关节响应。
activities.scratch.frequencies = { angles: 65, ears: 60, hindR: 62 }

activities.groom = time => {
  const p = controls('sit', time, 0, [0, 0], 0)
  const t = time % 4.9
  const lift = hold(t, .12, .63, 3.71, 4.24)
  // 抬爪时从脸侧绕过去，贴到眉梢后沿脸颊斜擦到下巴。两次之间再舔一下。
  const wash = hold(t, 1.52, 1.93, 1.96, 2.56) + hold(t, 2.94, 3.24, 3.28, 3.82)
  const outside = hold(t, 1.51, 1.78, 1.8, 2.13) + hold(t, 2.93, 3.12, 3.14, 3.43)
  const rub = hold(t, 1.89, 2.17, 2.23, 2.57) + hold(t, 3.21, 3.47, 3.52, 3.82)
  const lick = hold(t, .56, .81, .87, 1.04) + hold(t, 1.04, 1.29, 1.36, 1.56) + hold(t, 2.59, 2.8, 2.85, 3.02)
  p.chest[0] -= 3.6 * lift
  p.head = add(p.head, [-2 * lift - 2 * wash + 2 * lick + 3 * rub, -8 * lift - 4 * lick + 2 * wash - 4 * rub, 4 * lift + 4 * lick])
  p.angles = [.18 * lift - .19 * wash - .22 * rub, -.075 + .36 * lift + .03 * lick - .19 * wash, -.15 * lift + .37 * wash - .19 * rub]
  p.pupils = [1, -1.7]
  p.squint = [max(hold(t, .66, .74, 1.38, 1.53), hold(t, 1.7, 1.8, 2.47, 2.6), hold(t, 2.68, 2.77, 3.74, 3.91))]
  p.lift = [lift, 0]
  p.tongue = [lick]
  p.foreR[0] = mix(p.foreR[0], [10, 42 + 4 * wash, 12 + 4 * wash], lift)
  p.foreR[1] = mix(p.foreR[1], [8 + 10 * wash + 13 * outside - 6 * rub, 39 + 28 * wash, 33 - 7 * outside + 3 * rub - 3 * lick], lift)
  p.foreR[2] = mix(p.foreR[2], [-2 - 3 * rub, 5, 1 - 3 * wash], lift)
  p.ears[1] = wash * .93
  return p
}

// 低头、触到食物、停止进食、抬头。碗里的余粮也用同一组时刻。
const mealDips = [
  [.22, .82, 2.33, 2.78],
  [2.94, 3.39, 4.56, 5.05],
  [5.91, 6.48, 8.18, 8.68],
  [8.93, 9.34, 10.52, 11.04]
]
const mealDuration = 11.85, mealDistance = 61

function eatenAt(t) {
  return mealDips.reduce((total, [, from, to]) => total + ease(t, from, to), 0) / mealDips.length
}

activities.eat = time => {
  const p = controls('stand', time, 0, [0, 0], 0)
  const t = time % mealDuration
  const bite = mealDips.reduce((depth, dip) => depth + hold(t, ...dip), 0)
  const chew = .5 + .5 * cos(14 * t + .65 * sin(4 * t))
  const look = hold(t, 4.87, 5.18, 5.55, 6.13) + hold(t, 10.85, 11.15, 11.51, mealDuration)
  const glance = (t < 7 ? -.82 : 1) * look
  p.dish = [1]
  p.head = [2 * sin(3 * time) * bite, 63 - bite * (22 + 3 * chew) + 5 * look, 40 + 9 * bite]
  p.chest = [0, 39 - bite * 7, 19]
  p.angles = [-.31 * glance, .26 + (.43 + .1 * chew) * bite - .23 * look, -.11 * glance]
  p.pupils = [-1.45 * glance, -1.7 + 2 * look]
  p.travel = [1]
  p.squint = [hold(t, 1.46, 1.54, 1.8, 1.93) + hold(t, 4.32, 4.4, 4.52, 4.66)
    + hold(t, 7.36, 7.45, 7.78, 7.91) + hold(t, 10.21, 10.29, 10.5, 10.64)]
  p.tongue = [bite * chew]
  for (const leg of [p.foreL, p.foreR]) leg[0][1] -= bite * 7
  return p
}

// 肩和髋各走一条完整的弧。脚掌在支撑期间固定在地面上，摆动时跨到下一次支撑的位置。
function turningPose(control, { delta, gaze, pads }, t) {
  const count = Math.ceil(Math.abs(delta) / 1.15)
  const phaseLag = .13, swing = .425
  const facing = (time, front) => delta * ease(time, front ? 0 : phaseLag, front ? 1 - phaseLag : 1)
  const shoulder = facing(t, true), pelvis = facing(t, false)
  const center = (shoulder + pelvis) * .5, bend = (shoulder - pelvis) * .5
  const load = sin(Math.PI * t) ** 2 * min(1, Math.abs(delta))
  const target = 1.05 * Math.tanh((delta - shoulder + control.angles[0] * ease(t, .06, .4)) / 1.05)
  // 追光起身时，视线已经锁在光点上，换脚只带动肩髋。
  const lead = pads ? control.angles[0] : gaze + (target - gaze) * ease(t, 0, .25)
  const p = { ...control }
  p.chest = yaw(control.chest, .81 * bend)
  p.hip = yaw(control.hip, -.64 * bend)
  p.chest[1] -= 4 * load
  p.hip[1] -= 2 * load
  p.spine = [control.spine[0] + 2.4 * load]
  const stretch = load * (1 - control.travel[0])
  const neck = add(difference(control.head, control.chest), [0, -3 * stretch, 8 * stretch])
  p.head = add(p.chest, yaw(neck, bend + .58 * (lead - control.angles[0])))
  p.angles = [lead + bend, control.angles[1] + .07 * load, control.angles[2] - .09 * lead * (pads ? load : ease(t, 0, .2)) - .26 * bend]
  if (!pads) p.pupils = [lead * 1.7, control.pupils[1] - .45 * load]
  p.tail = control.tail.map((point, i) =>
    add(p.hip, yaw(difference(point, control.hip), -bend * (1 + .23 * i))))

  // 内侧前爪先迈出，斜对角后爪跟上。落脚角取两次摆动之间的中点，最后一步对齐目标。
  const beat = t * count, index = min(count - 1, Math.floor(beat))
  for (const side of [-1, 1]) {
    const inside = side * delta > 0
    for (const front of [true, false]) {
      const key = (front ? 'fore' : 'hind') + (side < 0 ? 'L' : 'R')
      const start = index + (front ? 0 : phaseLag) + (front === inside ? 0 : 1 - phaseLag - swing)
      const step = ease(beat, start, start + swing)
      const mid = start + swing / 2
      const from = index ? facing((mid - .5) / count, front) : 0
      const to = index === count - 1 ? delta : facing((mid + .5) / count, front)
      const foot = from + (to - from) * step - center
      const pivot = front ? bend : -bend
      const base = front ? 'chest' : 'hip'
      const leg = control[key]
      const root = add(p[base], yaw(difference(leg[0], control[base]), pivot))
      p[key] = leg.map((v, i) => i ? yaw(v, foot) : root)
      const lift = sin(Math.PI * step) * Math.sqrt(Math.abs(to - from))
      if (front) p[key][2] = pitch(p[key][2], .53 * lift * (1 - step))
      if (pads) {
        // 起立和转向同时发生时，每条腿只换一次支点。先确定趾垫，再反推腕或踝。
        const [a, b] = pads[key]
        const pad = yaw(mix(a, b, step), foot)
        const toes = scaleBy(unit(p[key].at(-1)), front ? frontPawLength : hindPawLength)
        p[key][1] = difference(pad, toes)
      }
      p[key][1][1] += (front ? 8 : 5.6) * lift
      if (front) {
        // 肩胛顺着前掌的落点滑动。
        root[2] += .28 * (p[key][1][2] - leg[1][2])
        root[1] -= 1.6 * lift
      }
    }
  }
  return { p, center, count, bend }
}

// 快扫、停住、较短的回扫。尾根先发力，尾尖稍晚跟上。
function tailBeat(t) {
  const u = cycle(t / 2.66) * 2.66
  return hold(u, .16, .41, .57, .91) - .64 * hold(u, .93, 1.16, 1.22, 1.71)
}

// 尾中段先换向，尾尖晚一拍勾回来。连续扫几次后停顿，盘在身前时放轻。
function swayTip(p, time, amount) {
  if (amount <= 0) return
  // 平放时左右扫，悬垂时在竖直面摆。逐段转动，尾巴长度保持不变。
  const rotate = p.tailHang ? pitch : yaw
  const t = time % 7.6
  const sweep = u => {
    const beats = hold(u, .06, .39, 2.53, 3.07) * sin(6.18 * u + .23 * sin(4 * u))
    return beats - .69 * hold(u, 4.65, 5.06, 5.13, 5.49) + .4 * hold(u, 5.26, 5.69, 5.76, 6.22)
  }
  const tail = p.tail
  let start = tail[2]
  for (let i = 3; i <= 5; i++) {
    const segment = difference(tail[i], start)
    start = tail[i]
    const angle = [.18, .57, 1.15][i - 3] * amount * sweep(t - .09 * (i - 3))
    tail[i] = add(tail[i - 1], rotate(segment, angle))
  }
}

const restingSlopes = [-.36, -.94, -1.17, -.9, .18]

// 混合每段的角度，放下时尾尖仍能画弧。
function carryTail(p, time, high, lash, turn, { upright = 0, running = 0, beat = 0 } = {}) {
  const walk = p.travel[0]
  const path = p.tail
  const quiet = (1 - high) * (1 - lash) * (1 - running)
  // 拍爪时背线随重心前倾，带动竖尾。甩尾有自己的起拍点，日常摆动始终走仿真时钟。
  const lean = walk * clamp(Math.atan2(p.hip[1] - p.chest[1], p.chest[2] - p.hip[2]) - .15, -.22, .22)
  const balance = clamp((p.chest[0] - p.hip[0]) / 34, -.2, .2)
  const root = add(p.hip, [0, 8 - walk * 3 - 3 * upright, -12])
  p.tail = [mix(root, path[0], running)]
  for (let j = 0; j < 5; j++) {
    const u = (j + 1) / 5
    const t = time - u * .24
    const sweep = lash * tailBeat(t - beat)
    const down = restingSlopes[j] + .3 * walk
    const up = (walk ? [.46, 1.08, 2.16, 3, 3.6] : [.54, 1.15, 1.81, 2.79, 3.29])[j]
    const curl = down + high * (up - down) + (.045 + .22 * u ** 4) * (1 - .88 * quiet) * sin(3.5 * t - 2 * u)
    const straight = [.54, 1.26, 1.56, 1.58, 1.73][j] + lean * (1 + .8 * u) + .055 * sin(6 * t) + .17 * u ** 6 * sin(10 * t)
    const angle = curl + upright * (straight - curl) + (.52 - u * .63) * Math.abs(sweep)
    const sway = (.14 - .11 * quiet + .13 * walk) * sin(2.7 * t - 2 * u) + .36 * turn
      + (.85 + .46 * u) * sweep + (1 - high) * (.14 + (.63 - .56 * quiet) * u ** 4)
    const length = 13.6, reach = length * cos(angle)
    let segment = [-reach * sin(sway), length * sin(angle), -reach * cos(sway)]
    // 站立时尾根稍向侧方让开，尾梢竖在耳后。走跑中靠尾巴平衡身体。
    const tilt = upright * (walk ? balance : [.74, .58, .25, .08, 0][j])
    if (tilt) segment = roll(segment, tilt)
    // 混合方向、保留段长，避免下垂与竖直取中点时尾尖缩回身体。
    if (running) {
      const along = difference(path[j + 1], path[j])
      segment = scaleBy(unit(mix(segment, along, running)), length)
    }
    const point = add(p.tail[j], segment)
    point[1] = max(point[1], 6.6)
    p.tail.push(point)
  }
}

// 耳朵先转向声源，瞳孔先行，头跟上后保持注视，再由视线带头回正。
function listen(p, time, strength = 1) {
  const t = time % 14.8
  const glance = delay => hold(t - delay, .96, 1.1, 3.18, 3.52)
    - .88 * hold(t - delay, 5.96, 6.14, 8.36, 8.77)
    + .55 * hold(t - delay, 11.37, 11.55, 12.95, 13.3)
  const look = glance(0), turn = glance(.095)
  const height = delay => .74 * hold(t - delay, 1, 1.25, 3, 3.4)
    - .92 * hold(t - delay, 6.02, 6.29, 8.32, 8.75)
    + .96 * hold(t - delay, 11.25, 11.55, 12.85, 13.25)
  const lift = height(.12)
  p.ears[1] += .95 * hold(t, .82, .93, 1.09, 1.34)
  p.ears[0] += .93 * hold(t, 5.82, 5.94, 6.14, 6.49)
  p.pupils = [1.85 * look - .82 * turn, 1.63 * height(0) - .68 * lift]
  p.expression[1] += .55 * Math.abs(look) * (1 - p.expression[0]) * (1 - p.expression[1])
  const nod = p.loaf[0] ? -.12 : -.075
  aimFromNeck(p, strength * .65 * turn, nod - strength * .43 * lift, -strength * .11 * glance(.2))
  return ease(Math.abs(look), 0, .5)
}

// 鼠标相对头心的距离用模型单位表示。先动眼，再从颈部转头，静止后交还待机动作。
class IdleGaze {
  last = -Infinity

  clear() { this.last = -Infinity }

  notice(time, dx, dy) {
    if (time - this.last > 1.65) this.start = time
    this.last = time
    this.pan = Math.atan2(dx, 79)
    this.nod = Math.atan2(dy, Math.hypot(79, dx * .55))
  }

  apply(p, time, angle, elevation) {
    const age = time - this.last
    if (age >= 1.65) return
    // 背向镜头时不强迫脖子绕过肩膀。
    const facing = Math.atan2(sin(angle), cos(angle))
    const weight = (1 - ease(age, 1.04, 1.65)) * (1 - ease(Math.abs(facing), 1.85, 2.7))
    const pan = clamp(this.pan - facing, -1.08, 1.08)
    const nod = clamp(this.nod - elevation, -.55, .47)
    const t = time - this.start
    const turn = weight * ease(t, .065, .32)
    p.pupils = mix(p.pupils, [1.58 * pan, -3 * nod], weight * ease(t, 0, .08))
    aimFromNeck(p, ...mix(p.angles, [pan, nod, -.085 * pan], turn))
  }
}

// 慢慢提起，向下加速到触地。两拍之间留一段贴地时间。
function tailTap(t, rise, fall) {
  return ease(t, 0, rise) - clamp((t - rise) / fall, 0, 1) ** 2
}

function tailDoubleTap(t, happy = 0) {
  return (10 + 2 * happy) * tailTap(t, .37, .11)
    + (5 + 2 * happy) * tailTap(t - .77, .23, .085)
}

function seatedTail(p, time, happy, impatient, auto) {
  const t = time % 7.6
  const tap = tailDoubleTap(t - 2.06, happy)
  const slap = 9 * tailTap(time % 2.66 - 1.86, .24, .09)
  const lift = tap + (slap - tap) * impatient
  // 高度按爪垫所在平面和尾梢的粗细定。抬起时稍向外收，保持弧长。
  p.tail[4] = [-27, 6.2 + .29 * lift, 23]
  p.tail[5] = [-13.5 - .019 * lift ** 2, 5.87 + lift, 32.4 - .1 * lift]
  swayTip(p, t, .16 * (1 - impatient) * (1 - hold(t, 1.71, 2.05, 3.19, 3.59)))
  if (!impatient) return
  p.tail.forEach((point, i) => {
    const u = i / 5, beat = tailBeat(time - .18 * u)
    point[0] -= u ** 3 * impatient * ((auto ? 5 : 17) + 13 * beat)
    point[2] += u ** 2 * impatient * (6 - 10 * beat)
  })
}

moods.sit = moods.stand = moods.walk = (p, animator, turn, reaction) => {
  const { elapsed: time, mood } = animator
  const auto = mood === 'auto'
  const t = time % 12
  const angry = Number(mood === 'angry')
  const target = auto
    ? [hold(t, .6, 1.15, 3.15, 3.86), hold(t, 7.32, 7.96, 9.44, 10.23), 1 - hold(t, 3.09, 4.47, 10.38, 11.86), 0]
    : [Number(mood === 'happy'), Number(mood === 'impatient') || angry, Number(mood === 'happy'), angry]
  // 先混合抬尾角度和甩动幅度，再沿骨链展开，避免两种尾姿直接插值时缩短。
  const progress = animator.moodFrom ? smooth((animator.time - animator.moodStart) / .54) : 1
  animator.feeling = progress < 1 ? mix(animator.moodFrom, target, progress) : target
  const [happy, impatient, high, frown] = animator.feeling
  const sweep = tailBeat(time)
  const standing = animator.action === 'stand' && (!reaction || reaction.state === 'wait')
  const idle = idleSit(animator.action, reaction)
  const idleTime = reaction?.age ?? time
  if (idle) seatedTail(p, idleTime, happy, impatient, auto)
  else if (!p.seated[0]) {
    carryTail(p, time, high, impatient, turn, { upright: happy })
    if (standing || !reaction || reaction.walking || reaction.state === 'look') {
      swayTip(p, time, (1 - high) * (1 - impatient) * (1 - .46 * p.travel[0]))
    }
  }

  // 日常只自然眨眼。慢眯眼留给手选的开心表情，抚摸反应独立叠加。
  p.expression = [frown, .55 * happy - .3 * impatient - .37 * frown]
  const curious = idle || (standing && mood !== 'happy')
  const watching = curious && !p.pupils.some(Boolean) ? listen(p, idleTime) : 0
  const slow = (1 - watching) * hold(auto ? t : time % 4.8, 2.16, 2.285, 2.71, 2.93)
  if (mood === 'happy') p.squint[0] = slow
  p.angles[1] += .09 * impatient - .1 * happy * slow
  p.angles[2] += .07 * happy - .066 * sweep * impatient
  p.ears[0] += impatient * (.9 + .36 * sweep)
  p.ears[1] += impatient * (.9 - .36 * sweep)
}
