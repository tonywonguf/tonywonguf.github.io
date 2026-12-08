const e=Math.PI*2;function t(...e){let t=0x811c9dc5;for(let n of e.join(`|`))t^=n.codePointAt(0),t=Math.imul(t,16777619)>>>0;return t>>>0}function n(t){let n=t>>>0,r=()=>{n=n+0x6d2b79f5>>>0;let e=n;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296};return{next:r,range:(e,t)=>e+(t-e)*r(),normal(){let t=Math.max(r(),1e-12);return Math.sqrt(-2*Math.log(t))*Math.cos(e*r())}}}const r={"deep-rest":{cruise:.07,burst:.35,coast:5,stroke:.7,wander:.1,meander:.16,depth:.8},rest:{cruise:.14,burst:.5,coast:3.4,stroke:.65,wander:.14,meander:.24,depth:.55},"surface-feeding":{cruise:.2,burst:.7,coast:2.2,stroke:.55,wander:.26,meander:.38,depth:.05},dart:{cruise:.28,burst:1.7,coast:1.2,stroke:.4,wander:.42,meander:.3,depth:.3},cruise:{cruise:.34,burst:.9,coast:1.8,stroke:.6,wander:.2,meander:.36,depth:.35}};function i(e,t){return Math.atan2(Math.sin(t-e),Math.cos(t-e))}function a(t){let r=n(t);return{turnMemory:r.range(2.2,4.2),meanderFrequencies:[r.range(.03,.07),r.range(.09,.16)],meanderPhases:[r.range(0,e),r.range(0,e)],meanderShare:r.range(.35,.8),handedness:r.range(-.07,.07),vigor:r.range(.85,1.2),patience:r.range(.75,1.35)}}function o(t){let o=r[t.behavior]??r.cruise,s=a(t.seed??1),c=n(t.pathSeed??t.seed??1),l=t.length,u=t.width,d=t.height,f=t.boundary??null,p=f?.55:1,m=()=>p*Math.min(.6*l,.3*Math.min(u,d)),h=(e,t)=>-f.distance(e,t);function g(e,t){let n=.5,r=f.distance(e+n,t)-f.distance(e-n,t),i=f.distance(e,t+n)-f.distance(e,t-n),a=Math.hypot(r,i)||1;return[r/a,i/a]}function _(e,t){for(let n=0;n<4;n++){let n=h(e.x,e.y);if(n>=t)return;let[r,i]=g(e.x,e.y);e.x-=r*(t-n),e.y-=i*(t-n)}}function v(e){for(let t=0;t<64;t++){let t=c.range(0,u),n=c.range(0,d);if(h(t,n)>=e)return{x:t,y:n}}return{x:f.center[0],y:f.center[1]}}let y=Array.from({length:5},()=>{let t=c.range(0,e),n=c.range(2.5,6)*l;return{kx:Math.cos(t)*e/n,ky:Math.sin(t)*e/n,omega:c.range(.03,.09),phase:c.range(0,e),amplitude:.05*l*n/e/5}}),b=Math.min(l,.35*Math.min(u,d)),x=f?v(b):{x:c.range(b,u-b),y:c.range(b,d-b)},S=x.x,C=x.y,w=()=>f?f.center:[u/2,d/2],T={time:0,x:S,y:C,heading:Math.atan2(w()[1]-C,w()[0]-S)+c.range(-1.2,1.2),turnRate:0,turnAccel:0,wander:0,speed:o.cruise*l,stroke:0,thrust:0,phase:c.range(0,e),depth:o.depth,bend:0,wallStrength:0,food:null,foods:[],turning:0,interest:null},E=0,D=0,O=1,k=0,A=0,j=0,M=0,N=c.range(.2,1.5)*o.coast,P=[];function F(e,t,n){let r=0,i=0;for(let a of y){let o=a.amplitude*Math.cos(a.kx*e+a.ky*t+a.omega*n+a.phase);r+=o*a.ky,i-=o*a.kx}return[r,i]}function I(){let t=T.heading+.5*T.turnRate,n=(.6*l+1.6*T.speed)*p,r=T.x+Math.cos(t)*n,a=T.y+Math.sin(t)*n,o=O*Math.min(2*m(),.36*Math.min(u,d)),s=e=>{let t=Math.min(Math.max(1-e/o,0),1.5);return t*t},_=1.1*l*p,v=e=>{let t=Math.min(Math.max(1-e/_,0),1);return 2.5*t*t},y,b;if(f){let e=s(h(r,a)),t=v(h(T.x,T.y)),n=e>0?g(r,a):[0,0],i=t>0?g(T.x,T.y):[0,0];y=-e*n[0]-t*i[0],b=-e*n[1]-t*i[1]}else y=s(r)-s(u-r)+v(T.x)-v(u-T.x),b=s(a)-s(d-a)+v(T.y)-v(d-T.y);if(y===0&&b===0)return T.wallStrength=0,k=0,0;let x=Math.min(1,Math.hypot(y,b)),S=i(t,Math.atan2(Math.sin(t)+2.5*b,Math.cos(t)+2.5*y));return x<.1&&(k=0),k===0&&x>=.1&&(k=Math.abs(S)>2.6?c.next()<.5?-1:1:Math.sign(S)||1,D=c.range(-.5,.5),O=c.range(.65,1.35)),S+=D*x,k>0&&S<-1.6&&(S=Math.min(S+e,Math.PI)),k<0&&S>1.6&&(S=Math.max(S-e,-Math.PI)),T.wallStrength=x,(T.food?.35:1)*3*x*S}function L(e){let[t,n]=w(),r=Math.atan2(n-T.y,t-T.x),a=i(T.heading,r),o=()=>T.turning*(2.2+.6*T.stroke);if(T.turning!==0)return Math.abs(a)>.9?o():(T.turning=0,T.food||(te(c.range(.6,.95)),M=E),0);let s=f?h(T.x,T.y):Math.min(T.x,T.y,u-T.x,d-T.y),m=Math.min((.5*l+.9*T.speed)*p,.35*Math.min(u,d)),g=Math.abs(a)>1.9;return j=s<.8*l?j+e:0,s<m&&g||j>1&&Math.abs(a)>.9?(j=0,T.turning=Math.abs(a)>2.9?c.next()<.5?-1:1:Math.sign(a)||1,o()):0}function R(){T.foods=T.foods.filter(e=>T.time-e.born<8);let e=null,t=1/0;for(let n of T.foods){let r=Math.hypot(n.x-T.x,n.y-T.y);r<t&&(e=n,t=r)}T.food=e}function z(){if(!T.food)return 0;let e=Math.atan2(T.food.y-T.y,T.food.x-T.x);return 1.6*i(T.heading,e)}function ee(){let e=m();T.interest=f?v(e):{x:c.range(e,u-e),y:c.range(e,d-e)},A=c.range(5,14)}function B(e){T.interest||ee(),A-=e;let t=Math.hypot(T.interest.x-T.x,T.interest.y-T.y)<.6*l;(A<=0||t)&&ee();let n=Math.atan2(T.interest.y-T.y,T.interest.x-T.x);return .35*i(T.heading,n)}function te(e){T.thrust=Math.min(1,e*s.vigor*c.range(.7,1.15)),E=o.stroke*c.range(.6,1.4),P.push({type:`stroke`,x:T.x,y:T.y,strength:T.thrust})}function ne(t){let n=T.time,r=s.turnMemory;T.wander+=-T.wander/r*t+o.wander*Math.sqrt(2/r*t)*c.normal();let[i,a]=s.meanderFrequencies,[p,m]=s.meanderPhases,h=o.meander*(Math.sin(e*i*n+p)+s.meanderShare*Math.sin(e*a*n+m))+s.handedness;R();let g=L(t),v=I(),y=z()+(T.food?0:B(t)),b=T.food?.3:1-Math.min(1,Math.abs(v)/1.5),x=1.2+1.6*T.stroke+1.4*T.wallStrength,S=g===0?Math.max(-x,Math.min(x,b*(T.wander+h)+v+y)):g,C=3.2;T.turnAccel+=(C*C*(S-T.turnRate)-2*C*T.turnAccel)*t,T.turnRate+=T.turnAccel*t,T.heading+=T.turnRate*t,M=Math.max(0,M-t);let w=(T.wallStrength>.45&&M<=0||T.turning!==0)&&!T.food;w&&E>0&&(E=Math.min(E,t)),w&&(N=Math.max(N,.4)),E>0?(E-=t,E<=0&&(T.thrust=0,N=o.coast*s.patience*c.range(.5,1.6)*(T.food?.3:1))):(N-=t,N<=0&&te(T.food?1:c.range(.45,1))),T.stroke+=(T.thrust-T.stroke)*Math.min(1,7*t);let D=(1-.3*Math.min(1,Math.abs(T.turnRate)/2))*(1-.35*T.wallStrength),O=+!!T.food,k=Math.min(1,Math.min(u,d)/(3*l)),A=l*(Math.max(o.cruise,.3*O)+Math.max(o.burst,1.1*O)*k*T.stroke)*D,j=T.stroke>.3?.5:T.wallStrength>.45?.8:1.7;T.speed+=(A-T.speed)/j*t;let[ee,ne]=F(T.x,T.y,n);T.x+=(Math.cos(T.heading)*T.speed+ee)*t,T.y+=(Math.sin(T.heading)*T.speed+ne)*t,f?_(T,2):(T.x=Math.min(Math.max(T.x,2),u-2),T.y=Math.min(Math.max(T.y,2),d-2));let re=.7+2.1*T.stroke+.25*Math.abs(T.turnRate);T.phase=(T.phase+e*re*t)%e;let ie=T.food?0:o.depth;T.depth+=(ie-T.depth)/(T.food?1.2:7)*t+.12*Math.sqrt(2/7*t)*c.normal(),T.depth=Math.min(1,Math.max(0,T.depth));let ae=T.turnRate/Math.max(T.speed,.4*l),oe=Math.max(-1.2,Math.min(1.2,-.3*ae*l-.2*T.turnRate));T.bend+=(oe-T.bend)*Math.min(1,3.5*t),T.food&&Math.hypot(T.food.x-T.x,T.food.y-T.y)<.35*l&&(P.push({type:`eat`,x:T.food.x,y:T.food.y,strength:1}),T.foods=T.foods.filter(e=>e!==T.food),T.food=null),T.time+=t}return{state:T,traits:s,style:o,step(e){let t=Math.min(Math.max(e,0),.25);for(;t>1e-9;){let e=Math.min(.016666666666666666,t);ne(e),t-=e}},resize(e,t){if(u=e,d=t,f)return _(T,2);T.x=Math.min(Math.max(T.x,2),u-2),T.y=Math.min(Math.max(T.y,2),d-2)},feed(e,t){let n=Math.min(.4*l,.25*Math.min(u,d)),r=f?{x:e,y:t,born:T.time}:{x:Math.min(Math.max(e,n),u-n),y:Math.min(Math.max(t,n),d-n),born:T.time};for(f&&_(r,n),T.foods.push(r);T.foods.length>3;)T.foods.shift();R(),E<=0&&te(1)},boundaryDistance(e,t){return f?f.distance(e,t):-Math.min(e,t,u-e,d-t)},drain(){return P.splice(0,P.length)}}}const s=Math.PI*2;function c(e,t={}){let r=n(e>>>0),i={a:1,b:1/(t.aspect??r.range(1.28,1.42)),rotation:r.range(-.1,.1),harmonics:[[r.range(.012,.03),r.range(0,s)],[r.range(.025,.05),r.range(0,s)],[r.range(.018,.035),r.range(0,s)],[r.range(.008,.018),r.range(0,s)],[r.range(.004,.01),r.range(0,s)]],coping:t.rim??.15,overhang:.035,wall:.15,course:.028,brick:.075,mortar:.011,theta0:r.range(0,s)};return i.stones=m(i,r),i}function l(e,t){let n=Math.cos(t),r=Math.sin(t),i=e.a*e.b/Math.hypot(e.b*n,e.a*r),a=1;return e.harmonics.forEach(([e,n],r)=>{a+=e*Math.cos((r+1)*t+n)}),i*a}function u(e,t,n){let r=Math.cos(e.rotation),i=Math.sin(e.rotation),a=t*r+n*i,o=-t*i+n*r,s=Math.atan2(o,a),c=l(e,s),u=(l(e,s+.01)-l(e,s-.01))/.02;return(Math.hypot(a,o)-c)/Math.sqrt(1+u*u/(c*c))}function d(e,t,n){return u(e,t,n)+e.coping-e.overhang}function f(e,t=360){let n=[1/0,1/0,-1/0,-1/0],r=Math.cos(e.rotation),i=Math.sin(e.rotation);for(let a=0;a<t;a++){let o=a/t*s,c=l(e,o),u=Math.cos(o)*c,d=Math.sin(o)*c,f=u*r-d*i,p=u*i+d*r;n[0]=Math.min(n[0],f),n[1]=Math.min(n[1],p),n[2]=Math.max(n[2],f),n[3]=Math.max(n[3],p)}return n}function p(e,t,n,r=3){let[i,a,o,s]=f(e),c=Math.max(1e-6,Math.min((t-2*r)/(o-i),(n-2*r)/(s-a)));return{scale:c,cx:t/2-(i+o)/2*c,cy:n/2-(a+s)/2*c}}function m(e,t){let n=[0],r=null;for(let t=0;t<=720;t++){let i=e.theta0+t/720*s,a=l(e,i)-e.coping/2,o=[Math.cos(i)*a,Math.sin(i)*a];r&&n.push(n[n.length-1]+Math.hypot(o[0]-r[0],o[1]-r[1])),r=o}let i=n[720],a=Math.max(8,Math.min(48,Math.round(i/(2.1*e.coping)))),o=Array.from({length:a},()=>t.range(.6,1.5)),c=o.reduce((e,t)=>e+t,0),u=[],d=0,f=0,p=e=>{for(;f<720&&n[f+1]<e;)f++;let t=n[f+1]-n[f]||1;return(f+(e-n[f])/t)/720*s};for(let e=0;e<a;e++){let n=p(d);d+=o[e]/c*i;let r=e===a-1?s:p(d);u.push({start:n,end:r,length:o[e]/c*i,width:t.range(.86,1.14),outer:t.range(-.008,.012),skew:t.range(-.12,.12),tone:t.range(-1,1)})}return u}function h(e){let t=/* @__PURE__ */ new Float32Array(192);e.stones.forEach((e,n)=>t.set([e.start,e.width,e.outer,e.skew],n*4));let n=/* @__PURE__ */ new Float32Array(10);return e.harmonics.forEach((e,t)=>n.set(e,t*2)),{stones:t,harmonics:n,tones:e.stones.map(e=>e.tone)}}const g=Math.PI*2,_=[`surface`,`content`,`muted`,`accent`,`signal`],v={light:{surface:`#f3efe6`,content:`#1d2321`,muted:`#8a8f86`,accent:`#2f7d72`,signal:`#d2552f`},dark:{surface:`#121615`,content:`#e9e5da`,muted:`#6f746c`,accent:`#5fb3a3`,signal:`#f07a4f`}};function y(e){if(typeof e!=`string`)return null;let t=e.trim(),n=t.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);if(n){let e=n[1];e.length===3&&(e=[...e].map(e=>e+e).join(``));let t=parseInt(e,16);return[(t>>16)/255,(t>>8&255)/255,(t&255)/255]}return n=t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i),n?[n[1],n[2],n[3]].map(e=>Math.min(255,+e)/255):null}function b([e,t,n]){let r=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4;return .2126*r(e)+.7152*r(t)+.0722*r(n)}function x(e,t){let n=t?`dark`:`light`,r=e&&(e[n]??(e.surface?e:null)),i={};for(let e of _)i[e]=y(r?.[e])??y(v[n][e]);return i}function S(e){return[...[`surface`,`content`,`muted`].map(t=>e[t]).sort((e,t)=>b(e)-b(t)),e.accent,e.signal]}function C(e=1/60,t=.25){let n=0;return{step:e,advance(r){n+=Math.min(Math.max(r,0),t);let i=Math.floor(n/e+1e-9);return n-=i*e,n<0&&(n=0),i},get alpha(){return Math.min(1,n/e)},reset(){n=0}}}const w=[`x`,`y`,`heading`,`phase`,`stroke`,`bend`,`depth`];function T(e){let t={};for(let n of w)t[n]=e[n];return t}function E(e,t,n){let r=(e,t)=>e+(t-e)*n,a=((t.phase-e.phase)%g+g)%g;return{x:r(e.x,t.x),y:r(e.y,t.y),heading:e.heading+i(e.heading,t.heading)*n,phase:(e.phase+a*n)%g,stroke:r(e.stroke,t.stroke),bend:r(e.bend,t.bend),depth:r(e.depth,t.depth)}}function D(e,t,n){let r=e.phases,i=(t/g%1+1)%1*r,a=Math.floor(i)%r,o=(a+1)%r,s=i-Math.floor(i),c=e.strokes,l=0;for(;l<c.length-2&&n>c[l+1];)l++;let u=Math.min(l+1,c.length-1),d=c[u]-c[l],f=d>0?Math.min(1,Math.max(0,(n-c[l])/d)):0,p=(e,t)=>e*r+t;return{frames:[p(l,a),p(l,o),p(u,a),p(u,o)],phaseMix:s,strokeMix:f}}function O(e,t,n,r=6){let i=e.x-t,a=Math.exp(-r*n),o=(e.v+r*i)*n;return{x:t+(i+o)*a,v:(e.v-r*o)*a}}function k(e,t){let n=e=>Math.max(-1,Math.min(1,e));return[e?n(e[0]*2):0,n((e?n(e[1]*2):0)*.6+n(t*2)*.6)]}const A=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,j=e=>e<=.0031308?12.92*e:1.055*Math.max(e,0)**(1/2.4)-.055;function M([e,t,n]){let[r,i,a]=[A(e),A(t),A(n)],o=Math.cbrt(.4122214708*r+.5363325363*i+.0514459929*a),s=Math.cbrt(.2119034982*r+.6806995451*i+.1073969566*a),c=Math.cbrt(.0883024619*r+.2817188376*i+.6299787005*a);return[.2104542553*o+.793617785*s-.0040720468*c,1.9779984951*o-2.428592205*s+.4505937099*c,.0259040371*o+.7827717662*s-.808675766*c]}function N([e,t,n]){let r=(e+.3963377774*t+.2158037573*n)**3,i=(e-.1055613458*t-.0638541728*n)**3,a=(e-.0894841775*t-1.291485548*n)**3;return[4.0767416621*r-3.3077115913*i+.2309699292*a,-1.2684380046*r+2.6097574011*i-.3413193965*a,-.0041960863*r-.7034186147*i+1.707614701*a].map(e=>Math.min(1,Math.max(0,j(e))))}function P(e,t,n){let r=M(e),i=M(t);return N(r.map((e,t)=>e+(i[t]-e)*n))}function F(e,t){let n=b(e),r=b(t);return(Math.max(n,r)+.05)/(Math.min(n,r)+.05)}function I(e,t,n,r){for(let i=0;i<=20;i++){let a=P(e,r,i/20);if(F(a,t)>=n)return a}return r}function L(e){let[,t,n]=M(e);return(Math.atan2(n,t)*180/Math.PI+360)%360}const R=[`water`,`deep`,`glint`,`ripple`,`stoneA`,`stoneB`,`stoneHi`,`stoneLo`,`gap`,`ground`,`koiLight`,`koiMid`,`koiSpot`,`outline`,`petal`,`petalShade`,`leaf`,`leafShade`,`pad`,`padShade`,`flower`,`ice`,`iceEdge`];function z(e,t){let[n,r,i,a,o]=S(e),s=(e,t)=>{let[n,r,i]=M(e);return N([n*t,r*t,i*t])},c=t?P(n,a,.06):n,l=I(P(n,a,t?.2:.1),c,1.3,r),u=I(F(a,l)>=F(o,l)?a:o,l,2.2,i),d=a[0]-a[2]>=o[0]-o[2]?a:o,f=e=>Math.abs((L(e)-140+540)%360-180),p=f(a)<=f(o)?a:o,m=I(d,l,2,i),h=I(p,l,1.8,i),g=t?P(n,r,.62):P(r,i,.5),_=e.surface;return{water:l,deep:c,glint:P(i,a,.1),ripple:P(l,i,.45),stoneA:g,stoneB:t?P(n,r,.5):P(r,i,.32),stoneHi:t?P(r,i,.4):P(g,i,.75),stoneLo:t?P(n,r,.25):P(r,n,.45),gap:t?P(n,r,.12):P(r,n,.6),ground:t?s(_,.6):P(_,n,.2),koiLight:i,koiMid:P(i,r,.55),koiSpot:u,outline:s(c,.55),petal:I(P(d,i,.55),l,2.5,i),petalShade:m,leaf:m,leafShade:P(m,n,.3),pad:h,padShade:P(h,l,.45),flower:I(P(d,i,.4),h,1.6,i),ice:I(P(i,a,.12),l,2.5,i),iceEdge:i}}function ee(e){return new Float32Array(R.flatMap(t=>e[t]))}const B=[``,`spring`,`summer`,`autumn`,`winter`],te=e=>Math.max(0,B.indexOf(e??``));function ne(e,t,n,r=[0,0]){let i={spring:{n:5,size:.034,speed:.05,spin:.35},summer:{n:2,size:.12,speed:.012,spin:.04},autumn:{n:3,size:.06,speed:.035,spin:.25}}[e];if(!i)return[];let a=[];for(let o=0;o<i.n;o++){let s=.25+.5*((o*.618034+.31)%1),c=o*2.39996+.7,l=o%2?-1:1,u=i.speed/s*l,d=r[0]+s*.82*Math.cos(c+u*t),f=r[1]+s*.55*Math.sin(c+u*t*1.13),p=i.size*(e===`summer`&&o?.55:1);for(let e=0;e<20&&n(d,f)>-p*1.3;e++)d=r[0]+(d-r[0])*.92,f=r[1]+(f-r[1])*.92;a.push([d,f,c+i.spin*l*t,p])}return a}function re(e){let t=/* @__PURE__ */ new Float32Array(24);return e.slice(0,6).forEach((e,n)=>t.set(e,n*4)),t}const ie=`#version 300 es
precision highp float;
precision highp int;
#define TAU 6.28318531
// The pond colors (POND_COLORS in pond-frame.js).
#define WATER 0
#define DEEP 1
#define GLINT 2
#define RIPPLE 3
#define STONE_A 4
#define STONE_B 5
#define STONE_HI 6
#define STONE_LO 7
#define GAP 8
#define GROUND 9
#define KOI_LIGHT 10
#define KOI_MID 11
#define KOI_SPOT 12
#define OUTLINE 13
#define PETAL 14
#define PETAL_SHADE 15
#define LEAF 16
#define LEAF_SHADE 17
#define PAD 18
#define PAD_SHADE 19
#define FLOWER 20
#define ICE 21
#define ICE_EDGE 22
uniform vec2 uRes;        // canvas size in cells
uniform vec3 uFit;        // cells per unit, cell x and y of the unit origin
uniform vec2 uRot;        // cos, sin of the pond rotation
uniform vec2 uHarm[5];    // outline harmonics: amplitude, phase
uniform vec4 uShape;      // a, b, coping depth, overhang
uniform vec4 uWallInfo;   // (unused), (unused), (unused), mortar width
uniform vec4 uStones[48]; // start angle, depth, outer, skew
uniform vec4 uTones[12];
uniform int uStoneN;
uniform float uTheta0;
uniform vec3 uCol[${R.length}];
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
uniform int uSeason;      // 0 none, 1 spring, 2 summer, 3 autumn, 4 winter
uniform vec4 uFloat[6]; // x, y (unit), angle, size (unit; 0 = none)
out vec4 outColor;

float T;   // the Bayer threshold of this cell (only for the soft rim dither)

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
// The koi at a unit point: the four tail frames, mixed, premultiplied. One
// sample per cell, so the edge is crisp.
vec4 koiAt(vec2 u) {
  vec2 d = (u - uKoi.xy) * uBody.x;
  if (dot(d, d) > 40000.0) return vec4(0.0);
  vec2 local = vec2(d.x * uKoi.z + d.y * uKoi.w, -d.x * uKoi.w + d.y * uKoi.z);
  local = unbend(local / (1.0 - 0.1 * uBody.z));
  vec4 a = mix(texel(0, floor(local - uOff[0])), texel(1, floor(local - uOff[1])), uMix.x);
  vec4 b = mix(texel(2, floor(local - uOff[2])), texel(3, floor(local - uOff[3])), uMix.x);
  return mix(a, b, uMix.y);
}
// Three solid koi tones: the strong colors go to the spot color, the rest to
// light or mid by lightness.
vec3 koiInk(vec3 k) {
  float chroma = max(k.r, max(k.g, k.b)) - min(k.r, min(k.g, k.b));
  if (chroma > 0.22) return uCol[KOI_SPOT];
  return luma(k) > 0.55 ? uCol[KOI_LIGHT] : uCol[KOI_MID];
}

// Caustic glints: thin bright lines, kept only in a few moving patches.
float caustic(vec2 p) {
  float t = uTime;
  float n = noise(p * 4.0 + vec2(t * 0.09, t * 0.06)) * 0.65
          + noise(p * 9.0 - vec2(t * 0.07, -t * 0.1)) * 0.35;
  float lines = pow(1.0 - abs(sin(n * 8.0 + t * 0.4)), 16.0);
  return lines * smoothstep(0.55, 0.75, noise(p * 2.2 - vec2(t * 0.05, t * 0.03)));
}

// The ripple rings: 1 cell wide; the strength of the ring at p, or 0.
float rings(vec2 p, float cell) {
  float best = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 r = uRipples[i];
    float life = 0.8 + 1.7 * r.w;
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > life) continue;
    float radius = 0.015 + age * 0.16;
    if (abs(length(p - r.xy) - radius) < cell * 0.6)
      best = max(best, 1.0 - age / life);
  }
  return best;
}

// A seasonal floater at p: a color number, or -1.
int floater(vec2 p, float cell) {
  for (int i = 0; i < 6; i++) {
    vec4 f = uFloat[i];
    if (f.w <= 0.0) continue;
    vec2 d = p - f.xy;
    if (dot(d, d) > f.w * f.w * 2.2) continue;
    float c = cos(f.z), s = sin(f.z);
    vec2 q = vec2(d.x * c + d.y * s, -d.x * s + d.y * c) / f.w;
    float px = cell / f.w;  // one cell in floater units
    if (uSeason == 1) {
      // A petal: a drop with a darker tip.
      if (length(q * vec2(1.0, 1.9)) < 1.0) return q.x > 0.4 ? PETAL_SHADE : PETAL;
    } else if (uSeason == 3) {
      // A leaf: a pointed lens with a midrib, an edge and a stem.
      float h = 0.45 * (1.0 - q.x * q.x);
      if (abs(q.x) < 1.0 && abs(q.y) < h)
        return abs(q.y) < px * 0.5 || abs(q.y) > h - px ? LEAF_SHADE : LEAF;
      if (q.x > -1.0 - 3.0 * px && q.x < -0.9 && abs(q.y) < px * 0.5) return LEAF_SHADE;
    } else if (uSeason == 2) {
      // A lily pad: a disc with a notch and a rim; a flower on the big pad.
      float r = length(q);
      float a = atan(q.y, q.x);
      if (r < 1.0 && (abs(a) > 0.3 || r < 0.1)) {
        if (i == 0 && length(q - vec2(-0.32, -0.28)) < 0.24) return FLOWER;
        if (r > 1.0 - 1.2 * px) return PAD_SHADE;
        if (r > 0.25 && abs(fract(a / TAU * 7.0 + 0.5) - 0.5) * TAU / 7.0 * r < px * 0.5) return PAD_SHADE;
        return PAD;
      }
    }
  }
  return -1;
}

void main() {
  ivec2 ic = ivec2(gl_FragCoord.xy);
  T = bayer8(ic);
  vec2 cellPos = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float cell = 1.0 / uFit.x;            // one cell in units
  vec2 u = (cellPos - uFit.yz) * cell;  // unit space, y down
  vec2 L = vec2(-0.6, -0.8);            // toward the light: top left

  vec3 o = outline(u);
  float t = mod(o.y - uTheta0, TAU);
  int stone = 0;
  for (int i = 1; i < 48; i++) {
    if (i >= uStoneN || t < uStones[i].x) break;
    stone = i;
  }
  vec4 st = uStones[stone];
  float s1 = stone + 1 < uStoneN ? uStones[min(stone + 1, 47)].x : TAU;
  float f = (t - st.x) / max(s1 - st.x, 1e-4);
  float radius = o.z - uShape.z * 0.5;
  float joint = min(t - st.x, s1 - t) * radius;   // arc distance to the nearest joint
  float q = st.z - o.x;                            // depth inside the outer edge
  float depth = uShape.z * st.y * (1.0 + st.w * (2.0 * f - 1.0));
  float mortar = max(uWallInfo.w, cell * 1.05);

  // 1. Ground outside the stones: transparent, with a solid pixel drop shadow.
  if (q < 0.0) {
    float ds = outline(u - vec2(0.016, 0.026)).x;
    outColor = ds < 0.0 ? vec4(uCol[GROUND], 1.0) : vec4(0.0);
    return;
  }

  // 2. A flat coping stone with a 1 px top highlight and a 1 px bottom shadow,
  // or the joint between two stones.
  if (q < depth) {
    if (joint < mortar * 0.5) {
      outColor = vec4(uCol[GAP], 1.0);
      return;
    }
    vec2 n = vec2(cos(o.y), sin(o.y));
    n = vec2(n.x * uRot.x - n.y * uRot.y, n.x * uRot.y + n.y * uRot.x); // outward
    vec2 tangent = vec2(-n.y, n.x);
    float eOut = q, eIn = depth - q, eJoint = joint - mortar * 0.5;
    // Round the corners of each stone: a corner cell outside the round is a gap.
    float corner = max(0.012, cell * 1.8);
    float side = min(eOut, eIn);
    if (eJoint < corner && side < corner && length(vec2(corner - eJoint, corner - side)) > corner) {
      outColor = side == eOut ? vec4(0.0) : vec4(uCol[GAP], 1.0);
      return;
    }
    float e = min(eOut, min(eIn, eJoint));
    vec2 facing = e == eOut ? n : e == eIn ? -n : (t - st.x < s1 - t ? -tangent : tangent);
    float tone = uTones[stone / 4][stone % 4];
    vec3 c = tone > 0.0 ? uCol[STONE_A] : uCol[STONE_B];
    if (e < cell) {
      float lit = dot(facing, L);
      if (lit > 0.25) c = uCol[STONE_HI];
      else if (lit < -0.25) c = uCol[STONE_LO];
    }
    outColor = vec4(c, 1.0);
    return;
  }

  // 3. The water: one flat color, a soft dither to the deep color near the
  // rim, the overhang shadow, glints, ripples, the koi and the surface layer.
  float inWater = q - depth;  // distance in from the inner edge of the stones
  vec3 color = uCol[WATER];
  float rim = 1.0 - inWater / 0.1;
  if (rim > 0.0 && rim * rim * 0.8 > T) color = uCol[DEEP];
  bool shade = outline(u + L * 0.03).x + uShape.z > 0.0;
  if (shade) color = uCol[DEEP];
  // The koi shadow on the pond floor: a solid copy of the koi, down and right.
  vec2 drop = vec2(0.045, 0.065) * (1.0 - 0.6 * uBody.z);
  if (koiAt(u - uPar * 1.5 - drop).a > 0.5) { color = uCol[DEEP]; shade = true; }
  if (!shade) {
    float ca = caustic(u - uPar * 0.4);
    if (ca > 0.85) color = uCol[GLINT];
    else if (ca > 0.7) color = uCol[RIPPLE];
  }
  float ring = rings(u, cell);
  if (ring > 0.0 && ring * 1.6 > T) color = uCol[RIPPLE];

  // The koi, with a 1 px outline.
  vec2 ku = u - uPar;
  vec4 k = koiAt(ku);
  if (k.a > 0.5) color = koiInk(k.rgb / k.a);
  else if (max(max(koiAt(ku + vec2(cell, 0.0)).a, koiAt(ku - vec2(cell, 0.0)).a),
               max(koiAt(ku + vec2(0.0, cell)).a, koiAt(ku - vec2(0.0, cell)).a)) > 0.5)
    color = uCol[OUTLINE];

  // Winter: a thin ice edge along the stones, 0 to 3 cells wide, in patches.
  if (uSeason == 4) {
    float ice = cell * 4.5 * max(0.0, noise(vec2(t * 7.0, 0.5)) - 0.35);
    if (inWater < ice - cell) color = uCol[ICE];
    else if (inWater < ice) color = uCol[ICE_EDGE];
  }
  // Spring petals, a summer lily pad, autumn leaves float on the surface.
  int fl = floater(u - uPar * 0.4, cell);
  if (fl >= 0) color = uCol[fl];

  // Food floats on the surface, above the koi.
  for (int i = 0; i < 3; i++) {
    vec4 fd = uFood[i];
    if (fd.w <= 0.0) continue;
    float dist = length(u - uPar * 0.4 - fd.xy);
    float r = max(fd.z, cell * 0.9);
    if (dist < r && fd.w > 0.5) color = uCol[KOI_SPOT];
    else if (dist < r + cell && fd.w > 0.5) color = uCol[OUTLINE];
  }
  outColor = vec4(color, 1.0);
}`;function ae(e,t,n){let r=e.createShader(t);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(e.getShaderInfoLog(r)||`shader compile failed`);return r}async function oe(e){let t=await fetch(e);if(!t.ok)throw Error(`${e}: HTTP ${t.status}`);let n=e.endsWith(`.webp`)?`image/webp`:`image/png`,r=new Blob([await t.arrayBuffer()],{type:n});return createImageBitmap(r,{premultiplyAlpha:`none`,colorSpaceConversion:`none`})}const se=.82;async function V(e,n={}){let r={palette:`css`,mode:`auto`,base:`koi`,body:`white`,cell:2,parallax:!0,waterSpeed:1,tailBlend:!0,fixedStep:!0,label:`A koi swims in a small stone pond.`,...n},i=matchMedia(`(prefers-reduced-motion: reduce)`),a=matchMedia(`(prefers-color-scheme: dark)`),s=()=>r.still??i.matches,l=document.createElement(`canvas`);l.setAttribute(`role`,`img`),l.setAttribute(`aria-label`,r.label),l.style.cssText=`display:block;margin:auto;image-rendering:pixelated;touch-action:manipulation`,e.append(l);let u=c(r.seed??t(`koi-pond`,`tonywonguf`),{rim:r.rim}),m=f(u),g=h(u),_=await(await fetch(`${r.base}/koi.json`)).json(),v=_.bodies[r.body]?r.body:Object.keys(_.bodies)[0],y=_.bodies[v].swim,[b,S]=await Promise.all([fetch(`${r.base}/${y.meta}`).then(e=>e.json()),oe(`${r.base}/${y.src}`)]),w=b.grid,A=D(w,0,0).frames[0],j=b.rects[A*6+2],M=j/se;function N(){let t=r.mode===`dark`||r.mode===`auto`&&a.matches,n=r.palette;if(n===`css`){let t=getComputedStyle(e);n={};for(let e of[`surface`,`content`,`muted`,`accent`,`signal`])n[e]=t.getPropertyValue(`--${e}`).trim()}return{set:x(n,t),dark:t}}function P(){let t=Math.min(devicePixelRatio||1,3),n=Math.max(1,Math.round(r.cell*t)),i=Math.max(8,Math.floor(e.clientWidth*t/n)),a=Math.max(8,Math.floor(e.clientHeight*t/n));return(l.width!==i||l.height!==a)&&(l.width=i,l.height=a,l.style.width=`${i*n/t}px`,l.style.height=`${a*n/t}px`),{width:i,height:a,...p(u,i,a,3)}}let F=(e,t)=>[(e-m[0])*M,(t-m[1])*M],I=(e,t)=>[e/M+m[0],t/M+m[1]],L=_.info??{},B=o({width:(m[2]-m[0])*M,height:(m[3]-m[1])*M,length:j,behavior:L.behavior,seed:t(L.observed_on,L.total_contributions),pathSeed:r.pathSeed??crypto.getRandomValues(/* @__PURE__ */ new Uint32Array(1))[0],boundary:{distance:(e,t)=>d(u,...I(e,t))*M,center:F(0,0)}}),V=l.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0,powerPreference:`low-power`,preserveDrawingBuffer:!0}),H={frames:0,cpu:[],mode:V?`webgl2`:`fallback`};if(!V){let t=le(l,P,u,N,b,S,A,M),n=()=>t();a.addEventListener(`change`,n);let i=new ResizeObserver(n);return i.observe(e),{canvas:l,stats:H,draw:t,get colors(){let{set:e,dark:t}=N(),n=z(e,t);return R.map(e=>n[e].map(e=>Math.round(e*255)))},set(e){Object.assign(r,e),t()},feed(){},destroy(){i.disconnect(),a.removeEventListener(`change`,n),l.remove()}}}let U=V.createProgram();if(V.attachShader(U,ae(V,V.VERTEX_SHADER,`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`)),V.attachShader(U,ae(V,V.FRAGMENT_SHADER,ie)),V.linkProgram(U),!V.getProgramParameter(U,V.LINK_STATUS))throw Error(V.getProgramInfoLog(U));V.useProgram(U),V.bindBuffer(V.ARRAY_BUFFER,V.createBuffer()),V.bufferData(V.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),V.STATIC_DRAW);let ue=V.getAttribLocation(U,`a`);V.enableVertexAttribArray(ue),V.vertexAttribPointer(ue,2,V.FLOAT,!1,0,0);let W={};for(let e of`uRes uFit uRot uHarm uShape uWallInfo uStones uTones uStoneN uTheta0 uCol uSeason uFloat uSheet uRect uOff uMix uKoi uBody uPar uTime uRipples uFood`.split(` `))W[e]=V.getUniformLocation(U,e);V.activeTexture(V.TEXTURE0),V.bindTexture(V.TEXTURE_2D,V.createTexture()),V.pixelStorei(V.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),V.pixelStorei(V.UNPACK_COLORSPACE_CONVERSION_WEBGL,V.NONE),V.texImage2D(V.TEXTURE_2D,0,V.RGBA8,V.RGBA,V.UNSIGNED_BYTE,S);for(let[e,t]of[[V.TEXTURE_MIN_FILTER,V.NEAREST],[V.TEXTURE_MAG_FILTER,V.NEAREST],[V.TEXTURE_WRAP_S,V.CLAMP_TO_EDGE],[V.TEXTURE_WRAP_T,V.CLAMP_TO_EDGE]])V.texParameteri(V.TEXTURE_2D,e,t);S.close?.(),V.uniform1i(W.uSheet,0),V.uniform2f(W.uRot,Math.cos(u.rotation),Math.sin(u.rotation)),V.uniform2fv(W.uHarm,g.harmonics),V.uniform4f(W.uShape,u.a,u.b,u.coping,u.overhang),V.uniform4f(W.uWallInfo,u.wall,u.course,u.brick,u.mortar),V.uniform4fv(W.uStones,g.stones);let de=/* @__PURE__ */ new Float32Array(48);de.set(g.tones),V.uniform4fv(W.uTones,de),V.uniform1i(W.uStoneN,u.stones.length),V.uniform1f(W.uTheta0,u.theta0);let fe=null,pe=null;function me(){let{set:e,dark:t}=N();fe=e,pe=z(e,t),V.uniform3fv(W.uCol,ee(pe))}me();let G=C(1/60),he=T(B.state),K=0,ge=/* @__PURE__ */ new Float32Array(32),_e=0;function ve(e,t,n){ge.set([e,t,K*r.waterSpeed,n],_e*4),_e=(_e+1)%8}function ye(){for(let e of B.drain()){let t=B.state;e.type===`eat`?ve(...I(e.x,e.y),.9):t.depth<.6&&ve(...I(t.x-Math.cos(t.heading)*j*.9,t.y-Math.sin(t.heading)*j*.9),.35*e.strength*(1-.6*t.depth))}}function be(e){if(!r.fixedStep)return B.step(e),K+=Math.min(e,.25),he=T(B.state),ye(),T(B.state);let t=G.advance(e);for(let e=0;e<t;e++)he=T(B.state),B.step(G.step),K+=G.step,ye();return E(he,T(B.state),G.alpha)}let xe=[{x:0,v:0},{x:0,v:0}],Se=null,Ce=0,q=null,we=()=>{q=l.getBoundingClientRect(),Ce=(q.top+q.height/2-innerHeight/2)/innerHeight},Te=e=>{e.pointerType!==`touch`&&(q||we(),Se=[(e.clientX-q.left-q.width/2)/innerWidth,(e.clientY-q.top-q.height/2)/innerHeight])},Ee=()=>{q=null};addEventListener(`pointermove`,Te,{passive:!0}),addEventListener(`scroll`,Ee,{passive:!0}),addEventListener(`resize`,Ee,{passive:!0});let De=.022;function Oe(e){if(!r.parallax||s())return[0,0];q||we();let t=k(Se,Ce);return xe=xe.map((n,r)=>O(n,t[r],e,5)),[xe[0].x*De,xe[1].x*De]}let ke=T(B.state),J=[0,0];function Y(){let e=P();V.viewport(0,0,e.width,e.height),V.uniform2f(W.uRes,e.width,e.height),V.uniform3f(W.uFit,e.scale,e.cx,e.cy);let t=ke;if(s()){let e=F(.05,.02);t={x:e[0],y:e[1],heading:-.35,phase:0,stroke:0,bend:-.25,depth:.25}}let n=D(w,t.phase,t.stroke);r.tailBlend||(n.phaseMix=0);let i=/* @__PURE__ */ new Float32Array(16),a=/* @__PURE__ */ new Float32Array(8);n.frames.forEach((e,t)=>{let n=b.rects.slice(e*6,e*6+6);i.set(n.slice(0,4),t*4),a.set([n[4]-b.head[0],n[5]-b.head[1]],t*2)}),V.uniform4fv(W.uRect,i),V.uniform2fv(W.uOff,a),V.uniform2f(W.uMix,n.phaseMix,n.strokeMix);let[o,c]=I(t.x,t.y);V.uniform4f(W.uKoi,o,c,Math.cos(t.heading),Math.sin(t.heading)),V.uniform3f(W.uBody,M,t.bend/j,t.depth),V.uniform2f(W.uPar,J[0],J[1]),V.uniform1f(W.uTime,s()?7:K*r.waterSpeed),V.uniform4fv(W.uRipples,ge),V.uniform4fv(W.uFood,ce(B.state,j,I)),V.uniform1i(W.uSeason,te(r.season)),V.uniform4fv(W.uFloat,re(ne(r.season,s()?7:K*r.waterSpeed,(e,t)=>d(u,e,t)))),V.drawArrays(V.TRIANGLES,0,3),H.frames++}let X=!1,Z=0,Q=0,Ae=16.7,je=0;function Me(e){if(Z=0,!X||document.hidden||s())return;let t=Q?e-Q:0;if(Q&&(Ae+=(Math.min(t,50)-Ae)*.1),je++,Ae>=11||je%2==0){let t=performance.now(),n=Q?(e-Q)/1e3:0;Q=e,ke=be(n),J=Oe(Math.min(n,.1)),Y(),H.cpu.length<600&&H.cpu.push(performance.now()-t)}Z=requestAnimationFrame(Me)}function $(){Q=0,G.reset(),s()?Y():X&&!Z&&(Z=requestAnimationFrame(Me))}let Ne=new IntersectionObserver(([e])=>{X=e.isIntersecting,H.visible=X,X&&$()});Ne.observe(l);let Pe=new ResizeObserver(()=>{q=null,(s()||!X)&&Y()});Pe.observe(e);let Fe=()=>$();document.addEventListener(`visibilitychange`,Fe);let Ie=()=>{me(),Y()};a.addEventListener(`change`,Ie),i.addEventListener(`change`,$);function Le(e,t){return s()||d(u,e,t)>-u.overhang?!1:(ve(e,t,1),B.feed(...F(e,t)),!0)}function Re(e){let t=P(),n=l.getBoundingClientRect(),r=(e.clientX-n.left)/n.width*t.width,i=(e.clientY-n.top)/n.height*t.height;Le((r-t.cx)/t.scale+J[0]*.4,(i-t.cy)/t.scale+J[1]*.4)}return l.addEventListener(`pointerdown`,Re),l.addEventListener(`webglcontextlost`,e=>e.preventDefault()),Y(),$(),{canvas:l,gl:V,koi:B,shape:u,stats:H,draw:Y,feed:Le,get palette(){return fe},get colors(){return R.map(e=>pe[e].map(e=>Math.round(e*255)))},set(e){Object.assign(r,e),e.label&&l.setAttribute(`aria-label`,e.label),me(),Y(),$()},stepAndDraw(e){ke=be(e),Y()},destroy(){Ne.disconnect(),Pe.disconnect(),document.removeEventListener(`visibilitychange`,Fe),a.removeEventListener(`change`,Ie),i.removeEventListener(`change`,$),removeEventListener(`pointermove`,Te),removeEventListener(`scroll`,Ee),removeEventListener(`resize`,Ee),Z&&cancelAnimationFrame(Z),V.getExtension(`WEBGL_lose_context`)?.loseContext(),l.remove()}}}function ce(e,t,n){let r=/* @__PURE__ */ new Float32Array(12);return e.foods.slice(-3).forEach((t,i)=>{let a=e.time-t.born,o=8-a,s=Math.min(1,a/.2);o<2.5&&(s*=.25+.75*(.5+.5*Math.cos(2*Math.PI*(2+(2.5-o)*1.6)*(2.5-o)))),o<=0&&(s=0);let[c,l]=n(t.x,t.y);r.set([c,l,.03*se,Math.max(0,s)],i*4)}),r}function le(e,t,n,r,i,a,o,s){return function(){let c=t(),l=e.getContext(`2d`),{set:u,dark:d}=r(),f=z(u,d),p=e=>f[e].map(e=>Math.round(e*255)),m=l.createImageData(c.width,c.height),[h,g,_,v,y,b]=i.rects.slice(o*6,o*6+6),x=Math.max(1,Math.round(_/s*c.scale)),S=Math.max(1,Math.round(v/s*c.scale)),C=document.createElement(`canvas`);C.width=x,C.height=S;let w=C.getContext(`2d`);w.imageSmoothingEnabled=!1,w.drawImage(a,h,g,_,v,0,0,x,S);let T=w.getImageData(0,0,x,S).data,E=Math.round(c.cx+((y-i.head[0])/s+.2)*c.scale),D=Math.round(c.cy+(b-i.head[1])/s*c.scale),O=(e,t)=>{let n=e-E,r=t-D;return n<0||r<0||n>=x||r>=S?0:T[(r*x+n)*4+3]},k=1/c.scale,A=[-.6,-.8];for(let e=0;e<c.height;e++)for(let t=0;t<c.width;t++){let r=U(t,c.height-1-e),i=(t+.5-c.cx)/c.scale,a=(e+.5-c.cy)/c.scale,o=H(n,i,a),s=null;if(o>0)H(n,i-.016,a-.026)<0&&(s=p(`ground`));else if(-o<n.coping){let e=((Math.atan2(a,i)-n.rotation-n.theta0)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);if(n.stones.some(t=>Math.abs(e-t.start)*.8<n.mortar))s=p(`gap`);else{s=p((n.stones.find(t=>e>=t.start&&e<t.end)??n.stones[0]).tone>0?`stoneA`:`stoneB`);let t=Math.hypot(i,a)||1,r=(i*A[0]+a*A[1])/t,c=-o<k?r:-o>n.coping-k?-r:0;c>.25?s=p(`stoneHi`):c<-.25&&(s=p(`stoneLo`))}}else{let i=1-(-o-n.coping)/.1;if(s=p(i>0&&i*i*.8>r?`deep`:`water`),O(t,e)>128){let n=((e-D)*x+(t-E))*4,[r,i,a]=[T[n],T[n+1],T[n+2]],o=(Math.max(r,i,a)-Math.min(r,i,a))/255,c=(.2126*r+.7152*i+.0722*a)/255;s=p(o>.22?`koiSpot`:c>.55?`koiLight`:`koiMid`)}else Math.max(O(t+1,e),O(t-1,e),O(t,e+1),O(t,e-1))>128&&(s=p(`outline`))}s&&m.data.set([...s,255],(e*c.width+t)*4)}l.putImageData(m,0,0)}}function H(e,t,n){let r=Math.cos(e.rotation),i=Math.sin(e.rotation),a=t*r+n*i,o=-t*i+n*r,s=Math.atan2(o,a),c=e.a*e.b/Math.hypot(e.b*Math.cos(s),e.a*Math.sin(s)),l=1;return e.harmonics.forEach(([e,t],n)=>l+=e*Math.cos((n+1)*s+t)),Math.hypot(a,o)-c*l}function U(e,t){let n=t&7,r=n^e&7;return(((r&1)<<5|(n&1)<<4|(r&2)<<2|(n&2)<<1|(r&4)>>1|(n&4)>>2)+.5)/64}export{se as KOI_LENGTH,U as bayer,V as mountPond};