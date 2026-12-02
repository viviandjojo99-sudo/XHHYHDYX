/*
 * Pentagon Radar Roller (ink-wash style) - standalone script
 * Needs an HTML page with these element ids:
 *   c (canvas 480x480), roll (button), sliders (div), critS, critF (range inputs),
 *   o1, o2 (outputs), zh, en, seal (result UI), tally (div)
 * See index.html next to this file. The "mode" select and "odds" label are created by this script.
 */
(function(){
var N=5,zh=["金","木","水","火","土"],names=["Metal","Wood","Water","Fire","Earth"],prov=[2,3,1.5,2.5,1],req=[0,3,0,2,0];
var cv=document.getElementById("c"),ctx=cv.getContext("2d"),W=cv.width,CX=W/2,CY=W/2,R=W*0.34;
var off=document.createElement("canvas");off.width=W;off.height=W;var octx=off.getContext("2d");
var dot=null,dotScale=1,shake=0,rip=0,ripRGB="",settled="",busy=false,trail=[],counts=[0,0,0,0];
var DT=1/120,STOP_T=3.6;
var TIERS=[{zh:"大失败",en:"Critical Failure",seal:"凶",rgb:"--cin-rgb",txt:"rgb(var(--cin-rgb))"},
 {zh:"失败",en:"Failure",seal:"败",rgb:"--ochre-rgb",txt:"rgb(var(--ochre-rgb))"},
 {zh:"成功",en:"Success",seal:"成",rgb:"--ev-rgb",txt:"rgb(var(--ev-rgb))"},
 {zh:"大成功",en:"Critical Success",seal:"吉",rgb:"--gold-rgb",txt:"var(--gold-txt)"}];
function css(v){return getComputedStyle(document.documentElement).getPropertyValue(v).trim()}
function rgba(v,a){return "rgba("+css(v)+","+a+")"}
function dir(i){var a=Math.PI/2-i*2*Math.PI/N;return [Math.cos(a),-Math.sin(a)]}
function outer(){var p=[];for(var i=0;i<N;i++){var d=dir(i);p.push([CX+d[0]*R,CY+d[1]*R])}return p}
function sc(p,f){return p.map(function(q){return [CX+(q[0]-CX)*f,CY+(q[1]-CY)*f]})}
function cen(p){var a=0,x=0,y=0;for(var i=0;i<p.length;i++){var u=p[i],v=p[(i+1)%p.length],c=u[0]*v[1]-v[0]*u[1];a+=c;x+=(u[0]+v[0])*c;y+=(u[1]+v[1])*c}
 if(Math.abs(a)<1e-6){var sx=0,sy=0;p.forEach(function(q){sx+=q[0];sy+=q[1]});return [sx/p.length,sy/p.length]}return [x/(3*a),y/(3*a)]}
function scc(p,f){var c=cen(p);return p.map(function(q){return [c[0]+(q[0]-c[0])*f,c[1]+(q[1]-c[1])*f]})}
function poly(v){var mx=Math.max(3,Math.max.apply(null,prov),Math.max.apply(null,req)),nz=0,p=[],i;for(i=0;i<N;i++)if(v[i]>0)nz++;if(nz==0)return p;
 for(i=0;i<N;i++){var val=v[i];if(val<=0){if(nz>=3)continue;val=0.3}var d=dir(i),r=R*val/mx;p.push([CX+d[0]*r,CY+d[1]*r])}return p}
function path(p,c){c=c||ctx;c.beginPath();p.forEach(function(q,i){i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1])});c.closePath()}
function area(p){var s=0;for(var i=0;i<p.length;i++){var a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-a[1]*b[0]}return Math.abs(s)/2}

// ---------- ink-wash drawing ----------
function enso(){ctx.save();ctx.lineCap="round";
 [[228,7,.06,.15],[226,4,.07,.12],[230,2,.1,.18]].forEach(function(a){ctx.beginPath();ctx.arc(CX,CY,a[0],Math.PI*a[3],Math.PI*(a[3]+1.78));ctx.strokeStyle=rgba("--ink-rgb",a[2]);ctx.lineWidth=a[1];ctx.stroke()});ctx.restore()}
function grid(){
 for(var g=1;g<=3;g++){path(sc(outer(),g/3));ctx.strokeStyle=rgba("--ink-rgb",g==3?.3:.16);ctx.lineWidth=1.2;ctx.stroke()}
 ctx.setLineDash([2,6]);ctx.strokeStyle=rgba("--ink-rgb",.28);
 outer().forEach(function(q){ctx.beginPath();ctx.moveTo(CX,CY);ctx.lineTo(q[0],q[1]);ctx.stroke()});ctx.setLineDash([])}
function inkFill(pa){if(!pa.length)return;
 var g=ctx.createRadialGradient(CX,CY,0,CX,CY,R);g.addColorStop(0,rgba("--ink-rgb",.42));g.addColorStop(1,rgba("--ink-rgb",.12));
 path(pa);ctx.fillStyle=g;ctx.fill();
 ctx.save();ctx.translate(3,4);path(pa);ctx.fillStyle=rgba("--ink-rgb",.05);ctx.fill();ctx.restore()}
function inkStroke(pa){if(!pa.length)return;
 ctx.lineJoin="round";path(pa);ctx.shadowColor=rgba("--ink-rgb",.55);ctx.shadowBlur=12;ctx.strokeStyle=rgba("--ink-rgb",.5);ctx.lineWidth=4;ctx.stroke();
 ctx.shadowBlur=0;ctx.shadowColor="transparent";path(pa);ctx.strokeStyle=rgba("--ink-rgb",.85);ctx.lineWidth=1.6;ctx.stroke()}
function zones(pe,pa){
 if(!pe.length)return;
 var cs=+document.getElementById("critS").value/100,cf=+document.getElementById("critF").value/100;
 octx.clearRect(0,0,W,W);octx.globalCompositeOperation="source-over";octx.fillStyle=rgba("--cin-rgb",1);path(pa,octx);octx.fill();
 octx.globalCompositeOperation="destination-out";path(scc(pe,1+cf),octx);octx.fill();path(pe,octx);octx.fill();octx.globalCompositeOperation="source-over";
 ctx.globalAlpha=.4;ctx.drawImage(off,0,0);ctx.globalAlpha=1;
 var cc=cen(pe),g=ctx.createRadialGradient(cc[0],cc[1],0,cc[0],cc[1],R*Math.max(cs,.2)*1.2);g.addColorStop(0,rgba("--gold-rgb",.85));g.addColorStop(1,rgba("--gold-rgb",.4));
 var core=scc(pe,cs);path(core);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=rgba("--gold-rgb",.9);ctx.lineWidth=1.5;ctx.stroke()}
function draw(){
 ctx.clearRect(0,0,W,W);ctx.save();
 if(shake>0)ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
 enso();grid();
 var pe=poly(req),pa=poly(prov);
 path(pe);ctx.fillStyle=rgba("--ev-rgb",.2);ctx.fill();
 inkFill(pa);zones(pe,pa);
 path(pe);ctx.lineJoin="round";ctx.strokeStyle=rgba("--ev-rgb",.95);ctx.lineWidth=2.2;ctx.setLineDash([9,6]);ctx.stroke();ctx.setLineDash([]);
 inkStroke(pa);
 ctx.fillStyle=rgba("--ink-rgb",.8);ctx.font="600 28px 'Noto Serif SC','Songti SC','STSong',serif";ctx.textAlign="center";ctx.textBaseline="middle";
 for(var i=0;i<N;i++){var d=dir(i);ctx.fillText(zh[i],CX+d[0]*R*1.2,CY+d[1]*R*1.2)}
 for(var j=0;j<trail.length;j++){var k=(j+1)/trail.length;ctx.beginPath();ctx.arc(trail[j][0],trail[j][1],8*(.3+.5*k),0,7);ctx.fillStyle=rgba("--ink-rgb",k*.3);ctx.fill()}
 if(dot){var rr=8*dotScale,g=ctx.createRadialGradient(dot[0],dot[1],0,dot[0],dot[1],rr*2.3);
  g.addColorStop(0,rgba("--ink-rgb",.45));g.addColorStop(1,rgba("--ink-rgb",0));
  ctx.beginPath();ctx.arc(dot[0],dot[1],rr*2.3,0,7);ctx.fillStyle=g;ctx.fill();
  ctx.beginPath();ctx.arc(dot[0],dot[1],rr,0,7);ctx.fillStyle=rgba("--ink-rgb",.95);ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle=css("--paper");ctx.stroke();
  if(settled){ctx.beginPath();ctx.arc(dot[0],dot[1],rr+4,0,7);ctx.strokeStyle="rgba("+settled+",.9)";ctx.lineWidth=2.5;ctx.stroke()}
  if(rip>0){[0,.25].forEach(function(o){var q=Math.max(0,rip-o);if(q<=0)return;ctx.beginPath();ctx.arc(dot[0],dot[1],12+75*q,0,7);ctx.strokeStyle="rgba("+ripRGB+","+((1-q)*.8)+")";ctx.lineWidth=1+4*(1-q);ctx.stroke()})}}
 ctx.restore()}

// ---------- rules ----------
function inside(pt,p){var ins=false;for(var i=0,j=p.length-1;i<p.length;j=i++){var a=p[i],b=p[j];
 if((a[1]>pt[1])!=(b[1]>pt[1])&&pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])ins=!ins}return ins}
function evaluate(pt){if(Math.max.apply(null,req)<=0)return 2;
 var pe=poly(req),cs=+document.getElementById("critS").value/100,cf=+document.getElementById("critF").value/100;
 if(inside(pt,pe))return inside(pt,scc(pe,cs))?3:2;
 return inside(pt,scc(pe,1+cf))?1:0}
function earClip(p){var idx=p.map(function(_,i){return i}),tris=[],g=0;
 function cr(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
 var sg=0;for(var i=0;i<p.length;i++)sg+=cr([0,0],p[i],p[(i+1)%p.length]);sg=sg>=0?1:-1;
 while(idx.length>3&&g++<50){var cut=false;
  for(var k=0;k<idx.length&&!cut;k++){var ia=idx[(k+idx.length-1)%idx.length],ib=idx[k],ic=idx[(k+1)%idx.length],A=p[ia],B=p[ib],C=p[ic];
   if(cr(A,B,C)*sg<=1e-9)continue;
   var ok=true;for(var m=0;m<idx.length;m++){var im=idx[m];if(im==ia||im==ib||im==ic)continue;var P=p[im];
    if(cr(A,B,P)*sg>=0&&cr(B,C,P)*sg>=0&&cr(C,A,P)*sg>=0){ok=false;break}}
   if(ok){tris.push([A,B,C]);idx.splice(k,1);cut=true}}
  if(!cut)break}
 if(idx.length==3)tris.push([p[idx[0]],p[idx[1]],p[idx[2]]]);return tris}
function randPt(){var o=poly(prov);if(o.length<3)return [CX,CY];var T=earClip(o),w=T.map(function(t){return Math.abs((t[1][0]-t[0][0])*(t[2][1]-t[0][1])-(t[1][1]-t[0][1])*(t[2][0]-t[0][0]))/2}),tot=0,i;
 w.forEach(function(a){tot+=a});if(tot<1||!T.length)return [CX,CY];var x=Math.random()*tot;for(i=0;i<T.length-1&&x>w[i];i++)x-=w[i];
 var t=T[i],r1=Math.sqrt(Math.random()),r2=Math.random();
 return [t[0][0]*(1-r1)+t[1][0]*r1*(1-r2)+t[2][0]*r1*r2,t[0][1]*(1-r1)+t[1][1]*r1*(1-r2)+t[2][1]*r1*r2]}
function coverage(){var t=0,g=0;for(var i=0;i<N;i++){t+=req[i];g+=Math.min(req[i],prov[i])}return t<=0?-1:g/t}

// ---------- billiard physics (precomputed, then replayed) ----------
function segHit(px,py,qx,qy,a,b){
 var rx=qx-px,ry=qy-py,sx=b[0]-a[0],sy=b[1]-a[1],den=rx*sy-ry*sx;
 if(Math.abs(den)<1e-9)return -1;
 var t=((a[0]-px)*sy-(a[1]-py)*sx)/den,u=((a[0]-px)*ry-(a[1]-py)*rx)/den;
 return (t>1e-6&&t<=1&&u>=0&&u<=1)?t:-1}
function simulate(pa){
 var s0=randPt(),x=s0[0],y=s0[1],pts=[[x,y]];
 if(area(pa)<4)return pts;
 var ang=Math.random()*6.2832,dx=Math.cos(ang),dy=Math.sin(ang);
 var v0=2400*(0.85+Math.random()*0.3),k=Math.log(v0/3)/STOP_T,s=v0,decay=Math.exp(-k*DT);
 for(var step=0;step<4000&&s>3;step++){
  var rem=s*DT;
  for(var it=0;it<8&&rem>1e-4;it++){
   var qx=x+dx*rem,qy=y+dy*rem,bt=2,be=-1;
   for(var e=0;e<pa.length;e++){var t=segHit(x,y,qx,qy,pa[e],pa[(e+1)%pa.length]);if(t>0&&t<bt){bt=t;be=e}}
   if(be<0){x=qx;y=qy;break}
   var a=pa[be],b=pa[(be+1)%pa.length],ex=b[0]-a[0],ey=b[1]-a[1],el=Math.hypot(ex,ey),nx=-ey/el,ny=ex/el,dn=dx*nx+dy*ny;
   x+=dx*rem*bt;y+=dy*rem*bt;dx-=2*dn*nx;dy-=2*dn*ny;
   var m=Math.hypot(dx,dy);dx/=m;dy/=m;
   rem*=(1-bt);x+=dx*0.05;y+=dy*0.05;
  }
  pts.push([x,y]);s*=decay;
 }
 return pts}
function pickTrajectory(){
 var pa=poly(prov),pe=poly(req),mode=document.getElementById("mode").value,c=coverage(),want=(mode=="formula"&&c>=0)?Math.random()<c:null,traj,tries=0;
 do{traj=simulate(pa);tries++;var f=traj[traj.length-1];var ok=want===null||inside(f,pe)==want}while(!ok&&tries<400);
 return traj}

// ---------- flow ----------
function showResult(tier){
 var T=TIERS[tier],z=document.getElementById("zh"),s=document.getElementById("seal");
 z.textContent=T.zh;z.style.color=T.txt;document.getElementById("en").textContent=T.en;s.textContent=T.seal;
 s.classList.remove("on");void s.offsetWidth;s.classList.add("on")}
function roll(){
 if(busy)return;busy=true;document.getElementById("roll").disabled=true;
 document.getElementById("zh").textContent="";document.getElementById("en").textContent="";document.getElementById("seal").classList.remove("on");
 dotScale=1;trail=[];rip=0;settled="";
 var traj=pickTrajectory(),fin=traj[traj.length-1],tier=evaluate(fin),t0=performance.now(),phase=0,rev0=0;
 function frame(now){
  if(phase==0){
   var f=(now-t0)/1000/DT,i=Math.floor(f);
   if(i>=traj.length-1){dot=fin;trail=[];phase=1;rev0=now;ripRGB=css(TIERS[tier].rgb);settled=ripRGB;showResult(tier)}
   else{var a=traj[i],b=traj[i+1],u=f-i;dot=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];trail.push(dot);if(trail.length>22)trail.shift()}
  }else{
   var k=(now-rev0)/900;
   if(k>=1){dotScale=1;shake=0;rip=0;counts[tier]++;tally();busy=false;document.getElementById("roll").disabled=false;draw();return}
   dotScale=1+(tier==3?.8:.5)*Math.sin(Math.min(1,k*2)*Math.PI);shake=tier==0?12*(1-k):0;rip=k;
  }
  draw();requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}
function tally(){document.getElementById("tally").innerHTML=TIERS.map(function(t,i){return "<div><b style=\"color:"+t.txt+"\">"+counts[i]+"</b>"+t.zh+"</div>"}).join("")}
function updateOdds(){var m=document.getElementById("mode").value,c=coverage(),v;
 if(c<0)v=100;else if(m=="formula")v=c*100;else{var pe=poly(req),h=0,n=2000;for(var k=0;k<n;k++)if(inside(randPt(),pe))h++;v=h/n*100}
 document.getElementById("odds").textContent="Chance of success: ~"+v.toFixed(0)+"%"}
var box=document.getElementById("sliders");
function build(title,arr,rgb){
 var h=document.createElement("div");h.className="gh";h.style.color="rgb("+rgb+")";h.textContent=title;box.appendChild(h);
 names.forEach(function(nm,i){
  var r=document.createElement("div");r.className="row";
  r.innerHTML="<span><span class=\"zh1\">"+zh[i]+"</span>"+nm+"</span><input type=\"range\" min=\"0\" max=\"3\" step=\"0.5\" value=\""+arr[i]+"\"><output>"+arr[i]+"</output>";
  var inp=r.querySelector("input"),out=r.querySelector("output");inp.style.accentColor="rgb("+rgb+")";
  inp.addEventListener("input",function(){arr[i]=+inp.value;out.textContent=inp.value;updateOdds();if(!busy){dot=null;settled="";draw()}});
  box.appendChild(r)})}
build("Character · 角色五行",prov,"var(--ink-rgb)");
build("Event · 事件所需",req,"var(--ev-rgb)");
var jl=document.createElement("div");jl.style.cssText="margin-top:10px;font-size:.82rem";
jl.innerHTML="<label>Odds source <select id=\"mode\"><option value=\"area\">Physics (where it rests)</option><option value=\"formula\">Internal roll (coverage %)</option></select></label><div id=\"odds\" style=\"margin-top:6px;font-weight:600\"></div>";
box.appendChild(jl);document.getElementById("mode").addEventListener("change",updateOdds);
["critS","critF"].forEach(function(id,k){var el=document.getElementById(id);el.style.accentColor=k?"rgb("+css("--cin-rgb")+")":"rgb("+css("--gold-rgb")+")";el.addEventListener("input",function(){document.getElementById(k?"o2":"o1").textContent=el.value+"%";if(!busy)draw()})});
document.getElementById("roll").addEventListener("click",roll);
if(window.matchMedia)window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(){if(!busy)draw()});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(!busy)draw()});
tally();draw();updateOdds();
})();
