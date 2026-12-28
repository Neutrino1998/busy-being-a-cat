import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// 与网页按相同顺序加载纯动作脚本，无需 WebGL。
const scripts = ['../motion-lab/math.js', 'skeleton.js', '../motion-lab/motion.js', 'activities.js', 'transitions.js', 'companion.js']
const source = scripts.map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n')
const scene = { structuredClone, $: () => ({ value: .75 }), wrap: a => Math.atan2(Math.sin(a), Math.cos(a)) }
const { Animator, mirrorBelly, skeleton, Companion, yaw } = runInNewContext(
  source + '\n;({ Animator, mirrorBelly, skeleton, Companion, yaw })', scene)

const poses = { stand: 0, sit: 0, sleep: 4, belly: 2.6 }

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

test('四种支撑姿势的十二个方向均可到达', () => {
  for (const [from, at] of Object.entries(poses)) {
    for (const to of Object.keys(poses)) {
      if (from === to) continue
      const cat = new Animator(from, at)
      const p = play(cat, to, 4.9)
      const label = from + ' → ' + to
      assert.equal(p.seated[0] > .9, to === 'sit' || to === 'sleep', label)
      assert.equal(p.rest[1] > .95, to === 'sleep', label)
      assert.equal(p.recline[0] > .95, to === 'belly', label)
      assert.ok(!cat.transition, label)
    }
  }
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
  mirrorBelly(cat.control)
  for (const name of ['rub', 'belly']) {
    for (let i = 0; i < 10; i++) assert.ok(play(cat, name, .1).recline[1] > 2)
  }
  const sleeping = new Animator('sleep', 4)
  assert.ok(play(sleeping, 'dream', .5).rest[1] > .95)
  assert.ok(play(sleeping, 'sleep', .5).rest[1] > .95)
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
