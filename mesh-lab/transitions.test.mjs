import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// 与网页按相同顺序加载纯动作脚本，无需 WebGL。
const scripts = ['../motion-lab/math.js', 'skeleton.js', '../motion-lab/motion.js', 'activities.js', 'transitions.js', 'companion.js']
const source = scripts.map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n')
const scene = { structuredClone, $: () => ({ value: .75 }), wrap: a => Math.atan2(Math.sin(a), Math.cos(a)) }
const { Animator, IdleGaze, mirrorPose, skeleton, palette, Companion, yaw, probes, restingLoaf } = runInNewContext(
  source + '\n;({ Animator, IdleGaze, mirrorPose, skeleton, palette, Companion, yaw, probes, restingLoaf })', scene)

const poses = { stand: 0, sit: 0, loaf: 2, sleep: 4, belly: 2.6 }

function play(cat, name, seconds) {
  for (let frame = 0; frame < Math.round(seconds * 120); frame++) {
    const { head, hip, tail } = cat.pose
    const before = [...head, ...hip, ...tail.at(-1)]
    cat.step(1 / 120, name, [0, 0], 0, .75)
    const after = [...cat.pose.head, ...cat.pose.hip, ...cat.pose.tail.at(-1)]
    // 单个积分步里头、髋和尾尖都不应瞬移超过一个爪垫的宽度。
    assert.ok(after.every((v, i) => Math.abs(v - before[i]) < 11.5), name + ' frame ' + frame)
  }
  return cat.pose
}

test('五种支撑姿势之间可以双向切换', () => {
  for (const [from, at] of Object.entries(poses)) {
    for (const to of Object.keys(poses)) {
      if (from === to) continue
      const cat = new Animator(from, at)
      const p = play(cat, to, 4.9)
      const label = from + ' → ' + to
      assert.equal(p.seated[0] > .9, to === 'sit' || to === 'sleep', label)
      assert.equal(p.loaf[0] > .95, to === 'loaf', label)
      assert.equal(p.rest[1] > .95, to === 'sleep', label)
      assert.equal(p.recline[0] > .95, to === 'belly', label)
      assert.ok(!cat.transition, label)
    }
  }
})

test('日常端坐、站立和走路保持圆眼，主动开心、摸头和生气保留各自的眼型', () => {
  for (const action of ['sit', 'stand', 'walk']) {
    for (const mood of ['auto', 'relaxed', 'calm', 'impatient']) {
      for (const t of [2.5, 7.3, 12.1, 14.5]) {
        const p = new Animator(action, t, mood).pose
        assert.equal(p.squint[0], 0, [action, mood, t].join(' '))
        assert.equal(p.expression[0], 0)
      }
    }
  }
  assert.equal(new Animator('stand', 2.5, 'happy').pose.squint[0], 1)
  assert.equal(new Animator('sit', 2.5, 'angry').pose.expression[0], 1)
  assert.equal(new Animator('sleep', 4).pose.squint[0], 1)
  assert.ok(new Animator('pet', 1).pose.squint[0] > .9)
})

test('歪头从颈部侧倾，换边后回正，四爪始终着地', () => {
  const cat = new Animator('sit')
  const rest = cat.pose
  for (const [seconds, side] of [[1.55, -1], [3.5, 1]]) {
    const p = play(cat, 'tilt', seconds)
    assert.ok(side * p.head[0] > 4)
    assert.ok(Math.abs(p.head[0] + 18 * Math.sin(p.angles[2])) < .25)
    for (const key of ['foreL', 'foreR', 'hindL', 'hindR']) {
      assert.deepEqual(p[key].at(-1), rest[key].at(-1))
    }
  }
  assert.ok(Math.abs(play(cat, 'sit', .8).head[0]) < .1)
})

test('端坐时能抬头看高处，也能低头看脚边', () => {
  const cat = new Animator('sit')
  const high = play(cat, 'sit', 1.7)
  assert.ok(high.angles[1] < -.3 && high.pupils[1] > 0)
  const low = play(cat, 'sit', 5.3)
  assert.ok(low.angles[1] > .25 && low.pupils[1] < 0)
  assert.ok(high.head[2] < low.head[2] && high.head[1] > low.head[1])
})

for (const action of ['sit', 'stand', 'loaf']) {
  test(action + ' 待机先转眼再转头，鼠标静止后恢复张望', () => {
    const cat = new Animator(action, 0, 'calm')
    const gaze = new IdleGaze()
    const idle = { state: 'wait', pose(p) { gaze.apply(p, cat.time, .3, .1) } }
    const watch = frames => {
      for (let i = 0; i < frames; i++) cat.step(1 / 120, action, [0, 0], 0, .75, null, idle)
      return cat.pose
    }
    const before = watch(186)
    assert.ok(before.angles[0] > .35 && before.angles[1] < -.26)
    gaze.notice(cat.time, -120, 75)
    const glance = watch(15)
    assert.ok(glance.pupils[0] < 0 && glance.angles[0] > .25)
    const turned = watch(61)
    assert.ok(turned.angles[0] < -.9 && turned.angles[1] > .3)
    assert.deepEqual(before.foreL.at(-1), turned.foreL.at(-1))
    assert.ok(Math.abs(watch(220).angles[0]) < .05)
    assert.ok(watch(350).angles[0] < -.32)
  })
}

test('揣手趴从端坐直接伏下，前爪换边内扣，转头时腕部不跟着滑动', () => {
  const cat = new Animator('sit')
  let staggered = false
  for (let i = 0; i < 70; i++) {
    const p = play(cat, 'loaf', 1 / 30)
    assert.ok(p.hip[1] < 23)
    if (p.foreL[3][2] < p.foreL[2][2] && p.foreR[3][2] > p.foreR[2][2]) staggered = true
  }
  assert.ok(staggered)
  const resting = cat.pose
  for (const side of ['L', 'R']) {
    const [, , wrist, paw] = resting['fore' + side]
    assert.ok(wrist[1] < 8 && paw[2] < wrist[2] && Math.abs(paw[0]) < Math.abs(wrist[0]))
    const [hip, knee, hock, ankle, toe] = resting['hind' + side]
    assert.ok(hock[2] < hip[2] && ankle[2] > hock[2] && toe[2] > ankle[2])
    assert.ok(Math.abs(ankle[0]) < Math.abs(hock[0]) && Math.abs(toe[0]) < Math.abs(knee[0]))
    assert.ok(toe[1] < 7)
  }
  for (let i = 0; i < 120; i++) cat.step(1 / 120, 'loaf', [1, .6], 0, .75)
  assert.ok(cat.pose.angles[0] > .45)
  for (const key of ['foreL', 'foreR']) {
    assert.ok(Math.hypot(...cat.pose[key][2].map((v, i) => v - resting[key][2][i])) < .05)
  }
  for (let i = 0; i < 45; i++) assert.ok(play(cat, 'sit', 1 / 30).hip[1] < 23)
})

test('揣手趴的尾尖两次触地，第二下较轻，前腕和尾根保持稳定', () => {
  const cat = new Animator('loaf', 2.5)
  const rest = cat.pose
  const root = rest.tail.slice(0, 4).map(point => point.slice())
  const heights = []
  for (let i = 0; i < 60; i++) {
    const p = play(cat, 'loaf', 1 / 30)
    heights.push(skeleton(p).Tail12.end[1])
    assert.deepEqual(p.tail.slice(0, 4), root)
    for (const key of ['foreL', 'foreR']) assert.deepEqual(p[key][2], rest[key][2])
  }
  const first = Math.max(...heights.slice(0, 34))
  const second = Math.max(...heights.slice(34))
  assert.ok(first > 12 && second > 8 && second < first)
  assert.ok(heights[34] < 6.1 && heights.at(-1) < 6.1)
})

test('换目标时可以补拍一次，不叠加到原有双拍上', () => {
  const tip = (time, tapAt) => restingLoaf(time, [0, 0], tapAt).tail.at(-1)[1]
  assert.ok(tip(10.34, 10) > tip(10.34) + 5)
  assert.equal(tip(10.6, 10), tip(10.6))
  assert.equal(tip(13.74, 13.4), tip(13.74))
})

test('收爪到一半改选，能顺着当前进度起身或再趴下', () => {
  const cat = new Animator('stand')
  const fold = play(cat, 'loaf', .9).loaf[0]
  assert.ok(fold > .3 && fold < .7)
  assert.ok(play(cat, 'stand', .32).loaf[0] < fold)
  assert.ok(play(cat, 'loaf', 2).loaf[0] > .99)
  assert.ok(play(cat, 'walk', 1.6).travel[0] > .99)
})

test('侧倒中改选，已撤销的睡觉和招手不会排队补播', () => {
  const cat = new Animator('stand')
  const depth = play(cat, 'sleep', 1.7).rest[0]
  assert.ok(depth > .15 && depth < .95)
  play(cat, 'wave', .14)
  play(cat, 'belly', .24)
  const p = play(cat, 'walk', 1.85)
  assert.ok(p.travel[0] > .95 && p.rest[0] < .01 && p.recline[0] < .01 && p.lift[0] < .01)
})

test('翻身时高尾与垂尾之间的弧长，不会缩成半截', () => {
  for (const [from, to] of [['stand', 'belly'], ['belly', 'stand']]) {
    const cat = new Animator(from, poses[from])
    for (let i = 0; i < 60; i++) {
      const p = play(cat, to, 1 / 30)
      if (p.tail.at(-1)[1] < 42) continue
      const bones = skeleton(p)
      let length = 0
      for (let j = 0; j < 13; j++) {
        const { origin, end } = bones['Tail' + j]
        length += Math.hypot(...end.map((v, k) => v - origin[k]))
      }
      assert.ok(length > 60, from + ' → ' + to + ' tail ' + length)
    }
  }
})

test('同姿势的抚摸直接接入，保留小院朝左翻身的方向', () => {
  const cat = new Animator('belly', 2.6)
  mirrorPose(cat.control)
  for (const name of ['rub', 'bellyStretch', 'belly']) {
    for (let i = 0; i < 10; i++) assert.ok(play(cat, name, .1).recline[1] > 2)
  }
  const sleeping = new Animator('sleep', 4)
  assert.ok(play(sleeping, 'dream', .5).rest[1] > .95)
  assert.ok(play(sleeping, 'sleep', .5).rest[1] > .95)
})

test('躺着伸腰时肩先翻、髋反向转，后腿蹬开后胸口先转回来', () => {
  const cat = new Animator('bellyStretch')
  const rollAt = seconds => {
    const bones = skeleton(play(cat, 'bellyStretch', seconds))
    // 骨盆向后滚时会经过 ±π，把仰卧作为零点，跨过背部时角度仍然连续。
    return [bones.Spine4, bones.Spine0].map(({ axes: [[x, y]] }) => Math.atan2(-y, -x))
  }
  const [chest, hip] = rollAt(.4)
  const [reachChest, reachHip] = rollAt(1.2)
  const [openChest, openHip] = rollAt(2)
  assert.ok(reachChest > chest + .4 && reachHip < hip - .1)
  assert.ok(openChest < reachChest - .2 && openHip > reachHip + .8)
  assert.ok(openChest < openHip)
})

test('躺着伸腰时前爪先伸、后腿再蹬，侧滚时错开收爪', () => {
  const cat = new Animator('bellyStretch')
  const early = skeleton(play(cat, 'bellyStretch', 1.25))
  assert.ok(early.ArmL5.end[2] > cat.pose.chest[2] + 18 && early.LegL7.end[2] > -50)
  const peak = skeleton(play(cat, 'bellyStretch', .95))
  const { head } = cat.pose
  for (const side of ['L', 'R']) {
    const paw = peak['Arm' + side + '5'].end
    assert.ok(paw[0] < head[0] - 28 && paw[2] > head[2] + 6)
    assert.ok(peak['Leg' + side + '7'].end[2] < -60)
  }
  const rest = skeleton(play(cat, 'bellyStretch', 1.5))
  assert.ok(rest.ArmL5.end[2] > cat.pose.head[2] && rest.ArmR5.end[2] < cat.pose.chest[2] + 10)
  const lastReach = skeleton(play(cat, 'bellyStretch', .7))
  assert.ok(lastReach.ArmL5.end[2] > rest.ArmL5.end[2] + 2)
  assert.ok(play(cat, 'bellyStretch', 2.8).recline[0] > .99)
})

test('躺着伸腰时腰向腹侧反弓，后脑和两只后脚在弧线的另一侧，左右翻身对称', () => {
  for (const side of [1, -1]) {
    const cat = new Animator('bellyStretch')
    if (side < 0) {
      mirrorPose(cat.control)
      cat.alignPose = mirrorPose
    }
    // 起势时脸已经转向爪尖。伸到最远时检查头骨朝向，单独移动头心也能画出弧线。
    const early = skeleton(play(cat, 'bellyStretch', .75))
    assert.ok(early.Head.axes[2][2] > .55)
    const p = play(cat, 'bellyStretch', 1.65)
    const bones = skeleton(p)
    const [, crown, face] = bones.Head.axes
    assert.ok(side * crown[0] > .9 && face[1] > .65)
    const midX = (bones.Spine0.origin[0] + bones.Spine4.end[0]) / 2
    assert.ok(side * (bones.Spine2.end[0] - midX) < -8)
    const center = (p.chest[0] + p.hip[0]) / 2
    for (const end of [p.head, bones.LegL7.end, bones.LegR7.end]) {
      assert.ok(side * (end[0] - center) > 3)
    }
  }
})

test('躺着伸腰时，头、胸、腰和髋的实际蒙皮始终接触地面', () => {
  const model = readFileSync(new URL('model.js', import.meta.url), 'utf8')
  const { bind, vertices } = runInNewContext(model + '\nCAT')
  const data = Buffer.from(vertices, 'base64')
  // 按主骨分组，复用顶点着色器的四权重蒙皮，只计算离地高度。
  const regions = ['Head', 'Spine4', 'Spine2', 'Spine0']
  const samples = []
  for (let i = 0; i < data.length; i += 40) {
    const region = regions.indexOf(bind[data[i + 24]][0])
    if (region < 0) continue
    samples.push({ region, i, x: data.readFloatLE(i), y: data.readFloatLE(i + 4), z: data.readFloatLE(i + 8) })
  }
  const cat = new Animator('bellyStretch')
  for (let frame = 0; frame < 72; frame++) {
    const skin = palette(bind, skeleton(play(cat, 'bellyStretch', .1)))
    const lowest = regions.map(() => Infinity)
    for (const { region, i, x, y, z } of samples) {
      let height = 0
      for (let k = 0; k < 4 && data[i + 28 + k]; k++) {
        const j = data[i + 24 + k] * 16
        height += (skin[j + 1] * x + skin[j + 5] * y + skin[j + 9] * z + skin[j + 13]) * data[i + 28 + k] / 255
      }
      lowest[region] = Math.min(lowest[region], height)
    }
    // 卧姿着色器把 0.5 以下的软组织压平到地面。
    lowest.forEach((y, i) => assert.ok(y >= -5 && y <= .5, regions[i] + ' frame ' + frame + ' y=' + y))
  }
})

function checkArmClearance(name, frames, stride) {
  const cat = new Animator(name)
  for (let frame = 0; frame < frames; frame++) {
    const p = play(cat, name, stride)
    const bones = skeleton(p)
    for (const side of ['L', 'R']) {
      const arm = 'Arm' + side
      const points = [bones[arm + '0'].origin]
      for (let i = 0; i < 6; i++) points.push(bones[arm + i].end)
      for (const point of points) {
        // 脸颊半径约 30，最细的爪垫半径约 6。
        const d = Math.hypot(...point.map((v, i) => v - p.head[i]))
        assert.ok(d > 35, name + ' ' + arm + ' frame ' + frame)
      }
    }
  }
}

test('躺着伸腰和直身轮爪全程，肩根到爪尖都给头部留出空间', () => {
  checkArmClearance('bellyStretch', 216, 1 / 30)
  checkArmClearance('rearUp', Math.ceil(probes.rearUp.duration * 120), 1 / 120)
})

test('伸到一半切换动作，爪垫平滑收回，切回仰卧互动时不翻正', () => {
  for (const next of ['rub', 'belly', 'sit', 'stand']) {
    const cat = new Animator('bellyStretch', 2.2)
    let prev = skeleton(cat.pose)
    for (let i = 0; i < 72; i++) {
      const p = play(cat, next, 1 / 120)
      if (next === 'rub' || next === 'belly') assert.ok(p.recline[0] > .98)
      const now = skeleton(p)
      for (const joint of ['ArmL5', 'ArmR5', 'LegL7', 'LegR7']) {
        const delta = now[joint].end.map((v, axis) => v - prev[joint].end[axis])
        assert.ok(Math.hypot(...delta) < 3, next + ' ' + joint + ' frame ' + i)
      }
      prev = now
    }
  }
})

test('短拱背接完整伸展，后掌留在原地，前趴时不再顶一次髋', () => {
  const cat = new Animator('arch', 1.7)
  const pads = ['hindL', 'hindR'].map(key => cat.pose[key].at(-1))
  let hip = cat.pose.hip[1]
  assert.ok(hip > cat.pose.chest[1] + 6)
  for (let i = 0; i < 82; i++) {
    const p = play(cat, 'stretch', 1 / 30)
    assert.ok(p.hip[1] <= hip + .02 && p.hip[1] > 49)
    hip = p.hip[1]
    for (const [j, key] of ['hindL', 'hindR'].entries()) {
      const toe = p[key].at(-1)
      assert.ok(toe.every((v, k) => Math.abs(v - pads[j][k]) < .08))
    }
  }
  assert.ok(cat.pose.bow[0] > .95)
  const left = play(cat, 'stand', .22)
  assert.ok(left.foreL.at(-1)[1] > 8 && left.foreR.at(-1)[1] < 7)
  const right = play(cat, 'stand', .2)
  assert.ok(right.foreL.at(-1)[1] < 7 && right.foreR.at(-1)[1] > 8)
})

test('潜伏时前掌探出后四爪定住，髋左右换力，低头扩瞳盯住目标', () => {
  const cat = new Animator('stalk')
  const feet = p => [p.foreL, p.foreR, p.hindL, p.hindR].map(leg => leg.at(-1))
  const start = structuredClone(cat.pose)
  const low = play(cat, 'stalk', .5)
  assert.ok(low.expression[1] > start.expression[1] + 1)
  assert.ok(low.head[1] < low.hip[1] - 7 && low.chest[1] < 26)
  assert.ok(low.foreL.at(-1)[2] > start.foreL.at(-1)[2] + 15)
  const pads = feet(low)
  let side = 0, changes = 0
  for (let frame = 0; frame < 72; frame++) {
    const p = play(cat, 'stalk', 1 / 120)
    assert.ok(Math.hypot(...p.head.map((v, i) => v - low.head[i])) < 1)
    feet(p).forEach((pad, i) => {
      assert.ok(pad[1] < 6.5 && pad.every((v, j) => Math.abs(v - pads[i][j]) < .1))
    })
    if (Math.abs(p.hip[0]) > 4 && Math.sign(p.hip[0]) !== side) {
      side = Math.sign(p.hip[0])
      changes++
    }
  }
  assert.ok(changes >= 4)
  play(cat, 'sit', 1.6)
  assert.ok(cat.pose.seated[0] > .95)
})

test('潜伏收势先恢复瞳孔再交替收爪，髋部不反弹', () => {
  for (const damping of [.35, .75, 1.25]) {
    const cat = new Animator('stalk')
    let relaxed = 0, rise = 0, lowestHip = Infinity
    for (let frame = 1; frame <= 300; frame++) {
      cat.step(1 / 120, 'stalk', [0, 0], 0, damping)
      if (frame < 120) continue
      const p = cat.pose
      if (!relaxed && p.expression[1] < .02) relaxed = frame
      if (!rise && p.chest[1] > 24.2) rise = frame
      lowestHip = Math.min(lowestHip, p.hip[1])
      assert.ok(p.hip[1] - lowestHip < .1)
      assert.ok(Math.min(p.foreL.at(-1)[1], p.foreR.at(-1)[1]) < 6.5)
    }
    assert.ok(relaxed > 120 && rise > relaxed + 6)
    assert.ok(cat.pose.chest[1] > 35)
  }
})

test('潜伏只在起步时抽一次，扑前保持扩瞳压腿，目标绕到背后就放弃蓄力', t => {
  scene.angle = 0
  scene.gait = 'stand'
  scene.animator = new Animator('stand')
  let heading = .2
  scene.chaseTarget = () => ({ heading, range: 150, gap: 85 })
  const cat = new Companion(false)
  const roll = t.mock.method(runInNewContext('Math', scene), 'random', () => .9)
  const step = () => cat.stalk(1 / 120)
  assert.equal(step(), false)
  roll.mock.mockImplementationOnce(() => .1)
  for (let i = 0; i < 80; i++) assert.equal(step(), true)
  const hip = scene.animator.pose.hip[1]
  for (let i = 0; i < 68; i++) assert.equal(step(), true)
  assert.ok(scene.animator.pose.hip[1] < hip - 3)
  assert.ok(scene.animator.pose.expression[1] > 1)
  assert.equal(roll.mock.callCount(), 2)
  heading = Math.PI
  assert.equal(step(), false)
})

test('抬爪试探时头向前，手腕连续向后上方卷，最后才快速甩出', () => {
  const cat = new Animator('highPaw')
  let pose = play(cat, 'highPaw', .6)
  for (const [draw, relax] of [[.18, .14], [.14, .11], [.1, 0]]) {
    const [, height, forward] = pose.foreL.at(-1)
    const head = pose.head[2]
    pose = play(cat, 'highPaw', draw)
    const [, y, z] = pose.foreL.at(-1)
    assert.ok(y > height + 4 && z < forward - 4 && pose.head[2] > head)
    if (relax) {
      pose = play(cat, 'highPaw', relax)
      assert.ok(pose.foreL.at(-1)[2] > z + 5)
    }
  }
  assert.ok(pose.foreL.at(-1)[1] > 64)
  assert.ok(play(cat, 'highPaw', .13).foreL.at(-1)[1] < 20)
})

test('低身第一拍落空，第二拍收住重心，只探出前爪', () => {
  const cat = new Animator('lowPaw')
  const arc = play(cat, 'lowPaw', .76).foreL.at(-1)[1]
  const first = play(cat, 'lowPaw', .16)
  const [, y, z] = first.foreL.at(-1)
  assert.ok(arc > y + 10 && z > 50 && first.toy[1] === 76)
  const chest = first.chest[2]
  const lifted = play(cat, 'lowPaw', .3).foreL.at(-1)
  assert.ok(lifted[1] > y + 12 && lifted[2] < z && lifted[2] > 41)
  const second = play(cat, 'lowPaw', .18)
  assert.ok(second.chest[2] < chest - 2 && second.foreL.at(-1)[2] > z + 5)
})

test('试探时支撑掌不离地，阻尼变化时转台球仍贴着爪垫向前滚', () => {
  for (const name of ['highPaw', 'lowPaw']) {
    for (const damping of [.35, .75, 1.25]) {
      const cat = new Animator(name)
      let last = cat.pose.toy[1], closest = Infinity
      for (let i = 0; i < 204; i++) {
        cat.step(1 / 120, name, [0, 0], 0, damping)
        const { foreL, foreR, toy: [bx, bz, r] } = cat.pose
        const [x, y, z] = foreL.at(-1)
        closest = Math.min(closest, Math.hypot(x - bx, y - r, z - bz) - r)
        assert.ok(foreR.at(-1)[1] < 7 && bz >= last)
        last = bz
      }
      assert.ok(Math.abs(closest - 5.75) < .1 && last > 80)
      assert.ok(cat.pose.chest[2] < 8)
    }
  }
})

test('直身时屈膝后仰，单爪小幅试探，再收腕起拍', () => {
  const cat = new Animator('rearUp')
  function sample(dt) {
    const p = play(cat, 'rearUp', dt)
    assert.ok(p.chest[2] < p.hip[2] - 3)
    assert.ok(p.foreR.at(-1)[1] < p.chest[1])
    const [, y, z] = p.foreL.at(-1)
    return { hip: p.hip[1], chest: p.chest[1], y, z }
  }
  const up = sample(.9), peek = sample(.22), ready = sample(.16)
  assert.ok(peek.hip < up.hip - .5)
  assert.ok(peek.y > up.y + 2 && peek.y < peek.chest + 4)
  assert.ok(peek.z > ready.z + 2)
})

test('直身虚拍时后掌踩实，两爪在胸前交替绕圈，中途可以收爪坐下', () => {
  const cat = new Animator('rearUp')
  const pads = p => [p.hindL.at(-1), p.hindR.at(-1)]
  const planted = pads(cat.pose)
  play(cat, 'rearUp', 1.38)
  const strokes = []
  for (let i = 0; i < 108; i++) {
    const before = cat.pose
    const p = play(cat, 'rearUp', 1 / 120)
    assert.ok(p.head[1] > 98)
    assert.ok(pads(p).every((v, i) => v.every((n, k) => Math.abs(n - planted[i][k]) < .1)))
    for (const key of ['foreL', 'foreR']) {
      // 同一高度上，下拍要比上收离胸口更远，单纯上下摆动无法通过。
      const y0 = before[key].at(-1)[1], [, y, z] = p[key].at(-1)
      if (y0 > 76 && y <= 76) {
        strokes.push(key)
        assert.ok(z - p.chest[2] > 48)
      }
      if (y0 < 76 && y >= 76) assert.ok(z - p.chest[2] < 23)
    }
  }
  assert.deepEqual(strokes, ['foreL', 'foreR', 'foreL'])
  const p = play(cat, 'sit', 1.6)
  assert.ok(p.seated[0] > .95 && p.foreL.at(-1)[1] < 7 && p.foreR.at(-1)[1] < 7)
})

test('直身和招手时肩肘留在胸侧，颈骨不向后顶出领口', () => {
  for (const name of ['rearUp', 'wave']) {
    const cat = new Animator(name)
    play(cat, name, .9)
    for (let i = 0; i < 174; i++) {
      const p = play(cat, name, 1 / 120)
      for (const [shoulder, elbow] of [p.foreL, p.foreR]) {
        assert.ok(Math.abs(shoulder[0] - p.chest[0]) < 12, name)
        assert.ok(Math.abs(elbow[0] - p.chest[0]) < 20, name)
      }
      const { Scarf, Neck0 } = skeleton(p)
      // 沿领巾的前后轴测颈骨相对领心的后移量。
      const setback = Scarf.axes[2].reduce((sum, n, j) => sum + n * (Scarf.origin[j] - Neck0.end[j]), 0)
      assert.ok(setback < 4, name)
    }
  }
})

test('只对新一轮的静止球抽一次试探，直接玩时才立即发球', t => {
  const cat = new Companion(false)
  const roll = t.mock.method(runInNewContext('Math', scene), 'random', () => .9)
  cat.state = 'wait'
  cat.ball = { x: 4, y: 3, vx: 0, vy: 0, push: t.mock.fn() }
  cat.pursue = target => { cat.target = target }
  for (const [chance, name] of [[.1, 'highPaw'], [.2, 'lowPaw'], [.36, 'rearUp']]) {
    roll.mock.mockImplementationOnce(() => chance)
    cat.offerBall()
    assert.equal(cat.target.probe, name)
  }
  assert.equal(cat.ball.push.mock.callCount(), 0)
  cat.offerBall()
  assert.equal(cat.target.probe, null)
  cat.state = 'play'
  cat.offerBall()
  cat.state = 'wait'
  cat.ball.vx = 2
  cat.offerBall()
  assert.equal(roll.mock.callCount(), 4)
  assert.equal(cat.ball.push.mock.callCount(), 3)
})

function wake(name, heading, facing = heading) {
  scene.angle = 0
  scene.gait = name
  scene.animator = new Animator(name, poses[name])
  scene.chaseTarget = () => ({ heading, facing })
  const cat = new Companion(false)
  return () => {
    cat.age += 1 / 120
    cat.riseToPlay(1 / 120)
    return scene.animator.pose
  }
}

test('坐卧时光点出现在身后，先转头再换脚，支撑爪不随身体扫过地面', () => {
  for (const name of ['sit', 'sleep']) {
    for (const side of [-1, 1]) {
      const step = wake(name, side * 2.9)
      let looked = false, stepped = false
      let contact
      for (let i = 0; i < (name === 'sit' ? 51 : 154); i++) {
        const p = step()
        if (side * p.angles[0] > .25 && Math.abs(scene.angle) < .15) looked = true
        if (side * scene.angle > .25 && p.seated[0] > .5) stepped = true
        if (Math.abs(scene.angle) < .02) continue
        const feet = [p.foreL, p.foreR, p.hindL, p.hindR]
        assert.ok(feet.filter(leg => leg.at(-1)[1] < 7).length >= 2)
        if (Math.abs(scene.angle) < .31) {
          const pad = yaw((side > 0 ? p.foreL : p.foreR).at(-1), scene.angle)
          contact ??= pad
          assert.ok(pad.every((v, k) => Math.abs(v - contact[k]) < .05))
        }
      }
      assert.ok(looked && stepped && contact && side * scene.angle > 1)
    }
  }
})

test('熟睡时光点跨过正后方，顺着脸颊原有的朝向换脚', () => {
  const step = wake('sleep', Math.PI, 2.77)
  const side = Math.sign(scene.animator.pose.angles[0])
  for (let i = 0; i < 143; i++) {
    if (i === 42) scene.chaseTarget = () => ({ heading: -3.12, facing: -2.79 })
    assert.ok(side * step().angles[0] > 0)
  }
  assert.ok(side * scene.angle > .8)
})

test('光点贴近身后只需后退时，按光点方向回头', () => {
  const step = wake('sleep', 2.8, -1e-16)
  for (let i = 0; i < 65; i++) {
    const p = step()
    if (i >= 48) assert.ok(p.angles[0] > .8)
  }
  assert.equal(scene.angle, 0)
})
