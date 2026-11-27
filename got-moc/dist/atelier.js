/* Mô hình guốc và trình điều khiển Atelier chuyển từ loccoc/index.html. */
(function(){
var RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
/* ================= ATELIER 3D ================= */
var WOODS=[["Gỗ sáng bề mặt mờ","#D8AC77"],["Gỗ nâu tự nhiên giữ vân","#856040"],["Đế xuồng 6–7 cm","#A56B42"]],
 STRAPS=[["Gấm hoàng gia","#CBAA73",.55],["Denim tái chế viền tưa","#34516F",.92],["Da lộn cut-out","#BC9070",.96],["Dây nịt Y2K","#302B2A",.48]],
 DECOS=["Trơn","Khắc laser","Dát vàng","Khảm xà cừ"],
 S={w:0,s:0,d:0,n:""},onChange=function(){};
var st=document.getElementById("atStage");
if(st){
 function swatch(id,arr,key){var box=document.getElementById(id);
  box.innerHTML=arr.map(function(a,i){return '<button type="button" style="--c:'+a[1]+'" aria-label="'+a[0]+'" title="'+a[0]+'" aria-pressed="'+(S[key]===i)+'" data-i="'+i+'"></button>'}).join("");
  box.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;S[key]=+b.dataset.i;[].forEach.call(box.children,function(x){x.setAttribute("aria-pressed",x===b)});ui();onChange(key)})}
 swatch("swWood",WOODS,"w");swatch("swStrap",STRAPS,"s");
 var ch=document.getElementById("chDeco");
 ch.innerHTML=DECOS.map(function(d,i){return '<button type="button" aria-pressed="'+(S.d===i)+'" data-i="'+i+'">'+d+'</button>'}).join("");
 ch.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;S.d=+b.dataset.i;[].forEach.call(ch.children,function(x){x.setAttribute("aria-pressed",x===b)});ui();onChange("d")});
 var nm=document.getElementById("atName");nm.addEventListener("input",function(){S.n=nm.value.trim();ui();onChange("n")});
 function ui(){
  st.style.setProperty("--tint",STRAPS[S.s][1]);
  document.getElementById("lWood").textContent=WOODS[S.w][0];document.getElementById("lStrap").textContent=STRAPS[S.s][0];document.getElementById("lDeco").textContent=DECOS[S.d];
  document.getElementById("atSum").innerHTML=esc(WOODS[S.w][0])+" · Quai "+esc(STRAPS[S.s][0])+" · "+esc(DECOS[S.d])+(S.n?" · Khắc “"+esc(S.n)+"”":"")}
 ui();
 document.getElementById("atSend").onclick=function(){
  var form=document.getElementById("draft-form");
  form.elements.idea.value="Thiết kế từ Xưởng Thử Đồ 360°: "+document.getElementById("atSum").textContent;
  form.scrollIntoView({behavior:RM?"auto":"smooth",block:"start"});
  form.elements.idea.focus({preventScroll:true});};
 if(window.THREE)atelier();else{
  var script=document.createElement("script");
  script.src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
  script.addEventListener("load",atelier);
  script.addEventListener("error",function(){st.classList.add("nogl")});
  document.head.appendChild(script);
 }
}

function atelier(){
 var T=window.THREE,ren;
 if(!T){st.classList.add("nogl");return}
 try{ren=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"})}catch(e){st.classList.add("nogl");return}
 ren.setPixelRatio(Math.min(2,devicePixelRatio||1));ren.outputEncoding=T.sRGBEncoding;ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=.96;
 ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
 st.insertBefore(ren.domElement,st.firstChild);
 st.classList.add("ready");
 var sc=new T.Scene(),cam=new T.PerspectiveCamera(30,1,1,500),AN=ren.capabilities.getMaxAnisotropy();
 sc.add(new T.HemisphereLight(0xfff3e4,0x6b4a35,.8));
 var key=new T.DirectionalLight(0xfff0de,1.45);key.position.set(-20,40,24);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
 var kc=key.shadow.camera;kc.left=-30;kc.right=30;kc.top=30;kc.bottom=-30;kc.near=1;kc.far=140;key.shadow.bias=-.0006;sc.add(key);
 var rim=new T.DirectionalLight(0xffd6bf,.6);rim.position.set(26,16,-30);sc.add(rim);
 var gr=new T.Mesh(new T.PlaneGeometry(300,300),new T.ShadowMaterial({opacity:.2}));gr.rotation.x=-Math.PI/2;gr.receiveShadow=true;sc.add(gr);

 /* ---- hình dáng đế guốc ---- */
 var L=24,K=[[0,0],[.3,1.75],[1,2.75],[2.5,3.25],[5,3.45],[8,3.45],[11,3.6],[14,4.05],[16.5,4.35],[19,4.3],[21,3.85],[22.6,3.0],[23.5,2.0],[23.9,1.0],[24,0]];
 function sl(i){var a=K[Math.max(0,i-1)],b=K[Math.min(K.length-1,i+1)];return(b[1]-a[1])/(b[0]-a[0])}
 function hw(x){x=clamp(x,0,L);for(var i=0;i<K.length-2&&x>K[i+1][0];i++);var a=K[i],b=K[i+1],h=b[0]-a[0],t=(x-a[0])/h,t2=t*t,t3=t2*t;
  return Math.max(0,(2*t3-3*t2+1)*a[1]+(t3-2*t2+t)*sl(i)*h+(-2*t3+3*t2)*b[1]+(t3-t2)*sl(i+1)*h)}
 function th(x){var s=clamp((x-5.5)/9.5,0,1);s=s*s*(3-2*s);var tp=clamp((x-19.5)/4.5,0,1);return 1.5+4.5*(1-s)+.45*tp*tp}
 var M=110,XS=[];for(var k=0;k<=M;k++)XS.push(L*(1-Math.cos(Math.PI*k/M))/2);
 var P=[];XS.forEach(function(x){P.push([x,hw(x)])});for(k=M-1;k>0;k--)P.push([XS[k],-hw(XS[k])]);
 function geo(pos,uv,idx){var g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();g.translate(-L/2,0,0);return g}
 // thành bên
 var pos=[],uv=[],idx=[],per=0;
 for(var i=0;i<=P.length;i++){var p=P[i%P.length];if(i)per+=Math.hypot(p[0]-P[i-1][0],p[1]-P[i-1][1]);var h=th(p[0]);pos.push(p[0],0,-p[1],p[0],h,-p[1]);uv.push(per/18,.02,per/18,h/18)}
 for(i=0;i<P.length;i++){var a=i*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}
 var gSide=geo(pos,uv,idx);
 // mặt trên
 var NX=120,NY=24;pos=[];uv=[];idx=[];
 for(i=0;i<=NX;i++){var x=L*(1-Math.cos(Math.PI*i/NX))/2,w=hw(x),hh=th(x)+.012;for(var j=0;j<=NY;j++){var v=j/NY;pos.push(x,hh,-(v*2-1)*w);uv.push(x/L,v)}}
 for(i=0;i<NX;i++)for(j=0;j<NY;j++){a=i*(NY+1)+j;var b=a+NY+1;idx.push(a,b,a+1,a+1,b,b+1)}
 var gTop=geo(pos,uv,idx);
 // đáy
 var shp=new T.Shape(P.map(function(p){return new T.Vector2(p[0],p[1])}));var gBot=new T.ShapeGeometry(shp);gBot.rotateX(-Math.PI/2);gBot.translate(-L/2,.01,0);
 // quai
 var SX0=13.3,SX1=19.7,SH=3.15;
 function sp(x,an){var w=hw(x)+.07;return[x+.55*(1-Math.sin(an)),th(x)+Math.sin(an)*SH,-Math.cos(an)*w]}
 var NU=24,NV=56;pos=[];uv=[];idx=[];
 for(i=0;i<=NU;i++){x=SX0+(SX1-SX0)*i/NU;for(j=0;j<=NV;j++){var q=sp(x,Math.PI*j/NV);pos.push(q[0],q[1],q[2]);uv.push(j/NV,i/NU)}}
 for(i=0;i<NU;i++)for(j=0;j<NV;j++){a=i*(NV+1)+j;b=a+NV+1;idx.push(a,b,a+1,a+1,b,b+1)}
 var gStrap=geo(pos,uv,idx);
 function edge(x,r){var pts=[];for(var j=0;j<=40;j++){var q=sp(x,Math.PI*j/40);pts.push(new T.Vector3(q[0]-L/2,q[1],q[2]))}return new T.TubeGeometry(new T.CatmullRomCurve3(pts),80,r,8,false)}
 var gPipe=[edge(SX0+.06,.13),edge(SX1-.06,.13)];

 // Dáng xuồng nâng phần mũi và giữ đáy chạm sàn. Các quai đi theo độ cao mặt đế.
 var profile=[gSide,gTop,gStrap,gPipe[0],gPipe[1]].map(function(g){
  return {geometry:g,original:g.getAttribute("position").array.slice()};
 });
 var wedge=false;
 function updateProfile(){
  var next=S.w===2;
  if(next===wedge)return;
  wedge=next;
  profile.forEach(function(item){
   var attr=item.geometry.getAttribute("position"),input=item.original;
   for(var i=0;i<input.length;i+=3){
    var x=input[i]+L/2,y=input[i+1],height=th(x);
    var extra=next ? .65+1.75*clamp(x/L,0,1) : 0;
    attr.array[i+1]=y+extra*clamp(y/height,0,1);
   }
   attr.needsUpdate=true;
   item.geometry.computeVertexNormals();
   item.geometry.computeBoundingSphere();
  });
 }

 /* ---- texture vẽ bằng canvas ---- */
 function rnd(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
 function shade(hex,f){var n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;function m(c){return Math.round(clamp(f<1?c*f:c+(255-c)*(f-1),0,255))}return"rgb("+m(r)+","+m(g)+","+m(b)+")"}
 function lum(hex){var n=parseInt(hex.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255}
 function cv(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c}
 function wood(ctx,W,H,col,seed){
  var R=rnd(seed);ctx.fillStyle=col;ctx.fillRect(0,0,W,H);
  var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,"rgba(255,240,220,.08)");g.addColorStop(.5,"rgba(0,0,0,0)");g.addColorStop(1,"rgba(60,30,10,.1)");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(var i=0;i<170;i++){var y0=R()*H,amp=2+R()*10,fr=.002+R()*.006,ph=R()*6.28,dark=R()<.75;
   ctx.strokeStyle=dark?"rgba(40,18,6,"+(.05+R()*.2)+")":"rgba(255,235,200,"+(.04+R()*.1)+")";ctx.lineWidth=.6+R()*2.6;ctx.beginPath();
   for(var x=0;x<=W;x+=8){var y=y0+Math.sin(x*fr+ph)*amp+Math.sin(x*fr*3.1+ph*2)*amp*.3;x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
  for(i=0;i<3;i++){var kx=R()*W,ky=R()*H;for(var r=3;r<40;r+=4+R()*3){ctx.strokeStyle="rgba(40,18,6,"+(.22-r/260)+")";ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(kx,ky,r*2.6,r*.7,0,0,6.28);ctx.stroke()}}}
 var cSide=cv(1024,512),cTopR=cv(2048,512),cTopL=cv(2048,512),cStrap=cv(1024,512);
 function tex(c,rep){var t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=AN;if(rep){t.wrapS=t.wrapT=T.RepeatWrapping}return t}
 var tSide=tex(cSide,1),tTopR=tex(cTopR),tTopL=tex(cTopL),tStrap=tex(cStrap);
 function drawSide(){wood(cSide.getContext("2d"),1024,512,WOODS[S.w][1],7);tSide.needsUpdate=true}
 function drawTop(c,t,flip,withName){
  var x=c.getContext("2d"),W=c.width,H=c.height,col=WOODS[S.w][1],sc=STRAPS[S.s][1];
  x.save();wood(x,W,H,shade(col,1.06),11);
  var v=x.createRadialGradient(W/2,H/2,H*.3,W/2,H/2,W*.55);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(30,12,4,.35)");x.fillStyle=v;x.fillRect(0,0,W,H);
  var e=x.createLinearGradient(0,0,0,H);e.addColorStop(0,"rgba(30,12,4,.35)");e.addColorStop(.07,"rgba(0,0,0,0)");e.addColorStop(.93,"rgba(0,0,0,0)");e.addColorStop(1,"rgba(30,12,4,.35)");x.fillStyle=e;x.fillRect(0,0,W,H);
  if(flip){x.translate(0,H);x.scale(1,-1)}
  // miếng lót gót + logo
  var px=W*.18,py=H/2;x.fillStyle=sc;x.shadowColor="rgba(0,0,0,.35)";x.shadowBlur=14;x.beginPath();x.ellipse(px,py,W*.12,H*.3,0,0,6.28);x.fill();x.shadowBlur=0;
  x.fillStyle=lum(sc)>.55?"rgba(60,30,20,.55)":"rgba(255,245,235,.55)";x.font="700 64px 'Georgia',sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText("Gót Mộc",px,py);
  if(S.d){
   var colors=[null,"#623921","#E9BE60","#E8D6D7"];
   var ox=W*.53,oy=H*.5;
   x.strokeStyle=colors[S.d];x.lineWidth=5;
   for(var angle=0;angle<6;angle++){
    x.beginPath();
    x.ellipse(ox+Math.cos(angle*Math.PI/3)*45,oy+Math.sin(angle*Math.PI/3)*45,46,16,angle*Math.PI/3,0,Math.PI*2);
    x.stroke();
   }
  }
  if(withName&&S.n){
   var fs=105;
   x.font="italic 600 "+fs+"px 'Georgia',sans-serif";
   while(x.measureText(S.n).width>W*.27&&fs>40){fs-=5;x.font="italic 600 "+fs+"px 'Georgia',sans-serif"}
   x.fillStyle=S.d===2?"#E9BE60":S.d===3?"#F6E9EE":"#4D2918";
   x.fillText(S.n,W*.56,H*.72);
  }
  x.restore();t.needsUpdate=true}
 function drawStrap(){
  var x=cStrap.getContext("2d"),W=1024,H=512,c=STRAPS[S.s][1],R=rnd(3),light=lum(c)>.55;
  x.fillStyle=c;x.fillRect(0,0,W,H);
  for(var i=0;i<5000;i++){x.fillStyle=R()<.5?"rgba(255,255,255,.035)":"rgba(0,0,0,.05)";x.fillRect(R()*W,R()*H,2,2)}
  if(S.s===0){
   x.strokeStyle="#F0D29D";x.lineWidth=2;
   for(var j=0;j<4;j++)for(var k=0;k<10;k++){
    x.beginPath();x.ellipse(k*104+(j%2)*52,j*125+50,26,12,Math.PI/6,0,Math.PI*2);x.stroke();
   }
  }else if(S.s===1){
   x.strokeStyle=light?"#485B71":"#7891AA";x.lineWidth=2;
   for(var thread=-H;thread<W;thread+=8){
    x.beginPath();x.moveTo(thread,0);x.lineTo(thread+H,H);x.stroke();
   }
   x.strokeStyle="#C9A16D";x.lineWidth=5;x.setLineDash([7,6]);x.strokeRect(14,14,W-28,H-28);x.setLineDash([]);
  }else if(S.s===3){
   x.strokeStyle="#C8BAB0";x.lineWidth=16;
   x.strokeRect(W*.43,H*.28,W*.14,H*.44);
   x.strokeStyle="#968B84";x.lineWidth=9;
   x.beginPath();x.moveTo(W*.45,H*.51);x.lineTo(W*.54,H*.51);x.stroke();
  }
  var e=x.createLinearGradient(0,0,0,H);e.addColorStop(0,"rgba(0,0,0,.25)");e.addColorStop(.12,"rgba(0,0,0,0)");e.addColorStop(.88,"rgba(0,0,0,0)");e.addColorStop(1,"rgba(0,0,0,.25)");x.fillStyle=e;x.fillRect(0,0,W,H);
  if(S.s===2){
   x.save();x.globalCompositeOperation="destination-out";
   x.fillStyle="#000";
   for(var petal=-2;petal<=2;petal++){
    x.beginPath();x.ellipse(W*.5+petal*54,H*.50+Math.abs(petal)*12,22,68,petal*.38,0,Math.PI*2);x.fill();
   }
   x.restore();
  }
  tStrap.needsUpdate=true}

 /* ---- vật liệu + mesh ---- */
 var mWood=new T.MeshStandardMaterial({map:tSide,roughness:.62,side:T.DoubleSide}),
  mBot=new T.MeshStandardMaterial({color:0x2a1d16,roughness:.9,side:T.DoubleSide}),
  mTopR=new T.MeshStandardMaterial({map:tTopR,roughness:.55}),mTopL=new T.MeshStandardMaterial({map:tTopL,roughness:.55}),
  mStrap=new T.MeshStandardMaterial({map:tStrap,roughness:.72,alphaTest:.5,side:T.DoubleSide}),
  mPipe=new T.MeshStandardMaterial({color:0x5a1010,roughness:.5});
 function shoe(mTop){var g=new T.Group();
  [[gSide,mWood],[gTop,mTop],[gBot,mBot],[gStrap,mStrap],[gPipe[0],mPipe],[gPipe[1],mPipe]].forEach(function(z){var m=new T.Mesh(z[0],z[1]);m.castShadow=true;m.receiveShadow=true;g.add(m)});
  return g}
 var R1=shoe(mTopR),L1=shoe(mTopL),pair=new T.Group();
 R1.position.set(1.2,0,5.4);R1.rotation.y=-.1;
 L1.scale.z=-1;L1.position.set(-1.2,0,-5.4);L1.rotation.y=.1;
 pair.add(R1,L1);sc.add(pair);
 function all(){
  updateProfile();
  drawSide();drawTop(cTopR,tTopR,false,true);drawTop(cTopL,tTopL,true,false);drawStrap();
  var sc=STRAPS[S.s][1];
  mWood.roughness=mTopR.roughness=mTopL.roughness=S.w===0?.88:.57;
  mStrap.roughness=STRAPS[S.s][2];
  mPipe.color.set(shade(sc,.62));
  need=true;
 }
 var nt=0;onChange=function(k){if(k==="n"){cancelAnimationFrame(nt);nt=requestAnimationFrame(function(){drawTop(cTopR,tTopR,false,true);need=true})}else all()};
 all();if(document.fonts)document.fonts.ready.then(all);

 /* ---- camera + kéo xoay ---- */
 var th0=.55,ph0=.62,vth=0,vph=0,dragA=false,ax=0,ay=0,idle=0,need=true,vis=false;
 function size(){var w=st.clientWidth,h=st.clientHeight;if(!w||!h)return;ren.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();need=true}
 size();(window.ResizeObserver?new ResizeObserver(size).observe(st):addEventListener("resize",size));
 var cv3=ren.domElement;cv3.style.touchAction="pan-y";
 cv3.addEventListener("pointerdown",function(e){dragA=true;ax=e.clientX;ay=e.clientY;cv3.setPointerCapture(e.pointerId)});
 cv3.addEventListener("pointermove",function(e){if(!dragA)return;vth=-(e.clientX-ax)*.008;vph=(e.clientY-ay)*.005;ax=e.clientX;ay=e.clientY;th0+=vth;ph0=clamp(ph0+vph,.12,1.25);idle=0;need=true});
 function upA(){dragA=false}cv3.addEventListener("pointerup",upA);cv3.addEventListener("pointercancel",upA);
 function tick(){
  if(!vis)return;requestAnimationFrame(tick);
  if(!dragA){vth*=.94;vph*=.9;th0+=vth;ph0=clamp(ph0+vph,.12,1.25);idle++;if(!RM&&idle>90)th0+=.0026;if(Math.abs(vth)>1e-4||(!RM&&idle>90))need=true}
  if(!need)return;need=false;
  var asp=cam.aspect,d=Math.max(50,40/(.536*asp))*1.02;
  cam.position.set(d*Math.cos(ph0)*Math.sin(th0),2.5+d*Math.sin(ph0),d*Math.cos(ph0)*Math.cos(th0));cam.lookAt(0,2.6,0);
  ren.render(sc,cam)}
 new IntersectionObserver(function(es){var v=es[0].isIntersecting;if(v&&!vis){vis=true;need=true;requestAnimationFrame(tick)}else if(!v)vis=false}).observe(st);
}
})();
