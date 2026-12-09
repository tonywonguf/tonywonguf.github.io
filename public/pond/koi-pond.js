const e=Math.PI*2,t=.05;function n(e,n){return[e.x+Math.cos(e.heading)*t*n,e.y+Math.sin(e.heading)*t*n]}function r(...e){let t=0x811c9dc5;for(let n of e.join(`|`))t^=n.codePointAt(0),t=Math.imul(t,16777619)>>>0;return t>>>0}function i(t){let n=t>>>0,r=()=>{n=n+0x6d2b79f5>>>0;let e=n;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296};return{next:r,range:(e,t)=>e+(t-e)*r(),normal(){let t=Math.max(r(),1e-12);return Math.sqrt(-2*Math.log(t))*Math.cos(e*r())}}}const a={"deep-rest":{cruise:.07,burst:.35,coast:5,stroke:.7,wander:.1,meander:.16,depth:.8},rest:{cruise:.14,burst:.5,coast:3.4,stroke:.65,wander:.14,meander:.24,depth:.55},"surface-feeding":{cruise:.2,burst:.7,coast:2.2,stroke:.55,wander:.26,meander:.38,depth:.05},dart:{cruise:.28,burst:1.7,coast:1.2,stroke:.4,wander:.42,meander:.3,depth:.3},cruise:{cruise:.34,burst:.9,coast:1.8,stroke:.6,wander:.2,meander:.36,depth:.35}};function o(e,t){return Math.atan2(Math.sin(t-e),Math.cos(t-e))}function s(t){let n=i(t);return{turnMemory:n.range(2.2,4.2),meanderFrequencies:[n.range(.03,.07),n.range(.09,.16)],meanderPhases:[n.range(0,e),n.range(0,e)],meanderShare:n.range(.35,.8),handedness:n.range(-.07,.07),vigor:n.range(.85,1.2),patience:n.range(.75,1.35)}}function c(t){let r=a[t.behavior]??a.cruise,c=s(t.seed??1),l=i(t.pathSeed??t.seed??1),u=t.length,d=t.width,f=t.height,p=t.boundary??null,m=p?.55:1,h=()=>m*Math.min(.6*u,.3*Math.min(d,f)),g=(e,t)=>-p.distance(e,t);function _(e,t){let n=.5,r=p.distance(e+n,t)-p.distance(e-n,t),i=p.distance(e,t+n)-p.distance(e,t-n),a=Math.hypot(r,i)||1;return[r/a,i/a]}function v(e,t){for(let n=0;n<4;n++){let n=g(e.x,e.y);if(n>=t)return;let[r,i]=_(e.x,e.y);e.x-=r*(t-n),e.y-=i*(t-n)}}function y(e){for(let t=0;t<64;t++){let t=l.range(0,d),n=l.range(0,f);if(g(t,n)>=e)return{x:t,y:n}}return{x:p.center[0],y:p.center[1]}}let b=Array.from({length:5},()=>{let t=l.range(0,e),n=l.range(2.5,6)*u;return{kx:Math.cos(t)*e/n,ky:Math.sin(t)*e/n,omega:l.range(.03,.09),phase:l.range(0,e),amplitude:.05*u*n/e/5}}),x=Math.min(u,.35*Math.min(d,f)),S=p?y(x):{x:l.range(x,d-x),y:l.range(x,f-x)},C=S.x,w=S.y,T=()=>p?p.center:[d/2,f/2],E={time:0,x:C,y:w,heading:Math.atan2(T()[1]-w,T()[0]-C)+l.range(-1.2,1.2),turnRate:0,turnAccel:0,wander:0,speed:r.cruise*u,stroke:0,thrust:0,phase:l.range(0,e),depth:r.depth,bend:0,wallStrength:0,food:null,foods:[],mouth:0,turning:0,interest:null},D=0,O=0,k=1,A=0,j=0,M=0,N=0,P=0,F=l.range(.2,1.5)*r.coast,I=[];function L(e,t,n){let r=0,i=0;for(let a of b){let o=a.amplitude*Math.cos(a.kx*e+a.ky*t+a.omega*n+a.phase);r+=o*a.ky,i-=o*a.kx}return[r,i]}function R(){let t=E.heading+.5*E.turnRate,n=(.6*u+1.6*E.speed)*m,r=E.x+Math.cos(t)*n,i=E.y+Math.sin(t)*n,a=k*Math.min(2*h(),.36*Math.min(d,f)),s=e=>{let t=Math.min(Math.max(1-e/a,0),1.5);return t*t},c=1.1*u*m,v=e=>{let t=Math.min(Math.max(1-e/c,0),1);return 2.5*t*t},y,b;if(p){let e=s(g(r,i)),t=v(g(E.x,E.y)),n=e>0?_(r,i):[0,0],a=t>0?_(E.x,E.y):[0,0];y=-e*n[0]-t*a[0],b=-e*n[1]-t*a[1]}else y=s(r)-s(d-r)+v(E.x)-v(d-E.x),b=s(i)-s(f-i)+v(E.y)-v(f-E.y);if(y===0&&b===0)return E.wallStrength=0,A=0,0;let x=Math.min(1,Math.hypot(y,b)),S=o(t,Math.atan2(Math.sin(t)+2.5*b,Math.cos(t)+2.5*y));return x<.1&&(A=0),A===0&&x>=.1&&(A=Math.abs(S)>2.6?l.next()<.5?-1:1:Math.sign(S)||1,O=l.range(-.5,.5),k=l.range(.65,1.35)),S+=O*x,A>0&&S<-1.6&&(S=Math.min(S+e,Math.PI)),A<0&&S>1.6&&(S=Math.max(S-e,-Math.PI)),E.wallStrength=x,(E.food?.35:1)*3*x*S}function z(e){let[t,n]=T(),r=Math.atan2(n-E.y,t-E.x),i=o(E.heading,r),a=()=>E.turning*(2.2+.6*E.stroke);if(E.turning!==0)return Math.abs(i)>.9?a():(E.turning=0,E.food||(re(l.range(.6,.95)),N=D),0);let s=p?g(E.x,E.y):Math.min(E.x,E.y,d-E.x,f-E.y),c=Math.min((.5*u+.9*E.speed)*m,.35*Math.min(d,f)),h=Math.abs(i)>1.9;return M=s<.8*u?M+e:0,s<c&&h||M>1&&Math.abs(i)>.9?(M=0,E.turning=Math.abs(i)>2.9?l.next()<.5?-1:1:Math.sign(i)||1,a()):0}function B(){E.foods=E.foods.filter(e=>E.time-e.born<8);let e=null,t=1/0;for(let n of E.foods){let r=Math.hypot(n.x-E.x,n.y-E.y);r<t&&(e=n,t=r)}E.food=e}function ee(){if(!E.food)return 0;let[e,t]=n(E,u),r=Math.hypot(E.food.x-e,E.food.y-t);return Math.max(0,1-r/(1.5*u))}function te(){if(!E.food)return 0;let[e,t]=n(E,u),r=Math.atan2(E.food.y-t,E.food.x-e);return(1.6+4*ee())*o(E.heading,r)}function V(){let e=h();E.interest=p?y(e):{x:l.range(e,d-e),y:l.range(e,f-e)},j=l.range(5,14)}function ne(e){E.interest||V(),j-=e;let t=Math.hypot(E.interest.x-E.x,E.interest.y-E.y)<.6*u;(j<=0||t)&&V();let n=Math.atan2(E.interest.y-E.y,E.interest.x-E.x);return .35*o(E.heading,n)}function re(e){E.thrust=Math.min(1,e*c.vigor*l.range(.7,1.15)),D=r.stroke*l.range(.6,1.4),I.push({type:`stroke`,x:E.x,y:E.y,strength:E.thrust})}function ie(t){let i=E.time,a=c.turnMemory;E.wander+=-E.wander/a*t+r.wander*Math.sqrt(2/a*t)*l.normal();let[o,s]=c.meanderFrequencies,[m,h]=c.meanderPhases,g=r.meander*(Math.sin(e*o*i+m)+c.meanderShare*Math.sin(e*s*i+h))+c.handedness;B();let _=z(t),y=R(),b=te()+(E.food?0:ne(t)),x=E.food?.3:1-Math.min(1,Math.abs(y)/1.5),S=ee(),C=1.2+1.6*E.stroke+1.4*E.wallStrength+2*S,w=_===0?Math.max(-C,Math.min(C,x*(E.wander+g)+y+b)):_,T=3.2;E.turnAccel+=(T*T*(w-E.turnRate)-2*T*E.turnAccel)*t,E.turnRate+=E.turnAccel*t,E.heading+=E.turnRate*t,N=Math.max(0,N-t);let O=(E.wallStrength>.45&&N<=0||E.turning!==0)&&!E.food;O&&D>0&&(D=Math.min(D,t)),O&&(F=Math.max(F,.4)),D>0?(D-=t,D<=0&&(E.thrust=0,F=r.coast*c.patience*l.range(.5,1.6)*(E.food?.3:1))):(F-=t,F<=0&&re(E.food?1:l.range(.45,1))),E.stroke+=(E.thrust-E.stroke)*Math.min(1,7*t);let k=(1-.3*Math.min(1,Math.abs(E.turnRate)/2))*(1-.35*E.wallStrength),A=+!!E.food,j=Math.min(1,Math.min(d,f)/(3*u)),M=u*(Math.max(r.cruise,.3*A)+Math.max(r.burst,1.1*A)*j*E.stroke)*k,V=E.stroke>.3?.5:E.wallStrength>.45?.8:1.7;E.speed+=(M-E.speed)/V*t;let[ie,ae]=L(E.x,E.y,i);E.x+=(Math.cos(E.heading)*E.speed+ie)*t,E.y+=(Math.sin(E.heading)*E.speed+ae)*t,p?v(E,2):(E.x=Math.min(Math.max(E.x,2),d-2),E.y=Math.min(Math.max(E.y,2),f-2));let oe=.7+2.1*E.stroke+.25*Math.abs(E.turnRate);E.phase=(E.phase+e*oe*t)%e;let se=E.food?0:r.depth;E.depth+=(se-E.depth)/(E.food?1.2:7)*t+.12*Math.sqrt(2/7*t)*l.normal(),E.depth=Math.min(1,Math.max(0,E.depth));let ce=E.turnRate/Math.max(E.speed,.4*u),H=Math.max(-1.2,Math.min(1.2,-.3*ce*u-.2*E.turnRate));if(E.bend+=(H-E.bend)*Math.min(1,3.5*t),E.mouth=Math.max(0,E.mouth-t),P=Math.max(0,P-t),E.food){let[e,r]=n(E,u),i=E.food,a=e-i.x,o=r-i.y,s=Math.hypot(a,o),c=-(a*Math.cos(E.heading)+o*Math.sin(E.heading));if(s<.45*u&&c>s*.34){let e=Math.min(1,9*t);i.x+=a*e,i.y+=o*e}}if(E.food&&P<=0){let[e,t]=n(E,u);if(Math.hypot(E.food.x-e,E.food.y-t)<.1*u){let e=E.food;e.bites=(e.bites??0)+1,E.mouth=.05,P=.16;let t=e.bites>=2;I.push({type:t?`eat`:`bite`,x:e.x,y:e.y,strength:t?1:.5}),t&&(E.foods=E.foods.filter(t=>t!==e),E.food=null)}}E.time+=t}return{state:E,traits:c,style:r,step(e){let t=Math.min(Math.max(e,0),.25);for(;t>1e-9;){let e=Math.min(.016666666666666666,t);ie(e),t-=e}},resize(e,t){if(d=e,f=t,p)return v(E,2);E.x=Math.min(Math.max(E.x,2),d-2),E.y=Math.min(Math.max(E.y,2),f-2)},feed(e,t){let n=Math.min(.4*u,.25*Math.min(d,f)),r=p?{x:e,y:t,born:E.time,bites:0}:{x:Math.min(Math.max(e,n),d-n),y:Math.min(Math.max(t,n),f-n),born:E.time,bites:0};for(p&&v(r,n),E.foods.push(r);E.foods.length>3;)E.foods.shift();B(),D<=0&&re(1)},boundaryDistance(e,t){return p?p.distance(e,t):-Math.min(e,t,d-e,f-t)},drain(){return I.splice(0,I.length)}}}const l=Math.PI*2;function u(e,t={}){let n=i(e>>>0),r={a:1,b:1/(t.aspect??n.range(1.28,1.42)),rotation:n.range(-.1,.1),harmonics:[[n.range(.012,.03),n.range(0,l)],[n.range(.025,.05),n.range(0,l)],[n.range(.018,.035),n.range(0,l)],[n.range(.008,.018),n.range(0,l)],[n.range(.004,.01),n.range(0,l)]],coping:t.rim??.15,overhang:.035,wall:.15,course:.028,brick:.075,mortar:.011,theta0:n.range(0,l)};return r.stones=g(r,n),r}function d(e,t){let n=Math.cos(t),r=Math.sin(t),i=e.a*e.b/Math.hypot(e.b*n,e.a*r),a=1;return e.harmonics.forEach(([e,n],r)=>{a+=e*Math.cos((r+1)*t+n)}),i*a}function f(e,t,n){let r=Math.cos(e.rotation),i=Math.sin(e.rotation),a=t*r+n*i,o=-t*i+n*r,s=Math.atan2(o,a),c=d(e,s),l=(d(e,s+.01)-d(e,s-.01))/.02;return(Math.hypot(a,o)-c)/Math.sqrt(1+l*l/(c*c))}function p(e,t,n){return f(e,t,n)+e.coping-e.overhang}function m(e,t=360){let n=[1/0,1/0,-1/0,-1/0],r=Math.cos(e.rotation),i=Math.sin(e.rotation);for(let a=0;a<t;a++){let o=a/t*l,s=d(e,o),c=Math.cos(o)*s,u=Math.sin(o)*s,f=c*r-u*i,p=c*i+u*r;n[0]=Math.min(n[0],f),n[1]=Math.min(n[1],p),n[2]=Math.max(n[2],f),n[3]=Math.max(n[3],p)}return n}function h(e,t,n,r=3){let[i,a,o,s]=m(e),c=Math.max(1e-6,Math.min((t-2*r)/(o-i),(n-2*r)/(s-a)));return{scale:c,cx:t/2-(i+o)/2*c,cy:n/2-(a+s)/2*c}}function g(e,t){let n=[0],r=null;for(let t=0;t<=720;t++){let i=e.theta0+t/720*l,a=d(e,i)-e.coping/2,o=[Math.cos(i)*a,Math.sin(i)*a];r&&n.push(n[n.length-1]+Math.hypot(o[0]-r[0],o[1]-r[1])),r=o}let i=n[720],a=Math.max(8,Math.min(48,Math.round(i/(2.1*e.coping)))),o=Array.from({length:a},()=>t.range(.6,1.5)),s=o.reduce((e,t)=>e+t,0),c=[],u=0,f=0,p=e=>{for(;f<720&&n[f+1]<e;)f++;let t=n[f+1]-n[f]||1;return(f+(e-n[f])/t)/720*l};for(let e=0;e<a;e++){let n=p(u);u+=o[e]/s*i;let r=e===a-1?l:p(u);c.push({start:n,end:r,length:o[e]/s*i,width:t.range(.86,1.14),outer:t.range(-.008,.012),skew:t.range(-.12,.12),tone:t.range(-1,1)})}return c}function _(e){let t=/* @__PURE__ */ new Float32Array(192);e.stones.forEach((e,n)=>t.set([e.start,e.width,e.outer,e.skew],n*4));let n=/* @__PURE__ */ new Float32Array(10);return e.harmonics.forEach((e,t)=>n.set(e,t*2)),{stones:t,harmonics:n,tones:e.stones.map(e=>e.tone)}}const v=Math.PI*2,y=[`surface`,`content`,`muted`,`accent`,`signal`],b={light:{surface:`#f3efe6`,content:`#1d2321`,muted:`#8a8f86`,accent:`#2f7d72`,signal:`#d2552f`},dark:{surface:`#121615`,content:`#e9e5da`,muted:`#6f746c`,accent:`#5fb3a3`,signal:`#f07a4f`}};function x(e){if(typeof e!=`string`)return null;let t=e.trim(),n=t.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);if(n){let e=n[1];e.length===3&&(e=[...e].map(e=>e+e).join(``));let t=parseInt(e,16);return[(t>>16)/255,(t>>8&255)/255,(t&255)/255]}return n=t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i),n?[n[1],n[2],n[3]].map(e=>Math.min(255,+e)/255):null}function S([e,t,n]){let r=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4;return .2126*r(e)+.7152*r(t)+.0722*r(n)}function C(e,t){let n=t?`dark`:`light`,r=e&&(e[n]??(e.surface?e:null)),i={};for(let e of y)i[e]=x(r?.[e])??x(b[n][e]);return i}function w(e){return[...[`surface`,`content`,`muted`].map(t=>e[t]).sort((e,t)=>S(e)-S(t)),e.accent,e.signal]}function T(e=1/60,t=.25){let n=0;return{step:e,advance(r){n+=Math.min(Math.max(r,0),t);let i=Math.floor(n/e+1e-9);return n-=i*e,n<0&&(n=0),i},get alpha(){return Math.min(1,n/e)},reset(){n=0}}}const E=[`x`,`y`,`heading`,`phase`,`stroke`,`bend`,`depth`];function D(e){let t={};for(let n of E)t[n]=e[n];return t}function O(e,t,n){let r=(e,t)=>e+(t-e)*n,i=((t.phase-e.phase)%v+v)%v;return{x:r(e.x,t.x),y:r(e.y,t.y),heading:e.heading+o(e.heading,t.heading)*n,phase:(e.phase+i*n)%v,stroke:r(e.stroke,t.stroke),bend:r(e.bend,t.bend),depth:r(e.depth,t.depth)}}function k(e,t,n){let r=e.phases,i=(t/v%1+1)%1*r,a=Math.floor(i)%r,o=(a+1)%r,s=i-Math.floor(i),c=e.strokes,l=0;for(;l<c.length-2&&n>c[l+1];)l++;let u=Math.min(l+1,c.length-1),d=c[u]-c[l],f=d>0?Math.min(1,Math.max(0,(n-c[l])/d)):0,p=(e,t)=>e*r+t;return{frames:[p(l,a),p(l,o),p(u,a),p(u,o)],phaseMix:s,strokeMix:f}}function A(e,t,n,r=6){let i=e.x-t,a=Math.exp(-r*n),o=(e.v+r*i)*n;return{x:t+(i+o)*a,v:(e.v-r*o)*a}}function j(e,t){let n=e=>Math.max(-1,Math.min(1,e));return[e?n(e[0]*2):0,n((e?n(e[1]*2):0)*.6+n(t*2)*.6)]}const M=e=>e<=.04045?e/12.92:((e+.055)/1.055)**2.4,N=e=>e<=.0031308?12.92*e:1.055*Math.max(e,0)**(1/2.4)-.055;function P([e,t,n]){let[r,i,a]=[M(e),M(t),M(n)],o=Math.cbrt(.4122214708*r+.5363325363*i+.0514459929*a),s=Math.cbrt(.2119034982*r+.6806995451*i+.1073969566*a),c=Math.cbrt(.0883024619*r+.2817188376*i+.6299787005*a);return[.2104542553*o+.793617785*s-.0040720468*c,1.9779984951*o-2.428592205*s+.4505937099*c,.0259040371*o+.7827717662*s-.808675766*c]}function F([e,t,n]){let r=(e+.3963377774*t+.2158037573*n)**3,i=(e-.1055613458*t-.0638541728*n)**3,a=(e-.0894841775*t-1.291485548*n)**3;return[4.0767416621*r-3.3077115913*i+.2309699292*a,-1.2684380046*r+2.6097574011*i-.3413193965*a,-.0041960863*r-.7034186147*i+1.707614701*a].map(e=>Math.min(1,Math.max(0,N(e))))}function I(e,t,n){let r=P(e),i=P(t);return F(r.map((e,t)=>e+(i[t]-e)*n))}function L(e,t){let n=S(e),r=S(t);return(Math.max(n,r)+.05)/(Math.min(n,r)+.05)}function R(e,t,n,r){for(let i=0;i<=20;i++){let a=I(e,r,i/20);if(L(a,t)>=n)return a}return r}function z(e){let[,t,n]=P(e);return(Math.atan2(n,t)*180/Math.PI+360)%360}const B=[`water`,`deep`,`glint`,`ripple`,`stoneA`,`stoneB`,`stoneHi`,`stoneLo`,`gap`,`ground`,`koiLight`,`koiMid`,`koiSpot`,`outline`,`petal`,`petalShade`,`leaf`,`leafShade`,`pad`,`padShade`,`flower`,`ice`,`iceEdge`];function ee(e,t){let[n,r,i,a,o]=w(e),s=(e,t)=>{let[n,r,i]=P(e);return F([n*t,r*t,i*t])},c=t?I(n,a,.06):n,l=R(I(n,a,t?.2:.1),c,1.3,r),u=R(L(a,l)>=L(o,l)?a:o,l,2.2,i),d=a[0]-a[2]>=o[0]-o[2]?a:o,f=e=>Math.abs((z(e)-140+540)%360-180),p=f(a)<=f(o)?a:o,m=R(d,l,2,i),h=R(p,l,1.8,i),g=t?I(n,r,.62):I(r,i,.5),_=e.surface;return{water:l,deep:c,glint:I(i,a,.1),ripple:I(l,i,.45),stoneA:g,stoneB:t?I(n,r,.5):I(r,i,.32),stoneHi:t?I(r,i,.4):I(g,i,.75),stoneLo:t?I(n,r,.25):I(r,n,.45),gap:t?I(n,r,.12):I(r,n,.6),ground:t?s(_,.6):I(_,n,.2),koiLight:i,koiMid:I(i,r,.55),koiSpot:u,outline:s(c,.55),petal:R(I(d,i,.55),l,2.5,i),petalShade:m,leaf:m,leafShade:I(m,n,.3),pad:h,padShade:I(h,l,.45),flower:R(I(d,i,.4),h,1.6,i),ice:R(I(i,a,.12),l,2.5,i),iceEdge:i}}function te(e){return new Float32Array(B.flatMap(t=>e[t]))}const V=[``,`spring`,`summer`,`autumn`,`winter`],ne=e=>Math.max(0,V.indexOf(e??``));function re(e,t,n,r=[0,0]){let i={spring:{n:5,size:.034,speed:.05,spin:.35},summer:{n:2,size:.12,speed:.012,spin:.04},autumn:{n:3,size:.06,speed:.035,spin:.25}}[e];if(!i)return[];let a=[];for(let o=0;o<i.n;o++){let s=.25+.5*((o*.618034+.31)%1),c=o*2.39996+.7,l=o%2?-1:1,u=i.speed/s*l,d=r[0]+s*.82*Math.cos(c+u*t),f=r[1]+s*.55*Math.sin(c+u*t*1.13),p=i.size*(e===`summer`&&o?.55:1);for(let e=0;e<20&&n(d,f)>-p*1.3;e++)d=r[0]+(d-r[0])*.92,f=r[1]+(f-r[1])*.92;a.push([d,f,c+i.spin*l*t,p])}return a}function ie(e){let t=/* @__PURE__ */ new Float32Array(24);return e.slice(0,6).forEach((e,n)=>t.set(e,n*4)),t}const ae=`#version 300 es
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
uniform vec3 uCol[${B.length}];
uniform sampler2D uSheet;
uniform vec4 uRect[4];    // the four tail frames: sheet x, y, width, height
uniform vec2 uOff[4];     // the left top corner of each frame, from the head
uniform vec2 uMix;        // phase share, stroke share
uniform vec4 uKoi;        // head x, y (unit), cos, sin of the heading
uniform vec3 uBody;       // texels per unit, body curvature per texel, depth
uniform vec2 uPar;        // parallax offset of the deepest layer, in units
uniform float uTime;
uniform vec4 uRipples[8]; // x, y (unit), start time, strength
uniform vec4 uFood[3];    // x, y (unit), size in cells (2 whole, 1 bitten), visibility
uniform vec3 uMouth;      // the mouth point x, y (unit), 1 while the mouth is open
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
  if (k.a > 0.5) {
    color = koiInk(k.rgb / k.a);
    // The open mouth: a 1-cell dark notch at the snout tip, for 2 to 3 frames.
    if (uMouth.z > 0.5 && length(ku - (uMouth.xy - uKoi.zw * cell * 1.5)) < cell * 0.75)
      color = uCol[OUTLINE];
  }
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

  // Food floats on the surface, above the koi: a small pellet of 2 x 2 cells
  // (1 cell after the first bite), with a 1-cell drop shadow down and right.
  for (int i = 0; i < 3; i++) {
    vec4 fd = uFood[i];
    if (fd.w <= 0.5) continue;
    vec2 pc = floor((u - uPar * 0.4 - fd.xy) / cell + fd.z * 0.5);
    if (pc.x >= 0.0 && pc.y >= 0.0 && pc.x < fd.z && pc.y < fd.z) color = uCol[KOI_SPOT];
    else if (pc.x >= 1.0 && pc.y >= 1.0 && pc.x <= fd.z && pc.y <= fd.z && !shade) color = uCol[DEEP];
  }
  outColor = vec4(color, 1.0);
}`;function oe(e,t,n){let r=e.createShader(t);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS))throw Error(e.getShaderInfoLog(r)||`shader compile failed`);return r}async function se(e){let t=await fetch(e);if(!t.ok)throw Error(`${e}: HTTP ${t.status}`);let n=e.endsWith(`.webp`)?`image/webp`:`image/png`,r=new Blob([await t.arrayBuffer()],{type:n});return createImageBitmap(r,{premultiplyAlpha:`none`,colorSpaceConversion:`none`})}const ce=.82,H=e=>(e.bites??0)*2>=2?1:2;async function U(e,n={}){let i={palette:`css`,mode:`auto`,base:`koi`,body:`white`,cell:2,parallax:!0,waterSpeed:1,tailBlend:!0,fixedStep:!0,label:`A koi swims in a small stone pond.`,...n},a=matchMedia(`(prefers-reduced-motion: reduce)`),o=matchMedia(`(prefers-color-scheme: dark)`),s=()=>i.still??a.matches,l=document.createElement(`canvas`);l.setAttribute(`role`,`img`),l.setAttribute(`aria-label`,i.label),l.style.cssText=`display:block;margin:auto;image-rendering:pixelated;touch-action:manipulation`,e.append(l);let d=u(i.seed??r(`koi-pond`,`tonywonguf`),{rim:i.rim}),f=m(d),g=_(d),v=await(await fetch(`${i.base}/koi.json`)).json(),y=v.bodies[i.body]?i.body:Object.keys(v.bodies)[0],b=v.bodies[y].swim,[x,S]=await Promise.all([fetch(`${i.base}/${b.meta}`).then(e=>e.json()),se(`${i.base}/${b.src}`)]),w=x.grid,E=k(w,0,0).frames[0],M=x.rects[E*6+2],N=M/ce;function P(){let t=i.mode===`dark`||i.mode===`auto`&&o.matches,n=i.palette;if(n===`css`){let t=getComputedStyle(e);n={};for(let e of[`surface`,`content`,`muted`,`accent`,`signal`])n[e]=t.getPropertyValue(`--${e}`).trim()}return{set:C(n,t),dark:t}}function F(){let t=Math.min(devicePixelRatio||1,3),n=Math.max(1,Math.round(i.cell*t)),r=Math.max(8,Math.floor(e.clientWidth*t/n)),a=Math.max(8,Math.floor(e.clientHeight*t/n));return(l.width!==r||l.height!==a)&&(l.width=r,l.height=a,l.style.width=`${r*n/t}px`,l.style.height=`${a*n/t}px`),{width:r,height:a,...h(d,r,a,3)}}let I=(e,t)=>[(e-f[0])*N,(t-f[1])*N],L=(e,t)=>[e/N+f[0],t/N+f[1]],R=v.info??{},z=c({width:(f[2]-f[0])*N,height:(f[3]-f[1])*N,length:M,behavior:R.behavior,seed:r(R.observed_on,R.total_contributions),pathSeed:i.pathSeed??crypto.getRandomValues(/* @__PURE__ */ new Uint32Array(1))[0],boundary:{distance:(e,t)=>p(d,...L(e,t))*N,center:I(0,0)}}),V=l.getContext(`webgl2`,{antialias:!1,alpha:!0,premultipliedAlpha:!0,powerPreference:`low-power`,preserveDrawingBuffer:!0}),H={frames:0,cpu:[],mode:V?`webgl2`:`fallback`};if(!V){let t=ue(l,F,d,P,x,S,E,N),n=()=>t();o.addEventListener(`change`,n);let r=new ResizeObserver(n);return r.observe(e),{canvas:l,stats:H,draw:t,get colors(){let{set:e,dark:t}=P(),n=ee(e,t);return B.map(e=>n[e].map(e=>Math.round(e*255)))},set(e){Object.assign(i,e),t()},feed(){},destroy(){r.disconnect(),o.removeEventListener(`change`,n),l.remove()}}}let U=V.createProgram();if(V.attachShader(U,oe(V,V.VERTEX_SHADER,`#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`)),V.attachShader(U,oe(V,V.FRAGMENT_SHADER,ae)),V.linkProgram(U),!V.getProgramParameter(U,V.LINK_STATUS))throw Error(V.getProgramInfoLog(U));V.useProgram(U),V.bindBuffer(V.ARRAY_BUFFER,V.createBuffer()),V.bufferData(V.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),V.STATIC_DRAW);let de=V.getAttribLocation(U,`a`);V.enableVertexAttribArray(de),V.vertexAttribPointer(de,2,V.FLOAT,!1,0,0);let W={};for(let e of`uRes uFit uRot uHarm uShape uWallInfo uStones uTones uStoneN uTheta0 uCol uSeason uFloat uSheet uRect uOff uMix uKoi uBody uPar uTime uRipples uFood uMouth`.split(` `))W[e]=V.getUniformLocation(U,e);V.activeTexture(V.TEXTURE0),V.bindTexture(V.TEXTURE_2D,V.createTexture()),V.pixelStorei(V.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),V.pixelStorei(V.UNPACK_COLORSPACE_CONVERSION_WEBGL,V.NONE),V.texImage2D(V.TEXTURE_2D,0,V.RGBA8,V.RGBA,V.UNSIGNED_BYTE,S);for(let[e,t]of[[V.TEXTURE_MIN_FILTER,V.NEAREST],[V.TEXTURE_MAG_FILTER,V.NEAREST],[V.TEXTURE_WRAP_S,V.CLAMP_TO_EDGE],[V.TEXTURE_WRAP_T,V.CLAMP_TO_EDGE]])V.texParameteri(V.TEXTURE_2D,e,t);S.close?.(),V.uniform1i(W.uSheet,0),V.uniform2f(W.uRot,Math.cos(d.rotation),Math.sin(d.rotation)),V.uniform2fv(W.uHarm,g.harmonics),V.uniform4f(W.uShape,d.a,d.b,d.coping,d.overhang),V.uniform4f(W.uWallInfo,d.wall,d.course,d.brick,d.mortar),V.uniform4fv(W.uStones,g.stones);let fe=/* @__PURE__ */ new Float32Array(48);fe.set(g.tones),V.uniform4fv(W.uTones,fe),V.uniform1i(W.uStoneN,d.stones.length),V.uniform1f(W.uTheta0,d.theta0);let pe=null,me=null;function he(){let{set:e,dark:t}=P();pe=e,me=ee(e,t),V.uniform3fv(W.uCol,te(me))}he();let G=T(1/60),ge=D(z.state),K=0,_e=/* @__PURE__ */ new Float32Array(32),ve=0;function ye(e,t,n){_e.set([e,t,K*i.waterSpeed,n],ve*4),ve=(ve+1)%8}function be(){for(let e of z.drain()){let t=z.state;e.type===`eat`||e.type===`bite`?ye(...L(e.x,e.y),e.type===`eat`?.5:.3):t.depth<.6&&ye(...L(t.x-Math.cos(t.heading)*M*.9,t.y-Math.sin(t.heading)*M*.9),.35*e.strength*(1-.6*t.depth))}}function xe(e){if(!i.fixedStep)return z.step(e),K+=Math.min(e,.25),ge=D(z.state),be(),D(z.state);let t=G.advance(e);for(let e=0;e<t;e++)ge=D(z.state),z.step(G.step),K+=G.step,be();return O(ge,D(z.state),G.alpha)}let Se=[{x:0,v:0},{x:0,v:0}],Ce=null,we=0,q=null,Te=()=>{q=l.getBoundingClientRect(),we=(q.top+q.height/2-innerHeight/2)/innerHeight},Ee=e=>{e.pointerType!==`touch`&&(q||Te(),Ce=[(e.clientX-q.left-q.width/2)/innerWidth,(e.clientY-q.top-q.height/2)/innerHeight])},De=()=>{q=null};addEventListener(`pointermove`,Ee,{passive:!0}),addEventListener(`scroll`,De,{passive:!0}),addEventListener(`resize`,De,{passive:!0});let Oe=.022;function ke(e){if(!i.parallax||s())return[0,0];q||Te();let t=j(Ce,we);return Se=Se.map((n,r)=>A(n,t[r],e,5)),[Se[0].x*Oe,Se[1].x*Oe]}let Ae=D(z.state),J=[0,0];function Y(){let e=F();V.viewport(0,0,e.width,e.height),V.uniform2f(W.uRes,e.width,e.height),V.uniform3f(W.uFit,e.scale,e.cx,e.cy);let n=Ae;if(s()){let e=I(.05,.02);n={x:e[0],y:e[1],heading:-.35,phase:0,stroke:0,bend:-.25,depth:.25}}let r=k(w,n.phase,n.stroke);i.tailBlend||(r.phaseMix=0);let a=/* @__PURE__ */ new Float32Array(16),o=/* @__PURE__ */ new Float32Array(8);r.frames.forEach((e,t)=>{let n=x.rects.slice(e*6,e*6+6);a.set(n.slice(0,4),t*4),o.set([n[4]-x.head[0],n[5]-x.head[1]],t*2)}),V.uniform4fv(W.uRect,a),V.uniform2fv(W.uOff,o),V.uniform2f(W.uMix,r.phaseMix,r.strokeMix);let[c,l]=L(n.x,n.y);V.uniform4f(W.uKoi,c,l,Math.cos(n.heading),Math.sin(n.heading)),V.uniform3f(W.uBody,N,n.bend/M,n.depth),V.uniform2f(W.uPar,J[0],J[1]),V.uniform1f(W.uTime,s()?7:K*i.waterSpeed),V.uniform4fv(W.uRipples,_e),V.uniform4fv(W.uFood,le(z.state,M,L));let u=L(n.x+Math.cos(n.heading)*t*M,n.y+Math.sin(n.heading)*t*M);V.uniform3f(W.uMouth,u[0],u[1],+(!s()&&z.state.mouth>0)),V.uniform1i(W.uSeason,ne(i.season)),V.uniform4fv(W.uFloat,ie(re(i.season,s()?7:K*i.waterSpeed,(e,t)=>p(d,e,t)))),V.drawArrays(V.TRIANGLES,0,3),H.frames++}let X=!1,Z=0,Q=0,je=16.7,Me=0;function Ne(e){if(Z=0,!X||document.hidden||s())return;let t=Q?e-Q:0;if(Q&&(je+=(Math.min(t,50)-je)*.1),Me++,je>=11||Me%2==0){let t=performance.now(),n=Q?(e-Q)/1e3:0;Q=e,Ae=xe(n),J=ke(Math.min(n,.1)),Y(),H.cpu.length<600&&H.cpu.push(performance.now()-t)}Z=requestAnimationFrame(Ne)}function $(){Q=0,G.reset(),s()?Y():X&&!Z&&(Z=requestAnimationFrame(Ne))}let Pe=new IntersectionObserver(([e])=>{X=e.isIntersecting,H.visible=X,X&&$()});Pe.observe(l);let Fe=new ResizeObserver(()=>{q=null,(s()||!X)&&Y()});Fe.observe(e);let Ie=()=>$();document.addEventListener(`visibilitychange`,Ie);let Le=()=>{he(),Y()};o.addEventListener(`change`,Le),a.addEventListener(`change`,$);function Re(e,t){return s()||p(d,e,t)>-d.overhang?!1:(ye(e,t,1),z.feed(...I(e,t)),!0)}function ze(e){let t=F(),n=l.getBoundingClientRect(),r=(e.clientX-n.left)/n.width*t.width,i=(e.clientY-n.top)/n.height*t.height;Re((r-t.cx)/t.scale+J[0]*.4,(i-t.cy)/t.scale+J[1]*.4)}return l.addEventListener(`pointerdown`,ze),l.addEventListener(`webglcontextlost`,e=>e.preventDefault()),Y(),$(),{canvas:l,gl:V,koi:z,shape:d,stats:H,draw:Y,feed:Re,get palette(){return pe},get colors(){return B.map(e=>me[e].map(e=>Math.round(e*255)))},set(e){Object.assign(i,e),e.label&&l.setAttribute(`aria-label`,e.label),he(),Y(),$()},get mouth(){let e=F(),n=z.state,[r,i]=L(n.x+Math.cos(n.heading)*t*M,n.y+Math.sin(n.heading)*t*M),a=1/e.scale,o=r-Math.cos(n.heading)*a*1.5,s=i-Math.sin(n.heading)*a*1.5;return{x:r,y:i,open:n.mouth>0,notch:[Math.floor(o*e.scale+e.cx),Math.floor(s*e.scale+e.cy)]}},stepAndDraw(e){Ae=xe(e),Y()},destroy(){Pe.disconnect(),Fe.disconnect(),document.removeEventListener(`visibilitychange`,Ie),o.removeEventListener(`change`,Le),a.removeEventListener(`change`,$),removeEventListener(`pointermove`,Ee),removeEventListener(`scroll`,De),removeEventListener(`resize`,De),Z&&cancelAnimationFrame(Z),V.getExtension(`WEBGL_lose_context`)?.loseContext(),l.remove()}}}function le(e,t,n){let r=/* @__PURE__ */ new Float32Array(12);return e.foods.slice(-3).forEach((t,i)=>{let a=e.time-t.born,o=8-a,s=Math.min(1,a/.2);o<2.5&&(s*=.25+.75*(.5+.5*Math.cos(2*Math.PI*(2+(2.5-o)*1.6)*(2.5-o)))),o<=0&&(s=0);let[c,l]=n(t.x,t.y);r.set([c,l,H(t),Math.max(0,s)],i*4)}),r}function ue(e,t,n,r,i,a,o,s){return function(){let c=t(),l=e.getContext(`2d`),{set:u,dark:d}=r(),f=ee(u,d),p=e=>f[e].map(e=>Math.round(e*255)),m=l.createImageData(c.width,c.height),[h,g,_,v,y,b]=i.rects.slice(o*6,o*6+6),x=Math.max(1,Math.round(_/s*c.scale)),S=Math.max(1,Math.round(v/s*c.scale)),C=document.createElement(`canvas`);C.width=x,C.height=S;let w=C.getContext(`2d`);w.imageSmoothingEnabled=!1,w.drawImage(a,h,g,_,v,0,0,x,S);let T=w.getImageData(0,0,x,S).data,E=Math.round(c.cx+((y-i.head[0])/s+.2)*c.scale),D=Math.round(c.cy+(b-i.head[1])/s*c.scale),O=(e,t)=>{let n=e-E,r=t-D;return n<0||r<0||n>=x||r>=S?0:T[(r*x+n)*4+3]},k=1/c.scale,A=[-.6,-.8];for(let e=0;e<c.height;e++)for(let t=0;t<c.width;t++){let r=W(t,c.height-1-e),i=(t+.5-c.cx)/c.scale,a=(e+.5-c.cy)/c.scale,o=de(n,i,a),s=null;if(o>0)de(n,i-.016,a-.026)<0&&(s=p(`ground`));else if(-o<n.coping){let e=((Math.atan2(a,i)-n.rotation-n.theta0)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);if(n.stones.some(t=>Math.abs(e-t.start)*.8<n.mortar))s=p(`gap`);else{s=p((n.stones.find(t=>e>=t.start&&e<t.end)??n.stones[0]).tone>0?`stoneA`:`stoneB`);let t=Math.hypot(i,a)||1,r=(i*A[0]+a*A[1])/t,c=-o<k?r:-o>n.coping-k?-r:0;c>.25?s=p(`stoneHi`):c<-.25&&(s=p(`stoneLo`))}}else{let i=1-(-o-n.coping)/.1;if(s=p(i>0&&i*i*.8>r?`deep`:`water`),O(t,e)>128){let n=((e-D)*x+(t-E))*4,[r,i,a]=[T[n],T[n+1],T[n+2]],o=(Math.max(r,i,a)-Math.min(r,i,a))/255,c=(.2126*r+.7152*i+.0722*a)/255;s=p(o>.22?`koiSpot`:c>.55?`koiLight`:`koiMid`)}else Math.max(O(t+1,e),O(t-1,e),O(t,e+1),O(t,e-1))>128&&(s=p(`outline`))}s&&m.data.set([...s,255],(e*c.width+t)*4)}l.putImageData(m,0,0)}}function de(e,t,n){let r=Math.cos(e.rotation),i=Math.sin(e.rotation),a=t*r+n*i,o=-t*i+n*r,s=Math.atan2(o,a),c=e.a*e.b/Math.hypot(e.b*Math.cos(s),e.a*Math.sin(s)),l=1;return e.harmonics.forEach(([e,t],n)=>l+=e*Math.cos((n+1)*s+t)),Math.hypot(a,o)-c*l}function W(e,t){let n=t&7,r=n^e&7;return(((r&1)<<5|(n&1)<<4|(r&2)<<2|(n&2)<<1|(r&4)>>1|(n&4)>>2)+.5)/64}export{ce as KOI_LENGTH,W as bayer,H as foodCells,U as mountPond};