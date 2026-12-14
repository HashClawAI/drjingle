const menu = document.querySelector('.dj-header button[aria-controls="nav"]');
const nav = document.querySelector('#nav');
if (menu && nav) {
  function toggle(open) {
    nav.classList.toggle('open',open);
    menu.setAttribute('aria-expanded',String(open));
    menu.firstElementChild.src = open ? '/harbour/x.svg' : '/harbour/menu.svg';
    if (open) nav.querySelector('a')?.focus({preventScroll:true});
  }
  menu.addEventListener('click',()=>toggle(!nav.classList.contains('open')));
  document.addEventListener('click', e=>{if(!menu.contains(e.target)) toggle(false)});
  document.addEventListener('keydown', e=>{
    if(e.key==='Escape' && nav.classList.contains('open')) { toggle(false); menu.focus(); }
  });
  document.addEventListener('focusin',e=>{
    if (!nav.contains(e.target) && !menu.contains(e.target)) toggle(false);
  });
}
