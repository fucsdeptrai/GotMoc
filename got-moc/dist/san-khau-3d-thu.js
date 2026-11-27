"use strict";

// Bản thử cục bộ: mỗi đôi là lưới tam giác WebGL được dựng từ biên dạng đế và quai.
const models = [
  {name: "Wabi", slug: "wabi", concept: "Wabi-Sabi", wood: [.39,.22,.12], upper: [.85,.78,.66], heel: .18, style: "lattice"},
  {name: "Sabi", slug: "sabi", concept: "Wabi-Sabi", wood: [.72,.57,.41], upper: [.17,.29,.45], heel: .12, style: "denim"},
  {name: "Uy Linh Mộc", slug: "uy-linh-moc", concept: "Dấu Ấn Nam Phương", wood: [.36,.20,.11], upper: [.88,.82,.69], heel: .17, style: "silk"},
  {name: "Uyển Mộc", slug: "uyen-moc", concept: "Dấu Ấn Nam Phương", wood: [.79,.70,.56], upper: [.73,.68,.76], heel: .14, style: "pearl"},
  {name: "Re:Play", slug: "re-play", concept: "Mộc Re:Play", wood: [.60,.36,.20], upper: [.20,.15,.14], heel: .23, style: "belt"}
];

const plus = (a, b) => a.map((value, i) => value + b[i]);
const minus = (a, b) => a.map((value, i) => value - b[i]);
const times = (a, k) => a.map(value => value * k);
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = a => times(a, 1 / (Math.hypot(...a) || 1));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const podiumHeight = .23;
const podiumRadius = 1.66;
const modelRadius = 1.02;
const turnStep = TAU / models.length;
const orbitStartDistance = 1.80;

function triangle(mesh, a, b, c, color) {
  const normal = unit(cross(minus(b,a), minus(c,a)));
  for (const point of [a,b,c]) {
    mesh.push(...point, ...normal, ...(typeof color === "function" ? color(point) : color));
  }
}

function quad(mesh,a,b,c,d,color) {
  triangle(mesh,a,b,c,color);
  triangle(mesh,a,c,d,color);
}

function cylinder(radius, bottom, top, color) {
  const mesh = [];
  for (let i = 0; i < 64; i++) {
    const a = i * TAU / 64, b = (i+1) * TAU / 64;
    const p = y => [Math.cos(a)*radius,y,Math.sin(a)*radius];
    const q = y => [Math.cos(b)*radius,y,Math.sin(b)*radius];
    quad(mesh,p(bottom),p(top),q(top),q(bottom),color);
    triangle(mesh,[0,top,0],q(top),p(top),color);
  }
  return mesh;
}

function deckInlays() {
  const mesh = [];
  const point = (angle, r) => [Math.sin(angle)*r,podiumHeight+.004,Math.cos(angle)*r];
  for (let i=0; i<models.length; i++) {
    for (let j=0; j<12; j++) {
      const a=i*turnStep-.24+j*.04, b=a+.04;
      quad(mesh,point(a,1.55),point(a,1.57),point(b,1.57),point(b,1.55),[.61,.36,.17]);
    }
  }
  return mesh;
}

function pair(model) {
  const mesh = [];
  const arch = model.style === "lattice" ? .074 : model.style === "pearl" ? .032 : .011;
  const soleTop = t => lerp(model.heel,.057,Math.min(1,t*1.29)) + .014*t**7;
  const soleBottom = t => arch*Math.exp(-((t-.49)**2)/.023);
  const grain = point => {
    const wave = .09*Math.sin(point[1]*360 + Math.sin(point[2]*20)*1.5)
      + .045*Math.sin(point[1]*710 + point[0]*35 + point[2]*16);
    return times(model.wood, 1 + wave);
  };

  for (const center of [-.132,.132]) {
    const loops = [];
    for (let i = 0; i <= 36; i++) {
      const t = i/36, z = lerp(-.345,.345,t);
      const width = .026 + Math.sin(Math.PI*t)**.46 * (.055 + .041*t);
      const lower = soleBottom(t), upper = soleTop(t);
      const loop = [];
      for (let j = 0; j < 24; j++) {
        const angle = j*TAU/24, s = Math.sin(angle), c = Math.cos(angle);
        loop.push([
          center + Math.sign(c)*Math.abs(c)**.65*width,
          (lower+upper)/2 + Math.sign(s)*Math.abs(s)**.43*(upper-lower)/2,
          z
        ]);
      }
      loops.push(loop);
    }
    for (let i = 0; i < loops.length; i++) {
      for (let j = 0; j < 24; j++) {
        const k = (j+1)%24;
        if (i < loops.length-1) quad(mesh,loops[i][j],loops[i][k],loops[i+1][k],loops[i+1][j],grain);
        if (i === 0 || i === loops.length-1) {
          const t = i === 0 ? 0 : 1;
          const mid = [center,soleTop(t)/2,lerp(-.345,.345,t)];
          const [a,b] = i === 0 ? [k,j] : [j,k];
          triangle(mesh,mid,loops[i][a],loops[i][b],grain);
        }
      }
    }

    const strapPoint = (angle, z) => [
      center - Math.cos(angle)*.117, soleTop((z+.345)/.69) + .01 + Math.sin(angle)*.135, z
    ];
    function strapBand(line, width, color) {
      for (let j = 0; j < 24; j++) {
        const a = Math.PI*j/24, b = Math.PI*(j+1)/24;
        const front = angle => strapPoint(angle,line(angle)-width/2);
        const back = angle => strapPoint(angle,line(angle)+width/2);
        quad(mesh,front(a),back(a),back(b),front(b),color);
      }
    }
    if (model.style === "lattice") {
      strapBand(() => .070,.026,model.upper);
      strapBand(() => .215,.022,model.upper);
      for (const phase of [-.75,0,.75]) {
        strapBand(angle => .141 + Math.sin(angle*2.6+phase)*.069,.015,model.upper);
      }
    } else {
      strapBand(angle => .136 + Math.sin(angle)*.022,.153,model.upper);
      const edging = model.style === "denim" ? [.67,.50,.33] : [.56,.42,.30];
      strapBand(angle => .204 + Math.sin(angle)*.025,.010,edging);
    }

    if (model.style === "belt" || model.style === "pearl") {
      const metal = model.style === "belt" ? [.75,.63,.44] : [.9,.83,.8];
      for (const x of [-.050,0,.050]) {
        const y = soleTop(.70)+.158 - Math.abs(x)*.22;
        const z = .158;
        const r = model.style === "belt" ? .022 : .013;
        const crown = [center+x,y+.013,z];
        const corners = [[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b]) => [center+x+a*r,y,z+b*r]);
        for (let i=0;i<4;i++) triangle(mesh,crown,corners[i],corners[(i+1)%4],metal);
      }
    }
  }
  return mesh;
}

const canvas = document.getElementById("stage");
const previous = document.getElementById("previous");
const next = document.getElementById("next");
const inspectButton = document.getElementById("inspect-model");
const overviewButton = document.getElementById("overview-view");
const gl = canvas.getContext("webgl", {antialias:true, alpha:false, stencil:true});

if (!gl) {
  document.getElementById("stage-error").hidden = false;
  previous.disabled = next.disabled = true;
} else {
  startStage();
}

function startStage() {
  const vertexSource = `
    attribute vec3 point, normal, color;
    uniform vec3 camera, right, up, forward, position;
    uniform float yaw, aspect, zoom, modelScale;
    uniform mediump float shadowMode;
    varying mediump vec3 vWorld, vNormal, vColor;
    const vec3 lamp = vec3(-.45,2.25,1.05);
    vec3 turn(vec3 p) {
      float c=cos(yaw), s=sin(yaw);
      return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
    }
    void main() {
      vec3 p=turn(point*modelScale)+position;
      if (shadowMode > .5) {
        float t=(lamp.y-${podiumHeight+.003})/(lamp.y-p.y);
        p=mix(lamp,p,t);
      }
      vWorld=p; vNormal=turn(normal); vColor=color;
      vec3 relative=p-camera;
      float depth=dot(relative,forward);
      gl_Position=vec4(dot(relative,right)*zoom/aspect,dot(relative,up)*zoom,depth*1.02-.20,depth);
    }`;
  const fragmentSource = `
    precision mediump float;
    uniform mediump float shadowMode;
    uniform float focus, ground, spotCenterZ;
    varying mediump vec3 vWorld, vNormal, vColor;
    const vec3 lamp=vec3(-.45,2.25,1.05);
    void main() {
      if(shadowMode>.5) {
        if(length(vWorld.xz)>${podiumRadius-.003}) discard;
        gl_FragColor=vec4(.08,.045,.026,.42);
        return;
      }
      vec3 normal = normalize(vNormal);
      if(!gl_FrontFacing) normal=-normal;
      vec3 towards=normalize(lamp-vWorld);
      float diffuse=max(0.,dot(normal,towards));
      vec3 across=normalize(vec3(.3,.4,-.5));
      float rim=max(0.,dot(normal,across));
      float cone=smoothstep(.80,.966,dot(-towards,normalize(vec3(.45,-2.02,spotCenterZ-1.05))));
      vec3 lit=vColor*(.38+.40*focus+diffuse*(.18+.55*cone)*focus+rim*.12);
      if(ground>1.5) {
        float spotlight=1.-smoothstep(.18,.88,length(vWorld.xz-vec2(0.,spotCenterZ)));
        lit=vColor*(.53+.74*spotlight);
      } else if(ground>.5) {
        float pool=1.-smoothstep(.25,2.1,length(vWorld.xz));
        float vignette=1.-smoothstep(2.0,4.8,length(vWorld.xz));
        lit=vColor*(.32+.45*pool)*(.42+.58*vignette);
      }
      gl_FragColor=vec4(pow(max(lit,vec3(0.)),vec3(.84)),1.);
    }`;
  function shader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vertexSource));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const attr = ["point","normal","color"].map(name => gl.getAttribLocation(program,name));
  const uniforms = Object.fromEntries(
    ["camera","right","up","forward","position","yaw","aspect","zoom","shadowMode","focus","ground","modelScale","spotCenterZ"]
      .map(name => [name,gl.getUniformLocation(program,name)])
  );
  attr.forEach(value => gl.enableVertexAttribArray(value));

  function upload(mesh) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
    return {buffer, count:mesh.length/9};
  }
  function draw(mesh, pos, yaw, focus, shadow=0, ground=0, scale=1) {
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    attr.forEach((value,i) => gl.vertexAttribPointer(value,3,gl.FLOAT,false,36,i*12));
    gl.uniform3fv(uniforms.position,pos);
    gl.uniform1f(uniforms.yaw,yaw);
    gl.uniform1f(uniforms.focus,focus);
    gl.uniform1f(uniforms.shadowMode,shadow);
    gl.uniform1f(uniforms.ground,ground);
    gl.uniform1f(uniforms.modelScale,scale);
    gl.drawArrays(gl.TRIANGLES,0,mesh.count);
  }

  const geometry = models.map(model => {
    const mesh = pair(model);
    const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
    for (let i=0; i<mesh.length; i+=9) for (let axis=0; axis<3; axis++) {
      min[axis]=Math.min(min[axis],mesh[i+axis]);
      max[axis]=Math.max(max[axis],mesh[i+axis]);
    }
    return {...upload(mesh),min,max};
  });
  const floorMesh = [];
  quad(floorMesh,[-8,-.009,-8],[-8,-.009,8],[8,-.009,8],[8,-.009,-8],[.20,.128,.093]);
  const floor = upload(floorMesh);
  const inlays = upload(deckInlays());
  const base = upload(cylinder(podiumRadius-.06,0,podiumHeight-.053,[.28,.17,.11]));
  const skirt = upload(cylinder(podiumRadius,podiumHeight-.059,podiumHeight,[.55,.35,.20]));
  const deck = upload(cylinder(podiumRadius-.006,podiumHeight-.004,podiumHeight+.002,[.83,.69,.51]));
  const displayHeight = podiumHeight+.003;
  const closePose = {p:[0,displayHeight,0],yaw:0,light:1,scale:1.35};
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let selected = 0, currentStep = 0, targetStep = 0, platterYaw = 0, active = null;
  let closeView = false, orbitYaw = 0, orbitPitch = .24, orbitDistance = orbitStartDistance, orbitDrag = null;
  const modelName = document.getElementById("model-name");
  const modelConcept = document.getElementById("model-concept");
  const modelLink = document.getElementById("model-link");
  const viewHelp = document.getElementById("view-help");

  function modelPose(index) {
    const angle = index * turnStep + platterYaw;
    const front = ((1+Math.cos(angle))/2)**4;
    return {
      p:[Math.sin(angle)*modelRadius,displayHeight,Math.cos(angle)*modelRadius],
      yaw:angle,
      light:lerp(.30,1,front),
      scale:lerp(.87,1.35,front)
    };
  }

  function positionInspectButton(camera,forward,right,up,zoom,aspect) {
    inspectButton.hidden = closeView || Boolean(active);
    if (inspectButton.hidden) return;
    const {min,max} = geometry[selected];
    const pose = modelPose(selected);
    let left=100, rightEdge=0, top=100, bottom=0;
    for (const x of [min[0],max[0]]) for (const y of [min[1],max[1]]) for (const z of [min[2],max[2]]) {
      const relative=minus(plus(times([x,y,z],pose.scale),pose.p),camera);
      const depth=dot(relative,forward);
      const screenX=50*(1+dot(relative,right)*zoom/aspect/depth);
      const screenY=50*(1-dot(relative,up)*zoom/depth);
      left=Math.min(left,screenX);
      rightEdge=Math.max(rightEdge,screenX);
      top=Math.min(top,screenY);
      bottom=Math.max(bottom,screenY);
    }
    Object.assign(inspectButton.style,{
      left:left-1+"%",top:top-1+"%",width:rightEdge-left+2+"%",height:bottom-top+2+"%"
    });
  }

  function render() {
    const ratio = Math.min(window.devicePixelRatio||1,2);
    const w = Math.max(1,Math.round(canvas.clientWidth*ratio));
    const h = Math.max(1,Math.round(canvas.clientHeight*ratio));
    if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
    gl.viewport(0,0,w,h);
    const aim = closeView ? [0,.42,0] : [0,.28,0];
    const range = orbitDistance * Math.cos(orbitPitch);
    const camera = closeView
      ? [Math.sin(orbitYaw)*range, aim[1]+Math.sin(orbitPitch)*orbitDistance, Math.cos(orbitYaw)*range]
      : [0,2.44,4.55];
    const forward = unit(minus(aim,camera));
    const right = unit(cross(forward,[0,1,0]));
    gl.uniform3fv(uniforms.camera,camera);
    gl.uniform3fv(uniforms.forward,forward);
    gl.uniform3fv(uniforms.right,right);
    const up = cross(right,forward);
    const aspect = w/h;
    const zoom = closeView ? Math.min(2.58,2.65*aspect) : Math.min(3.75,2.43*aspect);
    gl.uniform3fv(uniforms.up,up);
    gl.uniform1f(uniforms.aspect,aspect);
    gl.uniform1f(uniforms.zoom,zoom);
    gl.uniform1f(uniforms.spotCenterZ,closeView ? 0 : modelRadius);
    positionInspectButton(camera,forward,right,up,zoom,aspect);
    gl.clearColor(.117,.077,.058,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    draw(floor,[0,0,0],0,1,0,1);
    draw(base,[0,0,0],0,.70);
    draw(skirt,[0,0,0],platterYaw,.8);
    draw(deck,[0,0,0],platterYaw,1,0,2);
    if (!closeView) draw(inlays,[0,0,0],platterYaw,.82);
    const poses = closeView
      ? [[geometry[selected],closePose]]
      : geometry.map((mesh,index)=>[mesh,modelPose(index)]);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL,0,255);
    gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR);
    gl.depthMask(false);
    poses.forEach(([mesh,pose])=>draw(mesh,pose.p,pose.yaw,pose.light,1,0,pose.scale));
    gl.depthMask(true);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.BLEND);
    poses.forEach(([mesh,pose])=>draw(mesh,pose.p,pose.yaw,pose.light,0,0,pose.scale));
  }

  function setCloseView(open) {
    closeView = open;
    orbitYaw = 0;
    orbitPitch = .24;
    orbitDistance = orbitStartDistance;
    orbitDrag = null;
    canvas.classList.toggle("is-orbiting",open);
    canvas.tabIndex = open ? 0 : -1;
    overviewButton.hidden = !open;
    viewHelp.textContent = open
      ? "Kéo để xoay 360°. Cuộn để chỉnh độ phóng đại hoặc dùng các phím mũi tên để xoay."
      : "Phom 3D minh họa dựa trên ảnh sản phẩm.";
    render();
  }

  function orbit(yawDelta,pitchDelta) {
    orbitYaw = (orbitYaw + yawDelta) % TAU;
    orbitPitch = Math.max(-.12,Math.min(1.06,orbitPitch + pitchDelta));
    render();
  }

  function updateLabel(index) {
    const model = models[index];
    modelName.textContent=model.name;
    modelConcept.textContent=model.concept;
    inspectButton.setAttribute("aria-label","Xem "+model.name+" 360 độ");
    modelLink.textContent="Xem ảnh "+model.name;
    modelLink.href="index.html#/"+model.slug;
  }
  const smooth = t => { t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
  function completeTurn(step) {
    currentStep=step;
    platterYaw=-step*turnStep;
    selected=((step%models.length)+models.length)%models.length;
    updateLabel(selected);
  }
  function advance() {
    if (active || currentStep===targetStep) return;
    if (motion.matches) {
      completeTurn(targetStep);
      render();
      return;
    }
    const nextStep=currentStep+Math.sign(targetStep-currentStep);
    active={start:performance.now(),from:platterYaw,step:nextStep};
    inspectButton.hidden=true;
    requestAnimationFrame(step);
  }
  function step(now) {
    const {start,from,step:nextStep}=active;
    const t=Math.max(0,Math.min(1,(now-start)/680));
    platterYaw=lerp(from,-nextStep*turnStep,smooth(t));
    if (t<1) requestAnimationFrame(step);
    else {
      completeTurn(nextStep);
      active=null;
      advance();
    }
    render();
  }
  function cycle(delta) {
    if (closeView) setCloseView(false);
    targetStep+=delta;
    advance();
  }

  inspectButton.addEventListener("click",()=> {
    if (active) return;
    setCloseView(true);
    canvas.focus({preventScroll:true});
  });
  overviewButton.addEventListener("click",()=> {
    setCloseView(false);
    inspectButton.focus({preventScroll:true});
  });
  canvas.addEventListener("pointerdown",event => {
    if (!closeView || !event.isPrimary || event.button!==0) return;
    orbitDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove",event => {
    if (event.pointerId!==orbitDrag?.id) return;
    orbit((orbitDrag.x-event.clientX)*.012,(event.clientY-orbitDrag.y)*.008);
    orbitDrag.x=event.clientX;
    orbitDrag.y=event.clientY;
  });
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
    canvas.addEventListener(type,event => { if (event.pointerId===orbitDrag?.id) orbitDrag=null; });
  }
  canvas.addEventListener("wheel",event => {
    if (!closeView) return;
    event.preventDefault();
    orbitDistance=Math.max(1.48,Math.min(2.70,orbitDistance+event.deltaY*.002));
    render();
  },{passive:false});
  canvas.addEventListener("keydown",event => {
    if (!closeView) return;
    switch (event.key) {
      case "ArrowLeft": orbit(.2,0); break;
      case "ArrowRight": orbit(-.2,0); break;
      case "ArrowUp": orbit(0,.10); break;
      case "ArrowDown": orbit(0,-.10); break;
      case "Escape":
        setCloseView(false);
        inspectButton.focus({preventScroll:true});
        break;
      default: return;
    }
    event.preventDefault();
  });
  previous.addEventListener("click",()=>cycle(-1));
  next.addEventListener("click",()=>cycle(1));
  document.getElementById("selectors").addEventListener("keydown",event => {
    if (event.key!=="ArrowLeft" && event.key!=="ArrowRight") return;
    event.preventDefault();
    cycle(event.key==="ArrowLeft"?-1:1);
  });
  window.addEventListener("resize",render);
  updateLabel(selected);
  render();
}
