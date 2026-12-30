const $ = id => document.getElementById(id)
const stage = $('stage'), canvas = $('model'), wire = $('skeleton')
const sceneBox = stage.querySelector('.scene')
const lines = wire.getContext('2d')
const ground = document.querySelector('.ground')
const settings = [...document.querySelectorAll('.settings input[type=range]')]
const actions = [...document.querySelectorAll('[data-action]')]
const fullAction = $('fullAction')
const layers = [...document.querySelectorAll('[data-layer]')]
const guide = document.querySelector('dialog')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const angles = { life: .15, sit: 0, tilt: 0, loaf: .35, stand: TAU / 9, wave: 0, stretch: 1.14, arch: 1.19, stalk: .46, highPaw: 1.08, lowPaw: 1.22, rearUp: 1.14, scratch: -.98, belly: 1.27, bellyStretch: 1.44, ball: 1.05, walk: 1, run: 1.14, sleep: .69, groom: .76, eat: .96, pet: .75, dream: .67, rollover: 1.03, rub: 1.28, chase: 0, ledge: 1.31, wall: 1.44 }
const orbit = $('orbit')
const pitches = { loaf: .13, sleep: .48, arch: .09, stalk: .19, highPaw: .12, lowPaw: .15, rearUp: .13, scratch: .075, belly: .48, bellyStretch: .91, pet: .1, dream: .34, rollover: .34, rub: .52, eat: .28 }
const jumpAction = name => name === 'ledge' || name === 'wall'
const yardAction = name => name === 'life' || jumpAction(name)
const touchAction = name => !!orbit && !!touches[name]
const touchTips = {
  pet: '爱心亮起时开始摸头。坐着时尾巴盘在爪前，站起来被摸时尾巴会竖直。',
  dream: '脸颊先迎向手，耳朵和尾尖跟着动。暂停后从上方看看，前后爪仍然收在身下。',
  rollover: '从坐姿开始，持续摸头约 1.2 秒。用慢放看它怎样压低肩膀、侧躺，再翻出肚皮。',
  rub: '摸到肚皮时它会眯眼、收腕、轮流蹬后脚。打开「叠加骨骼」看胸廓和骨盆的摆动。'
}
const moodButtons = [...document.querySelectorAll('[data-mood]')]
const tips = orbit ? [
  '暂停「走路」，打开转台。蓝绿和橙色区分远近，观察肩胛、肘和爪子怎样连接。',
  '左右拖动旋转，上下拖动看头顶和下巴。调节尾巴粗细，看看圆环怎样跟着骨骼弯曲。',
  '开启「叠加骨骼」。颜色交接的地方会同时受多根骨骼影响，试着看弯曲的尾巴。',
  '打开「转台」观察各个角度。暂停动作后，转台仍然可以继续转动。'
] : [
  '选「走路」后按暂停，左右拖动黑猫。正面重叠的关节，转到侧面就分开了。',
  '开启「叠加骨骼」，调节「尾巴粗细」，观察关节位置是否变化。',
  '橙色在轮廓内，蓝绿色在轮廓外。拖动「轮廓融合」，看看耳根的拐角怎么变圆。',
  '按下暂停，依次切换四个阶段，看看同一个姿势是怎么变成黑猫的。'
]

let render, animator, action, layer, playing, overlay, angle, goalAngle, zoom
let width, height, ratio, lastTime, request, drag
let gate, sideMargin = 0, lowerMargin = 0
let paw = -1, pace = 0
let orbiting = false, elevation = .038
let viewMove, span = 141, centerY = 54, landingAction
let chaseView = .36
const dayPanel = $('dayPanel') ? setupDayPanel($('dayPanel'), () => { draw(); schedule() }) : null
// 小院和单动作展示分别记住用户调过的材质，切换时只交换这一组参数。
let otherMaterial = { stroke: 0, blend: 1 }
let ledge, sceneFrame, companion, attention, headOnStage
const idlePreview = { state: 'wait', pose(p) { attention.apply(p, animator.time, angle, elevation) } }
let landing = [0, 0]
let mouse = [0, 0], position = [0, 0], spot = [0, 0], gait = 'sit'
const framing = { life: 0, chase: 0, sit: 1, tilt: 1, loaf: 1.1, stand: 1, wave: 1, walk: .98, run: .82, stretch: .91, arch: .95, stalk: 1, highPaw: .95, lowPaw: .95, rearUp: .74, scratch: 1.04, belly: .96, bellyStretch: .95, sleep: 1.07, groom: 1, eat: .92, pet: 1, dream: 1.18, rollover: 1, rub: 1.07, ledge: 0, wall: 0 }
const sampleTime = { life: 0, sit: 0, tilt: 1.12, loaf: 2, stand: 0, wave: 1.12, stretch: orbit ? 4.05 : 1.71, arch: 1.66, stalk: .78, highPaw: 1.22, lowPaw: 1.39, rearUp: 1.68, scratch: 1.5, belly: 2.6, bellyStretch: 2.16, ball: 4.82, walk: .22, run: .06, sleep: 4, groom: .88, eat: 1.06, pet: 1.08, dream: .78, rollover: 2.36, rub: 1.12, chase: 0, ledge: .88, wall: 1.33 }
const chaseSize = () => action === 'wall' ? wallScale() : yardAction(action) ? yardScale() : min(width / 360, height / 300)
const floorY = () => height * (yardAction(action) ? deck.floor : .38)
const spotRange = () => height * .18
const wrap = a => Math.atan2(sin(a), cos(a))

// 追光时把鼠标映射到地面，给头、尾和脚各留出活动空间。
function setSpot(x, y) {
  spot = [clamp(x, -1, 1) * width * .34, clamp(y, -1, 1) * spotRange()]
  // 从光点侧方接近，给落爪留出空间。上方目标也不会跑到猫背上。
  const [dx, dz] = groundOffset()
  if (Math.abs(dx) > 12) paw = dx > 0 ? -1 : 1
  const side = -paw
  const approach = side * clamp(Math.atan2(Math.abs(dx), dz), .54, 1.94)
  const tip = tapPoint(paw)
  const offset = projectPoint(tip, approach - Math.atan2(tip[0], tip[2]), chaseView)
  landing = spot.map((coord, i) => coord - offset[i] * chaseSize())
  // 光点钻到肚子下方时，沿当前朝向退出一臂的距离。靠墙时仍从侧面接近。
  if (companion && !companion.high && Math.hypot(dx, dz) < 28) {
    const forward = projectPoint(tip, angle, chaseView)
    const retreat = spot.map((coord, i) => coord - forward[i] * chaseSize())
    if (Math.abs(retreat[0]) + 72 * chaseSize() < width / 2) landing = retreat
  }
  showSpot()
}

function showSpot() {
  $('spot').style.left = width / 2 + spot[0] + 'px'
  $('spot').style.bottom = floorY() + spot[1] + 'px'
}

// 把光点反投影到爪垫中心所在的平面。距离、步频、视线和拍爪都以此为准。
function groundOffset() {
  const x = (spot[0] - position[0]) / chaseSize()
  const y = (spot[1] - position[1]) / chaseSize()
  return [x, (tapPoint(paw)[1] * cos(chaseView) - y) / sin(chaseView)]
}

function touchingTarget() {
  if (gait !== 'tap') return false
  const foot = yaw((paw < 0 ? animator.pose.foreL : animator.pose.foreR).at(-1), angle)
  const [dx, dz] = groundOffset()
  return Math.hypot(dx - foot[0], tapPoint(paw)[1] - foot[1], dz - foot[2]) < pawRadius
}

function chaseTarget() {
  const size = chaseSize()
  const [dx, dz] = groundOffset()
  const range = Math.hypot(dx, dz)
  const heading = range < .01 ? angle : Math.atan2(dx, dz)
  const x = (landing[0] - position[0]) / size
  const z = (position[1] - landing[1]) / (size * sin(chaseView))
  const gap = Math.hypot(x, z)
  const close = 1 - ease(gap, 0, 70)
  const path = Math.atan2(x, z)
  const [px, , pz] = tapPoint(paw)
  // 身体沿路径转向，快到落点时把出爪的一侧送到前面。视线独立跟踪目标。
  const route = clamp(wrap(path - heading), -1, 1)
  let facing = heading + route * (1 - close) - Math.atan2(px, pz) * close
  // 后退时用落脚位置到光点的方向确定朝向，避免为了看脚下反身跑一圈。
  const backwards = cos(path - angle) < -.25
  if (companion && !companion.high && backwards && gap > 1 && range < 78) {
    const stance = Math.atan2(dx - x, dz - z) - Math.atan2(px, pz)
    facing += wrap(stance - facing) * (1 - ease(range, 58, 78))
  }
  return { facing, range, heading, gap, close, backwards }
}

function chase(dt, body) {
  const { facing, range, heading, gap, close, backwards } = chaseTarget()
  goalAngle = facing
  const turn = wrap(goalAngle - angle), bearing = wrap(heading - angle)
  const steering = body ? body.steer(turn, bearing, range, dt) : { spin: clamp(turn * 17, -13, 13), bearing, plant: 0, bend: 0 }
  const { spin, plant, bend } = steering
  const aligned = 1 - ease(Math.abs(turn - bend), .45, 1.64)
  const speedLimit = body?.target?.probe ? walkStep * walkHz : backwards ? 85 : 368
  const desired = min(gap * 11, speedLimit) * aligned
  pace += (desired - pace) * (1 - Math.exp(-dt * 23))
  const fraction = min(1, pace * dt / max(.001, gap))
  position = mix(position, landing, fraction)

  const settled = gait === 'tap'
  if (gap < (settled ? 6 : 2) && Math.abs(turn) < (settled ? .16 : .065) && pace < 60) gait = 'tap'
  else gait = pace > (gait === 'run' ? 130 : 168) ? 'run' : 'walk'
  const cadence = gait === 'run' ? pace / runStep : max(Math.abs(spin) * .18, clamp(pace / walkStep, .4, 2.45)) * (backwards && !plant ? -1 : 1)
  return { ...steering, cadence, close, range, paw, pace, heading, clock: animator.time }
}

function poseOnLedge(dt) {
  // 和小院共用起身过程，前后爪重新承重后才进入助跑。
  if (ledge.preparing) {
    sceneFrame = ledge.frame()
    angle = goalAngle = sceneFrame.facing
    if (!dt) return
    animator.step(dt, 'stand', [0, 0], 0, +$('damping').value)
    ledge.clock = animator.time
    ledge.breeze.step(ledge.clock)
    if (animator.preparing || animator.pose.seated[0] > .12) return
    ledge.start = animator.control
    ledge.startTime = ledge.clock
    ledge.preparing = false
    animator.transition = null
    for (const key in animator.velocity) animator.velocity[key] = zeros(animator.velocity[key])
    ledge.wait = 0
  }
  ledge.step(dt)
  ledge.breeze.step(ledge.clock)
  sceneFrame = ledge.frame()
  // 助跑的第一步接住上一帧的后脚位置和尾姿。
  if (ledge.start) {
    const t = (ledge.clock - ledge.startTime) / .24
    if (t >= 1) ledge.start = null
    else blendControls(sceneFrame.p, ledge.start, smooth(t))
  }
  angle = goalAngle = sceneFrame.facing
  animator.time = ledge.clock
  animator.control = sceneFrame.p
  animator.pose = solvePose(sceneFrame.p)
  animator.pose.bend = sceneFrame.bend
}

// 俯角和取景宽度与骨架一起过渡。相机走短弧，手动拖动随时接管。
const frameSpan = name => (moods[name] && name !== 'sit') || name === 'pet' || name === 'arch' || name === 'stalk' || (orbit && probes[name]) ? 212
  : name === 'eat' ? 194 : name === 'run' ? 171 : name === 'stretch' || name === 'bellyStretch' ? 180 : 141
// 直身时给耳尖留白。整段动作共用一个取景中心，镜头不会随抬爪上下晃。
const frameCenterY = name => name === 'rearUp' ? 63 : name === 'loaf' ? 43 : 54

function moveView(dt) {
  const view = viewMove
  if (!view) return
  view.time += dt
  const u = smooth(view.time / view.duration)
  span = view.span + (frameSpan(action) - view.span) * u
  centerY = view.centerY + (frameCenterY(action) - view.centerY) * u
  zoom = view.zoom + (framing[action] - view.zoom) * u
  if (!view.manual) {
    angle = wrap(view.angle + wrap(goalAngle - view.angle) * u)
    elevation = view.pitch + (view.target - view.pitch) * u
  }
  if (u === 1) viewMove = null
}

function airborne() {
  const jump = jumpAction(action) ? ledge : companion?.jump
  return jump?.airborne
}

// 仿真时钟与显示帧率分开。单步和正常播放使用完全相同的更新路径。
function advance(dt) {
  const steps = Math.ceil(120 * dt)
  for (let i = 0; i < steps; i++) {
    const h = dt / steps
    if (landingAction && !airborne()) setAction(landingAction)
    if (jumpAction(action)) { poseOnLedge(h); continue }
    if (companion) { companion.step(h); continue }
    const chasing = action === 'chase'
    const focus = chasing ? chase(h) : null
    const turn = chasing ? wrap(goalAngle - angle) : 0
    if (chasing) angle = wrap(angle + focus.spin * h)
    moveView(h)
    animator.step(h, chasing ? gait : action, mouse, clamp(turn * 2, -1, 1), +$('damping').value, focus, attention ? idlePreview : null)
  }
}

function drawBones(frame, x, y, scale) {
  lines.save()
  lines.translate(x, height - y)
  lines.scale(scale, -scale)
  lines.lineCap = lines.lineJoin = 'round'
  const unit = max(.68, 2.4 / scale)
  // 深度较大的关节靠近镜头，后画。短骨链保留每个端点。
  for (const chain of frame.bones.sort((a, b) => a[0][2] - b[0][2])) {
    const tone = chain[0][2] > 7 ? '#c06432' : '#307b80'
    const small = chain.length > 6
    lines.beginPath()
    for (const p of chain) lines.lineTo(p[0], p[1])
    lines.strokeStyle = '#fff8e7'
    lines.lineWidth = unit * 1.85
    lines.stroke()
    lines.strokeStyle = tone
    lines.lineWidth = unit
    lines.stroke()
    for (const p of chain) {
      lines.beginPath()
      lines.arc(p[0], p[1], unit * (small ? .86 : 1.65), 0, TAU)
      lines.fillStyle = '#fff9eb'
      lines.fill()
      lines.strokeStyle = tone
      lines.lineWidth = unit * .75
      lines.stroke()
    }
  }
  lines.restore()
}

function draw() {
  const chasing = action === 'chase' || action === 'life'
  const base = min(width / span, (height - 110) / 126)
    / (1 + Math.abs(elevation - .038) * .38)
  const tiny = chaseSize()
  const climbing = jumpAction(action)
  const scale = tiny + (base - tiny) * zoom
  const yard = climbing ? ledge : action === 'life' ? companion : null
  const wall = action === 'wall'
  const rise = wall ? wallRise() : yard ? deck.top - deck.depth : 0
  const floor = wall ? wallFloor : climbing ? deck.floor + deck.depth : 0
  if (climbing && layer !== 3) {
    const platform = $('platform').style
    platform.left = deck.left * 100 + '%'
    platform.right = wall ? '0' : (1 - yardBounds.bench[2] / 12) * 100 + '%'
    platform.bottom = (floor - (wall ? wallDepth : deck.depth) + (wall ? 0 : rise)) * 100 + '%'
    platform.height = (wall ? rise + 2 * wallDepth : 2 * deck.depth) * 100 + '%'
  }
  // 吃饭时绕猫和碗之间的点取景。俯视也给碗沿留出空间。
  const dish = animator.pose.dish[0]
  const dx = 18 * sin(angle) * dish * scale
  const dy = 18 * cos(angle) * sin(elevation) * dish * scale
  const altitude = climbing ? rise * sceneFrame.level + sceneFrame.y * cos(chaseView) * scale / height : 0
  const x = climbing ? width * deck.left + sceneFrame.x * scale : width / 2 + position[0] - dx
  const y = climbing ? height * (floor + altitude)
    : chasing ? floorY() + position[1]
    : height * .5 + dy - scale * (centerY - 17 * animator.pose.rest[0] - (54 - 44 * cos(elevation)) * dish - 33 * animator.pose.recline[0])
  const blend = layer === 1 ? 0 : +$('blend').value
  const rig = buildRig(animator.pose, angle, animator.time, +$('tail').value, blend, climbing || chasing ? chaseView : elevation)
  if (attention) headOnStage = [x + rig.head[0] * scale, height - y - rig.head[1] * scale, scale]
  if (action === 'eat') rig.eaten = eatenAt(animator.elapsed % mealDuration)
  if (touchAction(action) && animator.action === action && layer === 3) {
    const { t, released } = touchAt(action, animator.elapsed)
    drawHeart(x + rig.head[0] * scale, height - y - rig.head[1] * scale, scale * rig.headScale, t, released)
  }
  if (action === 'chase') $('spot').classList.toggle('hit', touchingTarget())
  if (companion) companion.display(rig, x, y, scale)
  const flight = companion?.flight
  const high = climbing ? sceneFrame.x >= 0 : flight ? flight.level : companion?.high
  const shadowY = climbing ? height * (floor + (high ? rise : 0))
    : flight ? floorY() + flight.shadowY : y
  const opacity = climbing ? (1 - sceneFrame.air * .85) * ease(Math.abs(sceneFrame.x), 0, 22) : flight?.opacity ?? 1
  const diameter = (climbing ? 82 - sceneFrame.air * 35 : chasing ? 85 + 36 * Math.abs(sin(angle)) : 98 + 34 * (1 - rig.seated) + 22 * dish) * scale
  const reach = orbit && !chasing && !climbing ? bellyReach(animator.control) * sin(angle) ** 2 : 0
  Object.assign(ground.style, {
    width: diameter * (1 + .27 * reach) + 'px',
    height: (chasing ? scale * (24 + 20 * (1 - rig.seated) * Math.abs(cos(angle))) : diameter * (1 - .29 * reach) * max(.15, Math.abs(sin(elevation)))) + 'px',
    left: x + dx + 'px', top: height - shadowY + dy + 'px',
    opacity,
  })
  if (orbit) {
    const shadow = $('toyShadow')
    const [side, forward, radius] = rig.toy
    shadow.hidden = chasing || climbing || radius < .1
    if (!shadow.hidden) {
      const [u, v] = projectPoint([side, 0, forward], angle, elevation)
      Object.assign(shadow.style, {
        left: x + scale * u + 'px', top: height - y - scale * v + 'px',
        width: 2.3 * radius * scale + 'px', height: .54 * radius * scale + 'px'
      })
    }
  }
  // 起跳到落地的高度连续变化，影子由同一帧的网格投到石板或长凳。
  const scene = yard && (!climbing || layer === 3) ? {
    rise: wall ? rise : 0,
    altitude: climbing ? altitude : (high ? rise : 0) + (y - shadowY) / height,
    bowl: scaleBy(wall ? [width*.095, height*.169] : bowlCenter(), ratio), eaten: yard.eaten ?? 0, light: dayPanel.light,
    breeze: yard.breeze, ball: yard.ball,
    laser: companion?.chasingLight
      ? [0.5 + spot[0] / width, deck.floor + spot[1] / height, companion.target.high ? rise : 0]
      : null
  } : null
  render(rig, layer, [x * ratio, y * ratio, scale * ratio], blend, +$('stroke').value, scene, gate)
  canvas.style.opacity = layer === 0 ? '.12' : '1'
  lines.save()
  lines.resetTransform()
  lines.clearRect(0, 0, wire.width, wire.height)
  lines.restore()
  if (overlay || layer === 0) drawBones(rig, x, y, scale)
  const degrees = Math.round(angle * 360 / TAU) + '°'
  if ($('angle').lastElementChild.textContent !== degrees) $('angle').lastElementChild.textContent = degrees
}

function tick(now) {
  request = requestAnimationFrame(tick)
  if (lastTime && now - lastTime < 15) return
  if (lastTime) {
    const dt = min(.08, (now - lastTime) / 1000)
    if (orbiting) angle = goalAngle = wrap(angle + dt * TAU / 12)
    if (dayPanel?.active) dayPanel.advance(dt)
    if (playing) advance(dt * +$('speed').value)
  }
  lastTime = now
  draw()
  if (!playing && !orbiting && !dayPanel?.active) schedule()
}

function schedule() {
  cancelAnimationFrame(request)
  // 播放中改选动作保留帧时钟，快速点击也不会反复空等首帧。
  if ((playing || orbiting || dayPanel?.active) && !document.hidden && !guide.open) request = requestAnimationFrame(tick)
  else lastTime = null
}

function updateSettings() {
  for (const input of settings) {
    const value = Number(input.value)
    input.style.setProperty('--progress', (value - input.min) / (input.max - input.min) * 100 + '%')
    input.labels[0].querySelector('output').value = input.id === 'blend' || input.id === 'tail'
      ? Math.round(value * 100) + '%' : value.toFixed(input.id === 'stroke' ? 1 : 2)
  }
}

function syncActions() {
  const selected = companion?.chasingBall ? 'ball' : action
  if (fullAction) fullAction.value = selected
  for (const button of actions) button.setAttribute('aria-pressed', button.dataset.action === selected)
}

function sync() {
  syncActions()
  for (const button of layers) button.setAttribute('aria-pressed', +button.dataset.layer === layer)
  const chasing = action === 'chase'
  const climbing = jumpAction(action)
  const living = action === 'life'
  const interactive = living || chasing || climbing
  const yard = yardAction(action) && layer === 3
  dayPanel?.show(yard)
  stage.classList.toggle('yard', yard)
  stage.classList.toggle('touch', touchAction(action) && layer === 3)
  stage.classList.toggle('life', living)
  stage.classList.toggle('ledge', climbing)
  stage.classList.toggle('chase', chasing)
  stage.classList.toggle('paused', !playing)
  if (orbit) {
    $('behind').hidden = !chasing
    $('feed').hidden = $('gust').hidden = !living || layer !== 3
    orbit.hidden = interactive
    orbit.setAttribute('aria-pressed', orbiting)
  }
  stage.setAttribute('aria-label', living ? '陪伴，摸头或按 M 安抚，持续摸头让它在地上翻身，仰卧时可以揉肚皮，点添粮、木碗或按 F 喂饭，拨动条纹球或拖动光点逗猫，上方向键去高台，下方向键回地面，空格暂停或播放'
    : action === 'wall' ? '蹬墙跳，按右方向键攀上木墙，左方向键跳下，空格暂停或播放'
    : climbing ? '跳高台，按右方向键跳上木台，左方向键回到地面，空格暂停或播放'
    : chasing ? '追光，移动指针或按左右方向键放置光点，空格暂停或播放'
      : '黑猫预览，左右拖动或按方向键旋转，空格暂停或播放' + (orbit ? '，上下拖动调整俯仰' : ''))
  $('hint').textContent = living ? '摸摸头 · 点木碗 · 拨球 · 拖光点' : action === 'wall' ? '点木墙攀上 · 点地面跳下' : climbing ? '点木台跳上 · 点地面跳下' : chasing ? '移动光点，让黑猫追逐' : orbit ? '左右旋转 · 上下俯仰' : '左右拖动旋转'
  $('status').textContent = playing ? '实时预览' : '已暂停'
  $('playback').setAttribute('aria-label', playing ? '暂停' : '播放')
  $('playback').title = playing ? '暂停（空格）' : '播放（空格）'
  $('playback').querySelector('use').setAttribute('href', playing ? '#pause' : '#play')
  $('angle').hidden = interactive
  $('overlay').disabled = layer === 0
  $('overlay').setAttribute('aria-pressed', overlay || layer === 0)
  $('key').hidden = layer !== 2
  for (const button of moodButtons) {
    if (button.dataset.mood === 'auto') button.textContent = companion ? '专注' : '自动'
    button.disabled = !moods[action]
    if (!companion) button.classList.remove('current')
    button.title = companion ? '情绪随互动变化' : button.disabled ? '在端坐、站立、走路时切换情绪' : ''
    button.setAttribute('aria-pressed', !button.disabled && animator.mood === button.dataset.mood)
  }
  $('damping').disabled = climbing
  $('tail').disabled = layer === 0
  $('blend').disabled = layer < (orbit ? 3 : 2)
  $('stroke').disabled = layer !== 3
  $('tip').textContent = touchTips[action] && layer === 3 ? touchTips[action]
    : action === 'arch' ? '从斜前方看两只前爪各往后收一步，再转到侧面看腰背拱高。后爪一直留在原地。'
    : orbit && action === 'stretch' ? '先看拱背时尾尖怎样垂下来，再从斜前方看两只前爪先后探出。胸口压低时，后脚一直踩在原地。'
    : action === 'bellyStretch' ? '从上方看，后脑和后脚往背侧伸，肚子往另一侧弓。拖低视角，能看到腰背一直贴着地面。'
    : action === 'stalk' ? '从正面看，它会先缩回瞳孔，再抬头起身。在小院里盯上球、光点或落叶时，它也可能压低后腿直接扑出去。'
    : action === 'highPaw' ? '放慢到 0.25×，看它一边探头，一边把爪子分几次往后上方收。最后突然拍出，爪子从下巴底下收回来。'
    : action === 'lowPaw' ? '放慢到 0.25×，看第一次探爪停在哪里。第二次探得更远，轻轻碰一下球就缩回来。'
    : action === 'rearUp' ? '从侧面看，它先往后靠，抬起一只爪又缩回来，盯准球才轮流向前拍。'
    : action === 'tilt' ? '留意它先动耳朵，再侧过脑袋。把鼠标移到头顶或爪边，看看它怎样抬头和低头。'
    : action === 'loaf' ? '转到侧面看它怎样收起后腿，轮流把前爪折进胸下。移动鼠标，它会抬头看你。'
    : action === 'scratch' ? '从侧面看，后脚从后往前蹭耳朵下方。收腿时它会快速甩头，最后才收回前爪。'
    : action === 'eat' && layer === 3 ? '拖到斜上方看碗里的猫粮。它分四轮吃完，抬头张望时，碗里的余粮会保持不变。'
    : living && layer !== 3 ? tips[layer] : living
    ? '在地上时，按住猫头一会儿，等它翻身再揉揉肚皮。也可以拨动条纹球，或点「吹阵风」看它扑叶子。'
    : action === 'wall' ? '点右边木墙让它攀上去，点左边地面让它跳下。用 0.25× 看前爪搭沿、后脚蹬墙和落地时的屈肘缓冲。'
    : climbing
    ? '点右边的木台让猫跳上去，点左边回地面。点选后猫会留在你选的位置，重选「跳高台」可恢复自动往返。'
    : chasing && orbit
      ? '用 0.25× 播放，等它伸爪时点「移到身后」。也可以暂停后逐帧看肩、髋和尾尖谁先转过去。'
    : chasing
      ? (playing ? '在画布里移动光点。黑猫会跑近、减速、压低肩膀，连拍两下，再按住光点。光圈亮起时，爪尖碰到了光点。' : '移动光点设定目标，按播放让黑猫追逐。这个模式下，黑猫会自动转向光点。')
      : moods[action] && layer === 3 ? '选「站立」后转到斜侧面，切换情绪看尾巴和眼睛。端坐和走路也能切换情绪，其他动作有各自的表情。' : tips[layer]
  if (living) companion.ball.fitControls()
  updateSettings()
  draw()
  schedule()
}

function setAngle(view, pitch = .038) {
  if (viewMove) viewMove.manual = true
  elevation = pitch
  if (orbiting) {
    orbiting = false
    orbit.setAttribute('aria-pressed', false)
    schedule()
  }
  angle = goalAngle = view
  mouse = [0, 0]
  attention?.clear()
  if (!playing) draw()
}

function setAction(next) {
  // 腾空后必须先找到落脚点。只记最后一次选择，起跳前仍可收步。
  landingAction = null
  if (playing && airborne()) {
    landingAction = next
    return
  }
  if (next === 'ball') {
    layer = 3
    if (action !== 'life') setAction('life')
    companion.offerBall()
    playing = true
    sync()
    return
  }
  // 蜷睡和近距离互动有各自的俯角，其余单动作保留转台视角。
  const living = next === 'life'
  chaseView = yardAction(next) ? yardPitch : .36
  if (yardAction(next) !== yardAction(action)) {
    frameStage(yardAction(next))
    for (const key of ['stroke', 'blend']) {
      const previous = $(key).value
      $(key).value = otherMaterial[key]
      otherMaterial[key] = previous
    }
  }
  const scene = yardAction(next) || next === 'chase'
  const wasScene = yardAction(action) || action === 'chase'
  const smoothView = playing && action && !scene && !wasScene
  // 撑起身体时保留来向，避免相机转动掩盖猫自己的翻身。
  const rising = smoothView && (next === 'sit' || next === 'stand')
  const preset = !rising && (next in pitches || action in pitches || wasScene || !action)
  const mirror = playing && orbit && mirroredRoll(animator.control, next)
  const azimuth = mirror ? -angles[next] : angles[next]
  const target = preset ? pitches[next] ?? .038 : elevation
  if (scene) orbiting = false
  viewMove = smoothView ? {
    span, centerY, zoom, angle, pitch: elevation, target, manual: orbiting, time: 0,
    duration: .74 + .23 * Math.abs(wrap(azimuth - angle))
  } : null
  if (!smoothView) {
    span = frameSpan(next)
    centerY = frameCenterY(next)
    zoom = framing[next]
    elevation = target
  }
  drag = null
  delete stage.dataset.tool
  if (companion) {
    animator.mood = companion.savedMood
    animator.control = companion.turn?.pose ?? companion.riseTurn?.step?.pose ?? animator.control
  }
  companion = orbit && (living || next === 'chase') ? new Companion(living, animator.mood) : null
  if (living) {
    if (!playing) animator = new Animator('sit')
    animator.mood = 'calm'
    angle = angles.life
  } else if (jumpAction(next)) {
    ledge = new Ledge(next === 'wall')
    ledge.breeze = new YardBreeze()
    ledge.ball = new YardBall()
    if (ledge.wall) ledge.ball.x = 5.44
    ledge.preparing = playing
    if (!playing) animator = new Animator('stand', 0, animator.mood)
    poseOnLedge(0)
  } else if (!playing) {
    animator = new Animator(next === 'chase' ? 'stand' : next, sampleTime[next], animator.mood)
  }
  // 场景可能直接驱动同名的站姿或步态，需要从当前帧重新接入。
  if (playing && (scene || wasScene)) animator.action = null
  action = next
  attention = orbit && ['sit', 'stand', 'loaf'].includes(action) ? new IdleGaze() : null
  position = living ? [-.148 * width, 0] : [0, 0]
  gait = living ? 'sit' : 'stand'
  pace = 0
  if (next === 'chase') setSpot(.74, -.26)
  mouse = [0, 0]
  goalAngle = jumpAction(next) || (!preset && !scene) ? angle : azimuth
  if (!smoothView) angle = goalAngle
  sync()
}

function reset() {
  dayPanel?.reset()
  otherMaterial = { stroke: 0, blend: 1 }
  companion = null
  orbiting = false
  playing = !reduce.matches
  animator = new Animator('sit')
  layer = 3
  overlay = false
  zoom = 1
  angle = 0
  elevation = .038
  $('speed').value = '1'
  for (const input of settings) input.value = input.defaultValue
  action = null
  setAction(orbit ? 'life' : 'sit')
}

// 复用同一个 GPU 上下文生成缩略图，不加载预渲染序列。
function thumbnails() {
  canvas.width = 216
  canvas.height = 140
  for (const button of actions) {
    const name = button.dataset.action
    const target = jumpAction(name) ? new Ledge(name === 'wall').frame(sampleTime[name]).p
      : name === 'life' ? controls('sit', 0, 0, [0, 0], 0)
      : controls(name === 'chase' ? 'walk' : name === 'ball' ? 'stretch' : name, sampleTime[name], name === 'run' ? .91 : .23, [0, 0], 0)
    const rig = buildRig(solvePose(target), name === 'chase' ? 1.38 : angles[name], .22, 1, 1, pitches[name] ?? .038)
    const [left, low, right, top] = rig.bounds
    const bottom = name === 'wall' ? min(...rig.bones.flat().map(v => v[1])) - 8 : low
    const size = min(name === 'chase' ? .86 : 1.12, 202 / (right - left), 124 / (top - bottom))
    const x = (name === 'chase' || name === 'ball' ? 88 : 108) - (left + right) * size * .5
    render(rig, 3, [x, 9 - bottom * size, size], 1, 2.2)
    const image = button.querySelector('canvas')
    image.width = canvas.width
    image.height = canvas.height
    const pen = image.getContext('2d')
    pen.drawImage(canvas, 0, 0)
    if (name === 'wall') {
      pen.fillStyle = '#568677'
      const rim = x + size * (target.foreL[1][2] + 2)
      const lip = image.height - 9 - size * (target.foreL[1][1] - bottom - 7)
      pen.fillRect(rim, lip, 46, image.height - lip - 5)
      pen.fillStyle = '#bf8959'
      pen.fillRect(rim, lip, 49, 8)
    }
    if (name === 'ledge') {
      pen.fillStyle = '#bf8959'
      pen.fillRect(142, 110, 65, 28)
    }
    if (name === 'life' || touchAction(name)) {
      pen.fillStyle = '#dc6551'
      pen.fill(new Path2D('M160 33C137 17 150 5 160 15C171 4 184 17 160 33Z'))
    }
    if (name === 'chase') {
      pen.beginPath()
      pen.arc(177, 114, 9, 0, TAU)
      pen.fillStyle = '#cb652c'
      pen.fill()
    }
    if (name === 'ball') {
      pen.beginPath()
      pen.arc(x + rig.paws[1][0] * size + 17, image.height - 20, 15, 0, TAU)
      pen.fillStyle = '#cb6537'
      pen.fill()
      pen.lineWidth = 4
      pen.strokeStyle = '#321f19'
      pen.stroke()
    }
  }
}

function frameStage(yard) {
  // 相机和输入共用中间的逻辑画幅。两层画布覆盖整个视口，控件留在视口边缘。
  const w = stage.clientWidth, h = stage.clientHeight
  const { side, top, bottom } = yard ? yardFraming(w, h) : { side: 0, top: 0, bottom: 0 }
  width = w - 2 * side
  height = h - top - bottom
  sideMargin = side / width
  lowerMargin = bottom / height
  gate = [width / w, height / h, side / w, bottom / h]
  sceneBox.style.inset = top + 'px ' + side + 'px ' + bottom + 'px'
  for (const c of [canvas, wire]) {
    c.style.inset = -top + 'px auto auto ' + -side + 'px'
    c.style.width = w + 'px'
    c.style.height = h + 'px'
  }
  lines.setTransform(ratio, 0, 0, ratio, side * ratio, top * ratio)
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight
  if (!w || !h) return
  const oldWidth = width, oldHeight = height
  ratio = min(window.devicePixelRatio, 2, 1920 / max(w, h))
  for (const c of [canvas, wire]) {
    c.width = Math.round(w * ratio)
    c.height = Math.round(h * ratio)
  }
  frameStage(yardAction(action))
  if (action === 'life' || action === 'chase') {
    position = [position[0] * width / oldWidth, position[1] * height / oldHeight]
    if (action === 'life') companion.resize()
    else setSpot(spot[0] / (oldWidth * .34), spot[1] / (oldHeight * .18))
  }
  if (animator) draw()
}

function point(event) {
  if (jumpAction(action)) return
  if (action === 'life') return companion.point(event)
  const box = stage.getBoundingClientRect()
  const x = (event.clientX - box.left - stage.clientLeft) / width * 2 - 1
  const y = 1 - (event.clientY - box.top - stage.clientTop) / height * 2
  if (action === 'chase') {
    setSpot(x / .68, (y + .24) / .36)
    if (!playing) draw()
  } else if (drag && drag.id === event.pointerId) {
    const maxPitch = action === 'bellyStretch' ? 1.48 : .8
    const pitch = orbit ? clamp(drag.pitch + (event.clientY - drag.y) * 1.8 / height, -.46, maxPitch) : .038
    setAngle(wrap(drag.start + (event.clientX - drag.x) / width * TAU), pitch)
  } else if (!orbiting && attention && headOnStage) {
    const [cx, cy, size] = headOnStage
    if (event.pointerType !== 'touch') attention.notice(animator.time,
      ((x + 1) * width / 2 - cx) / size, ((1 - y) * height / 2 - cy) / size)
  } else if (!orbiting) {
    mouse = [clamp(x * 1.7, -1, 1), clamp((y - .27) * 1.6, -1, 1)]
  }
}

function showGuide(compare) {
  $('manual').hidden = compare
  $('sheets').hidden = !compare
  guide.classList.toggle('comparison', compare)
  guide.setAttribute('aria-labelledby', compare ? 'sheetTitle' : 'title')
  guide.showModal()
  guide.scrollTop = 0
  schedule()
}

// 直接用当前着色器重新投影标准姿态，便于和两张四视图一一核对。
const poseButtons = [...document.querySelectorAll('[data-pose]')]
const views = [...document.querySelectorAll('[data-view]')]
function showSheet(name) {
  const sit = name === 'sit'
  $('sheet').src = poseButtons.find(button => button.dataset.pose === name).dataset.sheet
  $('sheet').alt = (sit ? '端坐' : '站立') + '的正面、斜侧、侧面和背面设定图'
  for (const button of poseButtons) button.setAttribute('aria-pressed', button.dataset.pose === name)
  const pose = new Animator(name).pose
  const blend = yardAction(action) ? +otherMaterial.blend : +$('blend').value
  const stroke = yardAction(action) ? +otherMaterial.stroke : +$('stroke').value
  const h = min(canvas.height, canvas.width, 600), w = h * .895
  for (const button of views) {
    const view = +button.dataset.view * TAU / 360
    const f = buildRig(pose, view, 0, +$('tail').value, blend)
    const scale = min(h / (sit ? 128 : 136), (w - 6) / (f.bounds[2] - f.bounds[0] + 4))
    const x = w / 2 - (f.bounds[0] + f.bounds[2]) * scale / 2
    render(f, 3, [x, canvas.height - h * .93, scale], blend, stroke)
    const copy = button.querySelector('canvas')
    copy.width = w
    copy.height = h
    copy.getContext('2d').drawImage(canvas, 0, 0)
    button.onclick = () => {
      playing = false
      layer = 3
      overlay = false
      setAction(name)
      setAngle(view)
      guide.close()
    }
  }
  draw()
}
for (const button of poseButtons) button.onclick = () => showSheet(button.dataset.pose)
$('compare').onclick = () => {
  showGuide(true)
  showSheet(['sit', 'tilt', 'wave', 'sleep', 'groom', 'scratch', 'dream', 'pet', 'rollover'].includes(action) ? 'sit' : 'stand')
}
$('help').onclick = () => showGuide(false)
guide.onclose = schedule
guide.onclick = e => {
  if (e.target !== guide) return
  const r = guide.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) guide.close()
}
document.addEventListener('visibilitychange', schedule)
reduce.onchange = () => { if (reduce.matches) { playing = orbiting = false; sync() } }
actions.forEach(button => button.onclick = () => setAction(button.dataset.action))
if (fullAction) {
  for (const button of actions) fullAction.add(new Option(button.textContent.trim(), button.dataset.action))
  fullAction.onchange = () => {
    setAction(fullAction.value)
    stage.focus({ preventScroll: true })
  }

  const toggle = $('fullscreen')
  function immersive(active) {
    stage.classList.toggle('immersive', active)
    toggle.title = active ? '退出全屏' : '进入全屏'
    toggle.setAttribute('aria-label', toggle.title)
    toggle.querySelector('span').textContent = active ? toggle.title : '全屏'
    for (const el of document.querySelectorAll('header, aside, #actions, #dayPanel')) el.inert = active
    const focus = active ? stage : toggle
    focus.focus({ preventScroll: true })
  }
  document.addEventListener('fullscreenchange', () => immersive(document.fullscreenElement === stage))
  toggle.onclick = async () => {
    if (document.fullscreenElement === stage) return document.exitFullscreen()
    if (stage.classList.contains('immersive')) return immersive(false)
    // 部分移动浏览器或嵌入页面只允许视频全屏，此时让预览铺满当前页面。
    if (document.fullscreenEnabled) {
      try { return await stage.requestFullscreen() } catch { /* 使用页内全屏 */ }
    }
    immersive(true)
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && stage.classList.contains('immersive') && !document.fullscreenElement) immersive(false)
  })
}
moodButtons.forEach(button => button.onclick = () => {
  animator.setMood(button.dataset.mood, !playing)
  sync()
})
layers.forEach(button => button.onclick = () => { layer = +button.dataset.layer; sync() })
const experiments = {
  damping: '播放时在「端坐」和「招手」间切换。阻尼越小，爪子越容易越过目标再弹回来。',
  tail: '打开「叠加骨骼」再调粗细。尾巴的中心线保持不变，两端的半径同时缩放。',
  blend: orbit ? '从平涂到分层明暗，注意看下巴和腿部。表面朝向决定哪一块颜色更深。' : '从 0% 拖到 100%，看骨段如何弯成曲线，腰臀如何连成圆弧。超过 100% 后，继续加大相邻部位的融合范围。',
  stroke: orbit ? '调到零可以看到没有描边的网格。观察爪子和领巾交叠时，深度差如何变成边线。' : '黑边沿着距离为零的线向内外展开。加宽描边不会改变关节的位置。'
}
settings.forEach(input => input.oninput = () => {
  $('tip').textContent = yardAction(action) && input.id === 'blend'
    ? '调节日照对毛色的影响，观察走进树荫和靠近门灯时的变化。' : experiments[input.id]
  updateSettings()
  draw()
})
$('resetAll').onclick = reset
$('overlay').onclick = () => { overlay = !overlay; sync() }
$('playback').onclick = () => { playing = !playing; sync() }
$('next').onclick = () => { playing = false; advance(1 / 60); sync() }
$('angle').onclick = () => setAngle(0)
if (orbit) {
  $('feed').onclick = () => {
    companion.feed()
    playing = true
    sync()
  }
  $('gust').onclick = () => {
    companion.breeze.blow(companion.clock)
    playing = true
    sync()
  }
}
if (orbit) $('behind').onclick = () => {
  // 和鼠标拖动共用落点与追逐逻辑。暂停时只放光点，便于从第一帧观察。
  const [x, y] = projectPoint([0, tapPoint(paw)[1], -137], angle, chaseView)
  const size = chaseSize()
  setSpot((position[0] + x * size) / (width * .34), (position[1] + y * size) / spotRange())
  draw()
}
if (orbit) orbit.onclick = () => {
  orbiting = !orbiting
  if (viewMove) viewMove.manual = true
  goalAngle = angle
  mouse = [0, 0]
  attention?.clear()
  sync()
}
stage.onpointerdown = event => {
  if (event.target !== stage || !event.isPrimary) return
  if (action === 'life') {
    stage.setPointerCapture(event.pointerId)
    companion.point(event)
    if (!playing) { playing = true; sync() }
    return
  }
  if (jumpAction(action)) {
    const box = sceneBox.getBoundingClientRect()
    const u = (event.clientX - box.left) / width
    const v = (box.bottom - event.clientY) / height
    ledge.choose(ledge.wall ? u >= deck.left && u <= wallRight && v >= wallFloor - wallDepth : onBench(u, v))
    playing = true
    sync()
    return
  }
  stage.setPointerCapture(event.pointerId)
  drag = { start: angle, pitch: elevation, y: event.clientY, x: event.clientX, id: event.pointerId }
  mouse = [0, 0]
  point(event)
}
stage.onpointermove = e => { if (e.target === stage && e.isPrimary) point(e) }
stage.onlostpointercapture = () => {
  drag = null
  if (action === 'life') companion.updateCursor()
}
stage.onpointerleave = () => {
  mouse = [0, 0]
  if (action === 'life') {
    companion.pointer = null
    delete stage.dataset.tool
  }
}
document.onkeydown = event => {
  if (guide.open || event.target.closest('input, select, button, a')) return
  if (event.code === 'Space') {
    event.preventDefault()
    if (!event.repeat) $('playback').click()
  }
  if (action === 'life' && (event.code === 'KeyM' || event.code === 'KeyF') && !event.metaKey && !event.ctrlKey && !event.altKey) {
    if (event.code === 'KeyF') companion.feed()
    else companion.pet(0)
    playing = true
    sync()
  }
  if (action === 'life' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    event.preventDefault()
    if (event.key === 'ArrowUp') companion.light(.84, deck.floor + deck.top, true)
    else companion.light(.32, .26)
    playing = true
    sync()
  }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault()
    if (action === 'life') {
      companion.light(event.key === 'ArrowRight' ? .89 : .11, .29)
      playing = true
      sync()
    } else if (jumpAction(action)) {
      ledge.choose(event.key === 'ArrowRight')
      playing = true
      sync()
    } else if (action === 'chase') setSpot(event.key === 'ArrowRight' ? .8 : -.8, 0)
    else setAngle(wrap(angle + (event.key === 'ArrowRight' ? 1 : -1) * TAU / 24), elevation)
  }
}

try {
  render = makeRenderer(canvas)
  thumbnails()
  resize()
  reset()
  new ResizeObserver(resize).observe(stage)
} catch (error) {
  console.error(error)
  $('error').hidden = false
  document.querySelectorAll('main button, main input, main select').forEach(e => e.disabled = true)
}
