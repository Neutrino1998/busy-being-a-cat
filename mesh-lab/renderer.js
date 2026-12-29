// 与旧实验室共用姿态和交互。这里的投影只用于构图和骨架叠加，网格在 GPU 变形。
function buildRig(p, angle, time, thickness = 1, blend = 1, elevation = .038) {
  const rig = skeleton(p, thickness)
  const project = v => projectPoint(v, angle, elevation)
  const head = project(p.head)
  const bounds = [head[0] - 32, -2, head[0] + 32, head[1] + 36]
  const bones = Object.values(rig).map(({ origin, end }) => {
    const a = project(origin), b = project(end)
    bounds[0] = min(bounds[0], a[0] - 9, b[0] - 9)
    bounds[2] = max(bounds[2], a[0] + 9, b[0] + 9)
    bounds[3] = max(bounds[3], a[1] + 9, b[1] + 9)
    return [a, b]
  })
  if (p.toy[2] > .1) {
    const [x, z, r] = p.toy
    const [cx, cy] = project([x, r, z])
    bounds[0] = min(bounds[0], cx - r)
    bounds[1] = min(bounds[1], cy - r)
    bounds[2] = max(bounds[2], cx + r)
  }
  if (p.dish[0] > .1) {
    bounds[0] = min(bounds[0], mealDistance * sin(angle) - 26)
    bounds[2] = max(bounds[2], mealDistance * sin(angle) + 26)
  }
  const blink = hold(time % 8, 1.29, 1.348, 1.397, 1.497) + hold(time % 8, 5.76, 5.831, 5.90, 6.02)
  // 追逐、腾空时保持注视。趴睡、落地和吃饭各自控制眼睑。
  const alert = max(p.bow[0], p.travel[0], p.rest[0])
  const open = 1 - max(blink * (1 - ease(alert, 0, .25)) * (1 - ease(p.expression[1], .05, .5)), clamp(p.squint[0], 0, 1))
  return {
    paws: ['ArmL5', 'ArmR5', 'LegL7', 'LegR7'].map(key => {
      const [x, y, z] = rig[key].end
      return [...project([x, 0, z]).slice(0, 2), y]
    }),
    skin: palette(CAT.bind, rig), toy: p.toy, view: basis.map(project), axes: rig.Head.axes.map(v => project(unit(v))),
    contact: max(ease(max(p.rest[0], p.recline[0]), .03, .24), .84 * ease(p.loaf[0], .25, .8)),
    // 揣手时后腿像端坐一样折起，地面投影仍按趴卧的身长计算。
    hindFold: clamp(p.seated[0] + loafHaunch(p.loaf[0]), 0, 1),
    head, headScale: Math.hypot(...rig.Head.axes[0]), bones, bounds,
    clothContacts: [...p.chest, ...rig.ArmL0.origin, ...rig.ArmR0.origin],
    flutter: clamp(.056 * p.cloth[0] - .009 * p.cloth[1], -.09, .56), props: [p.dish[0], p.tongue[0]], pupils: [...p.pupils, open], expression: p.expression, seated: p.seated[0]
  }
}

const [, collarOrigin, collarAxes] = CAT.bind.find(b => b[0] === 'Scarf')
const skinVS = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 ids;
layout(location=3) in vec4 weights;
layout(location=4) in vec2 surface;
uniform mat4 skin[${CAT.bind.length}];
uniform mat3 view;
uniform vec3 camera;
uniform vec2 size, props;
uniform vec3 bowl, toy;
uniform float flutter, contact;
uniform vec3 clothContacts[3];
uniform bool projectSun;
uniform float baseHeight;
${sunSpace}
out vec3 N, local, influence;
out vec2 info;
out vec3 gardenPosition;
vec3 tint(float id) {
  return .57+.27*cos(2.4*id+vec3(0.,2.,4.));
}
vec3 clearBody(vec3 point,vec3 origin,float radius){
  vec3 d=point-origin;
  return point+d*clamp(radius/max(.001,length(d))-1.,0.,.65);
}
void main(){
  mat4 m=mat4(0.);
  influence=vec3(0.);
  for(int i=0;i<4;i++){
    m+=skin[int(ids[i])]*weights[i];
    influence+=tint(ids[i])*weights[i];
  }
  // 小院中的道具落在画面里的固定位置。展示时同一只木碗跟着角色旋转。
  if(surface.x==16.&&bowl.z>=surface.y){gl_Position=vec4(2.,2.,2.,1.);return;}
  if(surface.x>=15.&&bowl.x>0.){
    mat2 tilt=mat2(view[1].yz,-view[1].z,view[1].y);
    bool ball=surface.x==17.;
    vec2 anchor=ball?toy.xy:bowl.xy;
    vec3 prop=ball?(position+vec3(0.,1.,0.))*toy.z/camera.z:position;
    if(surface.x==16.)prop.y-=bowl.z*3.;
    vec3 p=vec3(prop.x,tilt*prop.yz);
    p.z+=clamp((camera.y-anchor.y)/camera.z/view[1].z,-125.,125.);
    vec2 uv=(p.xy*camera.z+anchor)/size;
    gl_Position=vec4(toClip(uv),-p.z/200.,1.);
    gardenPosition=inYard(uv,prop.y*camera.z*10./size.y);
    if(projectSun)gl_Position=vec4(atSun(gardenPosition)*2.-1.,1.);
    N=vec3(normal.x,tilt*normal.yz);
    local=position;
    info=surface;
    return;
  }
  vec3 v=position;
  // 绑定姿势下沿领口局部轴量布长，固定上沿，只让下摆折起。
  float freeEdge=surface.x==9.?1.:0.;
  vec3 n=normal;
  if(surface.x==3.){
    float hem=dot(vec3(${collarOrigin})-v,vec3(${collarAxes[1]}));
    freeEdge=smoothstep(-2.,4.,hem);
    float drop=max(0.,hem-5.);
    float a=flutter*smoothstep(0.,9.,drop);
    v.yz+=drop*vec2(1.-cos(a),sin(a));
    n.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*n.yz;
  }
  if(surface.x==17.){
    if(toy.z<.1){gl_Position=vec4(2.,2.,2.,1.);return;}
    m=mat4(1.);
    v=v*toy.z+vec3(toy.x,toy.z,toy.y);
  }else if(surface.x>=15.){
    if(props.x<.03){gl_Position=vec4(2.,2.,2.,1.);return;}
    m=mat4(1.);
    if(surface.x==16.)v.y-=bowl.z*3.;
    v*=smoothstep(.03,.95,props.x);
    v.z+=${mealDistance.toFixed(1)};
  }else if(surface.x==14.){
    if(props.y<.03){gl_Position=vec4(2.,2.,2.,1.);return;}
    v.y-=props.y*4.;
    v.z+=props.y*3.;
  }
  vec3 world=(m*vec4(v,1.)).xyz;
  // 领口固定，前片和布结沿胸廓球面、两肩之间的胶囊面向外滑动。
  if(freeEdge>0.){
    vec3 corrected=clearBody(world,clothContacts[0],22.);
    vec3 a=clothContacts[1], span=clothContacts[2]-a;
    float u=clamp(dot(corrected-a,span)/max(.001,dot(span,span)),0.,1.);
    corrected=clearBody(corrected,a+u*span,11.8);
    world=mix(world,corrected,freeEdge);
  }
  // 卧下承重时只压平贴地的软组织，地面约束在模型空间生效，与观察角度无关。
  float softness=surface.x==1.?9.:4.5;
  float pressure=contact*(1.-smoothstep(.5,softness,world.y));
  world.y=mix(world.y,.22,pressure);
  vec3 p=view*world;
  gl_Position=vec4(toClip((p.xy*camera.z+camera.xy)/size),-p.z/200.,1.);
  gardenPosition=inYard((p.xy*camera.z+camera.xy)/size,baseHeight+world.y*camera.z*10./size.y);
  if(projectSun)gl_Position=vec4(atSun(gardenPosition)*2.-1.,1.);
  N=view*transpose(inverse(mat3(m)))*n;
  local=position;
  info=surface;
}`

const colorFS = `#version 300 es
precision highp float;
in vec3 N, local, influence;
in vec2 info;
uniform mat3 face;
uniform vec3 center,eyes;
uniform vec3 seam;
uniform vec2 expressionParams;
uniform float shading;
uniform bool painted;
uniform int layer;
out vec4 color;
const vec3 ink=vec3(33,9,9)/255.;
float fill(float d){float a=max(.045,fwidth(d)*.55);return 1.-smoothstep(-a,a,d);}

// 经过左右眼角和 (0,h) 的圆弧。把圆心消掉，h 经过零时也连续。
float lid(vec2 q, float h){
  return (h*(dot(q,q)-81.)+(81.-h*h)*q.y)/(81.+h*h);
}

// 表情只着色头部三角形。用随头转动的切平面校正椭圆，低头时眼睛仍保持圆润。
vec3 expression(vec3 fur){
  // 小院里让瞳孔和睑线随脸部一起受光。用明度差保持轮廓，夜间不混入暖色描边。
  vec3 pupilInk=painted?fur*.60:vec3(31,30,27)/255.;
  vec3 lidInk=painted?fur*.34:ink;
  vec3 p=face*(local-center);
  float turn=atan(face[0].z,face[2].z);
  // 一对眼眶共用一条眼轴。侧视时只校正整组的朝向和中点深度。
  float shift=sign(turn)*.7*smoothstep(.23,1.8,abs(turn));
  float lat=.66*asin(clamp(face[1].z,-1.,1.));
  vec3 right=vec3(cos(shift),0.,-sin(shift));
  vec3 middle=vec3(sin(shift)*cos(lat),sin(lat),cos(shift)*cos(lat));
  vec2 up=normalize((face*cross(middle,right)).xy);
  float depth=24.45+7.45*smoothstep(.50,1.18,abs(turn));
  vec3 midpoint=middle*vec3(27.,19.,depth)+vec3(0.,.5,0.);
  vec2 delta=p.xy-(face*midpoint).xy;
  vec2 halfSpan=12.75*(face*right).xy;
  for(int i=0;i<2;i++){
    float side=i==0?-1.:1.;
    vec2 offset=delta-side*halfSpan;
    // 眼尾沿脸侧收窄。大俯角时轮廓遮不完远眼，末段也收短上下缘。
    float facing=cos(turn-.72*shift-side*.439);
    float visible=smoothstep(.16,.40,facing);
    if(visible<.04)continue;
    float width=mix(.54,1.,smoothstep(.37,.91,facing));
    vec2 q=vec2(dot(offset,vec2(up.y,-up.x)),dot(offset,up))/vec2(width*visible,sqrt(visible));
    float shut=painted?smoothstep(.22,.8,1.-eyes.z):1.-eyes.z;
    float frown=expressionParams.x*(1.-shut);
    // 上睑沿弧线落下，下睑只微微抬起。闭合时两条弧在原来的眼角汇合。
    float upper=mix(9.-6.*frown,-6.35,shut);
    float lower=mix(9.,6.35,shut*shut);
    float top=lid(vec2(q.x,q.y-side*q.x*.31*frown),upper);
    float bottom=lid(vec2(q.x,-q.y),lower);
    float d=max(length(q)-9.,max(top,bottom));
    vec2 gaze=eyes.xy-vec2(side*.5,0.);
    // 聚焦时瞳孔变大，同时给偏向光点的一侧留一圈眼白。
    float radius=clamp(6.7+expressionParams.y,5.7,8.28);
    gaze*=min(1.,min(1.78,8.76-radius)/max(.01,length(gaze)));
    float iris=length(q-gaze)-radius;
    vec3 inside=mix(vec3(255,247,227)/255.,pupilInk,fill(iris));
    // 合上后保留整段下眼缘。眼角用弧的端点距离封圆。
    vec2 v=vec2(abs(q.x),q.y-3.2);
    float arc=v.y*9.+v.x*3.2>0.?length(v-vec2(9.,-3.2)):abs(length(v)-length(vec2(9.,3.2)));
    float stroke=mix(d-(painted?.35:1.2),arc-.92,smoothstep(.85,1.,shut));
    fur=mix(fur,mix(lidInk,inside,fill(d)*smoothstep(.08,.27,painted?1.-shut:eyes.z)),fill(stroke));
  }
  return fur;
}

in vec3 gardenPosition;
${yardLights}
vec3 bowlPigment(int id){
  if(id==15){
    vec3 wood=vec3(.739,.358,.188);
    float r=length(local.xz);
    if(local.y<2.)wood=vec3(.385,.181,.121);
    if(local.y>12.3)wood=vec3(1.,.78,.5);
    else if(r<16.65)wood=vec3(.41,.21,.123);
    // A single inlay on the belly of the bowl.
    if(local.z>17.){
      vec2 q=local.xy-vec2(.5,7.);
      float fish=min(length(q*vec2(.52,1.))-2.12,max(abs(q.x+5.1)-1.56,abs(q.y)+q.x*.6+1.92));
      wood=mix(wood,vec3(1.,.85,.563),fill(fish));
    }
    return wood;
  }
  return mix(vec3(.41,.212,.132),vec3(.74,.433,.20),info.y);
}
vec3 celLight(vec3 albedo, int id){
  vec3 p=gardenPosition;
  // 毛色与领巾压缩光照反差，碎叶影经过眼睛时仍能读出完整表情。
  float light=shade(p,.028);
  float lit=id<15 ? mix(.16,.86,light) : smoothstep(.03,.97,light);
  float lampLight=localGlow(p);
  vec3 exposure=courtyardLight(p,lit*.86)+lampLight*vec3(.78,.405,.155);
  // Same swatch everywhere, including the underside, ears, legs and tail.
  vec3 c=vec3(.172,.165,.162)*exposure+vec3(.031,.029,.032);
  if(id==3||id==9)c=vec3(.782,.462,.234)*exposure;
  if(id>=14)c=albedo*exposure;
  if(id==17)c*=.84+.16*smoothstep(-.16,-.08,local.y);
  c=mix(albedo,c,shading);
  if(laser.z>=0.)c+=laserBounce(beamDelta(p),light)*(id<15 ? .69 : .88);
  return c;
}
void main(){
  int id=int(info.x+.5);
  vec3 n=normalize(N);
  float light=dot(n,vec3(-.36,.77,.52));
  float band=smoothstep(.08,.14,light);
  vec3 base=id==3||id==9?vec3(173,120,82):vec3(46,42,39);
  if(id==15||id==16)base=bowlPigment(id)*255.;
  if(id==14)base=vec3(234,128,120);
  if(id==17){
    float stripe=abs(dot(normalize(local),seam));
    base=mix(vec3(225,86,37),vec3(255,224,169),fill(stripe-.18));
  }
  vec3 c=base/255.*(1.-shading*(1.-band)*.095);
  if(painted)c=celLight(base/255.,id);
  if(id==2){
    c=expression(c);
    if(painted)c*=mix(vec3(1.),vec3(.80,.80,.862),dusk*smoothstep(.5,.85,c.r));
  }
  // 251 表示场景道具，保留深度遮挡，外缘与木台一样不勾黑线。
  if(painted&&id>=15){color=vec4(c,251./255.);return;}
  if(id>10)id=9;
  if(layer==1)c=vec3(.88,.82,.70);
  if(layer==2)c=influence*(.82+.18*band);
  if(layer==4)c=vec3(.31,.20,.13);
  // Alpha 的个位标记部位，剩余位保存沿骨链的位置，用来收住肩根和尾根的线。
  float along=id==8?24.*smoothstep(4.,6.,info.y):min(info.y*3.,24.);
  color=vec4(c,(float(id)+10.*floor(along))/255.);
}`

const quadVS = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`

// 在最终可见表面上描线。以几何深度间隔区别遮挡边和相交的肩根。
const outlineFS = `#version 300 es
precision highp float;
uniform highp sampler2D paint, depth;
uniform float radius, hindFold, contactWidth;
uniform bool painted;
uniform int samples;
out vec4 outColor;
const vec3 ink=vec3(33,9,9)/255.;
vec4 sampleAt(ivec2 pos){
  vec4 pixel=texelFetch(paint,pos,0);
  int code=int(pixel.a*255.+.5);
  if(code==253)return vec4(pixel.rgb,1.);
  int id=code%10;
  vec4 surface=id==0?vec4(0.):vec4(pixel.rgb,1.);
  // Only the farther side of an overlap receives a short, soft contact shadow.
  // Flat areas share exactly one fur color, whatever the underlying bone.
  if(painted&&id>0&&code<250&&id!=3&&id!=9){
    float baseZ=texelFetch(depth,pos,0).r;
    float occlusion=0.;
    for(int i=0;i<12;i++){
      float a=float(i)*2.39996;
      float r=sqrt((float(i)+.5)/12.);
      ivec2 q=pos+ivec2(round(vec2(cos(a),sin(a))*r*contactWidth));
      int neighbor=int(texelFetch(paint,q,0).a*255.+.5);
      if(neighbor==253||neighbor%10==id)continue;
      float dz=(baseZ-texelFetch(depth,q,0).r)*400.;
      occlusion+=smoothstep(3.5,10.,dz)*(1.-r*.60);
    }
    surface.rgb*=1.-min(.30,occlusion*.073);
  }
  if(radius<.01||code==251)return surface;
  float z=texelFetch(depth,pos,0).r;
  vec4 line=painted?vec4(.126,.061,.052,1.):vec4(ink,1.);
  float tailInk=0.;
  for(int j=0;j<8;j++){
    float t=float(j)*.78539816;
    ivec2 q=pos+ivec2(round(vec2(cos(t),sin(t))*radius));
    int adjacent=int(texelFetch(paint,q,0).a*255.+.5);
    int other=adjacent==253?0:adjacent%10;
    if(id==other||(id==0&&adjacent==251))continue;
    float gap=abs(texelFetch(depth,q,0).r-z)*400.;
    if(id==0||other==0)return painted?vec4(.14,.12,.13,1.):vec4(ink,1.);
    if(id==2||other==2||id==3||other==3||id==9||other==9)return line;
    // 尾根与髋部重合的地方逐渐收墨，保留外轮廓。
    if(id==8||other==8){
      float strength=float((id==8?code:adjacent)/10)/24.;
      if(strength>=1.)return line;
      if(strength<=tailInk)continue;
      ivec2 tip=pos+ivec2(round(vec2(cos(t),sin(t))*radius*sqrt(strength)));
      if(int(texelFetch(paint,tip,0).a*255.+.5)%10!=id)tailInk=strength;
      continue;
    }else if(id==1||other==1){
      int limb=id==1?other:id;
      float along=float((id==1?adjacent:code)/10)/3.;
      // 坐卧时大腿折回腹侧，内轮廓从脚掌起笔。
      float join=limb<6?1.55:mix(1.25,5.8,hindFold);
      if(along<join||gap<.3)continue;
    }
    return line;
  }
  return mix(surface,line,tailInk);
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy)*samples;
  outColor=sampleAt(p);
  if(samples==2)
    outColor=(outColor+sampleAt(p+ivec2(1,0))+sampleAt(p+ivec2(0,1))+sampleAt(p+ivec2(1,1)))*.25;
}`

// 餐碗和舌头与猫共用深度缓冲，旋转到背面时由网格自然遮挡。
function withProps(body, index) {
  const points = [], faces = []
  const first = body.length / 40, head = CAT.bind.findIndex(b => b[0] === 'Head')
  function lathe(id, center, profile, n = 40, depth = 1, portion = 0) {
    const base = first + points.length
    profile.forEach(([radius, y], j) => {
      const a = profile[max(0, j - 1)], b = profile[min(profile.length - 1, j + 1)]
      for (let i = 0; i < n; i++) {
        const u = TAU * i / n, h = b[1] - a[1]
        const normal = unit([sin(u) * h, a[0] - b[0], cos(u) * h / depth])
        const pos = add(center, [radius * sin(u), y, radius * cos(u) * depth])
        points.push({ pos, normal, id, portion })
        if (j) {
          const x = base + j * n + i, z = base + j * n + (i + 1) % n
          faces.push(x - n, z - n, x, x, z - n, z)
        }
      }
    })
  }
  lathe(14, add(CAT.bind[head][1], [0, -12, 21]), [[0, -5], [2.9, -4], [3.6, 0], [3.4, 4], [0, 5]], 20, .65)
  // 浅木碗有独立的圈足、弧形内壁和卷口。食物堆在碗底上方。
  lathe(15,[0,0,0],[[0,.5],[21,.5],[22,0],[25,0],[25.7,.6],[25.7,1.5],[25.3,2],[24.6,2],
    [24.6,2.55],[20.1,12.1],[20.1,13.15],[19.5,13.9],[17.2,13.9],[16.45,13.15],[16,10],
    [14.2,6.3],[13.1,5.4],[0,5.4]],64)
  for (let i = 0; i < 67; i++) {
    const r = Math.sqrt(i) * 1.68, a = i * 2.4
    lathe(16, [r * cos(a), 14 - r * .14 + 1.2 * sin(5 * a), r * sin(a)],
      [[0,-2.4],[2,-1.4],[2.15,.74],[1.2,1.58],[0,1.65]], 6, .92, (1 + (i * 17) % 67) / 67)
  }
  lathe(17, [0, 0, 0], Array.from({ length: 21 }, (_, i) => {
    const a = (i - 10) * TAU / 40
    return [cos(a), sin(a)]
  }), 32)
  const vertices = new Uint8Array(body.length + 40 * points.length)
  vertices.set(body)
  const floats = new Float32Array(vertices.buffer)
  points.forEach(({ pos, normal, id, portion }, i) => {
    const offset = first + i
    floats.set([...pos, ...normal], offset * 10)
    vertices.set([head, 0, 0, 0, 255, 0, 0, 0], offset * 40 + 24)
    floats.set([id, portion], offset * 10 + 8)
  })
  const indices = new Uint16Array(index.length + faces.length)
  indices.set(index)
  indices.set(faces, index.length)
  return { vertices, indices }
}

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false })
  if (!gl) throw Error('WebGL2 unavailable')
  function program(vertex, fragment) {
    const id = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(id, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(id)
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id))
    const locations = { id }
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(id, i).name.replace('[0]', '')
      locations[name] = gl.getUniformLocation(id, name)
    }
    return locations
  }
  const mesh = program(skinVS, colorFS), post = program(quadVS, outlineFS)
  const decode = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
  function buffer(target, data) {
    const id = gl.createBuffer()
    gl.bindBuffer(target, id)
    gl.bufferData(target, data, gl.STATIC_DRAW)
    return id
  }
  const { vertices, indices: idx } = withProps(decode(CAT.vertices), new Uint16Array(decode(CAT.indices).buffer))
  buffer(gl.ARRAY_BUFFER, vertices)
  const triangles = buffer(gl.ELEMENT_ARRAY_BUFFER, idx)
  const edges = new Uint16Array(idx.length * 2)
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = idx.subarray(i, i + 3)
    edges.set([a, b, b, c, c, a], i * 2)
  }
  const lines = buffer(gl.ELEMENT_ARRAY_BUFFER, edges)
  for (const [i, count, offset, bytes] of [[0, 3, 0], [1, 3, 12], [2, 4, 24, true], [3, 4, 28, true], [4, 2, 32]]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, count, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, i === 3, 40, offset)
  }

  const fbo = gl.createFramebuffer()
  const textures = [gl.createTexture(), gl.createTexture()]
  const center = CAT.bind.find(b => b[0] === 'Head')[1]
  let w, h
  function allocate(width, height) {
    w = width; h = height
    for (const [i, tex] of textures.entries()) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      const fmt = i ? gl.DEPTH_COMPONENT24 : gl.RGBA8
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, i ? gl.DEPTH_COMPONENT : gl.RGBA, i ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE, null)
      for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.NEAREST)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete framebuffer')
  }
  const yard = makeYard(gl, program, buffer, skinVS)
  gl.useProgram(mesh.id)
  gl.uniform1i(mesh.shadeMap, 2)
  gl.uniform1i(mesh.sunDistance, 4)
  gl.disable(gl.DITHER)
  gl.useProgram(post.id)
  gl.uniform1i(post.depth, 1)
  return (frame, layer, camera, shading, stroke, scene, gate = [1, 1, 0, 0]) => {
    const { width, height } = canvas
    const samples = width * height < 850000 ? 2 : 1
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    if (width * samples !== w || height * samples !== h) allocate(width * samples, height * samples)
    gl.viewport(0, 0, w, h)
    gl.enable(gl.DEPTH_TEST)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const painted = !!scene && layer === 3
    const cam = scaleBy(camera, samples)
    const bowl = scene ? scaleBy(scene.bowl, samples) : [0, 0]
    const toy = scene ? scene.ball.screen(w * gate[0], h * gate[1]) : frame.toy
    const base = painted ? scene.altitude * 10 / Math.cos(yardPitch) : 0
    const laser = scene?.laser ?? [0, 0, -1]
    if (painted) yard.render(scene, frame, cam, bowl, toy, base, laser, w, h, fbo, idx, triangles, gate)
    gl.useProgram(mesh.id)
    if (painted) yard.lighting(mesh, scene.light)
    gl.uniformMatrix4fv(mesh.skin, false, frame.skin)
    gl.uniformMatrix3fv(mesh.view, false, frame.view.flat())
    gl.uniformMatrix3fv(mesh.face, false, frame.axes.flat())
    gl.uniform3fv(mesh.center, center)
    gl.uniform3fv(mesh.eyes, frame.pupils)
    gl.uniform2fv(mesh.expressionParams, frame.expression)
    gl.uniform4fv(mesh.gate, gate)
    gl.uniform2f(mesh.size, w * gate[0], h * gate[1])
    gl.uniform2fv(mesh.props, frame.props)
    gl.uniform1f(mesh.flutter, frame.flutter)
    gl.uniform3fv(mesh.clothContacts, frame.clothContacts)
    gl.uniform1f(mesh.contact, frame.contact)
    gl.uniform1i(mesh.layer, layer)
    gl.uniform1f(mesh.shading, shading)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
    gl.uniform1i(mesh.painted, painted)
    gl.uniform1f(mesh.baseHeight, base)
    gl.uniform3fv(mesh.bowl, [...bowl, scene?.eaten ?? frame.eaten ?? 0])
    gl.uniform3fv(mesh.toy, toy)
    gl.uniform3fv(mesh.seam, scene ? scene.ball.seam : pitch([.6,.8,0], (toy[1] - 76) / 11))
    gl.uniform3fv(mesh.laser, laser)
    gl.uniform3fv(mesh.camera, cam)
    if (layer === 1) {
      gl.enable(gl.POLYGON_OFFSET_FILL)
      gl.polygonOffset(1, 1)
    }
    gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0)
    if (layer === 1) {
      gl.disable(gl.POLYGON_OFFSET_FILL)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lines)
      gl.uniform1i(mesh.layer, 4)
      gl.drawElements(gl.LINES, edges.length, gl.UNSIGNED_SHORT, 0)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST)
    gl.viewport(0, 0, width, height)
    gl.useProgram(post.id)
    gl.uniform1i(post.painted, painted)
    gl.uniform1f(post.radius, layer === 3 ? stroke * camera[2] * samples * (painted ? .42 : .5) : 0)
    gl.uniform1f(post.hindFold, frame.hindFold)
    gl.uniform1f(post.contactWidth, camera[2] * samples * 4.6)
    gl.uniform1i(post.samples, samples)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
