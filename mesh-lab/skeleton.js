// 模型空间沿用动作实验室。每根骨的局部 Y 轴指向末端，X 轴控制扭转。
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x]
const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const distance = (a, b) => Math.hypot(...difference(a, b))
const orient = (axes, p) => axes[0].map((_, k) => axes.reduce((s, v, i) => s + v[k] * p[i], 0))

// 平行移动横轴，避免尾巴经过竖直方向时突然翻面。
function transport(x, from, to) {
  return unit(difference(x, scaleBy(add(from, to), dot(x, to) / max(.0001, 1 + dot(from, to)))))
}

function tailPath(p, pelvis, follow) {
  // 行动时尾根固定在骨盆的局部坐标系。修正量沿尾巴衰减，尾尖保留惯性和收尾轨迹。
  const mount = add(pelvis.origin, orient(pelvis.axes, [0, -11, -7]))
  const offset = difference(mount, p.tail[0])
  const points = p.tail.map((v, i) => add(v, scaleBy(offset, follow * (1 - smooth(i / (p.tail.length - 1))))))
  const guide = spline(points, 9, 1)
  const lengths = [0]
  for (let i = 1; i < guide.length; i++) lengths.push(lengths[i - 1] + distance(guide[i], guide[i - 1]))
  // 从跑动切换到竖尾时，按弧长恢复整条尾巴的长度。坐卧、跳台沿用各自的收尾轨迹。
  const scale = 1 + follow * (65 / max(.0001, lengths.at(-1)) - 1)
  return Array.from({ length: 14 }, (_, k) => {
    const d = lengths.at(-1) * k / 13
    let j = 1
    while (j < lengths.length - 1 && lengths[j] < d) j++
    const point = mix(guide[j - 1], guide[j], (d - lengths[j - 1]) / max(.0001, lengths[j] - lengths[j - 1]))
    return mix(points[0], point, scale)
  })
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
  const [low, hips, ribs] = p.recline
  const sitting = seat * (1 - curled)
  const stretch = smooth(p.arch[0])
  const bend = p.bend || 0
  const bow = -.28 * (p.chest[2] - p.hip[2]) * Math.tan(bend)
  const back = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5
    const center = mix(p.hip, p.chest, t)
    // 坐下时骨盆段接近直立，大腿和折回的后掌藏在臀侧。
    center[1] += sitting * [-3.5, -1.9, -1, -.4, -.2, 0][i]
    center[2] += sitting * [.8, -1, -1.3, -.9, -.3, 0][i]
    return add(center, scaleBy([1.8 * curled + bow, p.spine[0] - .55 * curled, -6.4 * curled], 4 * t * (1 - t)))
  })
  const chest = chain('Spine', null, back, yaw(basis[0], 1.46 * curled), i => [
    1 + sitting * [.53, .72, .58, .32, .14][i] + .35 * curled,
    1 + sitting * [.12, .21, .16, .02, -.04][i] - [.18, .09, .15, .23, .26][i] * curled
  ])
  // 拱背时让胸腹截面保持厚度，减少内侧随脊柱翻折。
  if (stretch) {
    for (let i = 0; i < 5; i++) {
      const axes = all['Spine' + i].axes
      const depth = [.89, 1.08, 1.16, 1.08, .89][i]
      axes[2] = mix(axes[2], [0, -depth, 0], .68 * stretch)
    }
  }
  const nape = add(mix(p.chest, p.head, .5), [0, 2 * moving, -4 * moving])
  chain('Neck', chest, [p.chest, nape, p.head], basis[0])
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
    const rest = seat * (side > 0 ? 1 - p.lift[0] : 1)
    // 先在胸廓局部计算肩胛滑动，避免把转向造成的前后位移再叠加一次。
    const slide = yaw(difference(fore[0], p.chest), -bend)
    const blade = add(p.chest, yaw([side * 8, 9 + moving * (slide[1] + 3), -8 + moving * slide[2] * .48], bend))
    const shoulder = chain('Shoulder' + suffix, chest, [blade, fore[0]], basis[0])
    // 以垂直向下为前肢的零转角，腕部高举时顺着肘的朝向继续弯曲。
    for (const [key, root, points] of [['Arm', shoulder, fore], ['Leg', 'Spine0', hind]]) {
      const path = spline(points, 2, 1)
      const right = transport(basis[0], [0, -1, 0], unit(difference(path[1], path[0])))
      chain(key + suffix, root, path, right, i => {
        const r = key === 'Arm' ? 1 - .23 * rest * (1 - i / 5) + .19 * p.lift[0] * max(0, i - 3) / 2 * (side > 0 ? 1 : 0) : 1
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
  const tail = tailPath(p, all.Spine0, clamp(p.tailFollow[0], 0, 1))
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
    const offset = difference(cur.origin, orient(columns, origin))
    for (let j = 0; j < 3; j++)data.set(columns[j], 16 * i + j * 4)
    data.set([...offset, 1], 16 * i + 12)
  })
  return data
}
