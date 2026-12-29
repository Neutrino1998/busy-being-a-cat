// 模型空间沿用动作实验室。每根骨的局部 Y 轴指向末端，X 轴控制扭转。
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x]
const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const distance = (a, b) => Math.hypot(...difference(a, b))
const orient = (axes, p) => axes[0].map((_, k) => axes.reduce((s, v, i) => s + v[k] * p[i], 0))

// 平行移动横轴，避免尾巴经过竖直方向时突然翻面。
function transport(x, from, to) {
  return unit(difference(x, scaleBy(add(from, to), dot(x, to) / max(.0001, 1 + dot(from, to)))))
}

function tailPath(p, pelvis, thickness) {
  // 两条链从同一个髋部关节向两端生长。第一节延续脊柱切线，后面的骨节才开始转弯。
  const root = pelvis.origin
  const pivot = add(root, scaleBy(pelvis.axes[1], -6))
  const anchor = add(root, scaleBy(pelvis.axes[1], -11))
  const offset = difference(anchor, p.tail[0])
  // 贴地盘尾时保留爪边的控制点，起身后让近端随骨盆移动。
  const free = 1 - clamp(p.seated[0], 0, 1)
  // 加粗时把脸前的弧线往外让出增加的半径。
  const clearance = 9 * max(0, thickness - 1) * clamp(p.rest[0], 0, 1)
  const points = p.tail.slice(1).map((v, i, path) => {
    const point = add(v, scaleBy(offset, free * (1 - smooth(i / (path.length - 1)))))
    point[1] = max(6, point[1])
    point[2] += clearance * smooth(i / 3)
    return point
  })
  const guide = spline([pivot, mix(anchor, points[0], .3), ...points], 9, 1)
  const lengths = [0]
  for (let i = 1; i < guide.length; i++) lengths.push(lengths[i - 1] + distance(guide[i], guide[i - 1]))
  // 跑动和扑跳时保留尾长。贴地盘尾时优先维持尾尖的落点。
  const lock = clamp(p.keepTailLength[0], 0, 1)
  const length = max(.0001, lengths.at(-1))
  // 竖尾切到垂尾时，朝向相反的尾节会在混合中抵消。尾尖离地时才补偿弧长。
  const airborne = free * ease(points.at(-1)[1], 14, 42)
  const extra = airborne * max(0, 60 - length)
  const scale = 1 + ((1 - lock) * extra + lock * (73 - length)) / length
  const path = [root, pivot]
  let j = 1
  for (let k = 1; k <= 12; k++) {
    const d = lengths.at(-1) * k / 12
    while (j < lengths.length - 1 && lengths[j] < d) j++
    const point = mix(guide[j - 1], guide[j], (d - lengths[j - 1]) / max(.0001, lengths[j] - lengths[j - 1]))
    path.push(mix(pivot, point, scale))
  }
  return path
}

function skeleton(p, thickness = 1) {
  const all = {}
  const seat = clamp(p.seated[0], 0, 1), moving = clamp(p.travel[0], 0, 1)
  const [pan, nod, tilt] = p.angles
  function rigid(name, parent, origin, axes, length) {
    const end = add(origin, scaleBy(axes[1], length))
    all[name] = { parent, origin, end, axes }
  }
  function chain(key, parent, path, transverse, scale = () => [1, 1]) {
    let x = transverse, last
    for (let i = 0; i < path.length - 1; i++) {
      const origin = path[i], end = path[i + 1], y = unit(difference(end, origin))
      x = last ? transport(x, last, y) : unit(cross(y, cross(x, y)))
      last = y
      const [w, h] = scale(i)
      const axes = [scaleBy(x, w), y, scaleBy(cross(x, y), h)]
      const name = key + i
      all[name] = { parent, origin, end, axes }
      parent = name
    }
    return parent
  }

  // 端坐时让腰椎靠拢，横向撑开臀部，在同一条脊柱上保留腹部体积。
  const curled = clamp(p.rest[0], 0, 1)
  const [low, hips, ribs, sideBend] = p.recline
  const sitting = seat * (1 - curled)
  const stretch = smooth(p.arch[0])
  const bend = p.bend || 0
  const bow = -.28 * (p.chest[2] - p.hip[2]) * Math.tan(bend)
  const transverse = yaw(basis[0], sleepingHipYaw * curled)
  const spine = difference(p.chest, p.hip)
  const dorsal = unit(cross(spine, transverse))
  // 坐卧和后腿直立时把脊柱收回躯干内，颈根和尾根都随脊柱移动。
  const upright = ease(unit(spine)[1], .52, .95)
  const spineOffset = 15
  const ridge = scaleBy(roll(dorsal, hips + .42 * curled), spineOffset - 4 * max(seat, clamp(low, 0, 1), moving * upright))
  const halfArc = 1.2, chord = 2 * sin(halfArc)
  const back = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5
    // 蜷睡和仰卧反弓沿同一圆弧向两侧弯，椎骨向弧顶均匀铺开。
    const a = (2 * t - 1) * halfArc
    const u = t + (curled + Math.abs(sideBend)) * (.5 + sin(a) / chord - t)
    const arc = (curled + sideBend) * (cos(a) - cos(halfArc)) / chord
    const center = add(mix(p.hip, p.chest, u), ridge)
    center[0] += arc * (p.chest[2] - p.hip[2])
    center[2] -= arc * (p.chest[0] - p.hip[0])
    // 坐下时骨盆段接近直立，大腿和折回的后掌藏在臀侧。
    center[1] += sitting * [-3.5, -1.9, -1, -.4, -.2, 0][i]
    center[2] += sitting * [.8, -1, -1.3, -.9, -.3, 0][i]
    return add(center, scaleBy([bow, p.spine[0] - .55 * curled, 0], 4 * t * (1 - t)))
  })
  // 从第一段椎骨的中点确定横轴，避免转髋时横轴与脊柱平行而翻面。
  const acrossHip = yaw(transverse, (1 - 1 / (back.length - 1)) * halfArc * curled)
  // 揣手时肋腹铺在两肘之间，腰背保持圆润的连续轮廓。
  const loaf = ease(p.loaf[0], .35, .98)
  const chest = chain('Spine', null, back, acrossHip, i => [
    1 + sitting * [.53, .72, .58, .32, .14][i] + .1 * loaf,
    1 + sitting * [.12, .21, .16, .02, -.04][i] - [.18, .09, .15, .23, .26][i] * curled + [.03, .16, .20, .09, 0][i] * loaf
  ])
  // 拱背时让胸腹截面保持厚度，减少内侧随脊柱翻折。
  if (stretch) {
    for (let i = 0; i < 5; i++) {
      const axes = all['Spine' + i].axes
      const depth = [1.04, 1.23, 1.19, 1.23, 1.02][i]
      axes[2] = mix(axes[2], [0, -depth, 0], .74 * stretch)
    }
  }
  // 四足时颈弓偏向背部。脊柱直起时颈管穿过领口中心，避免顶出后领。
  const quadruped = moving * (1 - upright)
  const nape = add(mix(p.chest, p.head, .5), [4 * curled, 2 * quadruped, -4 * quadruped])
  chain('Neck', chest, [back.at(-1), nape, p.head], basis[0])
  // 蜷睡时脸颊陷入肩窝。头、两耳沿同一轴心收小，保持眼角与耳根的相对位置。
  const headScale = 1 - .15 * curled
  const face = basis.map(v => scaleBy(yaw(pitch(roll(pitch(v, nod), tilt), -.32 * low), pan), headScale))
  rigid('Head', 'Neck1', p.head, face, 19)
  const onHead = v => add(p.head, orient(face, v))
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R'
    const twitch = p.ears[side < 0 ? 0 : 1]
    rigid('Ear' + suffix, 'Head', onHead([side * 17, 12, -5]),
      basis.map(v => orient(face, roll(pitch(v, -.16 * twitch), -side * .19 * twitch))), 18)
    const fore = p['fore' + suffix], hind = p['hind' + suffix]
    const raised = p.lift[side > 0 ? 0 : 1]
    const rest = seat * (1 - raised)
    // 先在胸廓局部计算肩胛滑动，避免把转向造成的前后位移再叠加一次。
    const slide = yaw(difference(fore[0], p.chest), -bend)
    const blade = add(p.chest, yaw([side * 8, 9 + quadruped * (slide[1] + 3), -8 + quadruped * slide[2] * .48], bend))
    const shoulder = chain('Shoulder' + suffix, chest, [blade, fore[0]], basis[0])
    // 以垂直向下为前肢的零转角，腕部高举时顺着肘的朝向继续弯曲。
    for (const [key, root, points] of [['Arm', shoulder, fore], ['Leg', 'Spine0', hind]]) {
      const path = spline(points, 2, 1)
      const right = transport(basis[0], [0, -1, 0], unit(difference(path[1], path[0])))
      chain(key + suffix, root, path, right, i => {
        const r = key === 'Arm' ? 1 - .23 * rest * (1 - i / 5) + .19 * raised * max(0, i - 3) / 2 : 1
        return [r, r]
      })
    }
  }
  // 肩和髋分别带动整条肢链。脊柱各节沿自身长轴逐渐过渡，头和尾巴独立贴地。
  if (low > 0) {
    for (let i = 0; i < 5; i++) {
      const bone = all['Spine' + i]
      const twist = hips + (ribs - hips) * i / 4
      bone.axes = basis.map(v => orient(bone.axes, yaw(v, twist)))
    }
    for (const [key, bone] of Object.entries(all)) {
      const leg = key.startsWith('Leg')
      if (!leg && !key.startsWith('Arm') && !key.startsWith('Shoulder')) continue
      const root = leg ? p.hip : p.chest, twist = leg ? hips : ribs
      const around = v => add(root, roll(difference(v, root), twist))
      bone.origin = around(bone.origin)
      bone.end = around(bone.end)
      bone.axes = bone.axes.map(v => roll(v, twist))
    }
  }
  // 脊柱靠近背部，控制躯干截面的中心仍在骨骼腹侧。扭转时补回截面中心的偏移。
  for (let i = 0; i < 5; i++) {
    const bone = all['Spine' + i]
    const center = difference(bone.origin, ridge)
    bone.skinOrigin = difference(center, scaleBy(bone.axes[2], spineOffset))
  }
  const tail = tailPath(p, all.Spine0, thickness)
  chain('Tail', 'Spine0', tail, transport(basis[0], [0, 0, -1], unit(difference(tail[1], tail[0]))),
    () => [thickness, thickness])

  // 领口从头心沿颈轴回退。头竖起时贴着下颌，探身时顺着脖子转过去。
  const neck = unit(difference(p.head, p.chest))
  const up = roll(basis[1], ribs)
  const vertical = clamp(dot(neck, up), 0, 1)
  const lean = ease(1 - vertical * vertical, .04, 1)
  const headUp = unit(face[1])
  const collarUp = unit(mix(up, headUp, .65))
  const axis = unit(mix(neck, collarUp, .14 + .6 * vertical ** 3))

  // 先把胸椎和头的横轴平行移动到领口截面，再混合扭转，保留翻身时的滚转。
  const [spineX, spineY] = all[chest].axes
  const torsoSide = transport(unit(spineX), spineY, axis)
  const headSide = transport(unit(face[0]), headUp, axis)
  const right = unit(mix(torsoSide, headSide, .36))
  const front = cross(right, axis)

  // 两肩前探时给胸口留出余量。布结与领口共用同一个挂点，靠近地面时布尾向后折。
  const shoulders = mix(all.ArmL0.origin, all.ArmR0.origin, .5)
  const shoulderReach = ease(dot(difference(shoulders, p.chest), front), 2, 11)
  const jaw = add(p.head, scaleBy(neck, -20.25 * headScale))
  const center = add(jaw, scaleBy(front, 1.75 * lean + 2.6 * vertical * shoulderReach))
  const scarf = [scaleBy(right, 1 + .09 * lean), scaleBy(axis, 1 + .15 * lean), front]
  rigid('Scarf', 'Neck1', center, scarf, 6)
  const band = [right, axis, front]
  const knot = add(center, orient(scarf, [16, 0, 3]))
  const swing = .068 * p.cloth[0] + .54 * p.lift[0] - 1.55 * (1 - ease(knot[1], 4, 22))
  const sweep = -.05 * p.cloth[1] + .63 * p.lift[0]
  rigid('Knot', 'Scarf', knot, basis.map(v => orient(band, yaw(roll(v, swing), sweep))), 5)

  return all
}

// 绑定姿势和当前姿势的相对变换。站姿各轴正交，转置即为旋转的逆矩阵。
function palette(bind, pose) {
  const data = new Float32Array(bind.length * 16)
  bind.forEach(([name, origin, axes, length], i) => {
    const cur = pose[name]
    const now = cur.axes.slice()
    now[1] = scaleBy(unit(now[1]), distance(cur.origin, cur.end) / length)
    const columns = basis.map((_, j) => orient(now, axes.map(v => v[j])))
    const offset = difference(cur.skinOrigin || cur.origin, orient(columns, origin))
    for (let j = 0; j < 3; j++)data.set(columns[j], 16 * i + j * 4)
    data.set([...offset, 1], 16 * i + 12)
  })
  return data
}
