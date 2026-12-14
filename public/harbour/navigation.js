(()=>{
const $=s=>document.querySelector(s);
const menu = $('.dj-header button');
function toggle(open) {
  $('#nav').classList.toggle('open',open);
  menu.setAttribute('aria-expanded',String(open));
  menu.firstElementChild.src = open ? '/harbour/x.svg' : '/harbour/menu.svg';
}
document.addEventListener('click', e=>toggle(menu.contains(e.target) && !$('#nav').classList.contains('open')));
document.addEventListener('keydown', e=>{if(e.key==='Escape')toggle(false)});

})();

const learning = document.getElementById('transformer-learning');
if (learning) {
  const learn = document.querySelector('#nav a[href$="#transformer-learning"]');
  const home = document.querySelector('#nav a[aria-current]');
  const language = document.querySelector('[data-language-switch]');
  new IntersectionObserver(([entry])=>{
    const active = entry.isIntersecting;
    (active ? home : learn)?.removeAttribute('aria-current');
    (active ? learn : home)?.setAttribute('aria-current','page');
    if(language)language.hash=active?'transformer-learning':'';
  },{rootMargin:'-95px 0px -95px 0px'}).observe(learning);
}
