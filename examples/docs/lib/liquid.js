function sculpt(d) {
  // Solve a membrane for each lobe, pinned to the original bezier boundary.
  const n = 384,
    can = document.createElement("canvas")
  can.width = can.height = n
  const c = can.getContext("2d")
  c.translate(52.5, 42)
  c.fill(new Path2D(d))
  const m = c.getImageData(0, 0, n, n).data,
    h = new Float32Array(n * n),
    active = []
  for (let i = 0; i < n * n; i++) if (m[4 * i + 3] > 127) active.push(i)
  for (let k = 0; k < 240; k++)
    for (let j = 0; j < active.length; j++) {
      const i = active[j]
      h[i] += 1.945 * ((h[i - 1] + h[i + 1] + h[i + n] + h[i - n] + 3.25) * 0.25 - h[i])
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      if (!h[i])
        h[i] = -Math.min(1e4, x ? Math.max(0, -h[i - 1]) + 85 : 1e4, y ? Math.max(0, -h[i - n]) + 85 : 1e4)
    }
  for (let i = n * n - 1; i >= 0; i--)
    if (h[i] < 0)
      h[i] = Math.max(
        h[i],
        i % n < n - 1 ? Math.min(0, h[i + 1]) - 85 : -1e4,
        i < n * n - n ? Math.min(0, h[i + n]) - 85 : -1e4,
      )
  for (let j = 0; j < 6; j++) {
    let a = h.slice()
    for (let i = n + 1; i < n * n - n - 1; i++)
      h[i] = (a[i - 1] + a[i + 1] + a[i - n] + a[i + n] + a[i] * 2) / 6
  }
  return h
}

let heights
function setup(gl, src, lowerOnly = false) {
  if (!gl) throw Error("WebGL2 unavailable")
  if (!heights)
    heights = [
      "M0 199V83C0 34 32 0 80 0C123 0 157 24 157 64C157 120 88 122 22 207C12 220 0 219 0 199Z",
      "M8 256C32 210 132 116 205 116C251 116 279 144 279 183C279 256 162 300 44 300C8 300 -7 285 8 256Z",
    ].map(sculpt)

  const lobes = lowerOnly ? [new Float32Array(384 * 384), heights[1]] : heights
  const pr = gl.createProgram()
  function attach(type, source) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, source)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(pr, sh)
    gl.deleteShader(sh)
  }
  attach(
    gl.VERTEX_SHADER,
    "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}",
  )
  attach(gl.FRAGMENT_SHADER, src)
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr))
  gl.useProgram(pr)
  gl.uniform1i(gl.getUniformLocation(pr, "lowerOnly"), lowerOnly ? 1 : 0)
  const data = new Uint16Array(384 * 384 * 2)
  for (let i = 0; i < data.length; i++) {
    let x = lobes[i % 2][i >> 1]
    let a = Math.min(Math.max(Math.abs(x), 0.0001), 60000),
      b = Math.floor(Math.log2(a))
    data[i] = (x < 0 ? 32768 : 0) + (b + 15) * 1024 + Math.round((a / 2 ** b - 1) * 1024)
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, 384, 384, 0, gl.RG, gl.HALF_FLOAT, data)
  for (let a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE)
  for (let a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, a, gl.LINEAR)

  return pr
}
function glass(canvas, lowerOnly = false, satellites = false) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  })
  const src = `#version 300 es
precision highp float;
uniform vec2 size;
uniform sampler2D shape;
uniform float time;
uniform bool lowerOnly;
uniform bool satellites;
uniform vec2 pull;
uniform vec4 grab;
uniform vec4 contact;
uniform vec2 wake;
out vec4 frag;
float merge(float a,float b,float k) {
 float h=max(0.,k-abs(a-b))/k;return max(a,b)+k*h*h*.25;
}
float bead(vec2 p,float radius,float tilt) {
 p.x+=tilt*p.y;
 p.y*=.87;
 return radius*radius-dot(p,p)*clamp(1.+.14*p.y/radius,.7,1.3);
}
// Follow the moving contact backwards through the liquid. Each small step
// carries nearby material with it, leaving a narrowing strand behind a drag.
vec2 flow(vec2 p) {
 // Compress the last few units of travel smoothly before reaching the canvas.
 vec2 rim=max(abs(p)-168.,vec2(0.));
 vec2 q=p+sign(p)*rim*rim*.065;
 float travel=length(grab.zw);
 if(travel>.05) {
   vec2 stepBack=grab.zw/5.;
   vec2 center=grab.xy+grab.zw;
   float radius=mix(70.,31.,smoothstep(6.,110.,travel));
   for(int i=0;i<5;i++){
     vec2 d=q-center;
     q-=stepBack*exp(-dot(d,d)/(radius*radius));
     center-=stepBack;
   }
 }
 vec2 d=q-contact.xy;
 float weight=exp(-dot(d,d)/5200.)*contact.z;
 q+=(.22*d-wake)*weight;
 if(contact.w<.85) {
   vec2 fromPress=q-grab.xy;
   float wave=(length(fromPress)-contact.w*220.)/24.;
   q-=fromPress*.35*wave*exp(-wave*wave-5.*contact.w);
 }
 return q;
}
// Small drops follow the current as individual volumes.
float satellite(vec2 p, vec2 center, float radius, float tilt) {
 vec2 d=center-grab.xy;
 vec2 offset=grab.zw*exp(-dot(d,d)/2600.);
 d=center-contact.xy;
 offset+=(wake-.18*d)*contact.z*exp(-dot(d,d)/4100.);
 center=clamp(center+offset,vec2(-190.),vec2(190.));
 return bead(p-center,radius,tilt);
}
float field(vec2 p) {
 float t=time;
 vec2 original=p;
 if(!lowerOnly)p=flow(p);
 vec2 a=p+vec2(2.6*sin(.043*p.y+t),1.9*sin(p.x*.035+t*.84));
 vec2 b=p+vec2(1.7*cos(.04*p.y-t),2.6*cos(.038*p.x+t*.72));
 a-=vec2(2.5*sin(t),-5.+4.8*cos(t))+pull*.95;
 b-=vec2(-2.*cos(t),6.-5.*cos(t))-pull*.4;
 float h1=texture(shape,a/384.+.5).r;
 float h2=texture(shape,b/384.+.5).g;
 if(lowerOnly)return h2;
 float h=merge(h1,h2,475.+3250.*smoothstep(5.,40.,pull.y));
 if(satellites){
   h=max(h,satellite(original,vec2(65.+4.*sin(.72*t),-104.+7.*cos(t*.74)),12.,.42));
   h=max(h,satellite(original,vec2(112.+2.*cos(t),-134.+4.*sin(t)),4.8,-.25));
   h=max(h,satellite(original,vec2(-170.+4.*cos(.82*t),92.+5.*sin(t)),7.,.28));
   h=max(h,satellite(original,vec2(101.+6.*cos(.7*t),140.+6.*sin(.76*t)),9.,-.31));
 }
 return h;
}
float band(float x,float w,float s){return 1.-smoothstep(w,w+s,abs(x));}
void main() {
 vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
 vec2 p=(uv-vec2(.5,.5))*size/size.y*418.;
 if(lowerOnly)p=(uv-vec2(.5))*size/size.y*224.+vec2(0.,58.);
 float h=field(p);
 if(h<=0.){frag=vec4(0.);return;}
 vec2 e=vec2(2.42,0.);
 vec2 grad=vec2(field(p+e.xy)-field(p-e.xy),field(p+e.yx)-field(p-e.yx))/4.84;
 float z=sqrt(h);
 vec3 n=normalize(vec3(-grad,2.*z));
 float t=time;
 n.xy+=.029*sin(.049*p.yx+vec2(t,-t)+z*.055)+.016*cos(.092*p.xy+vec2(-t,t)*.67);
 n=normalize(n);
 vec3 r=reflect(vec3(0.,0.,-1.),n);
 float f=pow(1.-n.z,2.4);
 float k=dot(r,normalize(vec3(-.57,-.68,.46)));
 float l=dot(r,normalize(vec3(.63,.77,-.32)));
 float caustic=band(r.y+.52*r.x+.32*sin(r.z*3.+t*.4)-.45,.04,.32);
 vec3 col=mix(vec3(.19,.001,.025),vec3(.98,.007,.062),smoothstep(-.49,1.,r.y+.28*r.x));
 col+=vec3(.48,.025,.014)*caustic;
 col*=.52+.48*smoothstep(-.3,.47,r.z+.3*sin(4.*r.y));
 col+=vec3(.87,.014,.042)*band(n.z-.38,.03,.18)*(.68+.32*r.x);
 col+=vec3(.66,.043,.066)*pow(max(0.,k),3.);
 col+=vec3(.79,.24,.21)*pow(max(0.,l),10.);
 col+=vec3(1.,.73,.65)*band(dot(r,vec3(-.44,.41,.69))-.27,.04,.039)*smoothstep(.38,.67,k);
 col+=vec3(.87,.49,.45)*band(dot(r,vec3(-.44,.41,.69))-.14,.006,.017)*smoothstep(.53,.69,k);
 col+=vec3(.95,.83,.76)*band(r.x+.28*r.y-.805,.024,.019)*smoothstep(-.08,.22,-r.z);
 col+=vec3(.78,.089,.092)*band(r.y+.35*r.x-.791,.01,.022)*smoothstep(.2,.8,l);
 col+=vec3(.93,.43,.42)*f + vec3(.82,.66,.68)*pow(max(0.,dot(r,normalize(vec3(.23,-.88,-.39)))),65.);
 if(satellites) {
   col+=vec3(.85,.23,.22)*pow(1.-n.z,1.7);
   col+=vec3(.42,.23,.21)*pow(max(0.,dot(r,normalize(vec3(-.2,-.91,-.26)))),16.);
   col+=vec3(.07,.01,.025)*smoothstep(.0,.8,n.z);
   col*=vec3(1.,.91,.94);
 } else col+=vec3(.87,.41,.13)*pow(1.-n.z,1.7);
 col+=vec3(.85,.31,.12)*band(r.y+.1*sin(r.x*4.)-.12,.012,.09)*smoothstep(.0,.85,r.z);
 frag=vec4(col,smoothstep(0.,length(grad)*(lowerOnly?224.:418.)/size.y,h));
}`
  const pr = setup(gl, src, lowerOnly)
  gl.uniform1i(gl.getUniformLocation(pr, "satellites"), satellites ? 1 : 0)
  const size = gl.getUniformLocation(pr, "size")
  const time = gl.getUniformLocation(pr, "time")
  const pull = gl.getUniformLocation(pr, "pull")
  const grab = gl.getUniformLocation(pr, "grab")
  const contact = gl.getUniformLocation(pr, "contact")
  const wake = gl.getUniformLocation(pr, "wake")
  function render(t = 0, x = 0, y = 0, motion) {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(size, canvas.width, canvas.height)
    gl.uniform1f(time, t)
    if (motion) {
      gl.uniform4f(grab, motion.startX, motion.startY, motion.dx, motion.dy)
      gl.uniform4f(contact, motion.x, motion.y, motion.hover, motion.age)
      gl.uniform2f(wake, motion.wakeX, motion.wakeY)
    }
    if (!satellites) gl.uniform2f(pull, x, y)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return render
}

export function createMark(canvas) {
  const render = glass(canvas, false, true)
  return liquidMotion(canvas, (t, motion) => render(t, 0, 0, motion), false)
}

// Both marks use a 418-unit surface. The footer projects it into a smaller
// square above the waterline and also tracks the pointer across the whole lake.
function liquidMotion(canvas, render, water) {
  const motion = {
    x: 0,
    y: 0,
    hover: 0,
    wakeX: 0,
    wakeY: 0,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    age: 2,
    leanX: 0,
    leanY: 0,
    ripples: [],
  }
  let over = false,
    held = false,
    x = 0,
    y = 0,
    vx = 0,
    vy = 0
  let downX = 0,
    downY = 0,
    previous = 0

  function point(clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    const size = water ? 600 : 418
    const scale = water ? 418 / 470 : 1
    x = (((clientX - rect.left) / rect.width) * size - size / 2) * scale
    y = (((clientY - rect.top) / rect.height) * size - (water ? 239 : 209)) * scale
    if (!over && !held) {
      motion.x = x
      motion.y = y
    }
    over = true
  }

  function press(keyboard = false) {
    if (keyboard) {
      x = 94
      y = 32
    }
    held = true
    downX = x
    downY = y
    // A drag starting in the surrounding landscape takes hold of the nearest side.
    const reach = water ? Math.min(1, 120 / Math.max(1, Math.hypot(x, y))) : 1
    motion.startX = x * reach
    motion.startY = y * reach
    motion.age = 0
  }

  function release() {
    if (!held) return
    held = false
    const { startX, startY, age } = motion
    if (water) {
      const offset = Math.tanh((startX + motion.dx) / 160) * 114
      motion.ripples.push({ x: 300 + offset, time: previous })
      if (motion.ripples.length > 3) motion.ripples.shift()
    }
    if (age > 0.35 || Math.hypot(x - downX, y - downY) > 8) return
    // A tap pushes toward the local edge, using the same height map as the shader.
    const cell = (value) => Math.max(8, Math.min(375, Math.round(value + 192)))
    const index = cell(startX) + 384 * cell(startY)
    const h = heights[0][index] > heights[1][index] ? heights[0] : heights[1]
    const nx = h[index - 8] - h[index + 8]
    const ny = h[index - 8 * 384] - h[index + 8 * 384]
    const impulse = 1220 / Math.max(100, Math.hypot(nx, ny))
    vx += nx * impulse
    vy += ny * impulse
    const limit = Math.min(1, 1420 / Math.max(1, Math.hypot(vx, vy)))
    vx *= limit
    vy *= limit
  }

  function reset() {
    over = held = false
    vx = vy = motion.dx = motion.dy = motion.hover = motion.wakeX = motion.wakeY = 0
    motion.leanX = motion.leanY = 0
    motion.ripples.length = 0
    motion.age = 2
  }

  function draw(time) {
    const dt = Math.min(0.07, time - previous)
    previous = time
    const follow = 1 - Math.exp(-19 * dt)
    motion.x += (x - motion.x) * follow
    motion.y += (y - motion.y) * follow
    motion.hover += ((over ? 1 : 0) - motion.hover) * (1 - Math.exp(-12 * dt))
    motion.wakeX = 12 * Math.tanh((x - motion.x) / 55)
    motion.wakeY = 12 * Math.tanh((y - motion.y) / 55)
    motion.age += dt
    if (water) {
      const drift = 1 - Math.exp(-6 * dt)
      motion.leanX += ((over ? 19 * Math.tanh(x / 240) : 0) - motion.leanX) * drift
      motion.leanY += ((over ? 10 * Math.tanh(y / 180) : 0) - motion.leanY) * drift
    }

    // Hold on to the original material point. Resistance builds with distance.
    const dx = x - downX,
      dy = y - downY
    const length = Math.hypot(dx, dy)
    const scale = held && length ? (118 * Math.tanh(length / 118)) / length : 0
    const stiffness = held ? 1024 : 260,
      damping = held ? 50 : 16
    for (let remaining = dt; remaining > 0; remaining -= 0.005) {
      const step = Math.min(0.005, remaining)
      vx += ((dx * scale - motion.dx) * stiffness - damping * vx) * step
      vy += ((dy * scale - motion.dy) * stiffness - damping * vy) * step
      motion.dx += vx * step
      motion.dy += vy * step
    }
    render(time, motion)
  }

  return {
    point,
    press,
    release,
    reset,
    draw,
    leave() {
      over = false
    },
    cancel() {
      held = over = false
    },
    active() {
      return held || over || motion.age < 1 || motion.hover > 0.01
    },
  }
}

export function iconWater(cv) {
  const c = cv.getContext("2d"),
    g = document.createElement("canvas")
  g.width = g.height = 830
  const draw = glass(g)
  return liquidMotion(
    cv,
    (t, motion) => {
      const { leanX, leanY, ripples } = motion
      const u = Math.sin(t * 0.83)
      const age = ripples.length ? t - ripples[ripples.length - 1].time : 4
      const kick = Math.exp(-age * 4.3) * Math.sin(age * 13)
      draw(t * 0.83, 2 * u + leanX * 0.55, -4 + 4 * Math.cos(t * 0.83) + leanY - 10 * kick, motion)
      c.setTransform(cv.width / 600, 0, 0, cv.height / 600, 0, 0)
      c.clearRect(0, 0, 600, 600)
      const x = 300 + leanX
      const y = 4 + u * 7 - 14 * kick + leanY * 0.48
      c.save()
      c.translate(x, 411)
      c.scale(1, 0.11)
      let r = c.createRadialGradient(0, 0, 2, 0, 0, 177)
      r.addColorStop(0, "#72001766")
      r.addColorStop(1, "#90002000")
      c.fillStyle = r
      c.fillRect(-180, -180, 360, 360)
      c.restore()
      for (const ripple of ripples) {
        const elapsed = t - ripple.time
        if (elapsed > 1.6) continue
        for (let j = 0; j < 3; j++) {
          let w = (elapsed - j * 0.105) / 1.22
          if (w <= 0 || w > 1) continue
          const rad = 14 + (271 - Math.abs(ripple.x - 300)) * (1 - (1 - w) ** 2)
          // Let the reflected light break into small wavelets along each crest.
          c.beginPath()
          for (let i = 0; i <= 144; i++) {
            const angle = (Math.PI * i) / 72
            const px = rad * Math.cos(angle)
            const rippleY = rad * 0.15 * Math.sin(angle)
            const wave = Math.sin(px * 0.14 + t * 2 + j) + 0.42 * Math.cos(px * 0.29 - t)
            c.lineTo(ripple.x + px, 414 + rippleY + wave * w * 2.7)
          }
          c.lineWidth = 1.6 - w
          c.strokeStyle = "rgba(255,251,228," + 0.88 * (1 - w) ** 1.5 + ")"
          c.stroke()
        }
      }
      // Hide the submerged part and mirror from the moving waterline.
      const crop = ((413 - y) * g.height) / 470
      c.save()
      c.beginPath()
      c.moveTo(0, 0)
      for (let i = 0; i <= 600; i += 3) {
        c.lineTo(i, 413 + 1.25 * Math.sin(i * 0.11 + t * 2) + 0.55 * Math.cos(i * 0.32 - t))
      }
      c.lineTo(600, 0)
      c.clip()
      c.drawImage(g, x - 235, y, 470, 470)
      c.restore()
      for (let i = 0; i < 172; i += 1) {
        let q = i / 172,
          w = (0.9 + q * 0.17) * 470,
          shift =
            (2 + q * 20) * (Math.sin(i * 0.48 + t) + 0.39 * Math.cos(i * 1.52 - t)) +
            q * 13 * Math.cos(i * 3.4) +
            14 * Math.sin(i * 0.68 - age * 19) * Math.exp(-age * 2.7)
        c.globalAlpha = 0.53 * (1 - q) ** 1.4
        c.drawImage(
          g,
          0,
          crop - ((i * 1.5 + 4 * Math.sin(i * 0.38 + t)) * g.height) / 470,
          g.width,
          3,
          x - w / 2 + shift,
          413 + i,
          w,
          1.2,
        )
      }
      c.globalAlpha = 1
    },
    true,
  )
}

export function createLiquid(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true })
  const src = `#version 300 es
precision highp float;
uniform vec2 size;
uniform sampler2D shape;
uniform float time;uniform float light;uniform vec3 loc;

out vec4 frag;
bool large;
float drop(vec2 pos,vec2 origin,float a,float b,float angle,float taper,float bend,float neck) {
 vec2 v=(pos-origin);
 float C=cos(angle),S=sin(angle);
 float ax=dot(v,vec2(C,S))/a;
 float by=dot(v,vec2(-S,C))/b;
 float x=clamp(ax,-1.,1.);
 by-=bend*(x*x-.38);
 float ratio=1.-taper*x-neck*exp(-14.*(x-.47)*(x-.47));
 return b*b*.1225*((1.-ax*ax)*ratio*ratio-by*by);
}
float field(vec2 p) {
 float t=time;
 if(large){
  // The hero uses one lobe of the mark on each edge. Its movement is time-based.
  if(gl_FragCoord.x<size.x*.5){
    vec2 a=p+vec2(2.6*sin(.043*p.y+t),1.9*sin(p.x*.035+t*.84));
    return texture(shape,(a-vec2(2.5*sin(t),-5.+4.8*cos(t)))/384.+.5).r;
  }
  vec2 b=p+vec2(1.7*cos(.04*p.y-t),2.6*cos(.038*p.x+t*.72));
  return texture(shape,(b-vec2(-2.*cos(t),6.-5.*cos(t)))/384.+.5).g;
 }
 float h=-10000.;
 vec2 xy=gl_FragCoord.x<size.x*.5 ? (mat2(0.91021,0.41414,-0.41414,0.91021)*p-vec2(216.00,-93.00))/0.35+vec2(720.00,397.00) : (mat2(0.91021,0.41414,-0.41414,0.91021)*p+vec2(312.00,-8.00))/0.35+vec2(720.00,397.00);
 // The two small drops drift independently.
 float sec=t-1.55;

 float b=(sec-.48)*.62;
 float r=sec*.49;
 vec2 wake=vec2(5.6*sin(b),-8.6*sin(b*.86)+1.5*sin(b*1.72));
 vec2 rise=vec2(-4.4*sin(r)+1.4*sin(1.46*r),7.6*sin(r*1.12));
 float m=1.+.018*sin(r-.35);
 h=max(h,drop(xy,vec2(339.,641.)+wake,13.,8.,-.64+.056*sin(b-.42),.18,.12,0.));
 h=max(h,drop(xy,vec2(1199.,212.)+rise,51.*m,31./m,-.92-.04*sin(r+.48),.50,.50+.019*sin(r),.04));
 return h;
}
float band(float x,float w,float s){return 1.-smoothstep(w,w+s,abs(x));}
void main() {
 vec2 uv=gl_FragCoord.xy/size;uv.y=1.-uv.y;
 bool narrow=loc.z<0.;
 bool left=uv.x<.5;
 // Keep each large silhouette continuous across its entire side.
 // Only sample the small drop in a box around its projected position.
 vec2 anchor=left?vec2(339.,641.):vec2(1199.,212.);
 vec2 nearDrop=(uv*vec2(1440.,794.)-anchor);
 if(narrow){
   nearDrop=(uv*loc.xy-(left?vec2(.21*loc.x,loc.y-99.):vec2(.78*loc.x,156.)))*clamp(2.58*390./loc.x,2.48,2.88);
 }else if(loc.x>1680.){
   float world=794.*loc.x/loc.y;
   nearDrop.x=720.+(uv.x-.5)*world+(left?1.:-1.)*min(250.,(world-1440.)*.285)-anchor.x;
 }
 large=length(nearDrop)>(left?61.:99.);
 vec2 plane=uv*vec2(1440.,794.);
 if(narrow){
  vec2 css=uv*loc.xy;
  float spacing=clamp(2.58*390./loc.x,2.48,2.88);
  if(left&&large)plane=vec2(0.,377.)+(css-vec2(0.,149.))*spacing;
  if(!left&&large)plane=vec2(1440.,558.)+(css-vec2(loc.x,loc.y-84.))*spacing;
  if(left&&!large)plane=vec2(339.,641.)+(css-vec2(.21*loc.x,loc.y-99.))*spacing;
  if(!left&&!large)plane=vec2(1199.,212.)+(css-vec2(.78*loc.x,156.))*spacing;
 }
 if(!narrow && loc.x>1680.){
   float world=794.*loc.x/loc.y;
   float more=max(0.,world-1440.);
   if(large){
    vec2 pivot=left?vec2(0.,525.):vec2(1440.,595.);
    float reach=min(135.,more*.16);
    plane.x=left?uv.x*world-reach:1440.-(1.-uv.x)*world+reach;
    plane=pivot+(plane-pivot)/(1.+min(more*.00032,.18));
   }else{
    plane.x=720.+(uv.x-.5)*world+(left?1.:-1.)*min(250.,more*.285);
   }
 }
 if(!left && large){
   float d=clamp((1440.-plane.x)/350.,-.45,1.3);
   plane.y=558.+(plane.y-558.)*(1.11-.22*d)+48.*d*d-22.*sin(4.1*d)+8.;
   plane.x+=.12*(plane.y-558.);
 }
 vec2 p=(plane-vec2(720.,397.))*.35;
 vec3 bg;
   if(uv.x<.5) p=mat2(0.91021,-0.41414,0.41414,0.91021)*(p+vec2(216.00,-93.00));else p=mat2(0.91021,-0.41414,0.41414,0.91021)*(p-vec2(312.00,-8.00));
   if(light<.5)bg=vec3(.076,.047,.061)+vec3(.245,.014,.052)*smoothstep(.15,.55,abs(uv.x-.5))*(1.-abs(uv.y-.52)*1.58);else bg=vec3(1.,.977,.986)-vec3(.0,.108,.103)*smoothstep(.2,.6,abs(uv.x-.5))*(1.-abs(uv.y-.52));

 float h=field(p);
 if(h<=0.){frag=vec4(bg,1.);return;}
 vec2 e=vec2(large?2.42:.46,0.);
 vec2 grad=vec2(field(p+e.xy)-field(p-e.xy),field(p+e.yx)-field(p-e.yx))/(2.*e.x);
 float z=sqrt(h);
 vec3 n=normalize(vec3(-grad,2.*z));
 float t=time;

 n.xy+=.029*sin(.049*p.yx+vec2(t,-t)+z*.055)+.016*cos(.092*p.xy+vec2(-t,t)*.67);
 n=normalize(n);
 vec3 r=reflect(vec3(0.,0.,-1.),n);
 float f=pow(1.-n.z,2.4);
 float k=dot(r,normalize(vec3(-.57,-.68,.46)));
 float l=dot(r,normalize(vec3(.63,.77,-.32)));
 float caustic=band(r.y+.52*r.x+.32*sin(r.z*3.+t*.4)-.45,.04,.32);
 vec3 col=mix(vec3(.19,.001,.025),vec3(.98,.007,.062),smoothstep(-.49,1.,r.y+.28*r.x));
 col+=vec3(.48,.025,.014)*caustic;
 col*=.52+.48*smoothstep(-.3,.47,r.z+.3*sin(4.*r.y));
 col+=vec3(.87,.014,.042)*band(n.z-.38,.03,.18)*(.68+.32*r.x);
 col+=vec3(.66,.043,.066)*pow(max(0.,k),3.);
 col+=vec3(.79,.24,.21)*pow(max(0.,l),10.);
 col+=vec3(1.,.73,.65)*band(dot(r,vec3(-.44,.41,.69))-.27,.04,.039)*smoothstep(.38,.67,k);
 col+=vec3(.87,.49,.45)*band(dot(r,vec3(-.44,.41,.69))-.14,.006,.017)*smoothstep(.53,.69,k);
 col+=vec3(.95,.83,.76)*band(r.x+.28*r.y-.805,.024,.019)*smoothstep(-.08,.22,-r.z);
 col+=vec3(.78,.089,.092)*band(r.y+.35*r.x-.791,.01,.022)*smoothstep(.2,.8,l);
 col+=vec3(.93,.43,.42)*f + vec3(.82,.66,.68)*pow(max(0.,dot(r,normalize(vec3(.23,-.88,-.39)))),65.);

 if(light>.5){
 col=col*vec3(.88,.71,.83)+vec3(.097,.002,.048)*(1.-f)+.23*vec3(1.,.83,.87)*band(n.z-.56,.0,.165)*(.6-.4*r.y);
 col+=vec3(.65,.39,.45)*pow(max(0.,dot(r,normalize(vec3(-.25,.78,.67)))),10.);
 col*=.55+.45*smoothstep(.03,.24,n.z);
 }

float X=plane.x;
float Y=plane.y;
bool leftSide=left;
float depth=leftSide?X:1440.-X;
float side=leftSide?1.:-1.;
float offY=Y-(leftSide?377.:558.);
float z0=side*(offY+depth*.21)-z*1.72+40.*sin(depth*.011+offY*.003);
float level=z0/(narrow?9.:7.6);
float ds=abs(fract(level+.5)-.5);
float aa=max(.008,fwidth(level));
float st=(1.-smoothstep(aa*.26,aa*1.36,ds))*(1.-smoothstep(.26,.64,aa));
bool big=large;
if(big){
 vec3 cherry=mix(vec3(.39,.001,.076),vec3(.84,.018,.105),clamp(.24+r.y*.7+.38*r.x,.0,1.));
 vec3 base=mix(cherry,col,.34)+vec3(.09,.011,.014)*f;
 vec3 paper=mix(vec3(1.,.345,.238),vec3(1.,.893,.828),.5+.47*sin(.015*z0+.75*t));
 col=mix(base,paper,st*(light>.5?.92:.81));
}
frag=vec4(mix(bg,col,smoothstep(0.,.75*length(grad)*473./size.y,h)),1.);
}`
  const pr = setup(gl, src)
  function render(t, lt, cx, cy, compact) {
    gl.uniform1f(gl.getUniformLocation(pr, "light"), lt)
    gl.uniform3f(gl.getUniformLocation(pr, "loc"), cx, cy, compact ? -1 : 1)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(gl.getUniformLocation(pr, "size"), canvas.width, canvas.height)
    gl.uniform1f(gl.getUniformLocation(pr, "time"), t)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return render
}
export function gulf(cv, now) {
  const c = cv.getContext("2d"),
    { sin, cos, PI, pow, exp } = Math
  const tt = now * 0.21
  const extra = cv.clientWidth > 1680 ? Math.max(0, ((cv.clientWidth / cv.clientHeight) * 640 - 1440) / 2) : 0
  const sx = cv.width / (1440 + extra * 2)
  c.setTransform(sx, 0, 0, cv.height / 640, extra * sx, 0)
  const colors = (g, a) => {
    a.forEach((v, j) => g.addColorStop(j / (a.length - 1), v))
    return g
  }
  function light(x, y, r, arr) {
    c.fillStyle = colors(c.createRadialGradient(x, y, 0, x, y, r), arr)
    c.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  c.globalCompositeOperation = "source-over"
  c.fillStyle = colors(c.createLinearGradient(0, 0, 1300, 640), ["#440017", "#77001b", "#aa0724", "#520019"])
  c.fillRect(-extra - 1, 0, 1442 + extra * 2, 640)
  light(1120, 390, 682, ["#ffb165", "#ed2241", "#84001b00"])
  const surface = (x, z) => {
    let r = (x - 1100) / 409
    return (
      380 +
      z * 362 -
      215 * exp(-(((r - 0.97 + z * 0.44) / 0.56) ** 2)) * (1 - z) +
      41 * sin(4 * r + 6 * z - tt) * sin(z * 4.5) +
      46 * sin(3 * r + z * 3 + tt) +
      36 * sin(3 * r + z * 3 + 0.27) -
      88 * r * exp(-r * r) +
      134 * exp(-(((x - 404) / 384) ** 2)) +
      8 * sin(12 * r + z * 9 + tt)
    )
  }
  // The surface follows ambient time only. Replay drives the chart independently.
  const cx = 1128 + 13 * sin(1.37 * tt - 0.4)
  const drift = 256 + 0.45 * (surface(cx - 72, 0) - 380)
  const pitch = 0.047 * sin(tt - 0.55),
    size = 0.63
  const co = cos(pitch) * size,
    si = sin(pitch) * size
  let sum = 0
  function boundary(x, y) {
    const u = x - 139.5,
      v = y - 208
    const gap = surface(cx + co * u - si * v, 0) - (si * u + co * v) - drift
    sum += exp((19 - gap) / 6)
  }
  for (let i = 0; i <= 18; i++) {
    const t = i / 18,
      u = 1 - t,
      a = u * u * u,
      b = 3 * u * u * t,
      d = 3 * u * t * t,
      e = t * t * t
    boundary(279 * (a + b) + 162 * d + 44 * e, 183 * a + 256 * b + 300 * (d + e))
    if (i) boundary(44 * a + 8 * b - 7 * d + 8 * e, 300 * (a + b) + 285 * d + 256 * e)
  }
  const cy = drift - 6 * Math.log1p(sum)
  c.save()
  let seed = 221
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let j = 0; j < 620; j++) {
    let q = rnd(),
      x = rnd() * (1520 + 2 * extra) - extra,
      y = rnd() * 620,
      alpha = rnd() * 0.6
    if (x < 862 && y < 490) continue
    c.fillStyle = "rgba(255,215,179," + alpha * (0.6 + 0.4 * sin(9 * tt + q * 80)) + ")"
    c.beginPath()
    c.arc(x, y + q * 33 * sin(tt * 2 + q * 17), q * q * 1.65 + 0.14, 0, 7)
    c.fill()
  }
  light(cx, cy + 45 * size, 219 * size, ["#ffddb2", "#ff854882", "#ff553600"])
  if (!cv.jewel) {
    const g = document.createElement("canvas")
    g.width = 832
    g.height = 592
    try {
      cv.jewel = { image: g, render: glass(g, true) }
    } catch {
      const still = new Image()
      still.onload = () => {
        if (cv.isConnected && cv.jewel.image === still) gulf(cv, cv.jewel.now)
      }
      still.src = "/art/drop.webp"
      cv.jewel = { image: still }
    }
  }
  const jewel = cv.jewel
  jewel.now = now
  if (jewel.render) jewel.render(now * 0.83, 2 * sin(now * 0.83), -4 + 4 * cos(now * 0.83))
  c.save()
  c.translate(cx, cy)
  c.rotate(pitch)
  c.scale(size, size)
  const w = (224 * 832) / 592
  c.drawImage(jewel.image, -w / 2, -112, w, 224)
  c.restore()
  for (let i = 0; i < 165; i++) {
    let z = i / 164
    c.beginPath()
    for (let x = -32 - 10 * Math.ceil(extra / 10); x < 1512 + extra; x += 10) c.lineTo(x, surface(x, z))
    c.lineTo(1520 + extra, 1000)
    c.lineTo(-40 - extra, 1000)
    c.closePath()
    c.fillStyle = "rgb(" + (80 + 56 * sin(8 * z + tt)) + ",0,26)"
    c.fill()
    c.strokeStyle = colors(c.createLinearGradient(0, 0, 1490, 0), [
      "#f734463b",
      "#ff55416e",
      "#ffad8b",
      "#fff5b9",
      "#e83d37",
    ])
    c.lineWidth = 0.78 + 0.32 * cos(19 * z)
    c.stroke()
    if (i % 2 === 0)
      for (let m = 0; m < 7; m++) {
        let x = 830 + rnd() * 710 + 5 * cos(1.5 * tt + 6 * m + i),
          y = surface(x, z) - rnd() ** 3 * 108 + 5 * sin(2.2 * tt + 9 * m + i)
        let r = rnd() ** 4 * 1.55
        c.fillStyle = "#ffe9b9"
        c.fillRect(x, y, r, r)
      }
  }
  c.restore()
  c.fillStyle = colors(c.createLinearGradient(50, 0, 1010, 0), [
    "#550019a0",
    "#730021ae",
    "#74001c99",
    "#73001800",
  ])
  c.fillRect(-extra - 1, 0, 1442 + extra * 2, 640)
}
