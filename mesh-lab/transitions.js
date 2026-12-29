// 每个动作只声明从哪种支撑进入。退出时看实际姿势，包含循环内部的起坐和翻身。
const seatedEntries = new Set(['sit', 'tilt', 'wave', 'groom', 'scratch', 'sleep', 'dream', 'pet', 'rollover'])
const sleepDepth = t => {
  const { curl, tuck } = sleepShape(t)
  return curl + tuck
}
const rollDepth = t => {
  const { low, twist } = bellyShape(t)
  return low + twist
}

// 只在改目标时求一次。按支撑与扭转量反查短片段，不依赖上一条指令已播放多久。
function phaseAt(depth, value, flat, curled) {
  for (let i = 0; i < 12; i++) {
    const t = (flat + curled) / 2
    if (depth(t) < value) flat = t
    else curled = t
  }
  return (flat + curled) / 2
}

function wakePose(start, phase, t) {
  const p = activities.sleep(max(.67, phase - t / .51))
  const look = activities.sleep(max(.67, phase - 1.12 * t / .51))
  p.head = look.head
  p.angles = look.angles
  p.squint = [start.squint[0] * (1 - ease(t, 0, .24))]
  return p
}

// 翻正后直接坐下时，尾巴从地面绕到爪前，略过站稳后才有的高尾姿。
function wrapTail(start, end, t, duration, sweep) {
  return start.map((v, i) => {
    const u = ease(t, .04 + .04 * i, duration - .22 + .04 * i)
    const point = mix(v, end[i], u)
    point[0] -= ([0, 2, 4, 6, 9, 13][i] + 36 * sweep * i / 5) * sin(Math.PI * u)
    point[1] += [3, 1, 0, 0, 0, 0][i] * sin(Math.PI * u)
    return point
  })
}

// 高尾换成垂尾时，尾尖绕过身后。弧高取决于高差，逐节增加，避免卷尾折到一半缩回髋部。
function swingTail(from, to, u) {
  const height = Math.abs(from[5][1] - to[5][1])
  const reach = .59 * height * ease(height, 24, 64) * sin(Math.PI * u)
  return from.map((v, i) => {
    const point = mix(v, to[i], u)
    point[2] -= (i / 5) ** 2 * reach
    return point
  })
}

// 小院可以朝任一侧翻身。接着揉肚皮或伸展时沿用原来的侧向。
const rolledLeft = p => p.recline[1] + p.recline[2] > .05
const onBack = action => action === 'belly' || action === 'rub' || action === 'bellyStretch'
const mirroredRoll = (p, action) => onBack(action) && rolledLeft(p)

Animator.connect = (start, action, focus, reaction) => {
  const loaf = action === 'loaf'
  const sitting = seatedEntries.has(action) || (loaf && start.seated[0] > .5)
  const sleep = action === 'sleep' || action === 'dream'
  const belly = onBack(action)
  const tuck = clamp(start.loaf[0], 0, 1)
  const unfold = !loaf && tuck > .01
  const curled = start.rest[0] + start.rest[1]
  const rolled = start.recline[0] + Math.abs(start.recline[1]) / 2.76
  const waking = curled > .01 && !sleep
  const unrolling = rolled > .01 && !belly
  const folded = curled > .01 ? phaseAt(sleepDepth, curled, .67, 3.48) : .67
  const extended = bellyReach(start)
  const release = unrolling ? phaseAt(rollDepth, max(rolled, 2 * extended), 7.34, 5.78) : 7.34
  const flip = belly && rolled > .01 ? phaseAt(rollDepth, rolled, .06, 1.45) : 0

  // 洗脸、招手、挠痒先撤爪。吃饭和深伸展先抬胸，让下一步有地方落脚。
  const paw = max(start.foreL[1][1], start.foreR[1][1], start.hindR[1][1])
  const clear = max(ease(paw, 20, 55), ease(64 - start.head[1], 7, 25), start.bow[0], start.arch[0])
  // 短拱背和完整伸展共用前半段，换动作时沿用已经蹬起的高度。
  const stretching = (action === 'stretch' || action === 'arch') && start.arch[0] > .03 && start.bow[0] < .02
  const reaching = start.bow[0] > .02 && max(start.foreL[1][2], start.foreR[1][2]) > 33
  const compatible = stretching || (sleep && curled > .01) || (belly && rolled > .01)
  const recover = waking ? (folded - .67) * .51 : unrolling ? (7.34 - release) * .86
    : unfold ? .97 * tuck : loaf && tuck > .01 ? 0
    : compatible || focus || clear < .1 ? 0 : reaching ? .62 : .24 + .22 * clear
  const distance = Math.abs(Number(sitting) - clamp(start.seated[0], 0, 1))
  // 揣手趴可从端坐直接收爪，也能撑回坐姿，骨盆全程贴地。
  const change = distance > .035 && !(sitting && (loaf || unfold))
  const length = .66 * Math.sqrt(distance)
  const join = max(0, recover - (unrolling ? .24 : .16))
  const end = change ? join + length : recover
  // 支撑转换还在收尾时，下一段已经开始。没有额外的站立或端坐等待帧。
  const enter = max(0, end - (change ? min(.34, length * .6) : .21))
  const proneStart = loaf || action === 'dream' || (belly && action !== 'belly')
  const approach = !proneStart ? 0 : loaf ? (1 - tuck) * 1.52 : sleep ? (3.48 - folded) * .76 : 1.45 - flip
  const delay = enter + approach
  const offset = stretching ? phaseAt(t => ease(t, .42, 1.56), start.arch[0], .42, 1.56) + .04
    : action === 'sleep' ? folded : action === 'belly' ? flip : 0
  const direct = focus ? .14 : proneStart ? .24 : .32
  const swing = !change && !sitting && !focus && !loaf
  // 伸到头顶的爪子需要时间绕开脸颊，按这一帧的伸展程度放慢收腕。
  const supported = waking || unrolling || change
  // 尾巴还在后脚正后方时，先沿臀部外侧绕过脚掌。
  const sweep = start.recline[0] * ease(-start.tail[5][2], 34, 88)
  const blend = max(supported ? .15 : direct, .65 * extended, .64 * sweep)
  const duration = max(end, delay + direct, swing ? end + .48 : 0, blend)
  const rate = reaction?.state === 'play' ? 1.48 : 1
  const alignPose = mirroredRoll(start, action) ? mirrorPose : null
  const recoverPose = t => {
    if (waking) return wakePose(start, folded, t)
    if (unrolling) {
      const p = activities.belly(min(7.34, release + t / .86))
      if (rolledLeft(start)) mirrorPose(p)
      return p
    }
    if (unfold) return loafPose(t, max(0, tuck - t / .97), sitting)
    if (!recover) return start
    const p = controls(start.seated[0] > .5 ? 'sit' : 'stand', 0, 0, [0, 0], 0)
    // 撤爪期间保留尾姿，避免在低头和坐下之间额外抬一次尾巴。
    p.tail = start.tail
    const u = smooth(t / recover)
    const home = reaching && [p.foreL, p.foreR]
    blendControls(p, start, u)
    if (home) {
      // 打断压胸时先撑起胸口，再交替收回伸远的爪子。
      for (const [i, key] of ['foreL', 'foreR'].entries()) {
        if (start[key][1][2] <= 33) continue
        const step = ease(t / recover, .04 + i * .36, .56 + i * .36)
        p[key][1] = mix(start[key][1], home[i][1], step)
        p[key][1][1] += 6.2 * sin(Math.PI * step)
        p[key][2] = mix(start[key][2], home[i][2], step)
      }
    }
    for (const key of ['foreL', 'foreR', 'hindR']) {
      if (start[key][1][1] > 20) p[key][1][0] += (key === 'foreL' ? -7 : 7) * sin(Math.PI * u)
    }
    return p
  }
  return {
    offset, alignPose: reaction ? null : alignPose, delay: delay / rate, duration: duration / rate,
    sample(goal, time) {
      const t = time * rate
      // 从卧姿起步的动作先补齐躺下的路程。
      if (proneStart && approach > 0 && t < delay + .24) {
        const age = max(0, t - enter)
        const prone = loaf ? loafPose(age, min(1, tuck + age / 1.52), sitting)
          : sleep ? activities.sleep(folded + age / .76) : activities.belly(flip + age)
        alignPose?.(prone)
        blendControls(goal, prone, ease(t, delay, delay + .24))
      }
      const target = goal.tail
      let tailFrom = start.tail
      if (t < end) {
        const from = recoverPose(t)
        tailFrom = from.tail
        if (change && t > join) changeStance(goal, from, !sitting, (t - join) * .66 / length)
        else blendControls(goal, from, ease(t, enter, end))
        if (unrolling && sitting) goal.tail = wrapTail(start.tail, target, t, end, sweep)
      }
      // 承接任意时刻的打断与抚摸偏移。行走和奔跑共用相位，追逐时眼睛先锁住目标。
      if (swing && t < end + .48) {
        // 翻身时先绕开后腿，再抬起尾尖。普通走跑保留较短的混合时间。
        const rise = unrolling ? end : 0
        if (unrolling && t >= end) tailFrom = recoverPose(end).tail
        const lift = ease(Math.abs(target[5][1] - tailFrom[5][1]), 25, 58)
        if (lift > 0 || unrolling) {
          const u = ease(t, max(0, rise - .16), rise + .32 + .16 * lift)
          const tail = swingTail(tailFrom, target, u)
          const amount = unrolling ? 1 : lift
          goal.tail = goal.tail.map((v, i) => mix(v, tail[i], amount))
        }
      }
      if (t < blend) {
        const tail = goal.tail
        const u = smooth(t / blend)
        blendControls(goal, start, u, focus)
        if (extended > 0) {
          for (const [i, key] of ['foreL', 'foreR'].entries()) {
            const lift = ease(start[key][1][2] - start.chest[2], 8, 40) * sin(Math.PI * u)
            tuckForeleg(goal[key], lift)
            goal[key][1][0] += (i ? 8 : -8) * lift
            goal[key][1][1] -= 9 * lift
          }
        }
        // 反向时尾尖保留更长的惯性，等腰胯转过来再沿新路线收回。
        if (supported) goal.tail = tail
      }
      if (supported && t < blend + .18) {
        goal.tail = start.tail.map((v, i) => mix(v, goal.tail[i], ease(t, 0, blend + i * .036)))
      }
    }
  }
}
