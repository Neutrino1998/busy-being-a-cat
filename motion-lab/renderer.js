// 一张覆盖画布的三角形。每个片元拿到的是一组带深度的骨段，没有网格和贴图。
const vertex = `#version 300 es
void main() {
  vec2 uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(2. * uv - 1., 0., 1.);
}`

const segmentLimit = 88
const pointLimit = segmentLimit + 16
const fragment = `#version 300 es
precision highp float;
uniform vec3 view;                    // 地面原点、每个模型单位占多少像素
uniform int layer, count;
uniform vec4 points[${pointLimit}];   // 相邻骨段共用端点
uniform vec4 bones[${segmentLimit}];  // 首端索引、部位、起始位置、步长
uniform vec3 head, eyes, bib[3];
uniform mat3 axes;
uniform vec4 torso;
uniform float blend, stroke, seated;
out vec4 color;
const vec3 ink = vec3(31,9,9)/255.;
const vec3 fur = vec3(43,40,37)/255.;
const vec3 scarf = vec3(166,117,80)/255.;
const vec3 cream = vec3(243,238,227)/255.;
const vec3 pigment[10] = vec3[10](vec3(.86,.52,.33), vec3(.38,.70,.65), vec3(.25,.55,.55),
  vec3(.98,.78,.44), vec3(.54,.59,.79), vec3(.91,.43,.37), vec3(.89,.37,.30),
  vec3(.78,.44,.34), vec3(.78,.44,.34), vec3(.54,.59,.79));

float fill(float d) { return clamp(.5 - d * view.z, 0., 1.); }
float join(float a, float b, float k) {
  if (k < .001) return min(a,b);
  float h = max(0., k - abs(a-b)) / k;
  return min(a,b) - .25 * k * h * h;
}

// 一条线段上半径线性变化。找到圆边界距像素最近的位置，再返回有符号距离。
float capsule(vec2 p, vec4 a, vec4 b, out float t) {
  vec2 ab = b.xy - a.xy, ap = p - a.xy;
  float len2 = dot(ab,ab), dr = b.w - a.w;
  if (len2 <= dr*dr + .0001) t = step(0., dr);
  else {
    float area = abs(ap.x * ab.y - ap.y * ab.x);
    t = clamp((dot(ap,ab) + dr * area * inversesqrt(len2-dr*dr)) / len2, 0., 1.);
  }
  return length(ap - ab*t) - mix(a.w,b.w,t);
}

// 观察射线与领巾圆柱相交。下摆取决于交点绕颈部的方位，前侧才垂成 V 形。
float kerchief(vec2 p, out float depth) {
  vec3 up=bib[1], front=bib[2];
  float c=length(up.xy), s=up.z;
  vec2 v=up.xy/c, u=vec2(v.y,-v.x);
  vec2 q=p-bib[0].xy;
  float x=dot(q,u), y=dot(q,v);
  float radius=19.8;
  float z=sqrt(max(0.,radius*radius-x*x));
  vec3 normal=vec3(x*u-s*z*v,c*z)/radius;
  float facing=clamp(dot(normal,front),0.,1.);
  float side=abs(dot(normal,cross(up,front)));
  float drop = 10.*max(0.,facing-.72*side*abs(front.z));
  drop *= smoothstep(-.18,.6,front.z+.42);
  float bottom=(-3.8-drop)*c-s*z;
  float top=4.1*c+abs(s)*z;
  depth=bib[0].z+(z+s*y)/c;
  return -join(radius-abs(x),min(y-bottom,top-y),6.)-.5;
}

// 端坐时腰和臀是一个连续的梨形。三次超椭圆压平底边，宽度随高度渐变。
float haunch(vec2 p) {
  float v = (p.y-torso.z)/31.;
  float t = clamp(v,-1.,1.);
  float x = p.x - mix(torso.x,torso.y,.5+.5*t);
  float width = (28.2-11.*t-4.*t*t)*torso.w;
  vec2 uv=abs(vec2(x/width,v));
  return (pow(dot(uv*uv,uv),1./3.)-1.)*mix(width,31.,t*t);
}

// 头是椭球。把观察射线换到头部的单位球空间，解析求交，取朝向相机的一面画眼睛。
float face(vec2 p, out float depth) {
  vec3 r = vec3(30.6,21.8,27.85);
  vec3 o = (vec3(p-head.xy,0.) * axes) / r;
  vec3 v = (vec3(0,0,1) * axes) / r;
  vec3 nearPoint = o - v * (dot(o,v)/dot(v,v));
  // 沿投影半径加宽下颊。把同一修形反算到单位球，眼睛也贴着这条轮廓。
  float l = max(.0001,length(nearPoint));
  vec3 dir = nearPoint / l;
  float cheek = max(0., -dir.y) * length(dir.xz);
  float radius = 1. / max(.0001,length(dir/r));
  float edge = radius + 8.5*cheek*cheek;
  vec3 q = nearPoint * mix(1.,radius/edge,smoothstep(.74,1.,l*radius/edge));
  vec3 surface = q + normalize(v) * sqrt(max(0., 1.-dot(q,q)));
  depth = head.z + (axes * (surface*r)).z;
  return l*radius-edge;
}

// 一对眼心固定在同一张脸上。将各自的切平面投影成椭圆，眼眶、瞳孔、闭眼弧共用坐标。
vec3 paintEyes(vec2 p, float skin) {
  float turn = clamp(axes[0].z/max(.01,length(axes[1].xy)),-1.,1.);
  float shift = sign(turn)*(.2*smoothstep(0.,.72,abs(turn)) + .24*pow(abs(turn),10.));
  vec3 c = fur;
  float lat = .61*asin(clamp(axes[1].z,-1.,1.));
  vec3 right = vec3(cos(shift),0.,-sin(shift));
  vec3 middle = vec3(sin(shift)*cos(lat),sin(lat),cos(shift)*cos(lat));
  vec3 up = axes*cross(middle,right);
  vec2 vertical = normalize(up.xy);
  vec2 horizontal = vec2(vertical.y,-vertical.x);
  for(int i=0;i<2;i++){
    float side = i==0 ? -1. : 1.;
    vec3 dir = middle*cos(.46) + side*right*sin(.46);
    vec3 radii = vec3(30.6,21.8,27.85);
    vec3 anchor = axes*(dir*radii+vec3(0.,.28,0.));
    vec3 normal = normalize(axes*(dir/radii));
    float facing = normal.z;
    // 沿脸缘同时收窄眼白和瞳孔。视线掠过切面时，整只眼睛一起隐去。
    float seen = smoothstep(.426,.515,facing);
    if(seen<=0.) continue;
    vec2 diff = p-head.xy-anchor.xy*mix(.94,1.,smoothstep(.48,.84,facing));
    float width = mix(facing,1.,smoothstep(.57,.93,facing)*.72);
    vec2 e = vec2(dot(diff,horizontal)/max(.31,width*seen),dot(diff,vertical));
    e.y /= (.66+.34*seen)*length(up.xy);
    float a = clamp(e.x,-5.75,5.75);
    float arc = .052*a*a-1.25;
    float lid = length(e-vec2(a,arc))-.84;
    float opening = smoothstep(0.,.5,eyes.z);
    float h = max(.1,eyes.z);
    e.y = (e.y-arc*(1.-opening))/h;
    vec2 gaze = eyes.xy-vec2(side*.48,0.);
    float pupil = (length(e-gaze)-6.62)*h;
    vec3 retina = mix(cream,vec3(31,30,27)/255.,fill(pupil)*opening);
    float d = mix(lid,(length(e)-9.03)*h,opening);
    vec3 eye = mix(ink,retina,fill(d));
    c = mix(c,eye,smoothstep(0.,.25,seen)*fill(max(d-1.2*eyes.z,skin+1.35)));
  }
  return c;
}
void main() {
  vec2 p = (gl_FragCoord.xy-view.xy) / view.z;
  float distanceTo[10], depth[10];
  float legT[10];
  for (int i=0; i<10; i++) { distanceTo[i]=1000.; depth[i]=-1000.; legT[i]=0.; }
  float skin = face(p, depth[3]);
  float edges = abs(skin), seam = 1.;
  vec2 forearm=vec2(1000.), armDepth=vec2(-1000.);
  float rim = .5*stroke + .5/view.z;
  for (int i=0; i<count; i++) {
    vec4 attr=bones[i];
    int first=int(attr.x), g=int(attr.y);
    vec4 a=points[first], b=points[first+1];
    float t, d=capsule(p,a,b,t);
    edges=min(edges,abs(d));
    if (d<distanceTo[g]) {
      distanceTo[g]=d;
      legT[g]=attr.z+t*attr.w;
    }
    if (d > rim) continue;
    // 同一条腿上，投影距离最小的骨段不一定挡在最前面。
    vec4 ab=b-a;
    vec2 q=p-a.xy;
    float l=dot(ab.xy,ab.xy)-ab.w*ab.w;
    float b0=dot(q,ab.xy)+a.w*ab.w;
    float c0=a.w*a.w-dot(q,q);
    float disc=b0*b0+l*c0;
    if (l>.001 && disc>0.) t=clamp((b0+ab.z*sqrt(disc/(l+ab.z*ab.z)))/l,0.,1.);
    vec4 at=mix(a,b,t);
    vec2 delta=p-at.xy;
    float z=at.z+mix(sqrt(max(0.,at.w*at.w-dot(delta,delta))),at.w,.53);
    depth[g]=max(depth[g],z);
    if((g==1 || g==2) && attr.z>=1.){
      armDepth[g-1]=max(armDepth[g-1],z);
      forearm[g-1]=min(forearm[g-1],d);
    }
  }
  distanceTo[3]=join(skin,distanceTo[3],3.6*blend);
  distanceTo[5]=kerchief(p,depth[5]);
  edges=min(edges,abs(distanceTo[5]));

  // 只融合解剖上相连的部位。头不能与经过脸旁的爪子或尾尖融合。
  float sitting = seated * min(1.,blend);
  float D=mix(distanceTo[0],haunch(p),sitting);
  float hipBlend=blend*mix(1.,4.,smoothstep(9.,25.,p.y));
  float tuck=9.*smoothstep(.35,1.,sitting);
  D=join(D,distanceTo[3],6.*blend);
  for(int i=1;i<=2;i++){
    float root=1.-smoothstep(.45,1.6,legT[i]);
    D=join(D,distanceTo[i],2.6*root*blend);
    D=join(D,distanceTo[i+6]+tuck,hipBlend*(1.-smoothstep(.7,2.,legT[i+6])));
  }
  D=min(D,min(distanceTo[5],distanceTo[6]));
  D=min(D,min(distanceTo[4],distanceTo[9]));
  float nearest=1000., z=-1000.;
  bool sleeve=false;
  int visible=0;
  for (int i=0; i<10; i++) {
    float d=distanceTo[i];
    nearest=min(nearest,d);
    if (d>rim) continue;
    float front=depth[i];
    // 领口在毛外，前片和结在下巴下方。只在相交的局部调整绘制次序。
    // 端坐时后腿收进梨形腰臀，不让折起的膝盖割断前腿的线条。
    if(i==7 || i==8) front-=sitting*21.;
    if(i==0) front-=8.*sitting*smoothstep(.05,.68,bib[2].z);
    if(i==5 && front>depth[0]-10.) front=max(front,depth[0]+.25);
    if((i==5 || i==6) && (visible==1 || visible==2)){
      // 肩根压在领巾下。跨过领巾的前臂按自己的轮廓和深度遮挡布料。
      if(front>depth[0]-10.) front=max(front,z+.5);
    }
    if(i==3 && distanceTo[5]<rim) front=max(front,max(depth[5],depth[0])+2.);
    if(front>z) { visible=i; z=front; }
  }
  int arm = armDepth.x>armDepth.y ? 0 : 1;
  if((visible==5 || visible==6) && forearm[arm]<rim && armDepth[arm]>depth[visible]+1.){
    visible=arm+1;
    sleeve=true;
  }
  if (layer == 1) {
    vec3 c = pigment[visible];
    c=mix(c,ink,fill(edges-.21)*.68);
    color=vec4(c,fill(nearest-.27));
    return;
  }
  if (layer == 2) {
    vec3 c = D < 0. ? vec3(.88,.46,.24) : vec3(.20,.52,.57);
    float iso = abs(mod(D+2.,4.)-2.);
    float opacity = (D<0. ? .7 : .16) + .38*fill(iso-.16);
    color=vec4(mix(c,ink,fill(abs(D)-.48)),max(fill(abs(D)-.55),opacity*(1.-smoothstep(6.,20.,D))));
    return;
  }
  vec3 c=visible==3 && skin<0. ? paintEyes(p,skin) : ((visible==5 || visible==6) ? scarf : fur);
  // 远侧四肢用第二档毛色，让重叠时的脚步仍然可读。
  if (visible==1 || visible==2 || visible==7 || visible==8) {
    float side = (visible==1 || visible==7) ? -1. : 1.;
    float away = smoothstep(-.3,.6,side*bib[2].x);
    float tip = smoothstep(.2,1.45,legT[visible])*(visible>=7 ? 1.-sitting : 1.);
    c = mix(fur,mix(vec3(.196,.18,.17),vec3(.119,.106,.103),away),tip);
  }
  if (visible==1 || visible==2) {
    // 肩膀和躯干同色，内描线只在腿的下半段出现。
    seam = smoothstep(.22,.6,legT[visible]);
    seam *= 1.-seated*(1.-smoothstep(-.3,.38,bib[2].z))*(1.-smoothstep(1.4,2.,legT[visible]));
  }
  if (visible==7 || visible==8) seam = smoothstep(.63,1.,legT[visible])*(1.-seated);
  // 尾根处的内描线从零起笔，黑色填充始终与臀部相连。
  float inner = sleeve ? forearm[arm] : distanceTo[visible];
  if(sleeve) seam=1.;
  if(visible==6) inner=min(distanceTo[5],distanceTo[6]);
  if (visible==4 || visible==9) {
    bool wrapped = distanceTo[9] < 999.;
    if (wrapped) {
      if (abs(depth[4]-depth[9])<13.) inner=min(distanceTo[4],distanceTo[9]);
      seam=smoothstep(3.5,8.,p.y);
      if (visible==4) seam=max(seam,smoothstep(5.,8.,legT[4]));
      if (visible==9) seam*=smoothstep(2.,4.5,legT[9]);
    } else seam=smoothstep(.5,2.15,legT[4]);
  }
  // 内描线的两侧都按像素覆盖率过渡。下巴外侧露出领巾色。
  if (visible!=0) {
    bool overCloth=sleeve || (visible==3 && min(distanceTo[5],distanceTo[6])<0.);
    vec3 under=overCloth || (visible==5 && distanceTo[6]<0.) ? scarf : fur;
    c=mix(c,ink,fill(-inner-.5*stroke)*seam*min(1.,stroke*view.z));
    c=mix(under,c,fill(inner-.5*stroke));
  }
  c=mix(ink,c,fill(D+.5*stroke));
  color=vec4(c,fill(D-.5*stroke));
}`

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false })
  if (!gl) throw Error('WebGL2 unavailable')
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const loc = {}
  for (const name of ['view', 'head', 'eyes', 'axes', 'torso', 'layer', 'count', 'points', 'bones', 'bib', 'stroke', 'blend', 'seated']) {
    loc[name] = gl.getUniformLocation(program, name)
  }
  return (frame, layer, view, blend, stroke) => {
    if (frame.parts.length > segmentLimit * 4 || frame.points.length > pointLimit * 4) throw RangeError('骨段数量超出着色器容量')
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform3fv(loc.view, view)
    gl.uniform3fv(loc.head, frame.head)
    gl.uniform4fv(loc.torso, frame.torso)
    gl.uniform3fv(loc.eyes, frame.pupils)
    gl.uniformMatrix3fv(loc.axes, false, frame.axes.flat())
    gl.uniform1i(loc.layer, layer)
    gl.uniform1i(loc.count, frame.parts.length / 4)
    gl.uniform4fv(loc.points,frame.points)
    gl.uniform4fv(loc.bones, frame.parts)
    gl.uniform3fv(loc.bib, frame.bib.flat())
    gl.uniform1f(loc.blend, layer === 1 ? 0 : blend)
    gl.uniform1f(loc.stroke, stroke)
    gl.uniform1f(loc.seated, frame.seated)
    // 尤其在追光模式，只有黑猫所在的矩形需要跑距离场着色器。
    const [x, y, scale] = view
    const [left, bottom, right, top] = frame.bounds
    const pad = layer === 2 ? 24 : 8
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(Math.floor(x + (left-pad)*scale), Math.floor(y + (bottom-pad)*scale),
      Math.ceil((right-left+2*pad)*scale)+1, Math.ceil((top-bottom+2*pad)*scale)+1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.SCISSOR_TEST)
  }
}
