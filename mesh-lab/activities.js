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

activities.eat = time => {
  const p = controls('stand', time, 0, [0, 0], 0)
  const t = time % 5.15
  const bite = hold(t, .22, .82, 1.9, 2.29) + hold(t, 2.38, 2.77, 3.47, 4.05)
  const chew = .5 + .5 * cos(18 * t)
  const look = hold(t, 3.85, 4.12, 4.58, 5.14)
  p.dish = [1]
  p.head = [2 * sin(4 * time), 63 - bite * (22 + 3 * chew) + 5 * look, 40 + 9 * bite]
  p.chest = [0, 39 - bite * 7, 19]
  p.angles = [-.31 * look, .26 + .43 * bite + .1 * chew - .23 * look, -.11 * look]
  p.pupils = [-1.45 * look, -1.7 + 2 * look]
  p.travel = [1]
  p.squint = [hold(t, 1.46, 1.54, 1.8, 1.93) + hold(t, 3.31, 3.39, 3.5, 3.62)]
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
  const balance = upright * walk * clamp((p.chest[0] - p.hip[0]) / 34, -.2, .2)
  const root = add(p.hip, [0, 8 - walk * 3, -12])
  p.tail = [mix(root, path[0], running)]
  for (let j = 0; j < 5; j++) {
    const u = (j + 1) / 5
    const t = time - u * .24
    const sweep = lash * tailBeat(t - beat)
    const down = [-.36, -.94, -1.17, -.9, .18][j] + .3 * walk
    const up = (walk ? [.46, 1.08, 2.16, 3, 3.6] : [.54, 1.15, 1.81, 2.79, 3.29])[j]
    const curl = down + high * (up - down) + (.045 + .22 * u ** 4) * sin(3.5 * t - 2 * u)
    const straight = (j ? 1.54 : .57) + lean * (1 + .8 * u) + .055 * sin(6 * t) + .17 * u ** 6 * sin(10 * t)
    const angle = curl + upright * (straight - curl) + (.52 - u * .63) * Math.abs(sweep)
    const sway = (.14 + .13 * walk) * sin(2.7 * t - 2 * u) + .36 * turn
      + (.85 + .46 * u) * sweep + (1 - high) * (.14 + .63 * u ** 4)
    const length = 13.6, reach = length * cos(angle)
    let segment = [-reach * sin(sway), length * sin(angle), -reach * cos(sway)]
    if (balance) segment = roll(segment, balance)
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

moods.sit = moods.stand = moods.walk = (p, animator, turn) => {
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
    // 坐着时尾根仍绕在臀侧，只抬起末端。
    const raise = auto ? 0 : happy
    const lift = [[-3, 10, -20], [-24, 9, -21], [-37, 12, -14], [-43, 25, -8], [-43, 40, -5], [-35, 47, 1]]
    p.tail = p.tail.map((v, i) => {
      const u = i / 5
      const beat = tailBeat(time - .18 * u)
      const tip = mix(v, lift[i], raise)
      tip[0] -= u ** 3 * (impatient * ((auto ? 5 : 17) + 13 * beat) + 4 * raise * sin(4 * time))
      tip[1] += u ** 4 * (raise * 4 * sin(time * 4 - 1) + impatient * 11 * Math.abs(beat))
      tip[2] += u ** 2 * (impatient * (6 - 10 * beat) + raise * 5 * sin(3 * time - 2 * u))
      return tip
    })
  } else carryTail(p, time, high, impatient, turn)

  // 眼睛、耳朵与尾尖有各自的节拍。
  const slow = hold(auto ? t : time % 4.8, 2.16, 2.285, 2.71, 2.93)
  p.squint[0] = (.19 + .81 * happy) * slow * (1 - impatient)
  p.expression = [frown, .55 * happy - .3 * impatient - .37 * frown]
  p.angles[1] += .09 * impatient - .1 * happy * slow
  p.angles[2] += .07 * happy - .066 * sweep * impatient
  p.ears[0] += impatient * (.9 + .36 * sweep)
  p.ears[1] += impatient * (.9 - .36 * sweep)
}
