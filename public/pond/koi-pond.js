var C=Math.PI*2,te=1/60,It=8,St=3;function Lt(...o){let a=2166136261;for(let e of o.join("|"))a^=e.codePointAt(0),a=Math.imul(a,16777619)>>>0;return a>>>0}function Et(o){let a=o>>>0,e=()=>{a=a+1831565813>>>0;let n=a;return n=Math.imul(n^n>>>15,n|1),n^=n+Math.imul(n^n>>>7,n|61),((n^n>>>14)>>>0)/4294967296};return{next:e,range:(n,i)=>n+(i-n)*e(),normal(){let n=Math.max(e(),1e-12);return Math.sqrt(-2*Math.log(n))*Math.cos(C*e())}}}var Bt={"deep-rest":{cruise:.07,burst:.35,coast:5,stroke:.7,wander:.1,meander:.16,depth:.8},rest:{cruise:.14,burst:.5,coast:3.4,stroke:.65,wander:.14,meander:.24,depth:.55},"surface-feeding":{cruise:.2,burst:.7,coast:2.2,stroke:.55,wander:.26,meander:.38,depth:.05},dart:{cruise:.28,burst:1.7,coast:1.2,stroke:.4,wander:.42,meander:.3,depth:.3},cruise:{cruise:.34,burst:.9,coast:1.8,stroke:.6,wander:.2,meander:.36,depth:.35}};function ht(o,a){return Math.atan2(Math.sin(a-o),Math.cos(a-o))}function ee(o){let a=Et(o);return{turnMemory:a.range(2.2,4.2),meanderFrequencies:[a.range(.03,.07),a.range(.09,.16)],meanderPhases:[a.range(0,C),a.range(0,C)],meanderShare:a.range(.35,.8),handedness:a.range(-.07,.07),vigor:a.range(.85,1.2),patience:a.range(.75,1.35)}}function zt(o){let a=Bt[o.behavior]??Bt.cruise,e=ee(o.seed??1),n=Et(o.pathSeed??o.seed??1),i=o.length,h=o.width,c=o.height,l=o.boundary??null,g=l?.55:1,m=()=>g*Math.min(.6*i,.3*Math.min(h,c)),y=(r,d)=>-l.distance(r,d);function b(r,d){let v=l.distance(r+.5,d)-l.distance(r-.5,d),A=l.distance(r,d+.5)-l.distance(r,d-.5),k=Math.hypot(v,A)||1;return[v/k,A/k]}function I(r,d){for(let p=0;p<4;p++){let v=y(r.x,r.y);if(v>=d)return;let[A,k]=b(r.x,r.y);r.x-=A*(d-v),r.y-=k*(d-v)}}function M(r){for(let d=0;d<64;d++){let p=n.range(0,h),v=n.range(0,c);if(y(p,v)>=r)return{x:p,y:v}}return{x:l.center[0],y:l.center[1]}}let E=Array.from({length:5},()=>{let r=n.range(0,C),d=n.range(2.5,6)*i;return{kx:Math.cos(r)*C/d,ky:Math.sin(r)*C/d,omega:n.range(.03,.09),phase:n.range(0,C),amplitude:.05*i*d/C/5}}),O=Math.min(i,.35*Math.min(h,c)),U=l?M(O):{x:n.range(O,h-O),y:n.range(O,c-O)},K=U.x,N=U.y,at=()=>l?l.center:[h/2,c/2],t={time:0,x:K,y:N,heading:Math.atan2(at()[1]-N,at()[0]-K)+n.range(-1.2,1.2),turnRate:0,turnAccel:0,wander:0,speed:a.cruise*i,stroke:0,thrust:0,phase:n.range(0,C),depth:a.depth,bend:0,wallStrength:0,food:null,foods:[],turning:0,interest:null},_=0,j=0,nt=1,T=0,s=0,W=0,S=0,B=n.range(.2,1.5)*a.coast,x=[];function lt(r,d,p){let v=0,A=0;for(let k of E){let R=k.amplitude*Math.cos(k.kx*r+k.ky*d+k.omega*p+k.phase);v+=R*k.ky,A-=R*k.kx}return[v,A]}function rt(){let r=t.heading+.5*t.turnRate,d=(.6*i+1.6*t.speed)*g,p=t.x+Math.cos(r)*d,v=t.y+Math.sin(r)*d,A=nt*Math.min(2*m(),.36*Math.min(h,c)),k=L=>{let F=Math.min(Math.max(1-L/A,0),1.5);return F*F},R=1.1*i*g,Y=L=>{let F=Math.min(Math.max(1-L/R,0),1);return 2.5*F*F},H,z;if(l){let L=k(y(p,v)),F=Y(y(t.x,t.y)),Q=L>0?b(p,v):[0,0],X=F>0?b(t.x,t.y):[0,0];H=-L*Q[0]-F*X[0],z=-L*Q[1]-F*X[1]}else H=k(p)-k(h-p)+Y(t.x)-Y(h-t.x),z=k(v)-k(c-v)+Y(t.y)-Y(c-t.y);if(H===0&&z===0)return t.wallStrength=0,T=0,0;let tt=Math.min(1,Math.hypot(H,z)),ft=Math.atan2(Math.sin(r)+2.5*z,Math.cos(r)+2.5*H),D=ht(r,ft);return tt<.1&&(T=0),T===0&&tt>=.1&&(T=Math.abs(D)>2.6?n.next()<.5?-1:1:Math.sign(D)||1,j=n.range(-.5,.5),nt=n.range(.65,1.35)),D+=j*tt,T>0&&D<-1.6&&(D=Math.min(D+C,Math.PI)),T<0&&D>1.6&&(D=Math.max(D-C,-Math.PI)),t.wallStrength=tt,(t.food?.35:1)*3*tt*D}function ot(r){let[d,p]=at(),v=Math.atan2(p-t.y,d-t.x),A=ht(t.heading,v),k=()=>t.turning*(2.2+.6*t.stroke);if(t.turning!==0)return Math.abs(A)>.9?k():(t.turning=0,t.food||(G(n.range(.6,.95)),S=_),0);let R=l?y(t.x,t.y):Math.min(t.x,t.y,h-t.x,c-t.y),Y=Math.min((.5*i+.9*t.speed)*g,.35*Math.min(h,c)),H=Math.abs(A)>1.9;W=R<.8*i?W+r:0;let z=W>1&&Math.abs(A)>.9;return R<Y&&H||z?(W=0,t.turning=Math.abs(A)>2.9?n.next()<.5?-1:1:Math.sign(A)||1,k()):0}function q(){t.foods=t.foods.filter(p=>t.time-p.born<It);let r=null,d=1/0;for(let p of t.foods){let v=Math.hypot(p.x-t.x,p.y-t.y);v<d&&(r=p,d=v)}t.food=r}function $(){if(!t.food)return 0;let r=Math.atan2(t.food.y-t.y,t.food.x-t.x);return 1.6*ht(t.heading,r)}function Z(){let r=m();t.interest=l?M(r):{x:n.range(r,h-r),y:n.range(r,c-r)},s=n.range(5,14)}function J(r){t.interest||Z(),s-=r;let d=Math.hypot(t.interest.x-t.x,t.interest.y-t.y)<.6*i;(s<=0||d)&&Z();let p=Math.atan2(t.interest.y-t.y,t.interest.x-t.x);return .35*ht(t.heading,p)}function G(r){t.thrust=Math.min(1,r*e.vigor*n.range(.7,1.15)),_=a.stroke*n.range(.6,1.4),x.push({type:"stroke",x:t.x,y:t.y,strength:t.thrust})}function V(r){let d=t.time,p=e.turnMemory;t.wander+=-t.wander/p*r+a.wander*Math.sqrt(2/p*r)*n.normal();let[v,A]=e.meanderFrequencies,[k,R]=e.meanderPhases,Y=a.meander*(Math.sin(C*v*d+k)+e.meanderShare*Math.sin(C*A*d+R))+e.handedness;q();let H=ot(r),z=rt(),tt=$()+(t.food?0:J(r)),ft=t.food?.3:1-Math.min(1,Math.abs(z)/1.5),D=1.2+1.6*t.stroke+1.4*t.wallStrength,st=H!==0?H:Math.max(-D,Math.min(D,ft*(t.wander+Y)+z+tt)),L=3.2;t.turnAccel+=(L*L*(st-t.turnRate)-2*L*t.turnAccel)*r,t.turnRate+=t.turnAccel*r,t.heading+=t.turnRate*r,S=Math.max(0,S-r);let F=(t.wallStrength>.45&&S<=0||t.turning!==0)&&!t.food;F&&_>0&&(_=Math.min(_,r)),F&&(B=Math.max(B,.4)),_>0?(_-=r,_<=0&&(t.thrust=0,B=a.coast*e.patience*n.range(.5,1.6)*(t.food?.3:1))):(B-=r,B<=0&&G(t.food?1:n.range(.45,1))),t.stroke+=(t.thrust-t.stroke)*Math.min(1,7*r);let Q=(1-.3*Math.min(1,Math.abs(t.turnRate)/2))*(1-.35*t.wallStrength),X=t.food?1:0,dt=Math.min(1,Math.min(h,c)/(3*i)),xt=i*(Math.max(a.cruise,.3*X)+Math.max(a.burst,1.1*X)*dt*t.stroke)*Q,vt=t.stroke>.3?.5:t.wallStrength>.45?.8:1.7;t.speed+=(xt-t.speed)/vt*r;let[it,yt]=lt(t.x,t.y,d);t.x+=(Math.cos(t.heading)*t.speed+it)*r,t.y+=(Math.sin(t.heading)*t.speed+yt)*r,l?I(t,2):(t.x=Math.min(Math.max(t.x,2),h-2),t.y=Math.min(Math.max(t.y,2),c-2));let Mt=.7+2.1*t.stroke+.25*Math.abs(t.turnRate);t.phase=(t.phase+C*Mt*r)%C;let wt=t.food?0:a.depth;t.depth+=(wt-t.depth)/(t.food?1.2:7)*r+.12*Math.sqrt(2/7*r)*n.normal(),t.depth=Math.min(1,Math.max(0,t.depth));let bt=t.turnRate/Math.max(t.speed,.4*i),kt=Math.max(-1.2,Math.min(1.2,-.3*bt*i-.2*t.turnRate));t.bend+=(kt-t.bend)*Math.min(1,3.5*r),t.food&&Math.hypot(t.food.x-t.x,t.food.y-t.y)<.35*i&&(x.push({type:"eat",x:t.food.x,y:t.food.y,strength:1}),t.foods=t.foods.filter(At=>At!==t.food),t.food=null),t.time+=r}return{state:t,traits:e,style:a,step(r){let d=Math.min(Math.max(r,0),.25);for(;d>1e-9;){let p=Math.min(te,d);V(p),d-=p}},resize(r,d){if(h=r,c=d,l)return I(t,2);t.x=Math.min(Math.max(t.x,2),h-2),t.y=Math.min(Math.max(t.y,2),c-2)},feed(r,d){let p=Math.min(.4*i,.25*Math.min(h,c)),v=l?{x:r,y:d,born:t.time}:{x:Math.min(Math.max(r,p),h-p),y:Math.min(Math.max(d,p),c-p),born:t.time};for(l&&I(v,p),t.foods.push(v);t.foods.length>St;)t.foods.shift();q(),_<=0&&G(1)},boundaryDistance(r,d){return l?l.distance(r,d):-Math.min(r,d,h-r,c-d)},drain(){return x.splice(0,x.length)}}}var et=Math.PI*2,ct=48,ne=5;function Ct(o,a={}){let e=Et(o>>>0),i={a:1,b:1/(a.aspect??e.range(1.28,1.42)),rotation:e.range(-.1,.1),harmonics:[[e.range(.012,.03),e.range(0,et)],[e.range(.025,.05),e.range(0,et)],[e.range(.018,.035),e.range(0,et)],[e.range(.008,.018),e.range(0,et)],[e.range(.004,.01),e.range(0,et)]],coping:a.rim??.15,overhang:.035,wall:.15,course:.028,brick:.075,mortar:.011,theta0:e.range(0,et)};return i.stones=ae(i,e),i}function pt(o,a){let e=Math.cos(a),n=Math.sin(a),i=o.a*o.b/Math.hypot(o.b*e,o.a*n),h=1;return o.harmonics.forEach(([c,l],g)=>{h+=c*Math.cos((g+1)*a+l)}),i*h}function oe(o,a,e){let n=Math.cos(o.rotation),i=Math.sin(o.rotation),h=a*n+e*i,c=-a*i+e*n,l=Math.atan2(c,h),g=pt(o,l),m=(pt(o,l+.01)-pt(o,l-.01))/.02;return(Math.hypot(h,c)-g)/Math.sqrt(1+m*m/(g*g))}function Pt(o,a,e){return oe(o,a,e)+o.coping-o.overhang}function Ft(o,a=360){let e=[1/0,1/0,-1/0,-1/0],n=Math.cos(o.rotation),i=Math.sin(o.rotation);for(let h=0;h<a;h++){let c=h/a*et,l=pt(o,c),g=Math.cos(c)*l,m=Math.sin(c)*l,y=g*n-m*i,b=g*i+m*n;e[0]=Math.min(e[0],y),e[1]=Math.min(e[1],b),e[2]=Math.max(e[2],y),e[3]=Math.max(e[3],b)}return e}function Ut(o,a,e,n=3){let[i,h,c,l]=Ft(o),g=Math.max(1e-6,Math.min((a-2*n)/(c-i),(e-2*n)/(l-h)));return{scale:g,cx:a/2-(i+c)/2*g,cy:e/2-(h+l)/2*g}}function ae(o,a){let n=[0],i=null;for(let M=0;M<=720;M++){let E=o.theta0+M/720*et,O=pt(o,E)-o.coping/2,U=[Math.cos(E)*O,Math.sin(E)*O];i&&n.push(n[n.length-1]+Math.hypot(U[0]-i[0],U[1]-i[1])),i=U}let h=n[720],c=Math.max(8,Math.min(ct,Math.round(h/(2.1*o.coping)))),l=Array.from({length:c},()=>a.range(.6,1.5)),g=l.reduce((M,E)=>M+E,0),m=[],y=0,b=0,I=M=>{for(;b<720&&n[b+1]<M;)b++;let E=n[b+1]-n[b]||1;return(b+(M-n[b])/E)/720*et};for(let M=0;M<c;M++){let E=I(y);y+=l[M]/g*h;let O=M===c-1?et:I(y);m.push({start:E,end:O,length:l[M]/g*h,width:a.range(.86,1.14),outer:a.range(-.008,.012),skew:a.range(-.12,.12),tone:a.range(-1,1)})}return m}function Nt(o){let a=new Float32Array(4*ct);o.stones.forEach((n,i)=>a.set([n.start,n.width,n.outer,n.skew],i*4));let e=new Float32Array(2*ne);return o.harmonics.forEach((n,i)=>e.set(n,i*2)),{stones:a,harmonics:e,tones:o.stones.map(n=>n.tone)}}var gt=Math.PI*2,re=["surface","content","muted","accent","signal"],se={light:{surface:"#f3efe6",content:"#1d2321",muted:"#8a8f86",accent:"#2f7d72",signal:"#d2552f"},dark:{surface:"#121615",content:"#e9e5da",muted:"#6f746c",accent:"#5fb3a3",signal:"#f07a4f"}};function Wt(o){if(typeof o!="string")return null;let a=o.trim(),e=a.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);if(e){let n=e[1];n.length===3&&(n=[...n].map(h=>h+h).join(""));let i=parseInt(n,16);return[(i>>16)/255,(i>>8&255)/255,(i&255)/255]}return e=a.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i),e?[e[1],e[2],e[3]].map(n=>Math.min(255,+n)/255):null}function qt([o,a,e]){let n=i=>i<=.04045?i/12.92:((i+.055)/1.055)**2.4;return .2126*n(o)+.7152*n(a)+.0722*n(e)}function Ht(o,a){let e=a?"dark":"light",n=o&&(o[e]??(o.surface?o:null)),i={};for(let h of re)i[h]=Wt(n?.[h])??Wt(se[e][h]);return i}function ie(o){return[...["surface","content","muted"].map(e=>o[e]).sort((e,n)=>qt(e)-qt(n)),o.accent,o.signal]}function _t(o){return new Float32Array(ie(o).flat())}function Xt(o=1/60,a=.25){let e=0;return{step:o,advance(n){e+=Math.min(Math.max(n,0),a);let i=Math.floor(e/o+1e-9);return e-=i*o,e<0&&(e=0),i},get alpha(){return Math.min(1,e/o)},reset(){e=0}}}var ce=["x","y","heading","phase","stroke","bend","depth"];function ut(o){let a={};for(let e of ce)a[e]=o[e];return a}function Kt(o,a,e){let n=(h,c)=>h+(c-h)*e,i=((a.phase-o.phase)%gt+gt)%gt;return{x:n(o.x,a.x),y:n(o.y,a.y),heading:o.heading+ht(o.heading,a.heading)*e,phase:(o.phase+i*e)%gt,stroke:n(o.stroke,a.stroke),bend:n(o.bend,a.bend),depth:n(o.depth,a.depth)}}function Ot(o,a,e){let n=o.phases,h=(a/gt%1+1)%1*n,c=Math.floor(h)%n,l=(c+1)%n,g=h-Math.floor(h),m=o.strokes,y=0;for(;y<m.length-2&&e>m[y+1];)y++;let b=Math.min(y+1,m.length-1),I=m[b]-m[y],M=I>0?Math.min(1,Math.max(0,(e-m[y])/I)):0,E=(O,U)=>O*n+U;return{frames:[E(y,c),E(y,l),E(b,c),E(b,l)],phaseMix:g,strokeMix:M}}function jt(o,a,e,n=6){let i=o.x-a,h=Math.exp(-n*e),c=(o.v+n*i)*e;return{x:a+(i+c)*h,v:(o.v-n*c)*h}}function $t(o,a){let e=h=>Math.max(-1,Math.min(1,h)),n=o?e(o[0]*2):0,i=o?e(o[1]*2):0;return[n,e(i*.6+e(a*2)*.6)]}var le=`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`,ue=`#version 300 es
precision highp float;
precision highp int;
#define TAU 6.28318531
uniform vec2 uRes;        // canvas size in cells
uniform vec3 uFit;        // cells per unit, cell x and y of the unit origin
uniform vec2 uRot;        // cos, sin of the pond rotation
uniform vec2 uHarm[5];    // outline harmonics: amplitude, phase
uniform vec4 uShape;      // a, b, coping depth, overhang
uniform vec4 uWallInfo;   // wall band, course height, brick length, mortar width
uniform vec4 uStones[${ct}]; // start angle, depth, outer, skew
uniform vec4 uTones[${ct/4}];
uniform int uStoneN;
uniform float uTheta0;
uniform vec3 uTok[5];     // dark, mid, light, accent, signal
uniform vec3 uLift;       // stone tone base, stone tone spread, water lift
uniform sampler2D uSheet;
uniform vec4 uRect[4];    // the four tail frames: sheet x, y, width, height
uniform vec2 uOff[4];     // the left top corner of each frame, from the head
uniform vec2 uMix;        // phase share, stroke share
uniform vec4 uKoi;        // head x, y (unit), cos, sin of the heading
uniform vec3 uBody;       // texels per unit, body curvature per texel, depth
uniform vec2 uPar;        // parallax offset of the deepest layer, in units
uniform float uTime;
uniform vec4 uRipples[8]; // x, y (unit), start time, strength
uniform vec4 uFood[3];    // x, y (unit), radius (unit), visibility
out vec4 outColor;

float T;   // the Bayer threshold of this cell
float T2;  // a second, shifted threshold for layer choices

// The standard 8x8 Bayer matrix M[y][x] (first row 0 32 8 40 2 34 10 42).
float bayer8(ivec2 v) {
  int x = v.y & 7;
  int xy = x ^ (v.x & 7);
  int m = ((xy & 1) << 5) | ((x & 1) << 4) | ((xy & 2) << 2) | ((x & 2) << 1) | ((xy & 4) >> 1) | ((x & 4) >> 2);
  return (float(m) + 0.5) / 64.0;
}

float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

// The neutral ramp dark - mid - light, dithered.
vec3 ramp(float v) {
  v = clamp(v, 0.0, 1.0) * 2.0;
  float i = floor(v);
  int k = int(i) + (v - i > T ? 1 : 0);
  return uTok[min(k, 2)];
}
vec3 pair(int a, int b, float t) { return clamp(t, 0.0, 1.0) > T ? uTok[b] : uTok[a]; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float rho(float th) {
  float c = cos(th), s = sin(th);
  float r = uShape.x * uShape.y / length(vec2(uShape.y * c, uShape.x * s));
  float w = 1.0;
  for (int k = 0; k < 5; k++) w += uHarm[k].x * cos(float(k + 1) * th + uHarm[k].y);
  return r * w;
}

// Signed distance to the outer rim (negative inside), the angle, the radius.
vec3 outline(vec2 u) {
  vec2 p = vec2(u.x * uRot.x + u.y * uRot.y, -u.x * uRot.y + u.y * uRot.x);
  float th = atan(p.y, p.x);
  float r = rho(th);
  float dr = (rho(th + 0.01) - rho(th - 0.01)) / 0.02;
  return vec3((length(p) - r) / sqrt(1.0 + dr * dr / (r * r)), th, r);
}

// --- the koi ---
vec4 texel(int f, vec2 q) {
  vec4 rect = uRect[f];
  if (q.x < 0.0 || q.y < 0.0 || q.x >= rect.z || q.y >= rect.w) return vec4(0.0);
  vec4 c = texelFetch(uSheet, ivec2(rect.xy + q), 0);
  return vec4(c.rgb * c.a, c.a);
}
// The frames are straight; the spine curls on a circular arc from the head.
vec2 unbend(vec2 local) {
  float curve = uBody.y;
  if (abs(curve) < 1e-6 || local.x > 0.0) return local;
  float radius = 1.0 / curve;
  vec2 v = vec2(local.x, local.y + radius);
  float side = sign(radius);
  float along = radius * atan(-v.x * side, v.y * side);
  if (along < 0.0) return local;
  return vec2(-along, side * length(v) - radius);
}
// The koi at a unit point: the four tail frames, mixed, premultiplied.
vec4 koiSample(vec2 u) {
  vec2 d = (u - uKoi.xy) * uBody.x;
  vec2 local = vec2(d.x * uKoi.z + d.y * uKoi.w, -d.x * uKoi.w + d.y * uKoi.z);
  local = unbend(local / (1.0 - 0.14 * uBody.z));
  vec4 a = mix(texel(0, floor(local - uOff[0])), texel(1, floor(local - uOff[1])), uMix.x);
  vec4 b = mix(texel(2, floor(local - uOff[2])), texel(3, floor(local - uOff[3])), uMix.x);
  return mix(a, b, uMix.y);
}
// Four samples per cell, so a koi smaller than its sheet does not shimmer.
vec4 koiAt(vec2 u, float cell) {
  if (length(u - uKoi.xy) * uBody.x > 200.0) return vec4(0.0);
  float h = cell * 0.25;
  vec4 c = koiSample(u + vec2(-h, -h)) + koiSample(u + vec2(h, -h))
         + koiSample(u + vec2(-h, h)) + koiSample(u + vec2(h, h));
  return c * 0.25;
}
// The koi colors go to the palette: the strong colors to signal (warm) or
// accent (cool), the rest to the neutral ramp by lightness.
vec3 koiInk(vec3 k) {
  float chroma = max(k.r, max(k.g, k.b)) - min(k.r, min(k.g, k.b));
  if (smoothstep(0.16, 0.4, chroma) > T) return k.r >= k.b ? uTok[4] : uTok[3];
  // The dark marks go to the mid token, so they stay apart from dark water.
  return ramp(0.5 + 0.5 * smoothstep(0.1, 0.8, luma(k)));
}

float caustic(vec2 p) {
  float t = uTime;
  float n = noise(p * 7.0 + vec2(t * 0.11, t * 0.07)) * 0.65
          + noise(p * 17.0 - vec2(t * 0.09, -t * 0.13)) * 0.35;
  return pow(1.0 - abs(sin(n * 9.0 + t * 0.45)), 11.0);
}

vec3 ripple(vec2 p) {
  vec2 push = vec2(0.0);
  float ring = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 3.0) continue;
    vec2 d = p - r.xy;
    float dist = length(d) + 1e-4;
    float band = exp(-pow((dist - age * 0.32) / 0.06, 2.0)) * exp(-age * 1.3) * r.w;
    float wave = sin(dist * 80.0 - age * 9.0);
    push += d / dist * wave * band * 0.012;
    ring += max(wave, 0.0) * band;
  }
  return vec3(push, ring);
}

void main() {
  ivec2 ic = ivec2(gl_FragCoord.xy);
  T = bayer8(ic);
  T2 = bayer8(ic + ivec2(3, 5));
  vec2 cellPos = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float cell = 1.0 / uFit.x;            // one cell in units
  vec2 u = (cellPos - uFit.yz) * cell;  // unit space, y down
  vec2 L = vec2(-0.6, -0.8);            // toward the light: top left

  vec3 o = outline(u);
  float t = mod(o.y - uTheta0, TAU);
  int stone = 0;
  for (int i = 1; i < ${ct}; i++) {
    if (i >= uStoneN || t < uStones[i].x) break;
    stone = i;
  }
  vec4 st = uStones[stone];
  float s1 = stone + 1 < uStoneN ? uStones[min(stone + 1, ${ct-1})].x : TAU;
  float f = (t - st.x) / max(s1 - st.x, 1e-4);
  float radius = o.z - uShape.z * 0.5;
  float joint = min(t - st.x, s1 - t) * radius;   // arc distance to the nearest joint
  float q = st.z - o.x;                            // depth inside the outer edge
  float depth = uShape.z * st.y * (1.0 + st.w * (2.0 * f - 1.0));
  float mortar = max(uWallInfo.w, cell * 1.05);

  // 1. Ground outside the stones: transparent, with a dithered drop shadow.
  if (q < 0.0) {
    float ds = outline(u - vec2(0.022, 0.034)).x - 0.004;
    float shade = 0.5 * smoothstep(0.012, -0.012, ds);
    outColor = shade > T ? vec4(uTok[0], 1.0) : vec4(0.0);
    return;
  }

  // 2. A coping stone, or the mortar between two stones.
  if (q < depth) {
    if (joint < mortar * 0.5) {
      outColor = vec4(ramp(0.22 + 0.1 * noise(u * 60.0)), 1.0);
      return;
    }
    vec2 n = vec2(cos(o.y), sin(o.y));
    n = vec2(n.x * uRot.x - n.y * uRot.y, n.x * uRot.y + n.y * uRot.x); // outward
    vec2 tangent = vec2(-n.y, n.x);
    float eOut = q, eIn = depth - q, eJoint = joint - mortar * 0.5;
    // Round the corners of each stone: a corner cell outside the round is mortar.
    float corner = max(0.018, cell * 2.2);
    float side = min(eOut, eIn);
    if (eJoint < corner && side < corner && length(vec2(corner - eJoint, corner - side)) > corner) {
      outColor = side == eOut ? vec4(0.0) : vec4(ramp(0.2), 1.0);
      return;
    }
    float e = min(eOut, min(eIn, eJoint));
    vec2 facing = e == eOut ? n : e == eIn ? -n : (t - st.x < s1 - t ? -tangent : tangent);
    float bevelWidth = max(0.022, cell * 1.6);
    float bevel = 1.0 - smoothstep(0.0, bevelWidth, e);
    float tone = uTones[stone / 4][stone % 4];
    float wear = noise(u * 13.0 + float(stone) * 7.1) - 0.5;
    float grain = noise(u * 70.0) - 0.5;
    float v = uLift.x + uLift.y * tone + 0.42 * dot(facing, L) * bevel + 0.16 * wear + 0.1 * grain;
    // A soft contact shadow where a stone meets its neighbours.
    v -= 0.18 * (1.0 - smoothstep(0.0, mortar * 1.6, eJoint));
    outColor = vec4(ramp(v), 1.0);
    return;
  }

  // 3. The water, with the submerged wall, the koi and its shadow.
  float inWater = q - depth;           // distance in from the inner edge of the stones
  vec3 rip = ripple(u);
  vec2 surf = u + rip.xy;
  float ca = caustic(surf - uPar * 0.4);
  // The wall goes down below the stones: deeper courses shift more (parallax)
  // and fade into the water.
  float wallShare = 0.0;
  float wallValue = 0.0;
  if (inWater < uWallInfo.x) {
    float k = inWater / uWallInfo.x;
    vec2 wp = surf - uPar * (0.25 + 0.6 * k);
    vec3 ow = outline(wp);
    float tw = mod(ow.y - uTheta0, TAU);
    float down = max(0.0, st.z - ow.x - depth);
    float course = floor(down / uWallInfo.y);
    float along = tw * (ow.z - uShape.z) / uWallInfo.z + 0.5 * mod(course, 2.0);
    // Bricks of at least 4 x 9 cells, with joints of one cell.
    float courseH = max(uWallInfo.y, cell * 4.0);
    float brickL = max(uWallInfo.z, cell * 9.0);
    course = floor(down / courseH);
    along = tw * (ow.z - uShape.z) / brickL + 0.5 * mod(course, 2.0);
    bool line = fract(down / courseH) * courseH < cell ||
                fract(along) * brickL < cell;
    wallShare = 1.0 - smoothstep(0.3, 1.0, k);
    wallValue = line ? 0.1 : 0.46 - 0.22 * k + 0.16 * (hash(vec2(course, floor(along))) - 0.5);
  }
  float deep = smoothstep(0.0, 0.42, inWater);
  float ao = 1.0 - smoothstep(0.0, 0.05, inWater);
  float overhang = smoothstep(-0.004, 0.02, outline(u + L * 0.05).x + uShape.z);
  vec4 koiShadow = koiAt(surf - uPar * 1.5 - vec2(0.03, 0.045) * (1.0 - 0.6 * uBody.z), cell);
  float w = uLift.z + 0.3 - 0.3 * deep + 0.55 * ca + 0.5 * rip.z
            - 0.3 * ao - 0.26 * overhang - 0.4 * koiShadow.a;
  vec3 color = pair(0, 3, w);
  if (ca > 0.82 && w > 0.62) color = pair(3, 2, (ca - 0.82) * 3.0);
  if (wallShare > T2) color = ramp(wallValue - 0.25 * overhang);

  vec4 koi = koiAt(surf - uPar, cell);
  if (koi.a * (1.0 - 0.5 * uBody.z) > T2 && koi.a > 0.02) {
    vec3 k = koi.rgb / koi.a;
    color = koiInk(k);
    // A deep koi is tinted by the water: some cells take the water color.
    if (uBody.z * 0.55 > fract(T + 0.37)) color = pair(0, 3, w);
  }

  // Food floats on the surface, above the koi.
  for (int i = 0; i < 3; i++) {
    vec4 fd = uFood[i];
    if (fd.w <= 0.0) continue;
    float dist = length(u - uPar * 0.4 - fd.xy);
    float r = max(fd.z, cell * 0.9);
    if (dist < r && fd.w > T) color = uTok[4];
    else if (dist < r + cell && fd.w > T) color = uTok[0];
  }
  outColor = vec4(color, 1.0);
}`;function Gt(o,a,e){let n=o.createShader(a);if(o.shaderSource(n,e),o.compileShader(n),!o.getShaderParameter(n,o.COMPILE_STATUS))throw new Error(o.getShaderInfoLog(n)||"shader compile failed");return n}async function he(o){let a=await fetch(o);if(!a.ok)throw new Error(`${o}: HTTP ${a.status}`);let e=o.endsWith(".webp")?"image/webp":"image/png",n=new Blob([await a.arrayBuffer()],{type:e});return createImageBitmap(n,{premultiplyAlpha:"none",colorSpaceConversion:"none"})}var Jt=.48,fe=.03;async function Te(o,a={}){let e={palette:"css",mode:"auto",base:"koi",body:"white",cell:2,parallax:!0,waterSpeed:1,tailBlend:!0,fixedStep:!0,label:"A koi swims in a small stone pond.",...a},n=matchMedia("(prefers-reduced-motion: reduce)"),i=matchMedia("(prefers-color-scheme: dark)"),h=()=>e.still??n.matches,c=document.createElement("canvas");c.setAttribute("role","img"),c.setAttribute("aria-label",e.label),c.style.cssText="display:block;margin:auto;image-rendering:pixelated;touch-action:manipulation",o.append(c);let l=Ct(e.seed??Lt("koi-pond","tonywonguf"),{rim:e.rim}),g=Ft(l),m=Nt(l),y=await(await fetch(`${e.base}/koi.json`)).json(),b=y.bodies[e.body]?e.body:Object.keys(y.bodies)[0],I=y.bodies[b].swim,[M,E]=await Promise.all([fetch(`${e.base}/${I.meta}`).then(u=>u.json()),he(`${e.base}/${I.src}`)]),O=M.grid,U=Ot(O,0,0).frames[0],K=M.rects[U*6+2],N=K/Jt;function at(){let u=e.mode==="dark"||e.mode==="auto"&&i.matches,f=e.palette;if(f==="css"){let w=getComputedStyle(o);f={};for(let P of["surface","content","muted","accent","signal"])f[P]=w.getPropertyValue(`--${P}`).trim()}return{set:Ht(f,u),dark:u}}function t(){let u=Math.min(devicePixelRatio||1,3),f=Math.max(1,Math.round(e.cell*u)),w=Math.max(8,Math.floor(o.clientWidth*u/f)),P=Math.max(8,Math.floor(o.clientHeight*u/f));return(c.width!==w||c.height!==P)&&(c.width=w,c.height=P,c.style.width=`${w*f/u}px`,c.style.height=`${P*f/u}px`),{width:w,height:P,...Ut(l,w,P,3)}}let _=(u,f)=>[(u-g[0])*N,(f-g[1])*N],j=(u,f)=>[u/N+g[0],f/N+g[1]],nt=y.info??{},T=zt({width:(g[2]-g[0])*N,height:(g[3]-g[1])*N,length:K,behavior:nt.behavior,seed:Lt(nt.observed_on,nt.total_contributions),pathSeed:e.pathSeed??crypto.getRandomValues(new Uint32Array(1))[0],boundary:{distance:(u,f)=>Pt(l,...j(u,f))*N,center:_(0,0)}}),s=c.getContext("webgl2",{antialias:!1,alpha:!0,premultipliedAlpha:!0,powerPreference:"low-power",preserveDrawingBuffer:!0}),W={frames:0,cpu:[],mode:s?"webgl2":"fallback"};if(!s){let u=me(c,t,l,at,M,E,U,N),f=()=>u();i.addEventListener("change",f);let w=new ResizeObserver(f);return w.observe(o),{canvas:c,stats:W,draw:u,set(P){Object.assign(e,P),u()},feed(){},destroy(){w.disconnect(),i.removeEventListener("change",f),c.remove()}}}let S=s.createProgram();if(s.attachShader(S,Gt(s,s.VERTEX_SHADER,le)),s.attachShader(S,Gt(s,s.FRAGMENT_SHADER,ue)),s.linkProgram(S),!s.getProgramParameter(S,s.LINK_STATUS))throw new Error(s.getProgramInfoLog(S));s.useProgram(S),s.bindBuffer(s.ARRAY_BUFFER,s.createBuffer()),s.bufferData(s.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),s.STATIC_DRAW);let B=s.getAttribLocation(S,"a");s.enableVertexAttribArray(B),s.vertexAttribPointer(B,2,s.FLOAT,!1,0,0);let x={},lt="uRes uFit uRot uHarm uShape uWallInfo uStones uTones uStoneN uTheta0 uTok uLift uSheet uRect uOff uMix uKoi uBody uPar uTime uRipples uFood";for(let u of lt.split(" "))x[u]=s.getUniformLocation(S,u);s.activeTexture(s.TEXTURE0),s.bindTexture(s.TEXTURE_2D,s.createTexture()),s.pixelStorei(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),s.pixelStorei(s.UNPACK_COLORSPACE_CONVERSION_WEBGL,s.NONE),s.texImage2D(s.TEXTURE_2D,0,s.RGBA8,s.RGBA,s.UNSIGNED_BYTE,E);for(let[u,f]of[[s.TEXTURE_MIN_FILTER,s.NEAREST],[s.TEXTURE_MAG_FILTER,s.NEAREST],[s.TEXTURE_WRAP_S,s.CLAMP_TO_EDGE],[s.TEXTURE_WRAP_T,s.CLAMP_TO_EDGE]])s.texParameteri(s.TEXTURE_2D,u,f);E.close?.(),s.uniform1i(x.uSheet,0),s.uniform2f(x.uRot,Math.cos(l.rotation),Math.sin(l.rotation)),s.uniform2fv(x.uHarm,m.harmonics),s.uniform4f(x.uShape,l.a,l.b,l.coping,l.overhang),s.uniform4f(x.uWallInfo,l.wall,l.course,l.brick,l.mortar),s.uniform4fv(x.uStones,m.stones);let rt=new Float32Array(ct);rt.set(m.tones),s.uniform4fv(x.uTones,rt),s.uniform1i(x.uStoneN,l.stones.length),s.uniform1f(x.uTheta0,l.theta0);let ot=null;function q(){let{set:u,dark:f}=at();ot=u,s.uniform3fv(x.uTok,_t(u)),s.uniform3f(x.uLift,f?.5:.6,f?.16:.2,f?.08:.04)}q();let $=Xt(1/60),Z=ut(T.state),J=0,G=new Float32Array(32),V=0;function r(u,f,w){G.set([u,f,J*e.waterSpeed,w],V*4),V=(V+1)%8}function d(){for(let u of T.drain()){let f=T.state;u.type==="eat"?r(...j(u.x,u.y),.9):f.depth<.45&&r(...j(f.x-Math.cos(f.heading)*K*.85,f.y-Math.sin(f.heading)*K*.85),.3*u.strength*(1-f.depth))}}function p(u){if(!e.fixedStep)return T.step(u),J+=Math.min(u,.25),Z=ut(T.state),d(),ut(T.state);let f=$.advance(u);for(let w=0;w<f;w++)Z=ut(T.state),T.step($.step),J+=$.step,d();return Kt(Z,ut(T.state),$.alpha)}let v=[{x:0,v:0},{x:0,v:0}],A=null,k=0,R=null,Y=()=>{R=c.getBoundingClientRect(),k=(R.top+R.height/2-innerHeight/2)/innerHeight},H=u=>{u.pointerType!=="touch"&&(R||Y(),A=[(u.clientX-R.left-R.width/2)/innerWidth,(u.clientY-R.top-R.height/2)/innerHeight])},z=()=>{R=null};addEventListener("pointermove",H,{passive:!0}),addEventListener("scroll",z,{passive:!0}),addEventListener("resize",z,{passive:!0});let tt=.022;function ft(u){if(!e.parallax||h())return[0,0];R||Y();let f=$t(A,k);return v=v.map((w,P)=>jt(w,f[P],u,5)),[v[0].x*tt,v[1].x*tt]}let D=ut(T.state),st=[0,0];function L(){let u=t();s.viewport(0,0,u.width,u.height),s.uniform2f(x.uRes,u.width,u.height),s.uniform3f(x.uFit,u.scale,u.cx,u.cy);let f=D;if(h()){let mt=_(.05,.02);f={x:mt[0],y:mt[1],heading:-.35,phase:0,stroke:0,bend:-.25,depth:.25}}let w=Ot(O,f.phase,f.stroke);e.tailBlend||(w.phaseMix=0);let P=new Float32Array(16),Tt=new Float32Array(8);w.frames.forEach((mt,Dt)=>{let Rt=M.rects.slice(mt*6,mt*6+6);P.set(Rt.slice(0,4),Dt*4),Tt.set([Rt[4]-M.head[0],Rt[5]-M.head[1]],Dt*2)}),s.uniform4fv(x.uRect,P),s.uniform2fv(x.uOff,Tt),s.uniform2f(x.uMix,w.phaseMix,w.strokeMix);let[Qt,Zt]=j(f.x,f.y);s.uniform4f(x.uKoi,Qt,Zt,Math.cos(f.heading),Math.sin(f.heading)),s.uniform3f(x.uBody,N,f.bend/K,f.depth),s.uniform2f(x.uPar,st[0],st[1]),s.uniform1f(x.uTime,h()?7:J*e.waterSpeed),s.uniform4fv(x.uRipples,G),s.uniform4fv(x.uFood,de(T.state,K,j)),s.drawArrays(s.TRIANGLES,0,3),W.frames++}let F=!1,Q=0,X=0,dt=16.7,xt=0;function vt(u){if(Q=0,!F||document.hidden||h())return;let f=X?u-X:0;if(X&&(dt+=(Math.min(f,50)-dt)*.1),xt++,dt>=11||xt%2===0){let w=performance.now(),P=X?(u-X)/1e3:0;X=u,D=p(P),st=ft(Math.min(P,.1)),L(),W.cpu.length<600&&W.cpu.push(performance.now()-w)}Q=requestAnimationFrame(vt)}function it(){X=0,$.reset(),h()?L():F&&!Q&&(Q=requestAnimationFrame(vt))}let yt=new IntersectionObserver(([u])=>{F=u.isIntersecting,W.visible=F,F&&it()});yt.observe(c);let Mt=new ResizeObserver(()=>{R=null,(h()||!F)&&L()});Mt.observe(o);let wt=()=>it();document.addEventListener("visibilitychange",wt);let bt=()=>{q(),L()};i.addEventListener("change",bt),n.addEventListener("change",it);function kt(u,f){return h()||Pt(l,u,f)>-l.overhang?!1:(r(u,f,1),T.feed(..._(u,f)),!0)}function At(u){let f=t(),w=c.getBoundingClientRect(),P=(u.clientX-w.left)/w.width*f.width,Tt=(u.clientY-w.top)/w.height*f.height;kt((P-f.cx)/f.scale+st[0]*.4,(Tt-f.cy)/f.scale+st[1]*.4)}return c.addEventListener("pointerdown",At),c.addEventListener("webglcontextlost",u=>u.preventDefault()),L(),it(),{canvas:c,gl:s,koi:T,shape:l,stats:W,draw:L,feed:kt,get palette(){return ot},set(u){Object.assign(e,u),u.label&&c.setAttribute("aria-label",u.label),q(),L(),it()},stepAndDraw(u){D=p(u),L()},destroy(){yt.disconnect(),Mt.disconnect(),document.removeEventListener("visibilitychange",wt),i.removeEventListener("change",bt),n.removeEventListener("change",it),removeEventListener("pointermove",H),removeEventListener("scroll",z),removeEventListener("resize",z),Q&&cancelAnimationFrame(Q),s.getExtension("WEBGL_lose_context")?.loseContext(),c.remove()}}}function de(o,a,e){let n=new Float32Array(4*St);return o.foods.slice(-St).forEach((i,h)=>{let c=o.time-i.born,l=It-c,g=Math.min(1,c/.2);l<2.5&&(g*=.25+.75*(.5+.5*Math.cos(2*Math.PI*(2+(2.5-l)*1.6)*(2.5-l)))),l<=0&&(g=0);let[m,y]=e(i.x,i.y);n.set([m,y,fe*Jt,Math.max(0,g)],h*4)}),n}function me(o,a,e,n,i,h,c,l){return function(){let m=a(),y=o.getContext("2d"),b=_t(n().set),I=S=>[b[S*3]*255,b[S*3+1]*255,b[S*3+2]*255],M=y.createImageData(m.width,m.height),[E,O,U,K,N,at]=i.rects.slice(c*6,c*6+6),t=Math.max(1,Math.round(U/l*m.scale)),_=Math.max(1,Math.round(K/l*m.scale)),j=document.createElement("canvas");j.width=t,j.height=_;let nt=j.getContext("2d");nt.drawImage(h,E,O,U,K,0,0,t,_);let T=nt.getImageData(0,0,t,_).data,s=Math.round(m.cx+((N-i.head[0])/l+.1)*m.scale),W=Math.round(m.cy+(at-i.head[1])/l*m.scale);for(let S=0;S<m.height;S++)for(let B=0;B<m.width;B++){let x=pe(B,m.height-1-S),lt=(B+.5-m.cx)/m.scale,rt=(S+.5-m.cy)/m.scale,ot=Yt(e,lt,rt),q=null;if(ot>0)Yt(e,lt-.022,rt-.034)<0&&x<.5&&(q=I(0));else if(-ot<e.coping){let Z=((Math.atan2(rt,lt)-e.rotation-e.theta0)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),G=e.stones.some(V=>Math.abs(Z-V.start)*.8<e.mortar)?.22:.7-.25*Math.max(0,-ot/e.coping-.7);q=I(Vt(G,x))}else{let $=-ot-e.coping,Z=.38-.34*Math.min(1,$/.42)-.3*Math.max(0,1-$/.05);q=I(Z>x?3:0);let J=B-s,G=S-W;if(J>=0&&G>=0&&J<t&&G<_){let V=(G*t+J)*4;if(T[V+3]>128){let[r,d,p]=[T[V],T[V+1],T[V+2]],v=(Math.max(r,d,p)-Math.min(r,d,p))/255,A=(.2126*r+.7152*d+.0722*p)/255;q=v>.3&&x<.8?I(r>=p?4:3):I(Vt(A,x))}}}q&&M.data.set([...q,255],(S*m.width+B)*4)}y.putImageData(M,0,0)}}function Vt(o,a){let e=Math.min(1,Math.max(0,o))*2,n=Math.floor(e);return Math.min(2,n+(e-n>a?1:0))}function Yt(o,a,e){let n=Math.cos(o.rotation),i=Math.sin(o.rotation),h=a*n+e*i,c=-a*i+e*n,l=Math.atan2(c,h),g=o.a*o.b/Math.hypot(o.b*Math.cos(l),o.a*Math.sin(l)),m=1;return o.harmonics.forEach(([y,b],I)=>m+=y*Math.cos((I+1)*l+b)),Math.hypot(h,c)-g*m}function pe(o,a){let e=a&7,n=e^o&7;return(((n&1)<<5|(e&1)<<4|(n&2)<<2|(e&2)<<1|(n&4)>>1|(e&4)>>2)+.5)/64}export{pe as bayer,Te as mountPond};
