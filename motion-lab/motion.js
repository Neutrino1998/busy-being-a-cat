const smooth = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }
const ease = (t, start, end) => smooth((t - start) / (end - start))
const hold = (t, a, b, c, d) => ease(t, a, b) - ease(t, c, d)
const cycle = p => p - Math.floor(p)

// 控制轨迹和反解骨架共用相同的尺寸。
const neckLength = 35, frontPawLength = 6, hindPawLength = 5.8
const frontSegments = [17.2, 19.4], hindSegments = [16.3, 17.5]
const sleepingHipYaw = .78

// 支撑期以恒速把脚送向身后，摆动期先折腕再蹬伸。前后掌的着地时刻错开。
const walkHz = 1.18, runHz = 2.38
const walkStep = 54, runStep = 164
function stride(phase, side, front, running) {
  const stamp = running ? (front ? 0 : .485) + (side > 0 ? .087 : 0)
    : (front ? .195 : 0) + (side > 0 ? .5 : 0)
  const t = cycle(phase - stamp)
  const contact = running ? .275 : .62
  const swing = max(0, (t - contact) / (1 - contact))
  const lift = sin(Math.PI * swing)
  const reach = (running ? runStep : walkStep) * contact / 2
  const z = t < contact ? reach * (1 - 2 * t / contact)
    : reach * (2 * smooth(swing) - 1) - (running ? 10 : 3.4) * sin(TAU * swing)
  // 掌先离地，脚腕收进胸下，到前伸时已经逐渐打开。
  const fold = lift * (1 - ease(swing, .33, .86))
  const y = (running ? (front ? 17 - 2 * side : 13) : (front ? 9 : 7)) * lift * (1.15 - .33 * swing)
  const lead = running ? (front ? 7 + 5 * side : 3 - 3 * side) : 0
  const x = side * (front ? 10 - 2.6 * lift : 12 + 2.5 * lift)
  const curl = front ? .12 + 2.08 * fold : .08 + 1.42 * fold
  const length = front ? frontPawLength : hindPawLength
  const paw = scaleBy(unit([front ? side * .20 : 0, -sin(curl), cos(curl)]), length)
  const pad = [x + paw[0], length + y, z + lead + (front ? 24.8 : -21.2)]
  return { point: difference(pad, paw), paw, fold, load: sin(Math.PI * min(1, t / contact)), lift }
}

// 两次快拍，收腕悬停，再按住。只让爪垫穿过目标的时刻触发光圈。
function batting(time) {
  const t = time % 3.45
  const swipe = hold(t, .11, .225, .285, .405) + hold(t, .405, .49, .555, .715)
    + hold(t, .86, 1.01, 1.22, 1.39)
  const raised = hold(t, 0, .115, 1.33, 1.59)
  return { swipe, raised, hover: raised * (1 - swipe), peek: hold(t, 1.48, 1.92, 2.43, 2.92) }
}

const tapPoint = side => [side * 11, 5.5, 65]

const difference = (a, b) => a.map((x, i) => x - b[i])
const scaleBy = (v, s) => v.map(x => x * s)
const unit = v => scaleBy(v, 1 / max(.00001, Math.hypot(...v)))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// 两个定长骨段的交点在一个圆上。余弦定理求圆心，弯曲方向决定肘或膝在哪一侧。
function jointChain(root, tip, bend, [upper, lower]) {
  const delta = difference(tip, root)
  const axis = unit(delta)
  const distance = clamp(Math.hypot(...delta), Math.abs(upper - lower) + .1, upper + lower - .12)
  const start = difference(tip, scaleBy(axis, distance))
  const along = (distance * distance + upper * upper - lower * lower) / (2 * distance)
  const height = Math.sqrt(max(0, upper * upper - along * along))
  const radial = unit(difference(bend, scaleBy(axis, dot(bend, axis))))
  const joint = add(add(start, scaleBy(axis, along)), scaleBy(radial, height))
  return [start, joint, tip]
}

// 弹簧只跟随控制点。每帧最后解骨架，避免肘、腕各自过冲改变骨长。
function solvePose(control, previous) {
  const p = { ...control }
  // 头的惯性决定朝向，走跑时头心始终在以胸口为圆心的同一段弧上。
  const travel = clamp(p.travel[0], 0, 1)
  const neck = scaleBy(unit(difference(p.head, p.chest)), neckLength)
  p.head = mix(p.head, add(p.chest, neck), travel)
  // 翻到侧面时，沿地面法线收起下面那只爪子。在解肘膝之前修正，保证骨长不变。
  function clearFloor(point, pad, root, twist) {
    if (!twist) return point
    const up = [sin(twist), cos(twist), 0]
    const height = root[1] + dot(up, difference(point, root)) + min(0, dot(up, pad))
    return add(point, scaleBy(up, max(0, 5.6 - height)))
  }
  for (const side of [-1, 1]) {
    const front = side < 0 ? 'foreL' : 'foreR', back = side < 0 ? 'hindL' : 'hindR'
    const [shoulder, wristGoal, paw] = control[front]
    const frontPad = scaleBy(unit(paw), frontPawLength)
    const wrist = clearFloor(wristGoal, frontPad, p.chest, p.recline[2])
    const up = clamp(p.lift[side > 0 ? 0 : 1], 0, 1)
    const pole = mix([side * (.08 + .16 * p.seated[0]), -.24, -1], [side * .1, -1, .22], up)
    p[front] = jointChain(shoulder, wrist, pole, frontSegments)
    p[front].push(add(wrist, frontPad))
    const [thigh, ankleGoal, heel, toe] = control[back]
    const backPad = scaleBy(unit(toe), hindPawLength)
    const ankle = clearFloor(ankleGoal, backPad, p.hip, p.recline[1])
    const hock = add(ankle, scaleBy(unit(heel), 12))
    // 坐下时膝向前，跗部贴地向后。蜷睡时两膝随骨盆一起转向。
    const knee = yaw([side * .07, -.18, 1], sleepingHipYaw * p.rest[0])
    p[back] = jointChain(thigh, hock, knee, hindSegments)
    p[back].push(ankle, add(ankle, backPad))
  }
  // 转台的小球只沿前后轴滚动。按阻尼和 IK 算完后的实际爪垫位置留出球面。
  const [x, z, radius] = p.toy
  if (radius > .1) {
    const [px, py, pz] = p.foreL.at(-1)
    const gap = (radius + pawRadius) ** 2 - (px - x) ** 2 - (py - radius) ** 2
    // 收爪时球继续向前滚，不能被弹簧的回摆带回来。
    const last = previous && p.lift[1] > .1 ? previous.toy[1] : z
    p.toy = [x, max(z, last, gap > 0 ? pz + Math.sqrt(gap) : z), radius]
  }
  return p
}

const activities = {}, moods = {}
const idleSit = (action, reaction) => action === 'sit' && moods.sit && (!reaction || reaction.state === 'wait')

// 颈部支点在头心下方、略靠后。换朝向时保留这个点，让下巴、耳朵和头心一起走弧线。
function aimFromNeck(p, pan, nod, tilt) {
  const arm = ([y, x, z]) => yaw(pitch(roll([0, 18, 4], z), x), y)
  const angles = [pan, nod, tilt]
  p.head = add(p.head, difference(arm(angles), arm(p.angles)))
  p.angles = angles
}

// 每一组目标都在猫身上定义，只有换动作才重置本地时间。
function controls(action, time, phase, look, turn, focus, reaction) {
  if (activities[action]) return activities[action](time, look, reaction)
  const greeting = action === 'wave', stretch = action === 'stretch'
  const run = action === 'run', moving = action === 'walk' || run
  const tap = action === 'tap', stand = action === 'stand' || tap
  const upright = stand || moving || stretch
  const t = time % 3.35, s = time % 4.4
  const raise = greeting ? hold(t, .25, .93, 2.13, 2.87) : 0
  const wave = raise * sin(TAU * (t - .93) / .56) * hold(t, .88, 1.05, 1.84, 2.12)
  const lean = greeting ? hold(t, 0, .37, 2.66, 3.13) : 0
  const load = lean * (1 - raise)
  const stretchOut = stretch ? hold(s, .16, 1.05, 3.24, 4.18) : 0
  const bow = stretch ? hold(s, .56, 1.64, 2.86, 3.86) : 0
  const beat = TAU * phase, breath = sin(time * 2.5)
  const idle = time % 7.6
  const glance = u => hold(u, .72, .94, 1.7, 2.14) - hold(u, 4.24, 4.56, 5.5, 5.86)
  // 网格版待机有自己的侧耳和转头节奏。
  const idlePose = action === 'sit' || action === 'stand'
  const listening = idlePose && moods.sit
  const curious = idlePose && !listening && !look[0] && !look[1]
  const gaze = curious ? glance(idle) : look[0]
  const follow = curious ? glance(idle - .14) : look[0]
  const tilt = curious ? hold(idle, 1, 1.52, 2.08, 2.72) : 0
  const flick = hold(idle, 3.12, 3.2, 3.23, 3.41) + .55 * hold(idle, 3.48, 3.56, 3.58, 3.72)
  // 坐姿衍生动作的基础尾姿。网格版端坐另有随情绪变化的拍地节奏。
  const tip = 8 * hold(idle, 2.68, 3.02, 3.06, 3.19) + 4 * hold(idle, 3.26, 3.43, 3.46, 3.58)
  const pose = {
    hip: [-2 * lean, 20, -9],
    seated: [upright ? 0 : 1],
    chest: [-3.6 * lean, 44 + .65 * breath - 2.3 * load, 1 + 1.8 * load],
    spine: [0],
    travel: [moving ? 1 : 0],
    keepTailLength: [moving || tap ? 1 : 0],
    head: [1.8 * follow - 2 * lean, 78 + .84 * breath + 1.3 * raise - 2 * load, 4 + 1.6 * load],
    angles: [.085 * follow, -.075 - look[1] * .09, .105 * tilt + .075 * raise - .045 * follow],
    pupils: [gaze * 1.55, look[1] * 1.4 + .5 * tilt],
    ears: [flick, listening ? 0 : .85 * hold(idle, 5.16, 5.25, 5.28, 5.49)],
    cloth: [.55 * breath, 0],
    lift: [raise, 0], // 右、左前爪各自的抬肘权重。
    toy: [-12, 76, 0],
    bow: [bow], arch: [0], loaf: [0],
    tongue: [0], dish: [0], rest: [0, 0], recline: [0, 0, 0, 0],
    expression: [0, 0],
    squint: [stretch ? hold(s, 1.98, 2.115, 2.72, 2.91) : 0],
    tail: [[-3, 11, -18], [-22, 8, -23], [-33, 7.2, -12], [-35, 7.4, 8], [-27, 7 + .32 * tip, 23], [-13.5 + .7 * breath, 6.6 + tip, 32.4 - .12 * tip]],
  }
  if (upright) {
    const gather = .5 + .5 * cos(beat - 2.67)
    const bob = run ? -3.1 * cos(2 * beat - 2.4) : -1.35 * cos(2 * beat + 1.3)
    const twist = sin(beat - .46)
    if (stand) {
      pose.hip = [0, 40.5, -21]
      pose.chest = [0, 41 + .55 * breath, 19]
      pose.head = [1.2 * follow, 79.3 + .7 * breath, 26]
    } else if (stretch) {
      pose.hip = [0, 41 + 10.1 * bow, -21 - 3 * bow]
      pose.chest = [0, 41 - 21 * bow, 17 + 5 * stretchOut]
      pose.head = [-2, 80 - 39 * bow, 25 + 10 * stretchOut]
      pose.angles = [-.13 - .51 * bow + .18 * look[0], -.075 + .12 * bow, .12 * bow]
      pose.spine[0] = -4 * bow
    } else {
      // 胸廓和骨盆分别起伏。奔跑收腿时腰部拱起，胸廓仍有自己的长度。
      const pitch = run ? 5.8 * cos(beat - .88) : 0
      pose.hip = [2.1 * twist, 40.3 + (run ? bob : -.76 * bob) + pitch, -22 + (run ? 13 * gather - 4 : 0)]
      pose.chest = [-1.8 * twist, 40 + bob - pitch, 21 + (run ? 3 - 8 * gather : 0)]
      pose.spine[0] = run ? 11 * gather - 1.8 : 1.2 - .64 * bob
      // 肩部承重后先下沉，颈部抵消一部分垂直运动。头部保留延迟和视线。
      const rise = run ? 22.6 + 2.5 * cos(2 * beat + .25) - 3.2 * cos(beat - 1.34)
        : 28.5 - 1.1 * cos(2 * beat + .62) + 1.1 * sin(time * 2.1)
      const dy = rise - bob + pitch
      const reach = Math.sqrt(max(0, neckLength ** 2 - dy ** 2))
      pose.head = [-.82 * sin(beat - .8), pose.chest[1] + dy, pose.chest[2] + reach]
      const nod = run ? -.075 * sin(beat + .6) : .035 * cos(2 * beat + .16)
      pose.angles = [.12 * look[0] + .012 * twist, -.04 + nod - .07 * look[1], .019 * twist]
      pose.ears = [flick + .36 * gather * run, .28 * gather * run]
    }
    // 跑步每个腾空周期回摆一次，前脚落地时布尾还在向上。弹簧负责滞后和刹停后的回落。
    if (run) pose.cloth = [3.4 + 6.4 * sin(beat - 1.75), -15 - 4 * sin(beat - 1)]
    else if (!stand) pose.cloth = [moving ? 2 * sin(2 * beat - .7) : -1, -5]
    // 站立尾尖向前卷，让斜侧面也能看清弯钩。
    const arch = stand
      ? [[0, 8, -11], [-2, 20, -26], [-1, 34, -31], [1, 46, -24], [-4, 51, -9], [-13, 47, 2]]
      : [[0, 8, -11], [2, 20, -23], [4, 33, -27], [3, 44, -23], [-5, 50, -15], [-13, 48, -9]]
    if (stretch) {
      // 混合每一节的朝向，尾尖比尾根迟一拍拉直，弯钩打开时尾巴不会缩短。
      pose.tail = [add(pose.hip, [0, 7, -10])]
      for (const [i, curl] of [.84, 1.29, 1.91, 2.52, 3.36].entries()) {
        const u = (i + 1) / 5
        const extend = ease(s, .31 + .43 * u, 1.22 + .42 * u) - ease(s, 2.96 + .24 * u, 4.02 + .27 * u)
        const reach = .74 + .24 * u + .04 * sin(4 * time - 2 * u)
        const slope = curl + (reach - curl) * extend
        pose.tail.push(add(pose.tail[i], [1.2 * sin(time * 3 - 2 * u), 13.2 * sin(slope), -13.2 * cos(slope)]))
      }
    } else pose.tail = arch.map(([x, y, z], i) => {
      const u = i / 5, ripple = sin(time * 3.2 - u * 3.1)
      const sway = ((stand ? 3 : 5.6) * ripple - 16 * turn) * u
        + (stand ? (6 * u - 9 * sin(Math.PI * u)) * hold(idle, 1.3, 3.4, 4.4, 6.9) : 0)
      return add(pose.hip, run ? [sway - 13 * u * u, 5 + u * (7 + 9 * sin(beat - u * 2) + 4 * ripple), -10 - 60 * u]
        : [x + sway, y + (stand ? 1 : 3) * ripple * u, z + (stand ? 1 : 3) * ripple * u])
    })
  }
  for (const side of [-1, 1]) {
    const right = side === 1
    const front = right ? 'foreR' : 'foreL', back = right ? 'hindR' : 'hindL'
    let shoulder = add(pose.chest, [side * 8.5, -2.2, right ? 12.5 : 11.5])
    let thigh = add(pose.hip, [side * 13, 1, -4])
    let wrist = [side * 6.65, 6.75, 17 - side * .55], ankle = [11.7 * side, 6.45, .6]
    let paw = [side * (upright ? 1.65 : .65), -.85, stand ? 3.8 : 6]
    let toe = [0, -.6, 7], kick = 0
    if (stand) {
      shoulder = add(pose.chest, [side * 11, .65, 0])
      thigh = add(pose.hip, [side * 12.5, 0, 0])
      wrist = [side * 10.05, 6.4, 20 - side]
      ankle = [side * 16.7, 6.5, -33.5 - side * 3.5]
      if (tap && side === focus?.paw) {
        const { swipe, raised, hover } = batting(time)
        const tapPaw = [0, -.85, Math.sqrt(frontPawLength ** 2 - .85 ** 2)]
        const ready = [side * (14 + 4 * sin(13 * time)), 21 + 3 * cos(8 * time), 42]
        wrist = mix(mix(wrist, ready, raised), difference(tapPoint(side), tapPaw), swipe)
        paw = mix(mix(paw, [side * .5, -4, 3], hover), tapPaw, swipe)
      }
    } else if (moving) {
      const fore = stride(phase, side, true, run), hind = stride(phase, side, false, run)
      // 肩胛沿胸廓滑动，摆动期前送，支撑期回收。
      const slide = (fore.point[2] - pose.chest[2]) * (run ? .39 : .41)
      shoulder = add(pose.chest, [side * (10.5 - 1.7 * fore.fold), -3.8 + 3.6 * fore.load - 1.7 * fore.lift, slide])
      thigh = add(pose.hip, [side * 12, -1.5 + hind.load, .22 * (hind.point[2] - pose.hip[2])])
      wrist = fore.point; ankle = hind.point
      paw = fore.paw
      toe = hind.paw
      kick = hind.fold
    } else if (stretch) {
      shoulder = add(pose.chest, [side * 10, -5, 0])
      const reach = hold(s, .27 + .1 * side, 1.12 + .1 * side, 3.25 - .1 * side, 4.06 - .1 * side)
      wrist = [side * 10, 6.4 + 6 * sin(Math.PI * reach), 18 + 43 * reach]
      shoulder[2] += 10 * reach - 6.65 * ease(bow, .55, 1)
      thigh = add(pose.hip, [side * 10, 0, 0])
      ankle = [side * 10, 6, -28 - 3 * bow]
    } else if (greeting && right) {
      // 先收爪，贴着胸口画弧举起。最高点用腕部轻摆，肘留在肩膀附近。
      shoulder = mix(shoulder, add(pose.chest, [9.5, .5, 14]), raise)
      wrist = mix(wrist, [19.6 + 3 * wave, 62 - 2.6 * wave, 40 + 3 * wave], raise)
      wrist[0] -= 3 * sin(Math.PI * raise)
      wrist[2] += 8 * sin(Math.PI * raise)
    }
    if (greeting && right) paw = mix(paw, [1.8 + 4.7 * wave, 5, 2.5 + wave], raise)
    pose[front] = [shoulder, wrist, paw]
    const heel = upright ? [0, 11, -4 - 6 * kick + .32 * (pose.hip[2] - ankle[2])] : [0, 1.3, -12]
    pose[back] = [thigh, ankle, heel, toe]
  }
  if (listening && (look[0] || look[1])) {
    aimFromNeck(pose, .58 * look[0], -.075 - .52 * look[1], -.08 * look[0])
  }
  if (focus) trackLight(pose, focus, tap, time)
  return pose
}

// 视线是叠加在步态之上的连续控制。瞳孔先动，头颈随后转动，胸廓在接近时下沉。
function trackLight(pose, focus, tap, time) {
  const { close, range, paw, bearing, pace, heading } = focus
  const { swipe, raised, peek } = batting(time)
  const strike = tap ? swipe : 0
  const crouch = close * (tap ? .62 + .38 * raised - .4 * peek : 1)
  const watch = clamp(bearing, -1.26, 1.26)
  const pivot = clamp(focus.spin / 11, -1, 1)
  const { plant, bend } = focus
  const swivel = pivot * (1 - ease(Math.abs(bend), .05, .36))
  const dip = 1 - ease(range, 52, 185)
  const braceSide = (tap ? raised : 0) * paw
  const heightBefore = pose.chest[1]
  const load = Math.abs(plant)
  const chest = add(pose.chest, [5 * pivot - 4 * braceSide, -8 * crouch - 6 * strike - 5 * Math.abs(pivot), 3 * strike - 2 * load])
  const lift = 23 - 4 * crouch - 2 * strike + (tap ? 4 * peek : 0)
  const forward = Math.sqrt(neckLength ** 2 - lift ** 2)
  pose.head = add(chest, [forward * sin(.52 * watch), lift, forward * cos(.52 * watch)])
  pose.chest = chest
  // 蓄力时坐回后脚，出爪时骨盆往前上方送。髋关节随骨盆走，后掌仍是支点。
  const push = strike - .5 * (tap ? raised : 0)
  const shift = [
    (9 - 5 * load) * pivot + 2.4 * paw * push,
    -3 * crouch + 3.6 * push - 5 * load,
    3 * Math.abs(pivot) + 5 * push - 5 * load
  ]
  pose.hip = add(pose.hip, shift)
  pose.travel = [1]
  pose.angles = [.87 * watch, .09 + .265 * dip + .08 * strike, -.24 * pivot + (tap ? .2 * peek * paw : 0)]
  pose.pupils = [clamp(2 * watch + sin(heading), -1.6, 1.6), -1.35 - .6 * dip]
  pose.ears = [.6 * max(0, -watch) + .76 * strike, .6 * max(0, watch) + .56 * strike]
  pose.spine[0] += 4.5 * Math.abs(pivot) - 2 * crouch
  const brace = close * (1 - ease(pace, 35, 125))
  for (const side of [-1, 1]) {
    const leg = side < 0 ? pose.foreL : pose.foreR
    // 刹停时先让支撑爪落稳，再让另一侧出爪。
    if (side !== paw) {
      leg[1] = mix(leg[1], [side * 10.65, 6.4, 24 - side], brace)
      leg[2] = mix(leg[2], [side * 1.65, -.85, 3.8], brace)
    }
    // 内侧前爪先踏回地面，外侧前爪再跨过来。
    if (side * bend > 0) {
      const step = ease(Math.abs(bend), .24, .44) * (1 - Math.abs(plant)) * (1 - ease(pace, 85, 185))
      leg[1] = mix(leg[1], [side * 13, 6.4, 27], step)
      leg[2] = mix(leg[2], [side, -.85, 4], step)
    }
    const offsetY = leg[0][1] - heightBefore
    leg[0] = add(chest, [side * 10, (tap ? -3 : offsetY) - side * 3 * pivot,
    clamp((leg[1][2] - chest[2]) * .39 - side * 6 * swivel, -10, 14)])
    const rear = side < 0 ? pose.hindL : pose.hindR
    rear[0] = add(rear[0], [shift[0], shift[1], 3 * side * swivel + shift[2]])
    rear[1][0] += 13 * pivot
    if (plant * side > 0) {
      rear[1] = mix(rear[1], [side * 15, 6.45, -31], load)
      rear[3] = mix(rear[3], [0, -.6, 7], load)
    }
    leg[1][0] -= 5 * pivot
  }
  // 追逐中尾巴保持低位，刹停时稍稍翘起。
  pose.tail = pose.tail.map((_, i) => {
    const u = i / 5
    const flick = sin(focus.clock * 4 - u * 3)
    const sway = (38 * pivot - 55 * bend) * u + 9 * flick * u + 15 * sin(focus.clock * 5 - 4 * u) * u * u * close
    return add(pose.hip, [sway, 5 + u * (10 - .024 * pace) + u * u * (7 + 7 * flick) + close * (19 * u - 11 * sin(TAU * u)), -10 - 56 * u + 14 * u ** 4 * close])
  })
}

// 端坐与站立之间把重心暂时移到前爪上，两只后脚错开换步。
function changeStance(goal, start, rising, time) {
  const weight = ease(time, .04, .55)
  // 中途反向时只走剩下的行程，重心和尾巴无需再做一次完整的摆动。
  const distance = clamp(Math.abs(goal.seated[0] - start.seated[0]), 0, 1)
  const load = sin(Math.PI * weight) * distance
  // 单个向量随重心换边，四肢和尾巴的关节链各有自己的落点时序。
  for (const key in goal) {
    if (!Array.isArray(goal[key][0])) goal[key] = mix(start[key], goal[key], weight)
  }
  goal.head[1] -= 4 * load
  goal.chest[1] -= 3.5 * load
  for (const key of ['foreL', 'foreR', 'hindL', 'hindR', 'tail']) {
    const back = key.startsWith('hind')
    const shift = (key.endsWith('R') ? .085 : 0) + (rising ? .12 : 0)
    const t = back ? ease(time, shift, shift + .34) : weight
    goal[key] = goal[key].map((joint, i) => {
      const progress = key === 'tail' ? ease(time, rising ? 0 : .12, .6 + .012 * i) : t
      const point = mix(start[key][i], joint, progress)
      if (key === 'tail') {
        // 起立先解开爪前的尾巴，再抬尾尖。坐下按相反的轨迹贴地回收。
        const u = rising ? progress : 1 - progress
        // 垂尾跨到爪前时，按前后位移给侧摆留出半径，避免中途折回髋部。
        const radius = max([0, 2, 6, 14, 25, 34][i] * distance, .6 * Math.abs(start.tail[i][2] - joint[2]))
        point[0] -= radius * sin(Math.PI * u)
        const height = ease(u, .25, 1)
        point[1] = mix(start[key][i], joint, rising ? height : 1 - height)[1]
      }
      if (back && i === 1) point[1] += 6 * distance * sin(Math.PI * t)
      return point
    })
  }
}

// 固定小步长积分二阶弹簧。位移差提供回复力，阻尼消耗速度。
function spring(position, velocity, goal, frequency, damping, dt) {
  for (let i = 0; i < goal.length; i++) {
    if (Array.isArray(goal[i])) {
      spring(position[i], velocity[i], goal[i], frequency, damping, dt)
    } else {
      const acceleration = frequency ** 2 * (goal[i] - position[i]) - 2 * damping * frequency * velocity[i]
      velocity[i] += acceleration * dt
      position[i] += velocity[i] * dt
    }
  }
}

const frequencies = { squint: 65, head: 22, angles: 17, tail: 16, cloth: 16, pupils: 56, ears: 33, seated: 18 }
const zeros = value => Array.isArray(value) ? value.map(zeros) : 0
// 姿势的控制量包括单个向量和整条骨链。在求解 IK 之前衔接两组目标。
function blendControls(goal, previous, t, focus) {
  for (const key in goal) {
    if (focus && (key === 'pupils' || key === 'angles' || key === 'ears')) continue
    const start = previous[key]
    goal[key] = Array.isArray(start[0])
      ? start.map((point, i) => mix(point, goal[key][i], t))
      : mix(start, goal[key], t)
  }
}

class Animator {
  constructor(action, sample = 0, mood = 'auto') {
    this.mood = mood
    this.action = action
    this.elapsed = sample
    this.time = 0
    this.phase = cycle(sample * (action === 'run' ? runHz : walkHz))
    this.control = controls(action, sample, this.phase, [0, 0], 0)
    moods[action]?.(this.control, this, 0)
    this.pose = solvePose(this.control)
    this.velocity = {}
    for (const key in this.control) this.velocity[key] = zeros(this.control[key])
  }
  setMood(name, paused) {
    const apply = moods[this.action]
    this.moodFrom = paused ? null : this.feeling
    this.moodStart = this.time
    this.mood = name
    if (!paused || !apply || this.transition) return
    // 暂停时只预览表情与尾姿，不重启步态或移动已经落地的脚掌。
    const sample = controls(this.action, this.elapsed, this.phase, [0, 0], 0)
    apply(sample, this, 0)
    for (const key of ['tail', 'squint', 'angles', 'ears', 'expression']) {
      this.control[key] = sample[key]
      this.velocity[key] = zeros(sample[key])
    }
    this.pose = solvePose(this.control)
  }
  // 老版只有起坐和短混合。网格版按实际支撑姿势提供更完整的过渡。
  static connect(start, action, focus) {
    const rise = action === 'stand'
    const change = (rise && start.seated[0] > .5) || (action === 'sit' && start.seated[0] < .5)
    const duration = change ? .68 : focus ? .14 : .32
    return {
      duration,
      sample(goal, t) {
        if (change) changeStance(goal, start, rise, t)
        else blendControls(goal, start, smooth(t / duration), focus)
      }
    }
  }
  get preparing() {
    return this.transition && this.transition.time < this.transition.delay
  }
  step(dt, action, gaze, turn, damping, focus, reaction, sampleTime) {
    if (action !== this.action) {
      // 只保留最新目的地。已显示的骨架控制量是新起点，弹簧速度和步态相位都保留。
      this.transition = Animator.connect(structuredClone(this.control), action, focus, reaction)
      this.transition.time = 0
      this.alignPose = this.transition.alignPose
      this.action = action
      this.elapsed = this.transition.offset ?? 0
    }
    const path = this.transition
    if (path) path.time += dt
    if (!this.preparing) this.elapsed += dt
    this.time += dt
    this.phase = cycle(this.phase + dt * (focus?.cadence ?? reaction?.cadence ?? (action === 'run' ? runHz : walkHz)))
    // 陪伴时可以停在某个姿势，过渡、弹簧和抚摸反应仍按仿真时间继续。
    const goal = controls(action, sampleTime ?? this.elapsed, this.phase, gaze, turn, focus, reaction)
    this.alignPose?.(goal)
    if (!focus) moods[action]?.(goal, this, turn, reaction)
    reaction?.pose(goal, focus)
    if (path) {
      if (path.time >= path.duration) this.transition = null
      else path.sample(goal, path.time)
    }
    // 起身轨迹会重写头和肩。追逐的视线叠加在最终目标上，再一起经过弹簧和 IK。
    reaction?.aimOnRise?.(goal)
    // 急转由后脚支撑，两只前爪稍微错开跳起，避免贴地扫过半圈。
    if (focus && action !== 'tap') {
      const load = Math.abs(focus.plant)
      const lift = ease(Math.abs(focus.spin), 3, 10)
      const inside = focus.spin > 0 ? goal.foreR : goal.foreL
      const outside = focus.spin > 0 ? goal.foreL : goal.foreR
      inside[1][1] += 5 * lift + 5 * load
      outside[1][1] += 6 * lift + 2 * load
    }
    const response = activities[action]?.frequencies
    for (const key in goal) {
      const speed = focus && key === 'angles' ? 35 : response?.[key] || frequencies[key] || (focus || action === 'run' ? 54 : 38)
      if (focus && key === 'tail') {
        // 扑击时近端先跟髋部，尾尖在收爪后仍会继续摆动一小段。
        goal.tail.forEach((v, i) => spring(this.control.tail[i], this.velocity.tail[i], v,
          speed + 22 * (1 - i / (goal.tail.length - 1)), damping, dt))
      } else spring(this.control[key], this.velocity[key], goal[key], speed, damping, dt)
    }
    // 从抬爪切回落地时，低阻尼可能让脚尖穿过地面。
    const c = this.control
    for (const leg of [c.foreL, c.foreR, c.hindL, c.hindR]) {
      const length = leg.length === 3 ? frontPawLength : hindPawLength
      const floor = focus ? 5.5 - length * unit(leg.at(-1))[1] : 6
      // 翻身时这里仍是胸廓、骨盆的局部坐标，爪子可以越过站姿的地平面。
      leg[1][1] = max(max(6, floor) - 22 * c.recline[0], leg[1][1])
    }
    // 胸腹落地时尾尖还在绕行。等收头接近结束，末两节才直接跟随拍地轨迹。
    const weight = idleSit(action, reaction) ? ease(reaction?.age ?? this.elapsed, .7, 1.25) : ease(max(c.rest[1], c.loaf[0]), .95, 1)
    if (weight) {
      for (const i of [4, 5]) {
        c.tail[i] = mix(c.tail[i], goal.tail[i], weight)
        this.velocity.tail[i] = scaleBy(this.velocity.tail[i], 1 - weight)
      }
    }
    for (const point of c.tail) point[1] = max(5, point[1])
    this.pose = solvePose(c, this.pose)
  }
}
