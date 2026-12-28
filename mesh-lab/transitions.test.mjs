import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

// 与网页按相同顺序加载纯动作脚本，无需 WebGL。
const scripts = ['../motion-lab/math.js', 'skeleton.js', '../motion-lab/motion.js', 'activities.js', 'transitions.js']
const source = scripts.map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n')
const { Animator, mirrorBelly, skeleton } = runInNewContext(source + '\n;({ Animator, mirrorBelly, skeleton })', { structuredClone })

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
