// 生活动作沿用站姿、坐姿的关节和 IK。目标中保留一段静止，让下一次小动作有起点。
activities.sleep = time => {
  const p = controls('sit', time, 0, [0, 0], 0)
  const breath = sin(2.1 * time)
  const curl = ease(time, .12, 1.22)
  const settle = ease(time, .28, 1.36)
  // 臀部横卧，胸口回向前掌。面颊枕在并拢的前爪上，尾尖围到鼻子前。
  const sink = ease(time, .84, 1.54)
  const hip = [-18 - 2 * sink, 19.5 - 3.6 * sink, -7]
  const chest = [14, 20 - 3.1 * sink + breath * .38, 1]
  p.hip = mix(p.hip, hip, curl)
  p.chest = mix(p.chest, chest, curl)
  p.head = mix(p.head, [12, 27 - 1.7 * sink + .32 * breath, 25], settle)
  p.angles = [-.89 * settle, .28 * settle, -.32 * settle]
  p.rest = [curl]
  // 睡着后一直闭眼。两耳和尾尖各自计时，轻拍时只有最末两节离地。
  p.squint = [ease(time, .92, 1.085)]
  p.ears = [.74 * hold(time % 13.8, 4.24, 4.32, 4.36, 4.57), .55 * hold(time % 10.9, 9.48, 9.56, 9.61, 9.82)]
  const t = time % 17.8
  const tap = hold(t, 6.6, 6.96, 7.01, 7.18) - .18 * hold(t, 7.1, 7.18, 7.22, 7.46)
  p.tail = [add(hip, [-8, -2, -2]), [-36, 11, -6], [-36, 7.1, 10], [-24, 6.8, 21],
    [-9, 6.65 + 1.4 * tap, 32 + 1.6 * tap], [8 - 4 * tap, 7.6 + 5.8 * tap, 37 + 4.5 * tap]]
    .map((v, i) => mix(p.tail[i], v, ease(time, .12 + .07 * i, 1.12 + .07 * i)))
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    fore[0] = mix(fore[0], [11 + side * 7, chest[1] + 4.8, 10], curl)
    fore[1] = mix(fore[1], [12 + side * 6, 6.5, 22 - side * 2], ease(time, 0, .81))
    fore[2] = mix(fore[2], [-4, -.25, 4], curl)
    const hipOffset = yaw([side * 9.5, -1, 0], sleepingHipYaw)
    const ankleOffset = yaw([side * 9.2 - 7, 7.2 - hip[1], 13.5], sleepingHipYaw)
    hind[0] = mix(hind[0], add(hip, hipOffset), curl)
    hind[1] = mix(hind[1], add(hip, ankleOffset), curl)
    hind[2] = mix(hind[2], yaw([0, 1, -12], sleepingHipYaw), curl)
    hind[3] = mix(hind[3], yaw([0, -.5, 6], sleepingHipYaw), curl)
  }
  return p
}

// 先侧躺，再用后腿带动骨盆翻开。爪子在随躯干滚转的局部空间里收腕、蹬腿。
activities.belly = time => {
  const t = time % 7.6
  const p = controls('stand', 0, 0, [0, 0], 0)
  const low = hold(t, .06, .79, 6.55, 7.34)
  const back = hold(t, .4, 1.27, 5.9, 6.8)
  const rock = sin(4.6 * t) * (hold(t, 1.08, 1.56, 2.31, 3.06) + hold(t, 3.7, 4.3, 5.2, 5.95))
  const hips = -2.76 * hold(t, .48, 1.45, 5.78, 6.7) + .23 * rock
  const ribs = -2.18 * back + .16 * rock
  p.recline = [low, hips, ribs]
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
    fore[0] = mix(fore[0], add(p.chest, [side * 10, -2, 2]), low)
    const curl = hold(t, .58, 1.19, 6.16, 6.66)
    fore[1] = mix(fore[1], [side * (13 - 2 * reach), 7 - 13 * curl - 6 * reach, 18 + side + 4 * reach], low)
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

// 在 IK 前对称翻转控制点，交换左右肢链。领巾仍按实际颈骨绑定。
function mirrorBelly(p) {
  for (const v of [p.hip, p.chest, p.head, p.angles, p.pupils, ...p.foreL, ...p.foreR, ...p.hindL, ...p.hindR, ...p.tail]) {
    v[0] *= -1
  }
  p.angles[2] *= -1
  p.recline[1] *= -1
  p.recline[2] *= -1
  p.ears.reverse()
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
  const curl = press * ease(Math.abs(p.recline[2]), .8, 1.9)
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
  const p = activities.sleep(time + 2)
  const { t, released, alternate } = touchAt('dream', time)
  if (t >= 0) petResting(p, t, released, alternate ? .9 : -.9, true)
  return p
}

activities.rollover = time => {
  const { t, released } = touchAt('rollover', time)
  const sit = controls('sit', time, 0, [0, 0], 0)
  if (t < 0) return sit
  if (released > 7.34) {
    changeStance(sit, activities.belly(7.34), false, released - 7.34)
    return sit
  }
  petHead(sit, min(t, rollAfter), 0, .8, false, time)
  if (!released) return sit
  const p = activities.belly(released)
  if (released < 1.55) petResting(p, t, released, .8, false)
  if (released < .85) p.squint[0] = 1
  if (released < .84) blendControls(p, sit, ease(released, 0, .84))
  return p
}

activities.rub = time => {
  // 保持在翻身后的仰卧段，让交替蹬腿和收腕完全由抚摸驱动。
  const p = activities.belly(5.5)
  const { t, released, alternate } = touchAt('rub', time)
  if (t >= 0) petResting(p, t, released, alternate ? -.76 : .76, false)
  return p
}

// 以趾垫为支点抬腕、提踵，再由 IK 解出逐渐伸直的肘和膝。
function riseOnToes(leg, length, amount) {
  const pad = leg.at(-1)
  const from = scaleBy(unit(pad), length)
  const to = pitch(from, .36 * amount)
  leg[1] = add(leg[1], difference(from, to))
  leg[leg.length - 1] = to
}

const archDuration = 4.25
activities.arch = time => {
  const t = time % archDuration
  const p = controls('stand', time, 0, [0, 0], 0)
  const hips = hold(t, .27, 1.11, 2.49, 3.58)
  const lift = hold(t, .36, 1.2, 2.4, 3.54)
  const arch = hold(t, .53, 1.43, 2.25, 3.4)
  const reach = hold(t, .32, 1.32, 2.46, 3.72)
  // 肩髋先撑起身体。腰背弯到最高时再补一点高度，抵消胸口和臀部向下翻的幅度。
  const support = arch * arch
  p.hip = [0, 40.5 + 6 * hips + 6.5 * support, -21 + hips]
  p.chest = [0, 41 + 5 * lift + 6 * support, 19 - 2 * lift]
  p.spine[0] = (10.3 + .15 * sin(t * 4)) * arch
  p.arch[0] = reach
  // 头沿颈部的弧线探出，肩膀升起时下巴仍然离地。
  p.head = add(p.chest, pitch([0, 38.3 + 4 * reach, 7 * (1 - reach)], 1.58 * reach))
  p.angles = [-.42 * reach, -.075 + .32 * reach, .08 * reach]
  p.pupils = [-1.25 * reach, -.94 * reach]
  p.squint[0] = hold(t, .97, 1.12, 1.83, 2.13)
  p.ears = [.47 * arch, .28 * arch]
  p.cloth = [8 * reach, -5.5 * reach]
  for (const side of [-1, 1]) {
    const fore = side < 0 ? p.foreL : p.foreR
    const hind = side < 0 ? p.hindL : p.hindR
    riseOnToes(fore, frontPawLength, lift)
    riseOnToes(hind, hindPawLength, hips)
    fore[0] = add(p.chest, [side * 11, .65 - 3.5 * lift - 6 * support, 5.35 * lift])
    hind[0] = add(p.hip, [side * (12.5 + 2 * hips), -4.5 * support, -11 * hips])
    hind[2] = mix(hind[2], [0, 12, 1.35], hips)
  }
  // 从尾根逐段松开原有的弯钩。直接插值两条曲线的坐标会让尾尖穿过尾根。
  const start = p.tail
  p.tail = [add(p.hip, [0, 8, -11 - 3 * hips])]
  for (const [i, slope] of [1.02, .31, -.73, -1.53, -1.87].entries()) {
    const v = difference(start[i + 1], start[i])
    const curl = Math.atan2(v[1], -v[2]) + (v[1] < 0 ? TAU : 0)
    const open = hold(t - .085 * i, .38, 1.19, 2.44, 3.61)
    const angle = curl + (slope - curl + .026 * i * sin(3.6 * t - .65 * i)) * open
    const length = Math.hypot(v[1], v[2]) * (1 - open) + 14.3 * open
    const sway = v[0] * (1 - open) + 1.5 * sin(3 * t - .56 * i) * open
    p.tail.push(add(p.tail[i], [sway, length * sin(angle), -length * cos(angle)]))
  }
  return p
}

// 把重心交给另一侧臀部和两只前掌。右后腿绕到外侧，再向耳根挠两阵。
const scratchDuration = 4.5
activities.scratch = time => {
  const t = time % scratchDuration
  const p = controls('sit', time, 0, [0, 0], 0)
  const shift = hold(t, .08, .56, 3.6, 4.28)
  const lean = hold(t, .29, .94, 3.41, 4.08)
  const lift = hold(t, .43, 1.03, 3.29, 3.91)
  const burst = hold(t, .97, 1.13, 1.97, 2.12) + hold(t, 2.28, 2.44, 3.11, 3.26)
  const phase = 26 * t + .54 * sin(6.6 * t)
  const scratch = sin(phase) * burst
  p.hip[0] -= 4 * shift
  p.chest = add(p.chest, [-4.8 * shift, -7.1 * lean, 3 * lean])
  p.head = mix(p.head, [4.5 + scratch * .68, 55 - .85 * scratch, 15], lean)
  p.angles = [.22 * lean, -.075 + .23 * lean, -.83 * lean + .044 * scratch]
  p.cloth = [-4 * lean, -14 * lean]
  p.squint[0] = hold(t, .74, .89, 2.04, 2.19) + hold(t, 2.27, 2.4, 3.33, 3.54)
  p.ears[1] += .48 * lean + .48 * burst * (.5 + .5 * sin(phase - .66))
  p.ears[0] += .76 * hold(t, 3.68, 3.76, 3.82, 4)
  for (const limb of [p.foreL, p.foreR]) {
    limb[0] = add(limb[0], [-4.8 * shift, -7.1 * lean, 2 * lean])
  }
  p.hindL[0][0] -= 4 * shift
  const leg = p.hindR
  leg[0] = add(leg[0], [2 * shift, 1.6 * shift, 3 * shift])
  const clear = sin(Math.PI * lift)
  leg[1] = mix(leg[1], [42 - 1.5 * scratch, 44 + 3.2 * scratch, -2.9 + 1.3 * cos(phase) * burst], lift)
  leg[1][0] += 10 * clear
  leg[2] = mix(leg[2], [1, -10, -5], lift)
  leg[3] = mix(leg[3], [-3, 5, 1.5], lift)
  return p
}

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
  p.lift = [lift]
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
function turningPose(control, { delta, gaze }, t) {
  const count = Math.ceil(Math.abs(delta) / 1.15)
  const phaseLag = .13, swing = .425
  const facing = (time, front) => delta * ease(time, front ? 0 : phaseLag, front ? 1 - phaseLag : 1)
  const shoulder = facing(t, true), pelvis = facing(t, false)
  const center = (shoulder + pelvis) * .5, bend = (shoulder - pelvis) * .5
  const load = sin(Math.PI * t) ** 2 * min(1, Math.abs(delta))
  const target = 1.05 * Math.tanh((delta - shoulder + control.angles[0] * ease(t, .06, .4)) / 1.05)
  const lead = gaze + (target - gaze) * ease(t, 0, .25)
  const p = { ...control }
  p.chest = yaw(control.chest, .81 * bend)
  p.hip = yaw(control.hip, -.64 * bend)
  p.chest[1] -= 4 * load
  p.hip[1] -= 2 * load
  p.spine = [control.spine[0] + 2.4 * load]
  const stretch = load * (1 - control.travel[0])
  const neck = add(difference(control.head, control.chest), [0, -3 * stretch, 8 * stretch])
  p.head = add(p.chest, yaw(neck, bend + .58 * (lead - control.angles[0])))
  p.angles = [lead + bend, control.angles[1] + .07 * load, control.angles[2] - .09 * lead * ease(t, 0, .2) - .26 * bend]
  p.pupils = [lead * 1.7, control.pupils[1] - .45 * load]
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
      p[key][1][1] += (front ? 8 : 5.6) * lift
      if (front) {
        // 抬爪时收腕，肩胛顺着前掌的落点滑动。
        p[key][2] = pitch(p[key][2], .53 * lift * (1 - step))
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

// 混合每段的角度，放下时尾尖仍能画弧。
function carryTail(p, time, high, lash, turn, { upright = 0, running = 0, beat = 0 } = {}) {
  const walk = p.travel[0]
  const path = p.tail
  // 拍爪时背线随重心前倾，带动竖尾。甩尾有自己的起拍点，日常摆动始终走仿真时钟。
  const lean = walk * clamp(Math.atan2(p.hip[1] - p.chest[1], p.chest[2] - p.hip[2]) - .15, -.22, .22)
  const balance = clamp((p.chest[0] - p.hip[0]) / 34, -.2, .2)
  const root = add(p.hip, [0, 8 - walk * 3 - 3 * upright, -12])
  p.tail = [mix(root, path[0], running)]
  for (let j = 0; j < 5; j++) {
    const u = (j + 1) / 5
    const t = time - u * .24
    const sweep = lash * tailBeat(t - beat)
    const down = [-.36, -.94, -1.17, -.9, .18][j] + .3 * walk
    const up = (walk ? [.46, 1.08, 2.16, 3, 3.6] : [.54, 1.15, 1.81, 2.79, 3.29])[j]
    const curl = down + high * (up - down) + (.045 + .22 * u ** 4) * sin(3.5 * t - 2 * u)
    const straight = [.54, 1.26, 1.56, 1.58, 1.73][j] + lean * (1 + .8 * u) + .055 * sin(6 * t) + .17 * u ** 6 * sin(10 * t)
    const angle = curl + upright * (straight - curl) + (.52 - u * .63) * Math.abs(sweep)
    const sway = (.14 + .13 * walk) * sin(2.7 * t - 2 * u) + .36 * turn
      + (.85 + .46 * u) * sweep + (1 - high) * (.14 + .63 * u ** 4)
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

// 一只耳朵先转，眼睛先于头部找到方向，停一下再缓缓回正。
function listen(p, time) {
  const t = time % 14.8
  const glance = delay => hold(t - delay, .96, 1.10, 1.88, 2.47)
    - .82 * hold(t - delay, 5.18, 5.36, 6.67, 7.29)
    + .48 * hold(t - delay, 11.37, 11.58, 11.97, 12.46)
  const turn = glance(.085), look = glance(0)
  p.ears[1] += .95 * hold(t, .82, .93, 1.09, 1.34)
  p.ears[0] += .93 * hold(t, 5.05, 5.16, 5.36, 5.71)
  p.pupils = [1.83 * look, .53 * look]
  p.expression[1] += .55 * Math.abs(look) * (1 - p.expression[0]) * (1 - p.expression[1])
  p.angles[0] += .66 * turn
  p.angles[1] -= .12 * turn
  p.angles[2] -= .13 * glance(.2)
  p.head = add(p.head, [2.35 * turn, .72 * Math.abs(turn), -.92 * turn * turn])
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
  if (p.seated[0]) {
    // 坐姿的尾巴始终绕在爪前。开心时轻拍尾尖，烦躁时左右扫地。
    p.tail.forEach((point, i) => {
      const u = i / 5, beat = tailBeat(time - .18 * u)
      point[0] -= u ** 3 * impatient * ((auto ? 5 : 17) + 13 * beat)
      point[1] += u ** 4 * (happy * 2 * (1 + sin(4 * time)) + impatient * 6 * Math.abs(beat))
      point[2] += u ** 2 * impatient * (6 - 10 * beat)
    })
  } else carryTail(p, time, high, impatient, turn, { upright: happy })

  // 眼睛、耳朵与尾尖有各自的节拍。
  const slow = hold(auto ? t : time % 4.8, 2.16, 2.285, 2.71, 2.93)
  p.squint[0] = (.19 + .81 * happy) * slow * (1 - impatient)
  p.expression = [frown, .55 * happy - .3 * impatient - .37 * frown]
  p.angles[1] += .09 * impatient - .1 * happy * slow
  p.angles[2] += .07 * happy - .066 * sweep * impatient
  p.ears[0] += impatient * (.9 + .36 * sweep)
  p.ears[1] += impatient * (.9 - .36 * sweep)
  if (p.seated[0] && !p.pupils.some(Boolean) && (!reaction || reaction.state === 'wait')) listen(p, time)
}
