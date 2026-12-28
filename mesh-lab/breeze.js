// u、v 是叶片在地面上投影的位置，lift 是离地高度投到画面后的比例。
// 眼睛追着空中的叶片走，脚下的路线只指向它将要落地的位置。
class DriftingLeaf {
  constructor(x, y, delay, duration, seed, size, species, color) {
    Object.assign(this, { x, y, delay, duration, seed, size, species, color })
  }

  step(age) {
    this.t = (age - this.delay) / this.duration
    const t = clamp(this.t, 0, 1)
    const flutter = t * 11 + this.seed
    const air = 1 - ease(t, .72, 1)
    // 最后一小段放平叶身，下降和转动一起减速到零。触地后原地停住。
    const remaining = (1 - t) * (1 - clamp((t - .86) / .14, 0, 1) ** 2)
    this.u = this.x - .19 * remaining + .075 * air * sin(flutter)
    this.v = this.y + air * (.045 + .028 * cos(flutter))
    this.lift = .89 * remaining + .031 * air * sin(2 * flutter)
    this.spin = this.seed + 4.4 * (1 - remaining) + .78 * air * sin(flutter + .7)
    this.tilt = air * (.44 + .92 * cos(flutter))
    this.roll = air * .62 * sin(flutter * 1.6)
    if (this.batted) {
      // 爪子把叶片拨起。接下来半秒叶片翻面、滑开，再落回地上。
      const f = clamp((age - this.batted) / .48, 0, 1)
      const arc = 6.75 * f * (1 - f) ** 2
      this.u -= this.dx * (1 - f) ** 2
      this.v -= this.dy * (1 - f) ** 2
      this.lift += .052 * arc
      this.spin += 2.7 * f * (2 - f)
      this.roll += 1.42 * arc
    }
    // 下一股风把地上的叶子带出画面，避免一直在院里堆积。
    const exit = ease(age, 8.4 + this.delay, 11.7 + this.delay)
    this.u += exit * .33
    this.v -= exit * .42
    this.lift += .034 * sin(Math.PI * exit)
    this.spin += 6 * exit
    this.tilt += .38 * sin(4 * Math.PI * exit)
  }

  bat(age) {
    this.batted = age
    this.dx = this.x > .5 ? .127 : -.099
    this.dy = this.x > .5 ? -.007 : -.017
    this.x += this.dx
    this.y += this.dy
  }

  // 与 Blender 导出的实例一样，每行存一个旋转缩放轴和一项平移。
  instance() {
    const axes = basis.map(v => scaleBy(roll(yaw(pitch(v, this.tilt), this.roll), this.spin), this.size))
    const origin = [12 * this.u, 10 * this.v / sin(yardPitch), .029 + 10 * this.lift / cos(yardPitch)]
    return [...origin.flatMap((x, i) => [axes[0][i], axes[1][i], axes[2][i], x]), ...this.color, 6]
  }
}

class YardBreeze {
  constructor() {
    this.leaves = []
    this.start = -20
    this.next = 1.3
    this.time = 0
    this.age = 20
  }

  blow(time) {
    if (this.leaves.length) return
    this.start = time
    this.next = time + 21 + 4 * sin(time * .73)
    const direction = position[0] < 0 ? 1 : -1
    const seed = 1.4 * time
    // 猫追最先落下的那片。每阵风都带来两片银杏和一片鸡爪槭。
    const mapleFirst = cos(seed) < -.5
    const gold = ['ginkgo', [1, .827, .267]]
    const red = ['maple', [.88, .27, .12]]
    this.leaves = [
      new DriftingLeaf(.5 + direction * (.16 + .035 * cos(seed)), direction > 0 ? .197 : .241,
        0, 3.28, seed, 1.24, ...(mapleFirst ? red : gold)),
      new DriftingLeaf(.26 + .06 * sin(seed), .155, .48, 3.87, seed + 2, .91, ...(mapleFirst ? gold : red)),
      new DriftingLeaf(.865, .245, 1.14, 3.43, seed - 2, .97, 'ginkgo', [.922, .635, .102])
    ]
  }

  step(time) {
    if (time >= this.next) this.blow(time)
    this.time = time
    this.age = time - this.start
    if (this.age > 13) this.leaves.length = 0
    for (const leaf of this.leaves) leaf.step(this.age)
  }
}
