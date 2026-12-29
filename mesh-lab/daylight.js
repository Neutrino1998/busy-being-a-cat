// The orthographic shadow projection is parallel to the sun. The position of a
// point in this map is where its ray meets z=0 in Blender's coordinate system.
const sunSpace = `
uniform vec2 slope;
// xy 为 12×10 参考画幅占视口的比例，zw 为左下角偏移。阴影相机独立。
uniform vec4 gate;
vec2 toClip(vec2 uv){return (uv*gate.xy+gate.zw)*2.-1.;}
const vec2 pitch=vec2(${Math.sin(yardPitch).toFixed(7)},${Math.cos(yardPitch).toFixed(7)});
vec3 inYard(vec2 uv,float z){ return vec3(uv.x*12., (10.*uv.y-z*pitch.y)/pitch.x,z); }
// 从树梢上方到地面以下留出余量。阴影偏移量用小院单位表示。
const float sunTop=13.;
// 扩展阴影投影到可玩的地面边界，避免采样器把边缘的树影铺满屏幕。
vec2 extraGround(){return vec2(12.,10./pitch.x)*gate.zw/gate.xy;}
vec2 sunScale(){return 1./(vec2(20.,25.)+extraGround()*vec2(2.,1.));}
const float depthPerUnit=1./(sunTop+1.);
vec3 atSun(vec3 p) {
  return vec3((p.xy+p.z*slope+vec2(4.,2.)+extraGround())*sunScale(), (sunTop-p.z)*depthPerUnit);
}
`
const yardLights =
  sunSpace +
  `
uniform highp sampler2DShadow shadeMap;
uniform vec3 sky, key, laser;
uniform float dusk;
// xy 为屏幕坐标，z 为落点所在平面的投影高度。反算到小院中，避免照亮同一视线上的远处物体。
vec3 beamDelta(vec3 p){
  return p-inYard(laser.xy,laser.z*10./pitch.y);
}
// 直射光下只剩近处的红光，背阴处才看得见较远的漫反射。
vec3 laserBounce(vec3 d,float sun){
  float shade=1.-smoothstep(.05,.49,key.r*sun);
  float r2=dot(d,d);
  float spill=.53*exp(-39.*r2)+(.035+.105*shade+.13*dusk)*exp(-6.8*r2);
  return vec3(1.,.092,.047)*spill;
}
const vec3 lamp=vec3(${porchLamp.join(',')});
const vec3 glass=vec3(${windowLight.join(',')});
uniform highp sampler2D sunDistance;
float shade(vec3 pos,float bias){
  vec3 q=atSun(pos);
  if(any(lessThan(q.xy,vec2(0.))) || any(greaterThan(q.xy,vec2(1.))))return 1.;
  vec2 worldToUV=sunScale();
  q.z-=bias*depthPerUnit;
  vec2 pixel=1./vec2(textureSize(shadeMap,0));
  // 正交日光下以遮挡高度估计半影宽度。搜索和过滤都复用院子的深度图。
  float gap=0.,hits=0.;
  for(int i=0;i<5;i++){
    float k=float(i);
    vec2 d=vec2(cos(k*2.39996),sin(k*2.39996))*sqrt(k/4.);
    float h=(q.z-texture(sunDistance,q.xy+.124*d*worldToUV).r)/depthPerUnit;
    if(h>.08){gap+=h;hits+=1.;}
  }
  float h=gap/max(hits,1.) * smoothstep(0.,3.,hits);
  vec2 radius=max(pixel*1.22,worldToUV*min(.099,.019+h*.0091)*sqrt(1.+slope*slope*.44));
  float sum=texture(shadeMap,q)*2.;
  if(hits==0.) return (sum + texture(shadeMap,q+vec3(pixel,0.)) + texture(shadeMap,q-vec3(pixel,0.)))*.25;
  for(int j=0;j<14;j++){
    float a=float(j)*2.39996;
    vec2 d=vec2(cos(a),sin(a))*sqrt((float(j)+.5)/14.);
    sum+=texture(shadeMap,q+vec3(d*radius,0.));
  }
  return smoothstep(.04,.96,sum/16.);
}
float localGlow(vec3 p){
  vec3 a=(p-lamp)*vec3(.58,.44,.52);
  vec3 b=(p-glass)*vec3(.42,.45,.57);
  return dusk*(1.28/(1.+dot(a,a))+.84/(1.+dot(b,b)));
}
// 主光照亮石板中央，天光给背光面留一层冷色。用院子坐标固定光区，猫穿过时也会变色。
vec3 courtyardLight(vec3 p, float sun){
  float day=smoothstep(.13,.35,key.r);
  vec2 d=(p.xy-vec2(5.45,5.95))*vec2(.14,.135);
  float opening=1.-smoothstep(.18,1.26,dot(d,d));
  float cool=day*(1.-smoothstep(.02,.78,sun));
  vec3 ambient=sky*mix(vec3(1.),vec3(.80,.91,1.09),cool);
  vec3 direct=key*sun*(1.+day*(opening-.32)*.21);
  return ambient+direct-day*(1.-opening)*(ambient*vec3(.14,.095,.05)+direct*.24);
}
`
const yardVS = `#version 300 es
layout(location=0) in vec3 vertex;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 row0;
layout(location=3) in vec4 row1;
layout(location=4) in vec4 row2;
layout(location=5) in vec4 paint;
${sunSpace}
uniform bool projectSun;
uniform float windRoot;
uniform vec2 breeze;
out vec3 position, N;
out vec2 shape;
flat out vec4 pigment;
void main(){
  vec4 p=vec4(vertex,1.);
  position=vec3(dot(p,row0),dot(p,row1),dot(p,row2));
  // 同一位置的枝、叶和花瓣共用形变。相机和太阳看到同一棵随风弯曲的树。
  if(windRoot>0.){
    float h=max(0.,position.z-windRoot);
    float phase=dot(position.xy,vec2(.58,.29))+.36*h;
    float t=breeze.x;
    float sway=.62*sin(2.21*t-phase)+.29*sin(3.45*t-1.34*phase)+.10*sin(5.7*t+2.4*phase);
    float age=breeze.y-.058*clamp(position.x,0.,12.);
    float gust=smoothstep(0.,.85,age)-smoothstep(1.66,3.58,age)
          +.87*(smoothstep(8.1,9.4,age)-smoothstep(10.22,12.3,age));
    float force=gust*(.94+.39*sway)+.42*sway;
    float bend=h*smoothstep(0.,.75,h)*.145;
    position.xy+=bend*vec2(force,-.27*force+.24*sin(2.8*t-phase));
    position.z-=bend*.12*force*force;
    if(paint.a==1.)position.z+=.027*vertex.x*vertex.x*(.35+gust)*sin(6.1*t+3.6*phase);
  }
  N=inverse(mat3(row0.xyz,row1.xyz,row2.xyz))*normal;
  pigment=paint;
  shape=vertex.xy;
  float h=pitch.x*position.y+pitch.y*position.z;
  float d=pitch.y*position.y-pitch.x*position.z;
  gl_Position=projectSun ? vec4(atSun(position)*2.-1.,1.) :
    vec4(toClip(vec2(position.x/12.,h*.1)),(d-8.)/48.,1.);
}`
const yardFS = `#version 300 es
precision highp float;
in vec3 position,N;
in vec2 shape;
flat in vec4 pigment;
uniform highp sampler2DShadow movingShade;
uniform vec2 size;
uniform vec4 pads[4];
uniform vec3 dish, toy;
uniform float windRoot;
out vec4 frag;
${yardLights}
float pool(vec2 d){return exp(-dot(d,d));}
void main(){
  vec3 p=position, n=normalize(N);
  vec2 uv=gl_FragCoord.xy/size-gate.zw/gate.xy;
  vec3 base=pigment.rgb;
  float k=dot(n,normalize(vec3(-slope,1.)));
  float facing=mix(.13,.84,smoothstep(-.07,.29,k));
  if(pigment.a==1.){
    // 同一丛植物从暗根过渡到浅叶尖，统一相邻叶片的受光方向。
    float tip=smoothstep(.04,.89,p.z-windRoot);
    float leaf=smoothstep(.15,.96,shape.x);
    float variation=sin(1.9*p.x+.74*p.y)*sin(1.25*p.y-.54*p.x);
    float lime=clamp(.48*tip+.37*leaf+.15*variation,0.,1.);
    base*=mix(vec3(.54,.73,.87),vec3(1.33,1.15,.82),lime);
    float sunward=dot(normalize(n+vec3(0.,0.,1.4)),normalize(vec3(-slope,1.)));
    facing=mix(.38,.78,smoothstep(.26,.64,sunward));
  }
  if(pigment.a==5.){
    base*=mix(vec3(.87,.75,.71),vec3(1.),smoothstep(.18,.89,shape.x));
    facing=mix(.50,.91,smoothstep(-.09,.46,k));
  }
  if(pigment.a==6.){
    // 叶脉和两侧的折面在翻转时仍然可见。
    base*=mix(.84,1.,step(0.,shape.y));
    base=mix(base,base*vec3(.71,.55,.34),1.-smoothstep(.002,.014,abs(shape.y)));
    facing=.39+.61*abs(k);
  }
  // 贴地叶片低于普通偏移量。石板只沿光线微移，翻转的薄叶始终朝受光面偏移。
  bool paving=n.z>.99 && abs(p.z)<.001;
  vec3 offset=n*(pigment.a==6. && k<0. ? -.021 : .021);
  float visibility=paving ? shade(p,.005) : shade(p+offset,.028);
  vec3 q=atSun(p);
  float cat=texture(movingShade,q+vec3(0.,0.,-.01*depthPerUnit));
  float shadow=visibility*cat;
  vec3 rgb=base*courtyardLight(p,facing*shadow);
  // 日照落在小院时，石板上的暖反光提亮背光的盆沿和木头侧面。
  float day=smoothstep(.13,.35,key.r);
  float bounce=(1.-abs(n.z))*(1.-smoothstep(.1,2.6,p.z));
  rgb+=base*vec3(.13,.081,.035)*day*bounce*(1.-shadow*facing);
  if(pigment.a==1.){
    float rim=1.-abs(dot(n,vec3(0.,-pitch.y,pitch.x)));
    float thin=max(smoothstep(.5,.95,shape.x),smoothstep(.58,.89,rim));
    rgb+=vec3(.128,.11,.029)*shadow*day*thin;
  }
  if(p.z<.10){
    vec2 bench=max(abs(p.xy-vec2(9.32,7.82))-vec2(1.95,.97),vec2(0.));
    rgb*=1.-.19*pool(bench*vec2(1.6,1.97));
  }
  float glow=localGlow(p);
  rgb+=glow*(base*vec3(.63,.33,.12)+vec3(.155,.055,.008));
  if(pigment.a==2.){
    float streak=dot(p,vec3(.69,.32,-.83));
    float reflection=smoothstep(6.1,6.14,streak)-smoothstep(6.66,6.70,streak);
    rgb=mix(base*(.88+.24*reflection)*sky+key*.21,mix(vec3(1.,.68,.32),vec3(1.,.86,.57),1.-smoothstep(1.7,3.2,p.z)),dusk);
  }
  float lantern=pool(uv*vec2(12.,10.)-vec2(lamp.x,dot(lamp.yz,pitch)));
  rgb+=dusk*lantern*vec3(.28,.154,.033);
  if(pigment.a==3.)rgb=mix(rgb,vec3(1.,.95,.68),dusk);
  // Gentle compression keeps the slats and warm wall distinct at sunset.
  rgb-=.59*max(rgb-.91,vec3(0.));
  if(pigment.a==4.)rgb+=vec3(.12,.082,.03)*smoothstep(.1,.9,n.z);
  // Screen footprints are computed from the same paw tips as IK.
  float contact=0.;
  for(int i=0;i<4;i++){
    vec4 pad=pads[i];
    contact=max(contact,pool((uv-pad.xy)*vec2(1.,1.6)/pad.z)*pad.w);
  }
  contact=max(contact,.54*pool((uv-dish.xy)*vec2(1.,1.6)/dish.z));
  contact=max(contact,.58*pool((uv*size-toy.xy)*vec2(1.,1.7)/toy.z));
  rgb*=1.-contact;
  rgb*=1.-.19*dusk*pool((uv-dish.xy)*vec2(1.,1.6)/(dish.z*1.17));
  vec2 edge=toClip(uv);
  rgb*=1.-vec3(.12,.09,.04)*smoothstep(.5,1.92,dot(edge,edge))*day;
  if(laser.z>=0.){
    vec3 delta=beamDelta(p);
    // 沿视线补偿门垫和落叶的厚度，光斑仍落在笔尖下方。高差大的物体只接反光。
    vec2 plane=delta.xy+vec2(0.,delta.z*pitch.y/pitch.x);
    float hit=1.-smoothstep(.08,.19,abs(delta.z));
    float r=length(plane);
    rgb+=laserBounce(mix(delta,vec3(plane,0.),hit),shadow)*(.42+.58*base.r);
    rgb=mix(rgb,vec3(1.,.082,.062),hit*(1.-smoothstep(.054,.131,r)));
    rgb=mix(rgb,vec3(1.,.95,.76),hit*(1.-smoothstep(.017,.052,r)));
  }
  frag=vec4(rgb,253./255.);
}`

function makeYard(gl, program, buffer, catVertex) {
  const depthFS = `#version 300 es
  precision highp float;
  void main(){}`
  const sunDepth = program(yardVS, depthFS)
  const animal = program(catVertex, depthFS)
  const beauty = program(yardVS, yardFS)
  function batch([visible, points, indices, instances, root]) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    buffer(gl.ARRAY_BUFFER, new Float32Array(points))
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, 12 * i)
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices))
    const transforms = buffer(gl.ARRAY_BUFFER, new Float32Array(instances))
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i + 2)
      gl.vertexAttribPointer(i + 2, 4, gl.FLOAT, false, 64, i * 16)
      gl.vertexAttribDivisor(i + 2, 1)
    }
    return { vao, visible, root, transforms, count: indices.length, n: instances.length / 16 }
  }
  const batches = gardenMeshes.map(batch)
  // 飘落和静止的叶片共用各自的网格，只更新空中叶片的实例变换。
  const drifting = []
  for (const [, points, indices, , , species] of gardenMeshes) {
    if (!species) continue
    const mesh = batch([true, points, indices, [], 0])
    drifting.push({ species, mesh })
    batches.push(mesh)
  }
  gl.bindVertexArray(null)
  function drawBatches(pass, breeze) {
    gl.uniform2f(pass.breeze, breeze.time, breeze.age)
    for (const b of batches)
      if (b.n && (pass === sunDepth || b.visible)) {
        gl.uniform1f(pass.windRoot, b.root)
        gl.bindVertexArray(b.vao)
        gl.drawElementsInstanced(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0, b.n)
      }
    gl.bindVertexArray(null)
  }
  function depthTarget(unit, res) {
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.activeTexture(gl.TEXTURE0 + unit)
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, res, res)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
    if (unit === 2) {
      // 同一张深度图，2 号单元做硬件深度比较，4 号单元读取原始高度。
      const nearest = gl.createSampler()
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(nearest, p, gl.NEAREST)
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(nearest, p, gl.CLAMP_TO_EDGE)
      gl.activeTexture(gl.TEXTURE4)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.bindSampler(4, nearest)
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Missing yard shadow target')
    return () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, res, res)
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
  }
  const still = depthTarget(2, 1536),
    moving = depthTarget(3, 1024)
  let previousHour, previousTime, previousGate, wall, previousRise = 0
  function lighting(pass, light) {
    gl.uniform2fv(pass.slope, light.slope)
    gl.uniform3fv(pass.sky, light.sky)
    gl.uniform3fv(pass.key, light.key)
    gl.uniform1f(pass.dusk, light.dusk)
    gl.uniform1i(pass.shadeMap, 2)
    gl.uniform1i(pass.sunDistance, 4)
  }
  return {
    lighting,
    render(life, frame, cam, bowl, toy, base, laser, viewportW, viewportH, fbo, idx, triangles, gate) {
      const w = viewportW * gate[0], h = viewportH * gate[1]
      const { light, eaten, breeze, rise = 0 } = life
      if (rise !== previousRise) {
        if (!wall) {
          const [, points, indices] = gardenMeshes[0]
          wall = batch([true, points, indices, [], 0])
          gl.bindVertexArray(null)
          batches.push(wall)
        }
        const data = rise ? wallInstances(rise) : []
        wall.n = data.length / 16
        gl.bindBuffer(gl.ARRAY_BUFFER, wall.transforms)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
        previousRise = rise
        previousHour = null
      }
      for (const { species, mesh } of drifting) {
        const leaves = breeze.leaves.filter(leaf => leaf.t >= 0 && leaf.species === species)
        mesh.n = leaves.length
        if (!mesh.n) continue
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.transforms)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(leaves.flatMap(leaf => leaf.instance())), gl.DYNAMIC_DRAW)
      }
      if (previousHour !== light.hour || previousTime !== breeze.time || previousGate !== gate) {
        still()
        gl.useProgram(sunDepth.id)
        gl.uniform4fv(sunDepth.gate, gate)
        gl.uniform1i(sunDepth.projectSun, 1)
        gl.uniform2fv(sunDepth.slope, light.slope)
        drawBatches(sunDepth, breeze)
        previousHour = light.hour
        previousTime = breeze.time
        previousGate = gate
      }
      moving()
      gl.useProgram(animal.id)
      gl.uniform4fv(animal.gate, gate)
      gl.uniformMatrix4fv(animal.skin, false, frame.skin)
      gl.uniformMatrix3fv(animal.view, false, frame.view.flat())
      gl.uniform2f(animal.size, w, h)
      gl.uniform3fv(animal.camera, cam)
      gl.uniform3fv(animal.bowl, [...bowl, eaten])
      gl.uniform3fv(animal.toy, toy)
      gl.uniform1f(animal.contact, frame.contact)
      gl.uniform1f(animal.flutter, frame.flutter)
      gl.uniform3fv(animal.clothContacts, frame.clothContacts)
      gl.uniform2fv(animal.props, frame.props)
      gl.uniform1f(animal.baseHeight, base)
      gl.uniform2fv(animal.slope, light.slope)
      gl.uniform1i(animal.projectSun, 1)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, viewportW, viewportH)
      gl.useProgram(beauty.id)
      gl.uniform4fv(beauty.gate, gate)
      lighting(beauty, light)
      gl.uniform1i(beauty.movingShade, 3)
      gl.uniform2f(beauty.size, w, h)
      gl.uniform3fv(beauty.laser, laser)
      gl.uniform3f(beauty.dish, bowl[0] / w, bowl[1] / h, (cam[2] * 28) / w)
      gl.uniform3fv(beauty.toy, toy)
      const pads = frame.paws.flatMap(([x, y, height]) => [
        (cam[0] + x * cam[2]) / w,
        (cam[1] + y * cam[2]) / h,
        (11 * cam[2]) / w,
        0.38 * (1 - ease(height, 3, 12))
      ])
      gl.uniform4fv(beauty.pads, pads)
      drawBatches(beauty, breeze)
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
  }
}
