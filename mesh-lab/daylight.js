// The orthographic shadow projection is parallel to the sun. The position of a
// point in this map is where its ray meets z=0 in Blender's coordinate system.
const sunSpace = `
uniform vec2 slope;
const vec2 pitch=vec2(${Math.sin(yardPitch).toFixed(7)},${Math.cos(yardPitch).toFixed(7)});
vec3 inYard(vec2 uv,float z){ return vec3(uv.x*12., (10.*uv.y-z*pitch.y)/pitch.x,z); }
vec3 atSun(vec3 p) {
  return vec3((p.xy+p.z*slope+vec2(4.,2.))/vec2(20.,25.), (9.-p.z)/10.);
}
`
const yardLights =
  sunSpace +
  `
uniform highp sampler2DShadow shadeMap;
uniform vec3 sky, key, laser;
// xy 为屏幕坐标，z 为落点所在平面的投影高度。反算到小院中，避免照亮同一视线上的远处物体。
vec3 beamDelta(vec3 p){
  return p-inYard(laser.xy,laser.z*10./pitch.y);
}
uniform float dusk;
const vec3 lamp=vec3(1.17,11.36,2.66);
const vec3 glass=vec3(6.69,14.05,2.51);
float shade(vec3 pos,float width){
  vec3 q=atSun(pos);
  q.z-=.0028;
  vec2 s=width/vec2(textureSize(shadeMap,0));
  float total=texture(shadeMap,q)*2.;
  for(int j=0;j<8;j++){
    float a=float(j)*2.39996;
    vec2 d=vec2(cos(a),sin(a))*sqrt((float(j)+.5)*.125);
    total+=texture(shadeMap,q+vec3(s*d,0.));
  }
  return total*.1;
}
float localGlow(vec3 p){
  vec3 a=(p-lamp)*vec3(.58,.44,.52);
  vec3 b=(p-glass)*vec3(.42,.45,.57);
  return dusk*(1.28/(1.+dot(a,a))+.84/(1.+dot(b,b)));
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
out vec3 position, N;
flat out vec4 pigment;
void main(){
  vec4 p=vec4(vertex,1.);
  position=vec3(dot(p,row0),dot(p,row1),dot(p,row2));
  N=inverse(mat3(row0.xyz,row1.xyz,row2.xyz))*normal;
  pigment=paint;
  float h=pitch.x*position.y+pitch.y*position.z;
  float d=pitch.y*position.y-pitch.x*position.z;
  gl_Position=projectSun ? vec4(atSun(position)*2.-1.,1.) :
    vec4(position.x/6.-1.,h*.2-1.,(d-8.)/24.,1.);
}`
const yardFS = `#version 300 es
precision highp float;
in vec3 position,N;
flat in vec4 pigment;
uniform highp sampler2DShadow movingShade;
uniform vec2 size;
uniform vec4 pads[4];
uniform vec3 dish;
out vec4 frag;
${yardLights}
float pool(vec2 d){return exp(-dot(d,d));}
void main(){
  vec3 p=position, n=normalize(N);
  vec2 uv=gl_FragCoord.xy/size;
  vec3 base=pigment.rgb;
  float k=dot(n,normalize(vec3(-slope,1.)));
  float ground=step(.91,n.z);
  float facing=mix(.13,.84,smoothstep(-.07,.29,k));
  if(pigment.a==1.) facing=mix(.31,.74,smoothstep(.24,.48,k));
  float visibility=shade(p+n*.021,mix(1.35,3.9,ground));
  vec3 q=atSun(p);
  float cat=texture(movingShade,q+vec3(0.,0.,-.001));
  float shadow=visibility*cat;
  vec3 rgb=base*(sky+key*facing*shadow);
  // A cool secondary tint under the foliage and a slightly darker apron and bench feet.
  if(p.z<.10){
    vec2 bench=max(abs(p.xy-vec2(9.32,7.82))-vec2(1.95,.97),vec2(0.));
    rgb*=1.-.165*pool(bench*vec2(1.6,1.97));
  }
  float glow=localGlow(p);
  rgb+=glow*(base*vec3(.63,.33,.12)+vec3(.155,.055,.008));
  if(pigment.a==2.){
    float streak=dot(p,vec3(.69,.32,-.83));
    float reflection=smoothstep(6.1,6.14,streak)-smoothstep(6.66,6.70,streak);
    rgb=mix(base*(.88+.24*reflection)*sky+key*.21,mix(vec3(1.,.68,.32),vec3(1.,.86,.57),1.-smoothstep(1.7,3.2,p.z)),dusk);
  }
  float lantern=pool((uv-vec2(.097,.805))*vec2(12.,10.));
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
  rgb*=1.-contact;
  rgb*=1.-.19*dusk*pool((uv-dish.xy)*vec2(1.,1.6)/(dish.z*1.17));
  rgb=mix(rgb,vec3(.20,.193,.30),.065*(1.-visibility)*smoothstep(0.,.32,key.r));
  if(laser.x>0.){
    vec3 delta=beamDelta(p);
    float spill=exp(-23.*dot(delta,delta));
    rgb+=(.52+.34*dusk)*vec3(1.,.058,.013)*spill*(.55+.55*base.r);
    // 白热的中心很小，亮斑沿地面压扁。深度不连续处只留下近距离反光。
    float radius=length((uv-laser.xy)*vec2(12.,13.5));
    float hit=1.-smoothstep(.07,.22,abs(delta.z));
    rgb=mix(rgb,vec3(1.,.116,.052),hit*(1.-smoothstep(.039,.074,radius)));
    rgb=mix(rgb,vec3(1.,.973,.83),hit*(1.-smoothstep(.014,.034,radius)));
  }
  frag=vec4(rgb,253./255.);
}`

function makeYard(gl, program, buffer, catVertex) {
  const depthFS = `#version 300 es
  precision highp float;
  void main(){}`
  const fixed = program(yardVS, depthFS)
  const animal = program(catVertex, depthFS)
  const beauty = program(yardVS, yardFS)
  const batches = gardenMeshes.map(([visible, points, indices, instances]) => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    buffer(gl.ARRAY_BUFFER, new Float32Array(points))
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, 12 * i)
    }
    buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices))
    buffer(gl.ARRAY_BUFFER, new Float32Array(instances))
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i + 2)
      gl.vertexAttribPointer(i + 2, 4, gl.FLOAT, false, 64, i * 16)
      gl.vertexAttribDivisor(i + 2, 1)
    }
    return { vao, visible, count: indices.length, n: instances.length / 16 }
  })
  gl.bindVertexArray(null)
  function drawBatches(shadows) {
    for (const b of batches)
      if (shadows || b.visible) {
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
  let previous
  function lighting(pass, light) {
    gl.uniform2fv(pass.slope, light.slope)
    gl.uniform3fv(pass.sky, light.sky)
    gl.uniform3fv(pass.key, light.key)
    gl.uniform1f(pass.dusk, light.dusk)
    gl.uniform1i(pass.shadeMap, 2)
  }
  return {
    lighting,
    render(light, frame, cam, bowl, eaten, base, laser, w, h, fbo, idx, triangles) {
      if (previous !== light.hour) {
        still()
        gl.useProgram(fixed.id)
        gl.uniform1i(fixed.projectSun, 1)
        gl.uniform2fv(fixed.slope, light.slope)
        drawBatches(true)
        previous = light.hour
      }
      moving()
      gl.useProgram(animal.id)
      gl.uniformMatrix4fv(animal.skin, false, frame.skin)
      gl.uniformMatrix3fv(animal.view, false, frame.view.flat())
      gl.uniform2f(animal.size, w, h)
      gl.uniform3fv(animal.camera, cam)
      gl.uniform3fv(animal.bowl, [...bowl, eaten])
      gl.uniform1f(animal.contact, frame.contact)
      gl.uniform1f(animal.flutter, frame.flutter)
      gl.uniform2fv(animal.props, frame.props)
      gl.uniform1f(animal.baseHeight, base)
      gl.uniform2fv(animal.slope, light.slope)
      gl.uniform1i(animal.projectSun, 1)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles)
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.viewport(0, 0, w, h)
      gl.useProgram(beauty.id)
      lighting(beauty, light)
      gl.uniform1i(beauty.movingShade, 3)
      gl.uniform2f(beauty.size, w, h)
      gl.uniform3fv(beauty.laser, laser)
      gl.uniform3f(beauty.dish, bowl[0] / w, bowl[1] / h, (cam[2] * 28) / w)
      const pads = frame.paws.flatMap(([x, y, height]) => [
        (cam[0] + x * cam[2]) / w,
        (cam[1] + y * cam[2]) / h,
        (11 * cam[2]) / w,
        0.38 * (1 - ease(height, 3, 12))
      ])
      gl.uniform4fv(beauty.pads, pads)
      drawBatches(false)
      gl.clear(gl.DEPTH_BUFFER_BIT)
    }
  }
}
