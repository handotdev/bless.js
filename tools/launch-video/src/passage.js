import { surface, rng, local, e } from "./lib.js"

// The camera travels along the centreline. The tunnel, cells and particles
// share one projection, so they pass out of frame at their actual depths.
const W = 1920,
  H = 1080,
  TAU = 2 * Math.PI
const common = `#version 300 es
precision highp float;
precision highp int;
uniform float time, travel;
const float end=10.10;
const float pi=3.14159265;
vec2 axis(float z){
 return vec2(.15*sin(.93*z+.75)+.094*sin(1.37*z-1.),.105*cos(.73*z+.3)-.065*cos(1.68*z+.7));
}
vec3 camera(vec3 p){
 float dz=p.z-travel;
 vec2 center=mix(axis(travel),axis(end),smoothstep(3.,5.85,travel));
 vec2 off=(p.xy-center)*vec2(1.,-1.);
 float roll=-.19+.23*smoothstep(0.,6.,travel);
 return vec3(mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*off,dz);
}
vec4 project(vec3 p){
 return vec4(p.xy*vec2(.93,1.6533333),p.z*1.01-.18,p.z);
}
`
const shape =
  common +
  `
in vec2 uv;
uniform vec4 cell;
uniform vec3 angles;
uniform int kind;
out vec3 normal, eye, coord;
out float face;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 vessel(vec2 q){
 float a=q.x,z=q.y;
 float b=a-.28*z+.15*sin(z*.95)+.086*time;
 float l=z+.12*sin(2.*b+.91*z)+.10*sin(3.*b-1.11*z+.3)+.052*sin(6.*b-.71*z);
 float wave=sin(5.*l-.38*time)+.43*sin(8.7*l+.6*time)+.16*sin(12.13*l-1.21*time);
 float flutes=.012*sin(9.*b+1.6*l)+.009*cos(16.*b-2.7*l)+.006*sin(32.*b+2.3*l+.3*sin(6.*l));
 float swell=smoothstep(6.6,10.1,z)*smoothstep(3.55,6.35,travel);
 float r=1.+.067*sin(3.*b-z*.6)+.041*sin(2.*b+z)+.029*cos(4.*b+.3*z)+.02*sin(6.*b-2.5*l);
 r+=.076*wave+flutes+.023*sin(2.4*l-6.*time);
 r=mix(r,1.+.037*sin(3.*b-z*.6)+.045*sin(2.*b+z),.77*swell)+.38*swell;
 // The last lip is rolled, with a thin highlight where it opens.
 float rim=end-z;
 r+=.045*exp(-rim*rim*40.)-.061*exp(-rim*rim*5.);
 return vec3(mix(axis(z),axis(end),swell)+vec2(cos(a),sin(a))*r,z);
}
// Biconcave disc with a flexible rim, tilted into the flow.
vec3 disc(vec2 q){
 float s=sin(q.x),c=cos(q.x),r=cos(q.y),r2=r*r;
 float z=.5*sin(q.y)*(.207+2.003*r2-1.123*r2*r2);
 vec3 p=vec3(r*c,r*s,z+.095*r2*sin(2.*q.x+angles.z)+.037*r2*r*cos(3.*q.x+2.1*time));
 p.xy*=vec2(1.025,.97);
 p.yz=rot(angles.x)*p.yz;p.xz=rot(angles.y)*p.xz;p.xy=rot(angles.z)*p.xy;
 return p*cell.w+cell.xyz;
}
vec3 pos(vec2 q){return camera(kind==0?vessel(q):disc(q));}
void main(){
 eye=pos(uv);
 vec2 d=vec2(.002,0.);
 vec3 da=pos(uv+d.xy)-pos(uv-d.xy);
 vec3 dz=pos(uv+d.yx)-pos(uv-d.yx);
 normal=normalize(cross(da,dz));
 coord=vec3(cos(uv.x),sin(uv.x),uv.y);
 face=kind==0?0.:cos(uv.y);
 gl_Position=project(eye);
}
`
const light =
  common +
  `
uniform int kind;
in vec3 normal,eye,coord;
in float face;
out vec4 color;
float noise(vec2 p){
 vec2 f=fract(p);f=f*f*(3.-2.*f);
 vec2 i=floor(p);
 vec4 h=i.x+127.1*i.y+vec4(0.,1.,127.1,128.1);
 vec4 v=fract(h*.1031);v*=v+33.33;v=fract(v*(v+v));
 vec2 m=mix(v.xz,v.yw,f.x);
 return mix(m.x,m.y,f.y);
}
float lobe(float x,float s){return exp(-x*x*s);}
void main(){
 vec3 N=normalize(normal),V=normalize(-eye);
 if(dot(V,N)<0.)N=-N;
 float fres=1.-clamp(dot(N,V),0.,1.);
 vec3 L=normalize(vec3(-.72,.62,-.51));
 vec3 back=normalize(vec3(.8,-.52,.23));
 vec3 R=reflect(-V,N);
 vec3 col;
 if(kind==0){
   float z=coord.z,d=end-z;
   vec2 xy=normalize(coord.xy);
   float a=atan(xy.y,xy.x);
   float b=a-.29*z+.10*sin(.8*z)+.028*sin(2.*z+3.*a);
   float folds=z+.10*sin(3.*a-1.3*z)+.09*sin(2.*a)+.022*sin(7.*a-z);
   vec2 grid=vec2(39.7887*b,folds*3.);
   float n=noise(grid)+.46*noise(grid*2.7)+.21*noise(grid*6.8);
   float cut=sin(34.*b+.84*folds+.94*n)+.55*sin(63.*b-3.*folds+1.33*n);
   float glow=pow(abs(dot(xy,normalize(vec2(.89,.61)))),3.);
   float facing=.5+.5*dot(L,N);
   float ridge=pow(1.-abs(sin(72.*b-2.*folds+1.25*n)),3.);
   float base=.56+.49*facing+.17*cut+.18*n+.13*ridge;
   float scatter=(.46+.33*sin(4.5*folds-.51*time)+.24*sin(8.1*folds+2.*a)+.33*glow);
   float gloss=pow(max(0.,dot(R,L)),19.)+.64*pow(max(0.,dot(R,back)),13.);
   float streak=lobe(R.x+R.y*.41+.14-.07*n,410.)*smoothstep(.2,.8,abs(R.y));
   float nearLip=exp(-d*1.52);
   float band=lobe(d-.03,156.)+.37*lobe(d-.15,820.);
   float tint=(.46+.49*glow+.21*scatter);
   float fog=1./(1.+.083*eye.z*eye.z);
   float fiber=.52+.57*n;
   col=vec3(.112,.007,.043);
   col+=vec3(.43,.025,.060)*max(.0,base*.69+.41*scatter-.29)*tint;
   col+=vec3(.29,.057,.038)*fres*fres*tint;
   col+=vec3(.93,.34,.23)*(.65*gloss+.31*streak)*fiber;
   col*=mix(.32,1.,fog)*(.76+.24*glow);
   col+=vec3(.76,.075,.053)*(.066+.068*glow)*exp(-.51*eye.z);
   float rimlight=pow(abs(dot(xy,normalize(vec2(.78,.65)))),5.);
   float hot=(.26+.73*rimlight);
   float thread=b*285.+11.*sin(4.*b-z)+3.*sin(15.*a+z)+.67*noise(vec2(b*153.,z*10.));
   float silk=max(0.,sin(thread)*.7+sin(thread*1.77+5.*folds)*.35);
   float edge=pow(silk,3.)*max(0.,1.-fwidth(thread)*.14);
   float front=pow(fres,2.)*.26+nearLip;
   col+=vec3(.77,.24,.14)*edge*(.25+.75*glow)*(.67+front);
   col+=vec3(1.,.19,.084)*(.43+hot*.49)*nearLip*(.58+.42*fiber);
   col+=vec3(.36,.097,.022)*exp(-d*.67)*hot;
   col+=vec3(1.,.6,.38)*band*(.28+.67*hot);
   col*=1.-.24*smoothstep(.86,1.34,length(eye.xy/eye.z));
 }else{
   float matte=.5+.5*dot(N,L);
   float backlit=.5+.5*dot(N,back);
   float rim=pow(fres,2.7);
   float spec=pow(max(0.,dot(R,L)),32.)+.72*pow(max(0.,dot(R,back)),39.);
   float dimple=smoothstep(.05,.70,face);
   col=mix(vec3(.16,.003,.026),vec3(.83,.025,.082),(.25+.75*matte)*(.44+.56*dimple));
   col+=vec3(.38,.057,.031)*pow(backlit,3.)*dimple;
   col+=vec3(.87,.41,.26)*rim+vec3(1.,.72,.55)*1.2*spec;
   col+=vec3(.17,.032,.016)*lobe(face-.64,65.)*(.46+matte);
   col+=vec3(.26,.021,.017)*pow(matte,4.);
   col*=mix(.37,.91,1./(1.+.055*eye.z*eye.z));
 }
 col.r=col.r<.74?col.r:.74+.26*(1.-exp(-3.17*(col.r-.74)));
 color=vec4(col,1.);
}
`
const motes =
  common +
  `
in vec4 mote;
out float opacity;
void main(){
 float a=mote.x+.21*time+.18*sin(2.4*mote.z-.6*time);
 float z=mote.z+time*.18;
 vec2 p=axis(z)+mote.y*vec2(cos(a),sin(a));
 vec3 eye=camera(vec3(p,z));
 gl_Position=project(eye);
 gl_PointSize=clamp((1.52+7.*mote.w)/eye.z,.7,24.);
 opacity=(.19+1.02*mote.w)*(1.-smoothstep(6.6,8.35,travel))*smoothstep(.2,.82,eye.z)*(1.-smoothstep(3.,7.,eye.z));
}
`
const point =
  common +
  `
in float opacity;
out vec4 color;
void main(){
 float lum=1.-smoothstep(0.,.49,length(gl_PointCoord-.5));
 color=vec4(vec3(1.,.58,.36)*lum*opacity,lum*opacity);
}
`
const screen =
  common +
  `
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}
`
const finish =
  common +
  `
in vec2 uv;
uniform sampler2D source;
out vec4 color;
void main(){
 vec2 screen=(uv-.5)*vec2(1.77778,1.);
 float radius=length(screen);
 float focus=.9+5.4*smoothstep(.44,1.03,radius);
 vec4 value=texture(source,uv)*2.;
 vec3 halo=vec3(0.);
 for(int j=0;j<16;j++){
   float f=float(j)+.5;
   vec2 v=vec2(cos(2.4*f),sin(2.4*f))*sqrt(f/16.)/vec2(1920.,1080.);
   value+=texture(source,uv+v*focus);
   vec3 p=texture(source,uv+v*23.).rgb;
   halo+=max(vec3(.0),p-vec3(.72,.18,.11));
 }
 value/=18.;
 value.rgb+=halo*.023;
 color=value;
}
`
function init() {
  const cv = surface(W, H),
    gl = cv.getContext("webgl2", {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
    })
  if (!gl) throw Error("WebGL 2 is required for the vessel interior. Use the paired movie for playback.")
  function program(vert, frag) {
    const shader = (type, source) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, source)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      return s
    }
    const p = gl.createProgram()
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vert))
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    const loc = (name) => gl.getUniformLocation(p, name)
    return {
      p,
      loc,
      use(t, d) {
        gl.useProgram(p)
        gl.uniform1f(loc("time"), t)
        gl.uniform1f(loc("travel"), d)
      },
    }
  }
  const body = program(shape, light),
    dust = program(motes, point),
    post = program(screen, finish)
  function vertices(p, name, w, data) {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    const attr = gl.getAttribLocation(p.p, name)
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr, w, gl.FLOAT, false, 0, 0)
    return vao
  }
  function mesh(cols, rows, y0, y1) {
    const data = [],
      idx = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        data.push((TAU * i) / cols, y0 + ((y1 - y0) * j) / rows)
        if (i === cols || j === rows) continue
        const a = j * (cols + 1) + i,
          b = a + cols + 1
        idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    const vao = vertices(body, "uv", 2, data)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW)
    return () => {
      gl.bindVertexArray(vao)
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0)
    }
  }
  const wall = mesh(400, 264, 0, 10.1),
    cell = mesh(72, 40, -1.5702, 1.5702)
  const rand = rng(754)
  const grain = vertices(
    dust,
    "mote",
    4,
    Array.from({ length: 3072 }, () => [TAU * rand(), 0.32 + 0.62 * rand(), 10 * rand(), rand() ** 3]).flat(),
  )
  const fb = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H)
  for (const h of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, h, gl.CLAMP_TO_EDGE)
  for (const h of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, h, gl.LINEAR)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer())
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H)
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.RENDERBUFFER,
    gl.getParameter(gl.RENDERBUFFER_BINDING),
  )
  // Material, size and roll remain attached to each cell as it drifts.
  const cells = [
    [1.71, 3.54, 0.56, 0.135, 0.32, 0.61, -0.3],
    [2.43, 0.16, 0.61, 0.103, 0.58, 0.17, -0.76],
    [2.78, 1.86, 0.42, 0.092, 0.13, 0.83, 0.21],
    [3.23, 5.34, 0.66, 0.122, 0.98, -0.25, -1.12],
    [3.65, 2.88, 0.62, 0.148, 0.36, -0.43, -0.21],
    [4.12, 0.51, 0.55, 0.115, 0.61, 0.21, 0.36],
    [4.52, 4.52, 0.62, 0.087, 0.73, 0.02, 0.67],
    [4.79, 3.86, 0.59, 0.071, 0.32, 0.78, -0.76],
    [4.98, 2.12, 0.72, 0.126, 0.22, 0.52, 0.62],
    [5.23, 5.63, 0.66, 0.155, 0.31, 0.33, -0.46],
    [5.82, 0.38, 0.73, 0.089, 0.42, 0.97, 1.12],
    [6.02, 3.19, 0.74, 0.116, 0.68, 0.46, -0.6],
    [6.9, 1.98, 0.6, 0.076, -0.37, 0.85, 0.55],
    [7.43, 4.89, 0.71, 0.12, 0.17, -0.57, 0.28],
  ]
  const { cos, sin, max } = Math
  return (t) => {
    const d = 4.03 * t + 3.61 * max(0, t - 0.7) ** 2
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.enable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    body.use(t, d)
    gl.uniform1i(body.loc("kind"), 0)
    wall()
    gl.uniform1i(body.loc("kind"), 1)
    for (const [z0, a, r, size, rx, ry, rz] of cells) {
      const z = z0 + 0.47 * t
      if (z < d + 0.06) continue
      const angle = a + 0.25 * (t - 0.6) + 0.14 * sin(z + t)
      const x = 0.15 * sin(0.93 * z + 0.75) + 0.094 * sin(1.37 * z - 1) + r * cos(angle)
      const y = 0.105 * cos(0.73 * z + 0.3) - 0.065 * cos(1.68 * z + 0.7) + r * sin(angle)
      gl.uniform4f(body.loc("cell"), x, y, z, size)
      gl.uniform3f(
        body.loc("angles"),
        rx + 0.94 * cos(a) * (t - 0.64),
        ry + 0.86 * sin(z) * (t - 0.64),
        rz + 0.58 * t,
      )
      cell()
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    gl.depthMask(false)
    dust.use(t, d)
    gl.bindVertexArray(grain)
    gl.drawArrays(gl.POINTS, 0, 3072)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
    post.use(t, d)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return cv
  }
}
let render
export function passage(g, t) {
  render ??= init()
  const dt = t - 22.83
  const view = render(dt)
  local(g, 1 - e(t, 24.39, 24.6), () => {
    if (dt < 0.4) {
      const span = Math.max(0, dt)
      const cut = 820 * span + 4880 * span ** 1.89
      g.beginPath()
      g.arc(960, 540, 95 + 1.39 * cut, 0, TAU)
      g.clip()
    }
    g.drawImage(view, 0, 0)
  })
}
