const demo=document.querySelector('.prediction');
const cn=document.documentElement.lang.startsWith('zh');
const buttons=demo.querySelectorAll('button');
function predict(i){
  const sample=WordModel.prompts[i];
  const results=WordModel.run(sample.tokens).predictions.slice(0,3);
  demo.querySelector('h3').firstChild.textContent=cn?sample.text:'It’s '+buttons[i].textContent.toLowerCase()+'. Remember to bring';
  buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
  demo.querySelector('ol').replaceChildren(...results.map(({token,prob})=>{
    const item=document.createElement('li');
    const bar=document.createElement('progress');
    bar.value=prob;
    bar.setAttribute('aria-label',token);
    const percent=document.createElement('output');
    percent.textContent=(prob*100).toFixed(1)+'%';
    item.append(token,bar,percent);
    return item;
  }));
}
const observer=new IntersectionObserver(async entries=>{
  if(!entries.some(e=>e.isIntersecting))return;
  observer.disconnect();
  try {
    await import('/labs/transformer-3d/model.js');
    if(!cn)await import('/labs/english-token-labels.js');
    buttons.forEach((b,i)=>b.onclick=()=>predict(i));
    predict(0);
  }catch{
    demo.querySelector('p').textContent=cn?'模型未加载，请打开基础版。':'Model unavailable. Open the basic lab.';
  }
},{rootMargin:'350px'});
observer.observe(demo);
