// 所有观察层使用这一份投影。每个端点保存 [屏幕 x, 屏幕 y, 深度 z, 半径]。
function buildRig(p, angle, time, thickness = 1, smoothness = 1, elevation = .038) {
  const project = v => projectPoint(v, angle, elevation)
  const [pan, nod, tilt] = p.angles
  const orient = v => yaw(roll(pitch(v, nod), tilt), pan)
  const onHead = (x, y, z) => add(p.head, orient([x, y, z]))
  const parts = [], vertices = [], bones = []
  const head = project(p.head)
  const bounds = [head[0] - 31, head[1] - 31, head[0] + 31, head[1] + 31]
  function chain(group, points, radii, steps = 2) {
    const joints = points.map((v, i) => [...project(v), radii[i]])
    const ends = steps > 1 ? spline(joints, steps, smoothness) : joints
    const start = vertices.length / 4
    for (const [x, y, z, r] of ends) {
      vertices.push(x, y, z, r)
      bounds[0] = min(bounds[0], x - r); bounds[1] = min(bounds[1], y - r)
      bounds[2] = max(bounds[2], x + r); bounds[3] = max(bounds[3], y + r)
    }
    bones.push(joints)
    for (let i = 1; i < ends.length; i++) {
      parts.push(start + i - 1, group, (i - 1) / steps, 1 / steps)
    }
  }
  // 分组对应 GPU 的躯干、两前腿、头耳、尾、领巾、布尾、两后腿。
  const seat = clamp(p.seated[0], 0, 1), raised = clamp(p.lift[0], 0, 1)
  const middle = add(mix(p.hip, p.chest, .44), [0, p.spine[0], 0])
  // 腰部在骨盆与胸廓之间弯曲。颈背从两肩之间接到后脑，领巾随之倾斜。
  const travel = clamp(p.travel[0], 0, 1)
  const nape = add(mix(p.chest, p.head, .45), [0, 2.3 * travel, -6 * travel])
  const skull = mix(p.chest, p.head, .78)
  chain(0, [p.hip, middle, p.chest], [19.8, 18.7, 20.3])
  chain(0, [p.chest, nape, skull], [19.8, 16.6, 13.2])
  const torso = [project(p.hip)[0], project(p.chest)[0], p.hip[1] + 11, 1 - .12 * sin(angle)**2]
  for (const side of [-1, 1]) {
    const front = side < 0 ? p.foreL : p.foreR, back = side < 0 ? p.hindL : p.hindR
    const blade = add(mix(p.chest, front[0], .58), [side * 3, 10 + 3.2 * travel, -5 - 6 * travel])
    chain(0, [blade, front[0]], [9.6, 10.7], 1)
    bones.push([project(p.chest), project(blade)], [project(p.hip), project(back[0])])
    chain(side < 0 ? 7 : 8, back, [13.1 + 3.4 * seat, 10.9, 7.1, 6.45, 5.8])
    const mitten = side > 0 ? raised : 0
    chain(side < 0 ? 1 : 2, front, [10.8 - 3.2 * seat, 8.2 - .75 * seat, 6.5 - .9 * seat + mitten, pawRadius + 2.1 * mitten])
    const flick = p.ears[side < 0 ? 0 : 1]
    const earRoot = onHead(side * 16.1, 11.4, -5)
    bones.push([head, project(earRoot)])
    chain(3, [earRoot, onHead(side * 18.1, 20.7, -5),
              onHead(side * (19.45 + 1.9 * flick), 26.4 - flick, -5),
              onHead(side * (20.15 + 4 * flick), 31.5 - 2.8 * flick, -5.5 - 3 * flick)],
      [10.3, 8.25, 5.4, 2.5])
  }
  // 爪前的尾尖在侧面投影中略收，给另一只爪留出轮廓。
  const wrap = seat * ease(p.tail[5][2], 12, 30)
  // 设定图的斜侧视角能读出问号形尾尖。对翘起的尾巴做少量视角补偿。
  const curl = ease(p.tail[5][1] - p.hip[1], 24, 43) * (1 - seat) * ease(cos(angle), -.8, .25)
  const tail = spline(p.tail.map(([x, y, z], i) => {
    const shift = [0, 2, 4, 3, -5, -13][i] + [0, 6, 15, 16, 12, 4][i] * sin(angle)
    const flatten = wrap * sin(angle) ** 2 * [0, 0, 0, 4.4, 0, 0][i]
    const point = [x - curl * shift, y - flatten, z]
    const offset = yaw([-wrap * sin(angle) * [0, 0, 0, 1, 7, 15][i], 0, 0], -angle)
    const radius = 6.7 + 1.4 * p.bow[0] - .9 * i / 5 + wrap * [.44, .78, 1.55, 1.45, .56, .25][i]
    return [...add(point, offset), radius * thickness]
  }), 3, smoothness)
  // 绕到前爪的尾尖和臀后的尾根各算一次距离，避免正面重叠时抹除前面的线。
  const radii = tail.map(point => point[3])
  if (seat > .5 && tail.at(-1)[1] < 24) {
    chain(9, tail.slice(0, 7), radii.slice(0, 7), 1)
    chain(4, tail.slice(6), radii.slice(6), 1)
  } else chain(4, tail, radii, 1)

  // 领巾在颈部局部坐标里环绕一圈。圆环、前片和结共用一根轴。
  const neck = mix(p.chest, p.head, .48)
  neck[1] = (p.head[1] - 21.2 + 3 * p.bow[0]) * (1 - travel) + (neck[1] - 3) * travel
  const lean = (.32 + travel * .24) * Math.atan2(p.head[2] - p.chest[2], p.head[1] - p.chest[1])
  const collar = v => yaw(pitch(v, lean), pan * .28)
  const scarf = (x, y, z) => add(neck, collar([x, y, z]))
  const [flutter, trail] = p.cloth
  const bib = [project(neck), project(collar([0, 1, 0])), project(collar([0, 0, 1]))]
  bones.push([project(scarf(-18, 0, 0)), bib[0], project(scarf(18, 0, 0))],
    [bib[0], project(scarf(0, -14, 20))])
  // 抬臂时布尾顺着肩膀折回到耳后。
  const knot = (x, y, z) => scarf(x - .16 * raised * (x - 16), y + 8 * raised, z - 8 * raised)
  chain(6, [knot(16, -.5, 3), knot(21, -2, 3 + trail / 3),
            knot(26, -5 + flutter * .6, 3 + trail * .7), knot(31, -8 + flutter, 3 + trail)],
          [2.9, 4.8, 3.85, .65])
  bones.push([project(skull), head, project(onHead(0, 0, 21))], [project(p.hip), project(tail[0])])
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => project(orient(axis)))
  const blink = hold(time % 6, 1.25, 1.325, 1.365, 1.505) + hold(time % 6, 4.35, 4.425, 4.465, 4.605)
  // 伸懒腰自己有闭眼节奏，转头时不再叠加待机眨眼。
  const open = 1 - max(blink * (1 - ease(p.bow[0], 0, .25)), clamp(p.squint[0], 0, 1))
  return { parts, points: vertices, bones, bounds, head, axes, bib, torso, pupils: [...p.pupils, open], seated: seat }
}
