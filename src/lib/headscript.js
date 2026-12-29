// The blocking script in <head>. It sets data-season and data-mode before the first paint,
// so the page never flashes the wrong palette, and --dp, one screen pixel (boot.js sets it again
// after a zoom). Later, a change of the root costs a new style for each element. Keep it tiny. It must agree with
// seasonFor and resolveMode in season.js (a test checks this).
// ?season=NAME overrides the date (review and tests).
// With the season switcher on (site.json "seasonSwitcher": true), a stored choice
// (localStorage "season") comes after ?season= and before the date. "auto" is not stored.
const NAMES = "/^(winter|spring|summer|autumn)$/";

export function headScript(seasonSwitcher = false) {
  const stored = seasonSwitcher
    ? `if(!${NAMES}.test(s||"")){try{s=localStorage.getItem("season")}catch(e){}}`
    : "";
  return `(function(){var d=document.documentElement,s,m;try{s=new URLSearchParams(location.search).get("season")}catch(e){}${stored}if(!${NAMES}.test(s||"")){var n=new Date().getMonth();s=n==11||n<2?"winter":n<5?"spring":n<8?"summer":"autumn"}try{m=localStorage.getItem("mode")}catch(e){}if(m!=="light"&&m!=="dark")m=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.season=s;d.dataset.mode=m;d.style.setProperty("--dp",1/devicePixelRatio+"px")})()`;
}

export const HEAD_SCRIPT = headScript(false);
