// 速度和接触法线都在 Blender 的 XY 地面求解，最后才压缩纵深投到屏幕。
class YardBall {
  x = 6.38
  y = 3.56
  r = .335
  vx = 0
  vy = 0
  seam = unit([.6, .78, .28])
  controls = []

  // 只在控件或画布布局变化时测量。播放条和风按钮之间的空地也能滚球。
  fitControls() {
    const { left: x, bottom } = sceneBox.getBoundingClientRect()
    const bar = stage.querySelector('.transport').getBoundingClientRect()
    const tools = $('gust').parentElement.getBoundingClientRect()
    const depth = 10 / (height * sin(yardPitch))
    // 球心投影已高于地面。箱体碰撞还会留出球半径，避免重复扣掉食盆前的通道。
    const below = (1 - cos(yardPitch)) * this.r * width / 12
    const edge = rect => (bottom - rect.top + below + 1) * depth - this.r
    this.left = -12 * sideMargin
    this.right = 12 - this.left
    this.front = -10 * lowerMargin / sin(yardPitch)
    this.controls = [[this.left, this.front, (bar.right - x) * 12 / width, edge(bar)]]
    if (tools.width) this.controls.push([(tools.left - x) * 12 / width, this.front, this.right, edge(tools)])
    // 窗口缩小时，原先的空地可能已经变成按钮内部。
    this.x = clamp(this.x, this.left + this.r + .045, this.right - this.r - .045)
    this.y = max(this.y, this.front + .58 + this.r)
    const [left, front, right] = yardBounds.bench
    if (this.x >= left - .1 && this.x <= right && this.y >= front) this.y = front - this.r
    for (const [left, , right, top] of this.controls) {
      if (this.x >= left && this.x <= right) this.y = max(this.y, top + this.r)
    }
    this.resolve()
  }

  screen(w, h) {
    return [this.x * w / 12, this.y * h * sin(yardPitch) / 10, this.r * w / 12]
  }

  push(x, y) {
    this.vx += x
    this.vy += y
    const limit = max(1, Math.hypot(this.vx, this.vy) / 13)
    this.vx /= limit
    this.vy /= limit
  }

  // 先推出重叠部分。只对朝内的法向速度施加反冲，保留沿边滚动的分量。
  contact(nx, ny, depth) {
    if (depth <= 0) return
    this.x += nx * depth
    this.y += ny * depth
    const inward = nx * this.vx + ny * this.vy
    if (inward >= 0) return
    this.vx -= 1.69 * inward * nx
    this.vy -= 1.69 * inward * ny
  }

  circle(x, y, r) {
    const dx = this.x - x, dy = this.y - y
    const d = Math.hypot(dx, dy)
    if (d < this.r + r) this.contact(dx / d, dy / d, this.r + r - d)
  }

  box([left, bottom, right, top], angle = 0, origin = 0) {
    const c = cos(angle), s = sin(angle)
    const u = c * this.x + s * (this.y - origin)
    const v = -s * this.x + c * (this.y - origin)
    const a = clamp(u, left, right), b = clamp(v, bottom, top)
    this.circle(c * a - s * b, s * a + c * b + origin, 0)
  }

  resolve() {
    const { angle, origin, step, pots, bed, bench } = yardBounds
    const [bx, by] = bowlCenter()
    // 墙角和相邻物体需要重复消除穿透。
    for (let i = 0; i < 6; i++) {
      const x = this.x, y = this.y
      this.contact(1, 0, this.left + this.r + .045 - this.x)
      this.contact(-1, 0, this.x + this.r + .045 - this.right)
      this.contact(0, 1, this.front + this.r + .58 - this.y)
      this.contact(0, -1, this.y + this.r - 11.4)
      for (const control of this.controls) this.box(control)
      this.contact(sin(angle), -cos(angle), this.r - this.x * sin(angle) + (this.y - origin) * cos(angle))
      this.box(step, angle, origin)
      this.box(bed, angle, origin)
      // 台后和花盆之间的窄缝小于一只猫的站位，挡住会把球引到桌面投影里的路径。
      this.box([bench[0] - .1, bench[1], bench[2], bench[3] + 2 * this.r])
      for (const pot of pots) this.circle(...pot)
      this.circle(12 * bx / width, 10 * by / height / sin(yardPitch), 25.7 * chaseSize() * 12 / width)
      if (x === this.x && y === this.y) break
    }
  }

  step(dt) {
    const speed = Math.hypot(this.vx, this.vy)
    if (!speed) return
    const x = this.x, y = this.y
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.resolve()
    const drag = max(0, speed - (1.82 + .34 * speed) * dt) / speed
    this.vx *= drag
    this.vy *= drag
    // 无滑动滚动。用实际位移而非计时器旋转条纹，反弹时旋转轴也跟着改变。
    const dx = this.x - x, dy = this.y - y, d = Math.hypot(dx, dy)
    if (d < .000001) return
    const axis = [-dy / d, 0, -dx / d], a = d / this.r
    this.seam = add(add(scaleBy(this.seam, cos(a)), scaleBy(cross(axis, this.seam), sin(a))),
      scaleBy(axis, dot(axis, this.seam) * (1 - cos(a))))
  }
}
