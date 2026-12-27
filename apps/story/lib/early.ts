// The script that runs in <head>, before the first paint. It reads the phone's real state, picks the
// mode with chooseQuality, and writes it on <html>, because the page's layout depends on it. Deciding
// before paint means the page never changes height after she has started to read. In live mode it also
// arms the loader (data-loading) and, at the top of the page, the intro (data-intro), so the
// header does not show before its moment.
import { INTRO_SCROLL_SLACK } from './intro';
import { GIVE_UP_S } from './loader';
import { chooseQuality } from './quality';

export const EARLY_SCRIPT = `(function(){
try{
var d=document.documentElement,n=navigator,c=n.connection||{};
var webgl=false;
try{var cv=document.createElement('canvas');var g=cv.getContext('webgl2')||cv.getContext('webgl');
if(g){webgl=true;var l=g.getExtension&&g.getExtension('WEBGL_lose_context');if(l)l.loseContext();}}catch(e){}
var q=(${chooseQuality.toString()})({
effectiveType:c.effectiveType,saveData:c.saveData===true,deviceMemory:n.deviceMemory,
reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
viewportWidth:d.clientWidth,webgl:webgl});
d.dataset.mode=q.mode;
if(q.tier)d.dataset.tier=q.tier;
if(q.reason)d.dataset.reason=q.reason;
d.dataset.cap=String(q.pixelRatioCap);
if(q.mode==='live'){d.dataset.boot='1';
// The loader covers the page until the stage has drawn; the intro plays only on arrival at the top.
d.dataset.loading='';
if((window.scrollY||0)<=${INTRO_SCROLL_SLACK})d.dataset.intro='';
// Here and not in React: if the stage has not drawn by then, even if React never started, the page opens.
setTimeout(function(){if(d.dataset.stage!=='ready'){delete d.dataset.loading;delete d.dataset.intro;}},${GIVE_UP_S * 1000});}
}catch(e){}
})();`;
