// 木墙左上角在 (0, 152)，以猫的骨架单位计。支点在墙面坐标里保持不动，
// 身体可以继续上升。投影、阴影和点击范围都从同一高度计算。
const wallHeight = 152
const wallFloor = .24, wallDepth = .082
const wallScale = () => min(width / 358, height / 355, (height * (1 - wallFloor) - 56) / 245)
const wallRise = () => wallHeight * cos(yardPitch) * wallScale() / height

// 每行是时刻及该时刻的控制量。在换向和抓住墙沿时把切线收为零，
// 其余位置两侧共用速度，避免每到一个控制点就刹车。
function wallTrack(keys, t) {
  const i = clamp(keys.findLastIndex(k => k[0] <= t), 0, keys.length - 2)
  const a = keys[i], b = keys[i+1]
  const dt = b[0]-a[0], u = clamp((t-a[0])/dt,0,1)
  return a.slice(1).map((v,j) => {
    const k = j+1
    const slope = n => (keys[n+1][k]-keys[n][k]) / (keys[n+1][0]-keys[n][0])
    const tangent = n => {
      if (!n || n === keys.length-1) return 0
      const l = slope(n-1), r = slope(n)
      return l*r > 0 ? 2*l*r/(l+r) : 0
    }
    return v + smooth(u)*(b[k]-v) + dt*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1))
  })
}

// 髋、肩、颈部前伸量、抬头角。先向上蹬，前爪攀住后髋部短暂下坠，
// 再由踩实墙面的后腿送过墙头。肩膀过沿之前给大脑袋留出空间。
const wallBody = [
  [-.21, -108,24, -68,26, 18,-.43],
  [-.13, -108,24, -68,36, 15,-.63],
  [-.06, -103,31, -66,51, 12,-.73],
  [0,     -92,46, -61,70, 11,-.78],
  // 冲到墙面后先减速，后脚踩住才开始下一次上移。
  [.16,   -61,76, -44,111, 6,-.83],
  [.33,   -39,86, -38,125, 5,-.72],
  [.51,   -34,110,-35,151, 9,-.56],
  [.62,   -30,118,-29,158,14,-.38],
  [.74,   -30,112,-27,152,16,-.28],
  [.91,   -28,138,-17,174,18,-.12],
  [1.04,  -24,155,  2,181,24, .12],
  [1.19,  -11,172, 27,183,26, .25],
  [1.32,   13,182, 50,179,24, .23],
  [1.44,   31,187, 70,186,15, .07],
  [1.54,   37,192.5,77,193,7,-.075],
]
// 爪腕和后踝分别有两段固定的支撑期。正负相位差让换手与换脚交错。
const wallFore = [
  [-.21,-59,6.5],[-.155,-59,6.5],[-.06,-44,36],[.075,-25,82],
  [.19,-11,112],[.315,-11,112],[.425,-15,145],[.49,-6,164],
  [.555,-1,159],[.99,-1,159],[1.105,24,168],[1.18,42,158.6],
  [1.276,42,158.6],[1.365,62,166],[1.46,78,158.6],
]
const wallHind = [
  [-.21,-112,6.5],[0,-112,6.5],[.15,-76,34],[.265,-42,60],
  [.36,-11,82],[.526,-11,82],[.636,-18,100],[.733,-11,113],
  [.976,-11,113],[1.09,-27,130],[1.195,-16,144],
  [1.29,-11,162],[1.353,4,166],[1.44,24,158.5],
]

function climbWall(t, previous) {
  const [hx,hy,cx,cy,reach,nod] = wallTrack(wallBody,t)
  const x = -79 + (.5*(hx+cx)+80)*ease(t,-.21,0)
  const base = wallHeight * ease(t,.48,1.48)
  const point = (z,y,lateral=0) => [lateral,y-base,z-x]
  const p = controls('stand',0,0,[0,0],0)
  p.hip = point(hx,hy)
  p.chest = point(cx,cy)
  p.spine = [5 * hold(t,-.21,-.12,-.1,.05) + 4 * hold(t,.75,1,1.17,1.4)]
  p.head = add(p.chest,[0,Math.sqrt(neckLength**2-reach**2),reach])
  p.angles = [0,nod,.045*sin(11*t)]
  p.pupils = [0,-1.9*nod]
  p.expression[1] = 1 - ease(t,.95,1.4)
  p.travel[0] = 1
  p.cloth = [2.3*sin(9*t),-9*hold(t,-.14,.06,.55,1.13)]
  p.ears = [.8*hold(t,-.08,.14,.23,.47),.56*hold(t,.47,.54,.7,.96)]
  for (const side of [-1,1]) {
    const arm = side > 0 ? 'foreR' : 'foreL', leg = side > 0 ? 'hindR' : 'hindL'
    const [fx,fy] = wallTrack(wallFore,t+side*.032)
    const [bx,by] = wallTrack(wallHind,t-side*.034*ease(t,0,.23))
    const front = point(fx,fy,side*11)
    const hind = point(bx,by,side*13)
    const raising = ease(fy-cy,-20,3)
    p.lift[side>0 ? 0 : 1] = raising
    const onFace = hold(t,-.08,.12,.36,.51)
    const wrist = mix([side,-.75,6],[0,3,4],onFace)
    const shoulder = add(p.chest,[side*10,-2+raising*4,clamp(.31*(fx-cx),-4,9)])
    p[arm] = [shoulder,front,wrist]
    const thigh = add(p.hip,[side*12,0,clamp(.22*(bx-hx),-6,5)])
    const plant = hold(t,.16,.28,1.04,1.26)
    const toe = mix([0,-.6,7],[0,2,5],plant)
    // 抱墙时跗部向后折。踝抬到髋部附近时让跗部低于髋，避免膝的弯曲方向翻面。
    const heel = mix([0,10,-4],[0,clamp(hy-by-11,-10,8),-11],plant)
    p[leg] = [thigh,hind,heel,toe]
  }
  if (t > 1.39) blendControls(p,controls('stand',0,0,[0,0],0),1-ease(t,1.39,1.54))
  wallTail(p,t)
  if (previous) blendControls(p,previous,ease(t,-.21,-.12))
  return {p,x,y:0,level:base/wallHeight,air:hold(t,0,.18,1.15,1.5),facing:Math.PI/2,bend:0}
}

// 尾尖比尾根晚卷起，翻上墙后再用半拍回到站姿。
function wallTail(p,t) {
  const drop = hold(t,-.02,.33,.91,1.39)
  p.tail = p.tail.map((v,i) => {
    const d = i/5
    const slope = drop*(1.36-.23*d) + .26*sin(7*t-2*d)
    const length = 10+64*d
    const loose = add(p.hip,[4*d*sin(9*t-d*3),8-length*sin(slope),-length*cos(slope)-9*drop])
    return mix(loose,v,ease(t,1.22+.12*d,1.8+.11*d))
  })
  p.keepTailLength[0] = 1-ease(t,1.36,1.81)
}

// 在木台前搭一段有踏板和压顶的木墙。复用小院导出的单位方块和日照通道。
function wallInstances(rise) {
  const instances = []
  const left = deck.left * 12, span = 12.4-left
  const z = rise * 10 / cos(yardPitch)
  const front = (wallFloor-wallDepth)*10/sin(yardPitch)
  const depth = wallDepth*20/sin(yardPitch)
  const plank = (x,y,h,w,d,t,color) => {
    const rgb = color.match(/../g).map(c => parseInt(c,16)/255)
    instances.push(w/2,0,0,left+x, 0,d/2,0,front+y, 0,0,t/2,h, ...rgb,0)
  }
  const course = (z-.25)/7
  plank(span/2,depth/2,z/2-.13,span-.14,depth-.16,z-.26,'264D49')
  for (let i=0;i<7;i++) {
    plank(span/2,0,course*(i+.5),span-.16,.2,course-.021,['548776','588977','518371'][i%3])
  }
  plank(.078,depth/2,z/2-.13,.156,depth,z-.26,'37685D')
  for (const x of [.24,span-.64]) {
    plank(x,-.115,z/2-.1,.31,.16,z-.2,'37685D')
    for (const h of [.32,z-.61]) plank(x,-.205,h,.07,.04,.07,'DEA866')
  }
  plank(span/2,-.1,.092,span-.1,.27,.184,'345E54')
  plank(span/2,-.08,z-.308,span-.12,.24,.145,'804C38')
  plank(span/2,depth-.06,z+.16,span,.14,.34,'B8794B')
  plank(span/2,depth-.06,z+.34,span,.16,.045,'E7B16D')
  for (let i=0;i<4;i++) {
    plank(span/2,depth*(i+.5)/4,z-.124,span,depth/4-.025,.248,
      ['CB8B54','D69B63','CF9059','D59860'][i])
  }
  return instances
}
