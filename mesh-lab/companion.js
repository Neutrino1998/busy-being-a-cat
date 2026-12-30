// 陪伴和追光使用同一套追逐、落爪与情绪反馈。所有时间都来自仿真步，暂停时一起停。
const angryAfter = 3.8
const paws = ['foreL', 'foreR', 'hindL', 'hindR']
// 以画布左下角为原点。模型、点按和吃饭站位都跟着同一个碗底中心。
const mealAngle = -1.04
const bowlCenter = () => [width * .122, height * .201]
function mealPlace() {
  const [x, y] = bowlCenter()
  const [dx, dy] = projectPoint([0, 0, mealDistance], mealAngle, chaseView)
  return [x - width / 2 - dx * chaseSize(), y - floorY() - dy * chaseSize()]
}

function drawHeart(cx, cy, size, elapsed, released) {
  const beat = elapsed % 1.05
  const t = elapsed >= 0 && released <= beat + .04 ? beat : 1
  const heart = $('heart')
  heart.style.opacity = hold(t, 0, .12, .55, .96)
  if (t < 1) {
    heart.style.left = cx + size * (27 + 3 * sin(TAU * t)) + 'px'
    heart.style.top = cy - size * (26 + 17 * t) + 'px'
    heart.style.transform = 'translate(-50%,-50%) rotate(12deg) scale(' + (.56 + .44 * ease(t, 0, .2)) + ')'
  }
}

class Companion {
  constructor(room, savedMood) {
    this.savedMood = savedMood
    this.room = room
    if (room) {
      this.breeze = new YardBreeze()
      this.ball = new YardBall()
    }
    this.high = false
    this.clock = 0
    this.attention = new IdleGaze()
    this.laps = 0
    this.eaten = 0
    this.rubStart = 0
    this.lastMove = -10
    this.caught = -10
    this.lastBat = -10
    this.effort = 0
    this.charge = 0
    this.focus = 0
    this.steps = {}
    this.lash = 0
    this.beat = 0
    this.shoulderSpeed = this.bend = this.trail = 0
    this.enter(room ? 'wait' : 'play')
  }

  enter(state) {
    if (this.riseTurn?.step?.pose) animator.control = this.riseTurn.step.pose
    this.riseTurn = null
    if (state === 'belly') {
      // 就近侧卧，贴近边缘时让头朝院子里。坐姿可以边降低重心边转向。
      const room = width * (.5 + sideMargin) - 75 * chaseSize()
      const left = Math.abs(position[0]) > room ? position[0] > 0 : sin(angle) < -.3
      // 翻身时就选好伸腰的方向，避免双爪伸直时遮住眼睛。
      this.rollTo = left ? -angles.bellyStretch : angles.bellyStretch
      this.rollFrom = this.state === 'pet' && !this.standing && Math.abs(wrap(this.rollTo - angle)) < 1.65 ? angle : null
    } else this.pat = -10
    this.state = state
    this.age = 0
    if (state === 'toBowl') this.eaten = 0
  }

  display(rig, x, y, scale) {
    stage.classList.toggle('chase', this.chasingLight)
    const label = playing ? this.label : '已暂停'
    if ($('status').textContent !== label) $('status').textContent = label
    const mood = this.mood
    if (this.displayedMood !== mood) {
      this.displayedMood = mood
      for (const button of moodButtons) button.classList.toggle('current', button.dataset.mood === mood)
    }
    if (!this.room) return
    if (this.showBall !== this.chasingBall) {
      this.showBall = this.chasingBall
      syncActions()
    }
    if ($('feed').disabled !== this.feeding) $('feed').disabled = this.feeding
    const windy = this.breeze.leaves.length > 0
    if ($('gust').disabled !== windy) {
      $('gust').disabled = windy
      $('gust').lastChild.textContent = windy ? '风吹叶落' : '吹阵风'
    }
    // 命中区域随同一帧的头骨、视角、卧姿缩放，不依赖屏幕的固定位置。
    const size = scale * rig.headScale
    const cx = x + scale * rig.head[0], cy = height - y - scale * rig.head[1]
    this.head = { cx, cy, size }
    // 翻身时头顶也跟着转。肚皮的触摸区跟随胸廓和骨盆之间的脊柱。
    const up = rig.axes[1]
    this.crown = [cx + 10 * size * up[0], cy - 10 * size * up[1]]
    this.belly = null
    if (this.state === 'belly' && animator.pose.recline[0] > .55) {
      const [bx, by] = projectPoint(mix(animator.pose.hip, animator.pose.chest, .5), angle, chaseView)
      this.belly = [x + bx * scale, height - y - by * scale]
    }
    // 指针停住时，球和猫仍会进出命中区域。这里只换光标，不触发摸头。
    if (this.pointer && !drag) this.updateCursor()
    drawHeart(cx, cy, size, this.petting ? this.clock - this.rubStart : -1, this.clock - this.pat)
  }

  hitAt(x, y) {
    const [tx, ty, r] = this.ball.screen(width, height)
    if (Math.hypot(x - tx, height - y - ty - r * cos(chaseView)) <= max(18, r * 1.2)) return 'ball'
    const [bx, by] = bowlCenter()
    if (Math.hypot((x - bx) / 26, (height - y - by - 9 * chaseSize()) / 17) < max(chaseSize(), 1.15)) return 'food'
    if (!this.jump && Math.hypot((x - this.crown[0]) / 30, (y - this.crown[1]) / 25) < this.head.size) return 'pet'
    if (this.belly && Math.hypot((x - this.belly[0]) / 32, (y - this.belly[1]) / 22) < this.head.size) return 'pet'
    return 'light'
  }

  updateCursor(kind = this.pointer && this.hitAt(...this.pointer)) {
    const tool = kind || 'light'
    if (stage.dataset.tool !== tool) stage.dataset.tool = tool
  }

  point(event) {
    if (!this.head || (drag && drag.id !== event.pointerId)) return
    const box = sceneBox.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    const down = event.type === 'pointerdown'
    const hit = this.hitAt(x, y)
    const kind = drag?.kind ?? hit
    if (down) drag = { id: event.pointerId, kind }
    if (drag && kind === 'pet') drag.contact = [x, y]
    if (event.pointerType !== 'touch') {
      this.pointer = [x, y]
      this.updateCursor(kind)
      if (!drag) this.attention.notice(this.clock, (x - this.head.cx) / this.head.size, (y - this.head.cy) / this.head.size)
    }
    if (kind === 'ball') {
      if (down) this.offerBall()
      else if (drag) {
        const [tx, ty, r] = this.ball.screen(width, height)
        // 指针到球心的地面距离控制出手力度。限速后松手，球保持最后的速度。
        const vx = 12 * (x - tx) / width, vy = 10 * (height - y - ty - r * cos(chaseView)) / height / sin(chaseView)
        this.ball.push(6 * vx - this.ball.vx, 6 * vy - this.ball.vy)
        if (!this.chasingBall) this.pursue({ ball: true, high: false })
      }
      return
    }
    if (kind === 'food') {
      if (down) this.feed()
      return
    }
    const { cx, size } = this.head
    const dx = (x - cx) / size
    if (drag?.kind === 'light') {
      const u = x / width, v = 1 - y / height
      this.light(u, v, onBench(u, v))
    } else if (kind === 'pet' && hit === 'pet' && (playing || down)) {
      const center = this.belly && Math.abs(dx) > 26 ? this.belly[0] : cx
      this.pet((x - center) / (21 * size))
    }
  }

  get feeding() {
    return this.state === 'toBowl' || this.state === 'eat'
  }

  feed() {
    if (this.feeding) return
    this.hit = false
    this.effort = this.lash = 0
    this.enter('toBowl')
  }

  pet(side) {
    if (this.jump) return
    if (this.state !== 'pet' && this.state !== 'sleep' && this.state !== 'belly') {
      this.standing = animator.pose.seated[0] < .45
      this.enter('pet')
    }
    if (this.clock - this.pat > .68) this.rubStart = this.clock
    this.side = clamp(side, -1, 1)
    this.pat = this.clock
    this.effort = 0
    this.hit = false
    this.lash = 0
    pace = 0
  }

  get petting() {
    return this.clock - this.pat < 1.55
  }

  get chasingLight() {
    return this.state === 'play' && !this.target?.leaf && !this.target?.ball
  }

  get chasingBall() {
    return this.state === 'play' && !!this.target?.ball
  }

  get finishingBat() {
    return this.clock - this.lastBat < .15
  }

  offerBall() {
    const ball = this.ball
    // 只对刚遇见的静止球犹豫一次。再次拨球或把球甩走时立刻接回追逐。
    const roll = !this.high && !this.jump && this.state !== 'play' && Math.hypot(ball.vx, ball.vy) < .1
      ? Math.random() : 1
    const probe = roll < .16 ? 'highPaw' : roll < .32 ? 'lowPaw' : roll < .4 ? 'rearUp' : null
    if (!probe) ball.push(ball.x > 6.8 ? -4.4 : 4.4, ball.y > 5 ? -2.2 : 1.55)
    this.effort = this.lash = 0
    this.taps = 0
    this.pursue({ ball: true, high: false, probe })
  }

  get watching() {
    const leaf = this.breeze?.leaves[0]
    if (!leaf || drag || this.high || this.turn || this.jump || layer !== 3) return
    if (leaf.t > .15 && leaf.t < .86 && ['wait', 'wander', 'look'].includes(this.state)) return leaf
  }

  light(x, y, high = false) {
    this.pursue({ x, y, high })
  }

  pursue(target) {
    this.target = target
    if (this.state !== 'play') {
      this.charge = max(animator.pose.rest[0], animator.pose.recline[0]) > .45 ? .62 : .31
      this.enter('play')
      this.focus = 0
      this.caught = -10
      this.lastMove = this.clock
      this.hit = false
      pace = 0
      this.previousSpot = null
    }
    this.placeTarget()
    // 蹬地前仍可收步或换边。小幅移动只修正方向，大幅改道从当前姿势重新接近。
    const jump = this.jump
    if (jump && jump.elapsed < .48) {
      if (target.high === this.high) return this.releaseJump()
      const next = this.route([jump.start[0] * width, jump.start[1] * height])
      if (Math.abs(wrap(next.facing - jump.route.facing)) > .6) return this.releaseJump()
      jump.aim = next
    }
  }

  // 和落叶一样，以画面左下角为原点记录光点。窗口改变或换层后重新求站位。
  placeTarget() {
    const { x, y, high, leaf } = this.target
    if (this.target.ball) return this.lineUp(...this.ball.screen(width, height))
    if (leaf) return this.lineUp(leaf.x * width, leaf.y * height)
    if (!high) {
      const u = clamp(x, .035 - sideMargin, .965 + sideMargin)
      // 院墙斜向延伸，木台两侧都能绕到台前。
      const wall = (yardBounds.origin - .65 + 12 * u * Math.tan(yardBounds.angle)) * sin(yardPitch) / 10
      const back = min(wall, .474 + .066 * ease(u, .13, .26))
      const table = hold(u, deck.left - .057, deck.left, deck.right + .02, deck.right + .09)
      const far = back + (deck.floor - .018 - back) * table
      let near = .045 - lowerMargin
      for (const [left, , right, top] of this.ball.controls) {
        if (u * 12 >= left && u * 12 <= right) near = top * sin(yardPitch) / 10 + .015
      }
      return this.lineUp(u * width, clamp(y, near, far) * height)
    }
    const size = chaseSize()
    const middle = (deck.left + deck.right) / 2 - .5
    const sx = width * (clamp(x, deck.left + .016, deck.right - .016) - .5)
    // 用前爪的可达半径求站位，让爪子能拍到台沿，四肢仍有支撑。
    const dx = clamp(.65 * (sx - width * middle) / size, -61, 61)
    if (Math.abs(dx) > 5) paw = dx > 0 ? -1 : 1
    const [px, py, pz] = tapPoint(paw)
    const dz = Math.sqrt(px * px + pz * pz - dx * dx)
    const dy = (py * cos(chaseView) - dz * sin(chaseView)) * size
    const front = (deck.top - deck.depth + .012) * height
    const back = clamp(max(front, (y - deck.floor) * height) - deck.top * height - dy, -2 * size, 12 * size)
    landing = [sx - dx * size, deck.top * height + back]
    spot = [sx, landing[1] + dy]
    showSpot()
  }

  resize() {
    this.ball.fitControls()
    this.pointer = null
    delete stage.dataset.tool
    if (!this.jump && !this.high) {
      const side = width * (.5 + sideMargin) - 54 * chaseSize()
      position[0] = clamp(position[0], -side, side)
      position[1] = max(position[1], height * (.12 - lowerMargin) - floorY())
      if (position[0] > (deck.left - .5) * width && position[0] < .5 * width) position[1] = min(position[1], -8 * chaseSize())
    }
    if (this.jump) this.jumpFrame(0)
    if (this.state === 'eat') position = mealPlace()
    if (this.state === 'play') {
      this.placeTarget()
      this.previousSpot = spot
    }
  }

  get walking() {
    return this.state === 'wander' || this.state === 'bed' || this.state === 'toBowl'
  }

  get wantsHigh() {
    if (this.state === 'play') return this.target.high
    if (this.state === 'bed') return this.laps % 2 === 0
    return this.high && this.state !== 'wander' && this.state !== 'toBowl'
  }

  // 先把两层的屏幕坐标还原到同一张俯视图。z 朝观察者，木台前沿正下方是地板原点。
  route(origin) {
    const size = chaseSize(), depth = size * sin(chaseView)
    const left = (deck.left - .5) * width / size, right = (deck.right - .5) * width / size
    const front = deck.depth * height / depth
    const play = this.state === 'play'
    const pad = this.high ? origin : play ? landing : [(left + right) * size / 2, deck.top * height]
    const floor = !this.high ? origin : play ? spot : this.state === 'toBowl' ? mealPlace() : this.stroll()
    const pawHeight = this.high && play ? tapPoint(paw)[1] * cos(chaseView) * size : 0
    const outside = [floor[0] / size, front + (pawHeight - floor[1]) / depth]
    // 刚在台前转过身时，重心可能还压在台沿的投影内。沿离它最近的边让出蹬地空间。
    if (outside[0] > left && outside[0] < right && outside[1] < front) {
      const side = outside[0] < (left + right) / 2 ? left : right
      if (Math.abs(outside[0] - side) < front - outside[1]) outside[0] = side
      else outside[1] = front
    }
    const support = ([x, z]) => [clamp(x, left + 38, right - 45), clamp(z, 36 - front, front - 30)]
    let inside = support([pad[0] / size, (deck.top * height - pad[1]) / depth])
    if (this.high) inside = support(add(inside, scaleBy(unit(difference(outside, inside)), 41)))

    // 宽屏时先在台上多走几步，避免从木台最远处一跃横跨整个台面。
    const near = support(outside)
    inside = mix(near, inside, min(1, 54 / max(1, Math.hypot(...difference(inside, near)))))

    // 从台面沿跳跃方向与前沿、两侧求交。跳下留一爪距离，跳上留出前爪越过台沿的空间。
    const delta = difference(outside, inside)
    const [dx, dz] = unit(delta)
    const edge = min(dx ? ((dx < 0 ? left : right) - inside[0]) / dx : Infinity,
      dz > 0 ? (front - inside[1]) / dz : Infinity)
    const [px, , pz] = tapPoint(paw)
    const reach = this.high && play ? Math.hypot(px, pz) : 0
    const span = max(edge + (this.high ? 24 : 54), min(158, Math.hypot(...delta) - reach))
    const ground = add(inside, scaleBy([dx, dz], span))
    // 存屏幕比例，半空调整窗口时脚下的位置仍跟着房间走。
    const high = [inside[0] * size / width, deck.top - inside[1] * depth / height]
    const low = [ground[0] * size / width, deck.depth - ground[1] * depth / height]
    const dir = this.high ? 1 : -1
    return {
      launch: this.high ? high : low, end: this.high ? low : high,
      facing: Math.atan2(dir * dx, dir * dz), edge: edge / span
    }
  }

  stroll() {
    return [(-.21 + .04 * sin(this.laps * 4)) * width, .045 * height]
  }

  // 即使已经面向目标，也要先把脚掌放回身下再平移。
  get rising() {
    const p = animator.pose
    return p.seated[0] > .08 || max(p.rest[0], p.recline[0], ...p.lift) > .05 ||
      max(p.bow[0], p.arch[0], p.dish[0]) > .18
  }

  turnTo(dt, heading, quick = false) {
    const turn = wrap(heading - angle)
    const rising = this.rising
    if (!rising && Math.abs(turn) < .1) return false
    gait = 'stand'
    pace = 0
    this.shoulderSpeed = this.bend = this.trail = 0
    if (rising) {
      animator.step(dt, gait, [clamp(turn, -1, 1), 0], 0, +$('damping').value, null, this)
      return true
    }
    const duration = (.19 + .205 * Math.abs(turn)) * (quick ? .66 : 1)
    this.turn = { start: angle, delta: turn, gaze: animator.pose.angles[0], duration, elapsed: 0, spot }
    this.stepTurn(dt)
    return true
  }

  // 换步在弹簧之后调整落点。保留这一帧的控制点，打断时从画面上的姿势继续。
  applyTurn(turn, t) {
    const { p, center, count, bend } = turningPose(animator.control, turn, t)
    turn.pose = t < 1 ? p : null
    animator.pose = solvePose(p)
    animator.pose.bend = bend
    angle = wrap(turn.start + center)
    return count
  }

  stepTurn(dt) {
    const turn = this.turn
    const before = turn.elapsed / turn.duration
    turn.elapsed += dt
    const t = min(turn.elapsed / turn.duration, 1)
    // 肩膀转到出口时，第一步已经在展开。后脚收步与向前加速共用一段时间。
    const depart = !this.high && !this.wantsHigh && this.walking
    if (depart && t > .64 && turn.duration - turn.elapsed < .23) {
      this.age += dt
      gait = this.idle(dt)
    }
    this.cadence = gait === 'walk' ? max(.36, pace / walkStep) : null
    animator.step(dt, gait, [0, -.12], 0, +$('damping').value, null, this)
    const count = this.applyTurn(turn, t)
    if (t === 1) this.turn = null
    else if (Math.floor(before * count) !== Math.floor(t * count)) {
      // 被摸头或光点改道时，在换脚处交回当前关节目标，让下一帧从这里接着走。
      const moved = this.state === 'play' && (this.age < this.charge ||
        Math.hypot(...difference(spot, turn.spot)) > 22 * chaseSize())
      if (moved || this.state === 'pet') {
        animator.control = turn.pose
        this.turn = null
      }
    }
  }

  // 先接近起跳区域，再转向落点。距离木台太近时向后垫步。
  cross(dt) {
    const size = chaseSize()
    const route = this.route(position)
    const x = route.launch[0] * width, y = route.launch[1] * height
    const dx = (x - position[0]) / size, dz = (position[1] - y) / (size * sin(chaseView))
    const distance = Math.hypot(dx, dz)
    const ready = distance < 43
    const back = dx * sin(route.facing) + dz * cos(route.facing) < 0
    const heading = ready || back ? route.facing : Math.atan2(dx, dz)
    if (this.turnTo(dt, heading, this.state === 'play')) return
    if (ready) {
      this.jump = new Ledge()
      this.jump.high = this.high
      this.jump.route = route
      this.jump.side = sin(route.facing) * cos(route.facing) > .05 ? 1 : -1
      this.jump.elapsed = 0
      this.jump.clock = animator.time
      this.jump.start = [position[0] / width, position[1] / height]
      this.jump.angle = angle
      this.jump.control = animator.control
      gait = 'stand'
      pace = this.shoulderSpeed = this.bend = this.trail = 0
      return this.jumpFrame(dt)
    }

    const turn = wrap(heading - angle)
    const steering = this.steer(turn, turn, distance, dt)
    angle = wrap(angle + steering.spin * dt)
    const go = ease(this.age, .14, .4)
    pace = min(distance * 4, !back && this.state === 'play' ? 245 : walkStep * walkHz) * go
    if (pace) position = mix(position, [x, y], min(1, pace * dt / distance))
    gait = pace > 145 ? 'run' : pace > 4 ? 'walk' : 'stand'
    this.cadence = gait === 'run' ? pace / runStep : (back ? -1 : 1) * clamp(pace / walkStep, .95, 2.45)
    animator.step(dt, gait, [clamp(steering.bearing, -1, 1), this.high ? -.66 : .6],
      clamp(steering.spin / 8, -1, 1), +$('damping').value, null, this)
    this.pivot(animator.pose)
  }

  jumpFrame(dt) {
    const jump = this.jump
    jump.advanceJump(dt, this.state === 'play')
    jump.clock += dt
    if (jump.aim && jump.elapsed < .68) {
      const t = 1 - Math.exp(-dt * 46)
      const { route, aim } = jump
      route.launch = mix(route.launch, aim.launch, t)
      route.end = mix(route.end, aim.end, t)
      route.facing += wrap(aim.facing - route.facing) * t
      route.edge += (aim.edge - route.edge) * t
    }
    const { launch, end, facing, edge } = jump.route
    const size = chaseSize()
    const [dx, dy] = difference(launch, jump.start)
    const stride = yaw([dx * width / size, 0, -dy * height / (size * sin(chaseView))], -facing)
    const { p, approach, u, arc, land, remaining, y: lift } = jump.motion(jump.elapsed, stride)
    const [x, y] = mix(mix(jump.start, launch, approach), end, u)
    // 沿实际扑跳方向留出落地缓冲，正面、侧面和斜向使用同一个爪垫落点。
    const groundY = y * height + remaining * cos(facing) * sin(chaseView) * size
    position = [x * width - remaining * sin(facing) * size, groundY + lift * cos(chaseView) * size]
    angle = jump.angle + wrap(facing - jump.angle) * ease(jump.elapsed, 0, .4)
    const above = this.high ? 1 - u : u
    const level = above > 1 - edge ? 1 : 0
    this.flight = {
      level,
      shadowY: groundY + height * (level - above) * (deck.top - deck.depth),
      opacity: (1 - .94 * arc) * ease(Math.abs(above - (1 - edge)), 0, .17)
    }
    if (this.state === 'play') {
      // 竖尾、展尾、再竖起，落地时直接接到追光的尾姿。
      const running = ease(jump.elapsed, .12, .51) * (1 - ease(land, -.05, .34))
      carryTail(p, this.clock, .82, this.lash, 0, { upright: .82, running, beat: this.beat })
      p.keepTailLength = [1]
    }
    // 尾根随骨盆，沿纵深扑跳时向一侧展尾保持平衡。
    const sweep = jump.side * cos(facing) ** 4 * hold(jump.elapsed, .08, .5, 1.18, 1.55)
    const root = p.tail[0]
    p.tail = p.tail.map((v, i) => add(root, yaw(difference(v, root), sweep * (.4 + .12 * i))))
    const blend = ease(jump.elapsed, 0, .22)
    if (blend < 1) blendControls(p, jump.control, blend)
    if (this.state === 'play') {
      p.expression[1] = 1.27 * this.focus
      // 前爪接住体重时先看向目标，后脚落稳再交给转身控制。
      if (land > -.12 && this.high !== this.wantsHigh) {
        const [dx, dz] = groundOffset()
        const track = ease(land, -.12, .28)
        const look = clamp(wrap(Math.atan2(dx, dz) - angle), -1.1, 1.1)
        p.angles = mix(p.angles, [.82 * look, .25, 0], track)
        p.pupils = mix(p.pupils, [1.45 * look, -1.55], track)
        p.head = mix(p.head, add(p.chest, yaw([0, 24, 24], .48 * look)), track)
        p.travel[0] = max(p.travel[0], track)
      }
    }
    animator.time = jump.clock
    animator.control = p
    animator.pose = solvePose(p)
    if (land < jumpRecovery) return

    this.high = !this.high
    this.releaseJump()
    if (this.state === 'play') this.placeTarget()
    else if (this.high && this.state === 'bed') this.enter('nest')
  }

  releaseJump() {
    this.jump = this.flight = null
    animator.transition = null
    animator.action = 'stand'
    animator.elapsed = 0
    for (const key in animator.control) animator.velocity[key] = zeros(animator.control[key])
  }

  // angle 是躯干中线。肩、髋分别朝 angle ± bend，角速度之差使脊柱弯曲。
  steer(turn, bearing, range, dt) {
    // 正后方是 ±π 的交界。小幅移动光点时，延续已经开始的转向。
    if (Math.abs(turn) > 2.7 && turn * this.shoulderSpeed < -4) turn -= Math.sign(turn) * TAU
    const wanted = clamp((turn - this.bend) * 16, -11.5, 11.5)
    this.shoulderSpeed += (wanted - this.shoulderSpeed) * (1 - Math.exp(-dt * 36))
    const hipSpeed = this.bend * 21
    this.bend += (this.shoulderSpeed - hipSpeed) * dt * .5
    this.trail += (hipSpeed * .048 - this.trail) * (1 - Math.exp(-dt * 12))
    const spin = (this.shoulderSpeed + hipSpeed) * .5
    const plant = Math.sign(turn) * ease(Math.abs(turn) - 1.65 * Math.abs(this.bend), .96, 1.9) * ease(range, 35, 90)
    if (plant && Math.abs(bearing) > 2.45) bearing = Math.sign(turn) * Math.abs(bearing)
    // 给头部弹簧留出反应时间，避免看过头后又转回来。
    return { spin, plant, bend: this.bend, bearing: bearing - spin * (dt + .039) }
  }

  // 肩胛和前腿绕胸廓转，后腿绕髋转。对整条已解出的腿链做刚体旋转，保持骨长。
  pivot(p) {
    const bend = this.bend
    p.bend = bend
    const around = (origin, v, radians) => add(origin, yaw(difference(v, origin), radians))
    for (const side of ['L', 'R']) {
      p['fore' + side] = p['fore' + side].map(v => around(p.chest, v, bend))
      p['hind' + side] = p['hind' + side].map(v => around(p.hip, v, -bend))
    }
    p.head = around(p.chest, p.head, .69 * bend)
    p.tail = p.tail.map((v, i) => around(p.hip, v, -bend - this.trail * i / (p.tail.length - 1)))
  }

  // 把上一帧的支撑点变换到现在的身体坐标。只修正显示的骨链，弹簧仍追踪自由步态。
  plantFeet(previous, start, before) {
    const p = animator.pose
    const size = chaseSize()
    const shift = [(start[0] - position[0]) / size, 0, (position[1] - start[1]) / (size * sin(chaseView))]
    for (const key of paws) {
      const front = key.startsWith('fore')
      const side = key.endsWith('L') ? -1 : 1
      // 抬爪准备结束后，主动拍击的爪子由光点控制。
      if (front && side === paw && gait === 'tap' && !animator.transition) continue
      const leg = p[key], pad = leg.at(-1), last = previous[key].at(-1)
      const step = this.steps[key]
      const t = step ? (this.clock - step.start) / (front ? .075 : .1) : 1
      let offset
      if (t < 1) {
        offset = scaleBy(step.offset, 1 - smooth(t))
        offset[1] = min(front ? 5 : 3.5, Math.hypot(...step.offset) * .5) * sin(Math.PI * t)
      } else {
        const height = max(last[1], pad[1])
        if (height >= 10) continue
        const anchor = yaw(add(yaw(last, before), shift), -angle)
        offset = scaleBy(difference(anchor, pad), 1 - ease(height, 6.6, 10))
        offset[1] = 0
        // 超出一掌就换支点。拍光点时左右脚错开收回身下，避免起身时突然弹回。
        const settling = gait === 'tap' && animator.elapsed > (side < 0 ? .24 : .38)
        const limit = settling ? 3 : front ? 9 : 13
        if (Math.hypot(...offset) > limit) this.steps[key] = { start: this.clock, offset }
      }
      const pole = front ? yaw([side * .08, -.24, -1], p.bend) : yaw([side * .07, -.18, 1], -p.bend)
      const root = add(leg[0], scaleBy(offset, front ? .28 : .12))
      const tip = add(leg[2], offset)
      p[key] = jointChain(root, tip, pole, front ? frontSegments : hindSegments)
        .concat(leg.slice(3).map(v => add(v, offset)))
    }
  }

  // 光点、落叶和球共用地面落脚选择。目标可以贴边，身体从有支撑的一侧靠近。
  lineUp(x, y, radius = 0) {
    const s = chaseSize(), depth = sin(chaseView)
    const tip = tapPoint(paw)
    const previous = this.previousSpot && Math.atan2(spot[0] - landing[0],
      (landing[1] - spot[1] + tip[1] * s * cos(chaseView)) / depth)
    // 球心有高度，叶片和光斑则要让爪垫投影压在目标上。
    const pad = tip[1] * s * cos(chaseView)
    spot = [x - width / 2, y - floorY() + (radius ? pad : 0)]
    if (!radius) showSpot()
    const [dx, dz] = groundOffset()
    if (radius) {
      // 第一拍顺着来球选爪。拍中后先收爪，再按另一侧的爪垫重新对准球。
      if (this.lastBallPaw) paw = this.finishingBat ? this.lastBallPaw : -this.lastBallPaw
      else if (Math.abs(dx) > 24 && gait !== 'tap') paw = dx > 0 ? -1 : 1
    } else if (Math.abs(dx) > 12) paw = dx > 0 ? -1 : 1
    let bearing = Math.atan2(dx, dz)
    if (!radius) {
      y -= pad
      bearing = !this.high && Math.hypot(dx, dz) < 28
        ? angle + Math.atan2(paw * Math.abs(tip[0]), tip[2])
        : -paw * min(1.94, Math.atan2(Math.abs(dx), dz))
    }
    const [bx, by] = bowlCenter()
    const arm = Math.hypot(tip[0], tip[2]) + (radius ? radius / s - 1 : 0)
    let best = Infinity
    for (let i = 0; i < 16; i++) {
      const a = bearing + i * TAU / 16
      const cx = x - arm * s * sin(a), cy = y + arm * s * cos(a) * depth
      const margin = min((cx + width * sideMargin) / s - 44, (width * (1 + sideMargin) - cx) / s - 44,
        (cy - height * (.12 - lowerMargin)) / s, (height * .49 - cy) / s,
        max((deck.left * width - cx) / s - 22, (cx - width) / s - 22, (floorY() - cy) / s - 7),
        Math.hypot(cx - bx, (cy - by) / depth) / s - 52)
      // 两条绕行路线都可用时，优先沿上一帧的方向靠近。
      const change = previous == null ? 0 : 1 - cos(a - previous)
      const score = 1 - cos(a - bearing) + .15 * max(0, -margin) + .46 * change
      if (score >= best) continue
      best = score
      landing = [cx - width / 2, cy - floorY()]
      if (!score) break
    }
  }

  touchBall(previous, start, before, dt) {
    // 出爪时视线短暂停在击球点，碰撞始终取球的实时位置。收爪期间仍能挡回弹球。
    const ball = this.ball, size = chaseSize(), depth = sin(chaseView)
    const sx = size * 12 / width, sy = size * 10 / height
    const radius = ball.r / sx
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'foreL' : 'foreR'
      const [x, y, z] = yaw(animator.pose[key].at(-1), angle)
      const [bx, by] = ball.screen(width, height)
      const dx = (bx - width / 2 - position[0]) / size - x
      const dy = (by - floorY() - position[1]) / (size * depth) + z
      const gap = Math.hypot(dx, dy)
      const reach = Math.sqrt(max(0, (radius + pawRadius) ** 2 - (radius - y) ** 2))
      if (gap >= reach) continue
      const normal = Math.atan2(dy * sy, dx * sx)
      const nx = cos(normal), ny = sin(normal)
      // 把猫的位移和转向也计入爪速，只对主动挥爪施加一次额外冲量。
      if (gait === this.target.probe && side === paw && !this.target.nudged) {
        // 爪垫真正碰到球才轻推一下。球仍会碰墙、减速，不计入后面的五次拨球。
        ball.push(.68 * nx, .68 * ny)
        this.target.nudged = true
      } else if (gait === 'tap' && side === paw && this.clock - this.lastBat >= .42) {
        const [lastX, , lastZ] = yaw(previous[key].at(-1), before)
        const vx = ((position[0] - start[0]) / size + x - lastX) * sx / dt
        const vy = ((position[1] - start[1]) / (size * depth) - z + lastZ) * sy / dt
        const closing = (vx - ball.vx) * nx + (vy - ball.vy) * ny
        if (closing > 0) {
          const impulse = min(10, 1.15 * closing)
          ball.push(impulse * nx, impulse * ny)
          this.lastBat = this.caught = this.clock
          this.lastBallPaw = side
          this.taps++
        }
      }
      const overlap = (reach - gap) / Math.hypot(nx / sx, ny / sy)
      // 球夹在爪和墙之间时逐步挤出，单步位移小于球半径。
      ball.contact(nx, ny, min(overlap, ball.r * .5))
      ball.resolve()
    }
  }

  // 先选回头的一侧，胸口撑起来才换脚。原地转身只借第一步，余量交给跑动转向。
  riseToPlay(dt) {
    const crossing = this.room && this.high !== this.wantsHigh
    const { heading, facing } = chaseTarget()
    const direction = crossing ? this.route(position).facing : facing
    let turn = wrap(direction - angle)
    const rise = this.riseTurn ??= {}
    let look = wrap((crossing ? direction : heading) - angle)
    // 正后方两侧都能转。蜷睡时先顺着脸颊朝向看，跨过 ±π 时沿用已经选定的一侧。
    if (Math.abs(turn) > 2.66) {
      const pan = animator.pose.angles[0]
      if (!rise.side && Math.abs(look) > 2.96 && Math.abs(pan) > .4) rise.side = Math.sign(pan)
      if (rise.side) turn = rise.side * Math.abs(turn)
    }
    // 贴脚的光点可能只需要退一步。站位几乎不转时，让视线决定回头方向。
    if (Math.abs(turn) > .18) rise.side = Math.sign(turn)
    if (Math.abs(look) > 2.45 && rise.side) look = rise.side * Math.abs(look)
    rise.look = look
    gait = 'stand'
    animator.step(dt, gait, [clamp(look, -1, 1), -.8], 0, +$('damping').value, null, this)

    const p = animator.control
    // 洗脸或挠痒时先让抬着的爪子归位，再选支撑脚。
    if (!rise.step && this.age > .065 && Math.abs(turn) > .18 && p.rest[0] < .19 &&
        p.recline[0] < .15 && p.bow[0] < .26 && paws.every(key => animator.pose[key].at(-1)[1] < 7)) {
      const stand = solvePose(controls('stand', 0, 0, [0, 0], 0))
      const pads = {}
      for (const key of paws) {
        pads[key] = [animator.pose[key].at(-1), stand[key].at(-1)]
      }
      const duration = .36 + .14 * ease(p.rest[0], 0, .15)
      rise.step = { start: angle, delta: clamp(.78 * turn, -1.14, 1.14), pads, duration, phase: 0 }
    }
    const step = rise.step
    if (!step || step.phase >= 1) return
    step.phase = min(1, step.phase + dt / step.duration)
    this.applyTurn(step, step.phase)
  }

  aimOnRise(p) {
    const rise = this.riseTurn
    if (!rise) return
    const side = clamp(rise.look, -1, 1)
    const eyes = ease(this.age, 0, .085)
    const up = this.room && !this.high && this.wantsHigh
    p.pupils = mix(p.pupils, [1.65 * side, up ? 1.5 : -1.25], eyes)
    p.expression[1] = 1.27 * this.focus
    // 脸颊先离开前爪。翻肚皮时等胸廓翻回侧面，颈部才有余量转向。
    const free = 1 - ease(p.recline[0], .12, .82)
    const look = ease(this.age, .025, .19) * free * (1 - ease(p.rest[1], .25, 1))
    const reach = ease(this.age, .09, .29) * free * (1 - ease(p.rest[0], .16, .85))
    const twist = .38 * side * reach * (1 - ease(rise.step?.phase ?? 0, 0, .68))
    const chest = p.chest
    p.chest = add(chest, [10 * twist, -2 * reach, 0])
    for (const leg of [p.foreL, p.foreR]) {
      leg[0] = add(p.chest, yaw(difference(leg[0], chest), twist))
    }
    const pan = .9 * clamp(rise.look, -1.26, 1.26)
    p.angles = mix(p.angles, [pan, up ? -.21 : .2, -.09 * side], look)
    const neck = yaw([0, p.head[1] - p.chest[1] - 4, 15], .7 * pan)
    p.head = mix(p.head, add(p.chest, neck), reach)
  }

  // 只在起身换脚完成的那一帧抽一次。目标挪到近处、身后或台上就立即交回追逐。
  stalk(dt) {
    const waiting = gait === 'stalk'
    const { heading, range, gap } = chaseTarget()
    const look = wrap(heading - angle)
    if (range < (waiting ? 83 : 101) || gap < 24 || Math.abs(look) > (waiting ? .86 : .61)) return false
    if (this.chasingLight && this.clock - this.lastMove < .1) return false
    if (!waiting && Math.random() >= .4) return false
    if (waiting && animator.elapsed >= stalkRelease) {
      // 两只后掌同时在支撑期，由这一蹬直接起跑。被打断时仍从静止开始转向。
      animator.phase = .59
      pace = runStep * runHz * .5
      return false
    }
    gait = 'stalk'
    animator.step(dt, gait, [look, 0], 0, +$('damping').value, null, this)
    return true
  }

  probeBall(dt) {
    const previous = animator.pose
    gait = this.target.probe
    pace = 0
    this.steer(0, 0, 0, dt)
    animator.step(dt, gait, [0, 0], 0, +$('damping').value, null, this)
    this.touchBall(previous, position, angle, dt)
  }

  play(dt) {
    if (this.chasingBall) {
      const probe = this.target.probe
      if (probe) {
        if (Math.hypot(this.ball.vx, this.ball.vy) > 1.2) this.target.probe = null
        else if (gait === probe) {
          if (animator.elapsed < probes[probe].duration) return this.probeBall(dt)
          this.target.probe = null
        }
      }
      this.hit = this.finishingBat
      if (!this.hit) {
        if (this.taps >= 5 && !drag) {
          this.enter('proud')
          return
        }
        this.placeTarget()
      }
    }
    const leaf = this.target?.leaf
    const afterBat = leaf?.batted ? this.breeze.age - leaf.batted : 0
    if (afterBat >= .14 && afterBat - dt < .14) this.placeTarget()
    const moved = this.previousSpot ? Math.hypot(...difference(spot, this.previousSpot)) / chaseSize() : 0
    if (moved > .35) this.lastMove = this.clock
    this.previousSpot = spot
    // 看见新目标时迅速扩瞳。触到光点后慢慢恢复，直至下一次移动。
    const intent = Number(this.caught < 0 || this.lastMove > this.caught)
    this.focus += (intent - this.focus) * (1 - Math.exp(-dt * (intent ? 16 : 3.3)))
    if (this.jump) return this.jumpFrame(dt)
    const step = this.riseTurn?.step
    if (this.age < this.charge || this.rising || (step && step.phase < 1)) return this.riseToPlay(dt)
    const starting = !!this.riseTurn
    this.riseTurn = null
    if (this.room && this.wantsHigh !== this.high) {
      this.hit = false
      return this.cross(dt)
    }
    if (this.room && !this.high && !this.target.probe && (starting || gait === 'stalk') && this.stalk(dt)) return
    const escaping = this.chasingLight && this.clock - this.lastMove < .48
    this.effort = clamp(this.effort + dt * (escaping ? 1 : -.78), 0, 5)
    this.lash += (ease(this.effort, 1.3, 1.92) - this.lash) * (1 - Math.exp(-dt * 7))
    if (this.effort < 1.3) this.beat = this.clock
    // 坐卧起步先腾出前爪。在窄台上换脚转身，跑动中的急转仍由支撑腿带动。
    if (this.room && gait === 'stand') {
      const facing = this.high ? chaseTarget().facing : angle
      if (this.turnTo(dt, facing, true)) return
    }
    const start = position, before = angle, previous = animator.pose
    const focus = chase(dt, this)
    angle = wrap(angle + focus.spin * dt)
    if (this.target?.probe && gait === 'tap') return this.probeBall(dt)
    animator.step(dt, gait, [0, 0], clamp(focus.spin / 8, -1, 1), +$('damping').value, focus, this)
    this.pivot(animator.pose)
    if (focus.plant && !this.high) {
      // 只用本帧的支撑后掌算旋转带来的平移，避免再把上一帧的 IK 修正加到身体上。
      const leg = focus.plant > 0 ? 'hindR' : 'hindL'
      const pad = animator.pose[leg].at(-1)
      const [dx, , dz] = difference(yaw(pad, before), yaw(pad, angle))
      const size = chaseSize()
      const fixed = add(start, scaleBy([dx, -dz * sin(chaseView)], size))
      // 在画布边缘缩小向外的步幅，留出回头的空间。
      const room = dx * start[0] > 0 ? ease((width * (.5 + sideMargin) - Math.abs(start[0])) / size, 88, 108) : 1
      position = mix(position, fixed, Math.abs(focus.plant) * room * (1 - clamp(previous.seated[0], 0, 1)))
    }
    this.plantFeet(previous, start, before)
    if (this.chasingBall) return this.touchBall(previous, start, before, dt)
    this.hit = touchingTarget() && (!leaf || (leaf.lift < .012 && (!leaf.batted || afterBat >= .44)))
    if (this.hit) {
      this.caught = this.clock
      this.effort = 0
      if (leaf && !leaf.batted) leaf.bat(this.breeze.age)
    }
    const caught = this.clock - this.lastMove > 1.8 && this.clock - this.caught < 1 &&
      gait === 'tap' && animator.elapsed > 1.55 && drag?.kind !== 'light'
    if (this.room && (caught || (leaf && this.breeze.age > 8.1))) {
      this.hit = false
      this.enter(caught ? 'proud' : 'look')
    }
  }

  // 目的地在地板上。先转到行走方向，再让平移速度和步频匹配。
  walk(dt, [x, y], arrival) {
    const dx = (x - position[0]) / chaseSize()
    const dz = (position[1] - y) / (chaseSize() * sin(chaseView))
    const distance = Math.hypot(dx, dz)
    const heading = Math.atan2(dx, dz)
    goalAngle = heading
    if (distance < .8) {
      this.enter(arrival)
      pace = 0
      return 'stand'
    }
    if (!this.turn && (this.rising || Math.abs(wrap(heading - angle)) >= .1)) return 'stand'
    const speed = min(walkStep * walkHz, distance * 5) * ease(this.age, .04, .32)
    pace = speed
    const amount = min(1, speed * dt / distance)
    position = mix(position, [x, y], amount)
    return 'walk'
  }

  idle(dt) {
    const t = this.age
    switch (this.state) {
      case 'wait':
        if (t > 5.6) this.enter('wander')
        return 'sit'
      case 'wander':
        return this.walk(dt, this.stroll(), 'look')
      case 'toBowl':
        return this.walk(dt, mealPlace(), 'eat')
      case 'eat':
        goalAngle = mealAngle
        if (this.turn || Math.abs(wrap(angle - goalAngle)) >= .1) return 'stand'
        this.eaten = eatenAt(t)
        if (t >= mealDuration) this.enter('wash')
        return 'eat'
      case 'look':
        goalAngle = -.64
        if (t > 1.4) this.enter(!this.high && this.laps % 2 === 0 ? 'belly' : 'wash')
        return 'stand'
      case 'belly':
        goalAngle = this.rollTo
        if (this.rollFrom != null) {
          angle = this.rollFrom + wrap(goalAngle - this.rollFrom) * ease(t, .04, .96)
        } else if (this.turn || Math.abs(wrap(angle - goalAngle)) >= .1) return 'stand'
        // 揉肚皮时保持收腕。松手后顺势伸展，再从卧姿翻回去洗脸。
        if (t < bellyHold) return 'belly'
        if (this.petting && gait !== 'bellyStretch') {
          this.age = bellyHold
          return 'belly'
        }
        if (t >= bellyHold + bellyStretchDuration && !this.petting) this.enter('wash')
        return 'bellyStretch'
      case 'wash':
        if (t > 5.36) this.enter(this.laps % 2 === 0 ? 'scratch' : 'bed')
        return t < .65 || t > 5 ? 'sit' : 'groom'
      case 'scratch':
        if (t >= scratchDuration) this.enter('bed')
        return 'scratch'
      case 'bed':
        return this.walk(dt, [.046 * width, -.077 * height], 'nest')
      case 'nest':
        goalAngle = .82
        if (t < .58) return 'stand'
        this.enter('sleep')
        return 'sleep'
      case 'sleep':
        if (!this.petting && t > 29 + 6 * sin(this.laps)) {
          this.laps++
          this.enter('wake')
        }
        return 'sleep'
      case 'wake':
        // 起身由支撑转换接管，伸展从真正站起时开始计时。
        if (t > (this.laps % 2 ? archDuration : stretchDuration)) this.enter(this.laps % 2 ? 'toBowl' : 'wander')
        return this.laps % 2 ? 'arch' : 'stretch'
      case 'pet':
        if (!this.high && this.pat - this.rubStart >= rollAfter) {
          this.enter('belly')
        } else if (this.clock - this.pat > 2.25) this.enter('wait')
        return this.standing ? 'stand' : 'sit'
      case 'proud':
        goalAngle = clamp(angle, -.61, .61)
        if (t > 2.6) this.enter('wait')
        return 'stand'
    }
  }

  step(dt) {
    this.clock += dt
    // 手指长按不会产生连续的移动事件。只要还在猫身上，就按仿真时间延长抚摸。
    if (drag?.contact && this.petting && this.hitAt(...drag.contact) === 'pet') this.pat = this.clock
    if (this.breeze) {
      this.ball.step(dt)
      this.breeze.step(this.clock)
      const leaf = this.watching
      if (leaf && leaf.t >= .73) this.pursue({ leaf, high: false })
    }
    if (this.turn) return this.stepTurn(dt)
    this.age += dt
    if (this.state === 'play') return this.play(dt)
    if (this.jump) return this.jumpFrame(dt)
    if (this.high !== this.wantsHigh) return this.cross(dt)
    goalAngle = angle
    gait = this.idle(dt)
    if (gait === 'stand' && this.turnTo(dt, goalAngle)) {
      this.age -= dt
      return
    }
    this.cadence = gait === 'walk' ? max(.36, pace / walkStep) : null
    // 伸到一半又被摸时，收爪后停在仰卧姿势，不循环伸腰。
    const sample = gait === 'belly' ? this.age
      : gait === 'bellyStretch' ? clamp(this.age - bellyHold, 0, bellyStretchDuration) : undefined
    animator.step(dt, gait, [0, 0], 0, +$('damping').value, null, this, sample)
    if (animator.preparing) this.age = max(0, this.age - dt)
    if (Math.abs(this.bend) + Math.abs(this.trail) > .001) {
      this.steer(0, 0, 0, dt)
      this.pivot(animator.pose)
    }
  }

  // 在弹簧与 IK 之前叠加反应，肩、头、耳朵和尾巴仍走原来的骨骼链。
  pose(p, focus) {
    const dilation = 1.27 * this.focus
    // 陪伴时的餐碗固定在地板上，独立动作才带着展示碗旋转。
    if (this.room) {
      p.dish[0] = 0
      p.toy[2] = 0
      if (probes[gait] && paw > 0) mirrorPose(p)
      // 休息时只自然眨眼，长时间压住上睑由生气表情单独控制。
      if (moods[gait]) p.squint[0] = 0
      if (onBack(gait) && this.rollTo < 0) mirrorPose(p)
      if (this.state === 'belly' && this.petting && this.age < .85) p.squint[0] = 1
    }
    if (this.turn && gait === 'stand') {
      // 转向途中就压低脖子看光点，落地后不用先恢复直立再低头。
      const play = this.state === 'play'
      if (play || this.walking) {
        const up = play && !this.high && this.wantsHigh
        // 台面狭窄，身体对准下一步，眼睛仍看着爪子要拍的点。
        if (play && this.high && this.wantsHigh) {
          const bearing = wrap(Math.atan2(...groundOffset()) - this.turn.start - this.turn.delta)
          p.angles[0] = .87 * clamp(bearing, -1.26, 1.26)
        }
        p.head = add(p.chest, yaw([0, play ? 24 : 30, play ? 24 : 18], .58 * p.angles[0]))
        p.travel = [1]
        p.angles[1] = play ? (up ? -.23 : .24) : -.045
        p.pupils[1] = play ? (up ? 1.25 : -1.56) : 0
        if (play) carryTail(p, this.clock, .82, this.lash, 0, { upright: .82, beat: this.beat })
      }
    }
    if (this.state === 'play' && !focus) {
      p.expression = [0, max(dilation, p.expression[1])]
      if (this.riseTurn && this.age < this.charge) {
        const crouch = ease(this.age / this.charge, .32, 1)
        p.squint = [0]
        p.head[1] -= 5 * crouch
        p.chest[1] -= 3.5 * crouch
        for (const arm of [p.foreL, p.foreR]) arm[0][1] -= 3.5 * crouch
      }
    } else if (focus) {
      const lash = this.lash
      const angry = ease(this.effort, angryAfter, angryAfter + .32)
      p.expression = [angry, dilation - .8 * angry]
      p.ears[0] += lash * .85
      p.ears[1] += lash * .76
      const aerial = (1 - lash) * (1 - ease(focus.pace, 115, 310)) * (1 - .92 * ease(Math.abs(this.bend), .12, .5))
      // 跑起来时压尾保持平衡，准备拍击时竖直。等不及了就从尾根抽动两下。
      carryTail(p, this.clock, aerial, lash, focus.spin / 13, {
        upright: aerial, running: 1 - max(lash, aerial), beat: this.beat
      })
      if (this.target?.leaf?.batted) {
        const follow = hold(this.breeze.age - this.target.leaf.batted, .02, .12, .26, .48)
        p.angles[1] -= .22 * follow
        p.pupils[1] += 1.25 * follow
      }
      if (this.chasingBall && gait === 'tap') {
        const swipe = batting(animator.elapsed).swipe
        const leg = paw < 0 ? p.foreL : p.foreR
        leg[1][1] += 5 * swipe
        leg[1][0] += paw * (4 - (8 + 3.5 * sin(this.clock * 3)) * swipe)
      }
    } else if (this.petting && (gait === 'sleep' || onBack(gait))) {
      petResting(p, this.clock - this.rubStart, this.clock - this.pat, this.side, gait === 'sleep', angle)
    } else if (this.state === 'pet') {
      petHead(p, this.age, this.clock - this.pat, this.side, this.standing, this.clock)
    } else if (this.state === 'proud') {
      carryTail(p, this.clock, 1, 0, 0, { upright: 1 })
      p.squint[0] = hold(this.age, .61, .7, 1.06, 1.23)
    } else if (this.state === 'look') {
      p.angles[1] -= .24 * sin(this.age * 2)
      p.pupils = [-1.2, 1.1]
      p.expression[1] = .85 * hold(this.age, .03, .19, .62, 1.2)
    }
    if (!this.turn && (this.state === 'wait' || this.state === 'look' || this.state === 'proud')) {
      this.attention.apply(p, this.clock, angle, chaseView)
    }
    // 先抬眼，再转头。叶片快落地时把视线平滑交还给追扑动作。
    const leaf = this.state === 'play' ? this.target?.leaf : this.watching
    if (leaf && leaf.t < 1) {
      const [x, y] = projectPoint(p.head, angle, chaseView)
      const dx = ((leaf.u - .5) * width - position[0]) / chaseSize() - x
      const dy = ((leaf.v + leaf.lift - deck.floor) * height - position[1]) / chaseSize() - y
      const watch = clamp(wrap(Math.atan2(dx, 56) - angle), -1, 1)
      const up = clamp(dy / 75, -1, 1)
      const gaze = hold(leaf.t, .15, .22, .82, 1)
      p.angles = mix(p.angles, [.78 * watch, -.42 * up, -.13 * watch], hold(leaf.t, .19, .35, .78, .97))
      p.pupils = mix(p.pupils, [1.65 * watch, 1.65 * up], gaze)
      p.expression[1] = max(p.expression[1], 1.16 * gaze)
    }
  }

  get mood() {
    return this.petting || this.state === 'pet' || this.state === 'proud' || this.hit ? 'happy'
      : this.state !== 'play' ? 'calm'
        : this.effort > angryAfter ? 'angry' : this.effort > 1.6 ? 'impatient' : 'auto'
  }

  get label() {
    if (this.jump) return this.high ? '跳回地面' : '跳上高台'
    if (this.petting && this.state === 'sleep') return '梦里蹭蹭'
    if (this.petting && this.belly && this.state === 'belly') return '揉揉肚皮'
    if (this.state === 'belly' && gait === 'bellyStretch') return '躺着伸腰'
    if (this.state === 'play') {
      if (this.hit) return '拍到了！'
      if (this.chasingBall && this.target.probe) return probes[gait]?.label ?? '小心靠近'
      if (gait === 'stalk') return '潜伏中'
      if (this.chasingBall) return gait === 'tap' ? '准备拨球' : '追球中'
      if (this.target?.leaf) return '扑叶子'
      if (this.age < this.charge) return '发现光点'
      if (this.mood === 'angry') return '生气了'
      return this.mood === 'impatient' ? '有点不耐烦' : '盯住光点'
    }
    if (this.watching) return '盯住叶子'
    return {
      toBowl: '去吃饭', eat: '吃饭中', wait: '等你摸摸', wander: '四处逛逛', look: '竖起耳朵', wash: '舔爪洗脸', scratch: '挠痒痒', bed: '去找睡窝',
      nest: '准备趴下', sleep: '打盹中', wake: '伸个懒腰', pet: '蹭蹭你的手', proud: '得意洋洋', belly: '翻肚皮'
    }[this.state]
  }
}
