import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const files = ['../motion-lab/math.js', 'skeleton.js', '../motion-lab/motion.js', 'activities.js',
  'transitions.js', 'ledge.js', 'wall.js', 'companion.js']
const yard = { structuredClone, width: 1200, height: 1000, chaseView: .53, paw: 1,
  chaseSize: () => 1000 / 328, spot: [900, 105], landing: [290, 215] }
const { Ledge, solvePose, skeleton, distance, wallHeight, yardFraming, Companion } = runInNewContext(
  files.map(path => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n')
    + '\n;({ Ledge, solvePose, skeleton, distance, wallHeight, yardFraming, Companion })', yard)

test('横竖屏切换时保留整个小院，横纵每单位占用相同的像素', () => {
  for (const [w, h] of [[1200,1000], [1920,1080], [2560,1080], [390,844], [844,390]]) {
    const { side, top, bottom } = yardFraming(w, h)
    assert.ok(side >= 0 && top >= 0 && bottom >= 0)
    assert.ok(Math.min(side, bottom) < 1e-6)
    assert.ok(Math.abs((w - 2 * side) / 12 - (h - top - bottom) / 10) < 1e-6)
  }
})

test('宽屏右侧的光点能从木台右沿直扑，也能从同侧跳回', () => {
  const cat = new Companion(false)
  cat.state = 'play'
  for (const high of [true, false]) {
    cat.high = high
    const { launch, end, edge } = cat.route(high ? yard.landing : yard.spot)
    const [upper, lower] = high ? [launch, end] : [end, launch]
    assert.ok(upper[0] < .47 && lower[0] > .47)
    assert.ok(edge > 0 && edge < 1 && [...launch, ...end].every(Number.isFinite))
  }
})

test('第一下压低后仍踩住地面，回弹后再蹲深发力', () => {
  for (const wall of [false, true]) for (const high of [false, true]) {
    const jump = new Ledge(wall)
    jump.high = high
    const [first, lift, second] = [-.41, -.30, -.18].map(t => solvePose(jump.frame(.72 + t).p))
    for (const key of ['hip', 'chest']) {
      assert.ok(lift[key][1] > first[key][1] + 4)
      assert.ok(second[key][1] < first[key][1] - 3)
    }
    for (const key of ['hindL', 'hindR', 'foreL', 'foreR']) {
      for (const pose of [first, lift]) assert.ok(pose[key].at(-1)[1] < 7)
    }
  }
})

test('正常倍速下蹲稳瞄准、抬胸蹬地，前掌触地后仍留出收腿和回身的时间', () => {
  function measure(wall, high, chasing) {
    const jump = new Ledge(wall)
    jump.high = high
    jump.elapsed = 0
    let ticks = 0
    const until = phase => {
      while (jump.elapsed < phase && ticks < 480) {
        jump.advanceJump(1 / 120, chasing)
        ticks++
      }
      assert.ok(jump.elapsed >= phase)
      return ticks / 120
    }
    const planted = until(.72 - .43)
    const rising = until(.72 - .18)
    const start = until(.72)
    const contact = until(.72 + (wall && !high ? .19 : jump.flight))
    const touch = until(.72 + jump.flight)
    const hipsLow = until(.72 + jump.flight + .21)
    const stable = until(.72 + jump.flight + .46)
    if (!chasing) {
      assert.ok(rising - planted > .4 && rising - planted < .6)
      assert.ok(start - rising > .16 && start - rising < .28)
    }
    assert.ok(hipsLow - touch > .13 && hipsLow - touch < .21)
    assert.ok(stable - touch > .4 && stable - touch < .55)
    return { start, duration: contact - start, climb: touch - contact }
  }
  for (const high of [false, true]) {
    const bench = measure(false, high, false), chase = measure(false, high, true)
    assert.ok(chase.start < bench.start - .1)
    assert.ok(bench.start > .9 && bench.start < 1.15)
    for (const jump of [bench, chase]) assert.ok(jump.duration > .16 && jump.duration < .25)
    assert.ok(Math.abs(bench.duration - chase.duration) < .01)
  }
  const up = measure(true, false, false), down = measure(true, true, false)
  assert.ok(up.duration < .13 && up.climb > .9 && up.climb < 1.2)
  assert.ok(down.duration > .26 && down.duration < .36)
})

test('空中收腿时肩髋中点仍水平匀速，各高度下落加速度一致', () => {
  const dt = 1 / 120
  for (const [wall, high] of [[false, false], [false, true], [true, true]]) {
    const jump = new Ledge(wall)
    jump.high = high
    jump.elapsed = .72
    const path = []
    while (jump.elapsed < .72 + jump.flight) {
      const { x, y, level, p } = jump.frame()
      path.push([
        x + (high ? -1 : 1) * (p.hip[2] + p.chest[2]) / 2,
        y + (wall ? wallHeight : 55) * level + (p.hip[1] + p.chest[1]) / 2
      ])
      jump.advanceJump(dt)
    }
    for (let i = 2; i < path.length; i++) {
      const acceleration = axis => (path[i][axis] - 2 * path[i-1][axis] + path[i-2][axis]) / dt ** 2
      assert.ok(Math.abs(acceleration(0)) < .01)
      assert.ok(Math.abs(acceleration(1) + 4800) < .01)
    }
  }
})

test('蓄力时髋后移，前掌先离地，前肩先于髋部吸收落地冲击', () => {
  for (const high of [true,false]) {
    const jump = new Ledge()
    jump.high = high
    const pose = t => solvePose(jump.motion(.72+t).p)
    const stand = pose(-.72), low = pose(-.18), push = pose(0)
    assert.ok(low.hip[2] < stand.hip[2]-6)
    assert.ok(low.hip[1] < stand.hip[1]-14 && low.chest[1] < stand.chest[1]-11)
    assert.ok(push.hip[1] > low.hip[1]+18)
    assert.ok(push.foreL[2][1] > 12 && push.hindL[3][1] < 7)
    const touch = pose(jump.flight), front = pose(jump.flight+.1), rear = pose(jump.flight+.21)
    assert.ok(touch.foreL[2][1] < 8 && touch.hindL[3][1] > 23)
    assert.ok(front.chest[1] < touch.chest[1]-6)
    assert.ok(rear.hip[1] < front.hip[1]-8 && rear.hindL[3][1] < 7)
    for (const offset of [0,.04,.08,.12,.165]) {
      const {p,remaining} = jump.motion(.72+jump.flight+offset)
      for (const side of ['foreL','foreR']) {
        assert.ok(Math.abs(p[side][1][2]-remaining-stand[side][2][2]) < .001)
      }
    }
  }
})

test('蹬墙时后脚踩实，攀沿时前爪固定，髋部先沉再收', () => {
  const wall = new Ledge(true)
  const at = t => {
    const {x, level, p} = wall.frame(.72+t)
    const world = ([side,y,z]) => [side,level*wallHeight+y,x+z]
    const pose = solvePose(p)
    return {hip:world(pose.hip),front:world(pose.foreL[3]),back:world(pose.hindR[4])}
  }
  for (const t of [.4,.45,.49]) {
    const {back} = at(t)
    assert.ok(Math.abs(back[2]+5.75) < 1)
    assert.ok(distance(at(.4).back,back) < .01)
  }
  for (const t of [.62,.72,.8,.92]) {
    const {front} = at(t)
    assert.ok(front[2] > 0 && Math.abs(front[1]-wallHeight-6) < 1)
    assert.ok(distance(at(.62).front,front) < .01)
  }
  assert.ok(at(.74).hip[1] < at(.65).hip[1])
  assert.ok(at(.95).hip[1] > at(.74).hip[1]+18)
})

test('攀墙起落和换脚全程骨架连续，落稳后可以按相反方向返回', () => {
  for (const wall of [true,false]) {
    const jump = new Ledge(wall)
    for (const target of [true,false]) {
      jump.choose(target)
      let previous
      for (let i=0;i<480;i++) {
        jump.step(1/120)
        const f = jump.frame()
        const rig = skeleton(solvePose(f.p))
        for (const bone of Object.values(rig)) assert.ok(bone.axes.flat().every(Number.isFinite))
        if (previous) {
          for (const key of ['LegL1','LegR1','ArmL1','ArmR1','Head']) {
            assert.ok(distance(rig[key].end,previous[key].end) < 14, key+' at '+jump.elapsed)
          }
        }
        previous = rig
        if (jump.high === target) break
      }
      assert.equal(jump.elapsed,null)
      assert.equal(jump.high,target)
      assert.equal(jump.frame().level,Number(target))
    }
  }
})
