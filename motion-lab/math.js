// 模型坐标：x 向画面右侧，y 向上，z 朝观察者。端坐时从脚底到耳尖约 114 个单位。
const TAU = 2 * Math.PI
const pawRadius = 5.75
const { sin, cos, max, min } = Math
const clamp = (x, lo, hi) => min(hi, max(lo, x))
const add = (a, b) => a.map((x, i) => x + b[i])
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
const yaw = ([x, y, z], t) => [x * cos(t) + z * sin(t), y, z * cos(t) - x * sin(t)]
const pitch = ([x, y, z], t) => [x, y * cos(t) - z * sin(t), z * cos(t) + y * sin(t)]
const roll = ([x, y, z], t) => [x * cos(t) - y * sin(t), y * cos(t) + x * sin(t), z]

const projectPoint = (v, angle, elevation = .038) => pitch(yaw(v, angle), elevation)

// 三次均匀 B 样条。首尾沿切线外推，让曲线落在首尾关节上。
// 同一组基函数也用于半径，换粗细时与中心线一样平滑。
function spline(points, steps, smoothness) {
  const n = points.length - 1
  const controls = [mix(points[0], points[1], -1), ...points, mix(points[n], points[n - 1], -1)]
  return Array.from({ length: n * steps + 1 }, (_, j) => {
    const i = min(n - 1, Math.floor(j / steps))
    const t = j / steps - i, u = 1 - t
    const [a, b, c, d] = controls.slice(i, i + 4)
    const curve = b.map((x, k) => (u**3 * a[k] + (4 - 6 * t * t + 3 * t**3) * x +
      (4 - 6 * u * u + 3 * u**3) * c[k] + t**3 * d[k]) / 6)
    return smoothness < 1 ? mix(mix(b, c, t), curve, smoothness) : curve
  })
}
