(() => {
 "use strict";
 const chapters=globalThis.AtlasChapters;
 const $=id=>document.getElementById(id);
 const refs=[
  {author:"Vaswani et al., 2017",title:"Attention Is All You Need",url:"https://arxiv.org/html/1706.03762",detail:"Section 3 introduces the encoder, decoder, scaled dot-product attention, multiple heads, the feed-forward network and position encoding. The original decoder also reads the encoder output."},
  {author:"Radford et al., 2018",title:"Improving Language Understanding by Generative Pre-Training",url:"https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf",detail:"Section 3.1 describes generative pretraining with a conditional language-modeling objective and a Transformer decoder that predicts a token from its prefix."},
  {author:"Xiong et al., 2020",title:"On Layer Normalization in the Transformer Architecture",url:"https://arxiv.org/abs/2002.04745",detail:"The authors compare training behavior when normalization sits inside or outside a residual branch. This explains the distinction between our Pre-LN model and the original architecture."},
  {author:"Jain and Wallace, 2019",title:"Attention is not Explanation",url:"https://arxiv.org/abs/1902.10186",detail:"The authors investigate whether attention weights explain predictions across several NLP tasks. Consider the architectures they tested when interpreting the findings for this model or for Transformers more broadly."}
 ];
 const symbols=[
  ["xᵢ, tᵢ","Token or token ID at sequence position i. The subscript identifies the position. The ID selects a vocabulary entry. See the notation for each chapter."],
  ["p(a | b)","Conditional probability. The known condition b is on the right of the bar, and the event a being predicted is on the left."],
  ["θ","The model parameters collectively. Training updates them. The numerical experiments keep them fixed."],
  ["T, d","T is sequence length and d is representation width. The starting example has T = 6 and d = 12."],
  ["ℝᵐˣⁿ","The space of real matrices with m rows and n columns. The pair m × n gives the shape."],
  ["E, P","Token and position embedding tables. Look up one row by token ID and the other by position."],
  ["Q, K, V","Query, key and value matrices. A query matches against keys to determine how to combine the corresponding values."],
  ["W, Wᵀ","W usually denotes a learned weight matrix. Superscript T denotes its transpose, which exchanges rows and columns."],
  ["dₖ, √dₖ","The query and key dimension of one head, and its square root. Divide the dot product by √dₖ."],
  ["M, Aᵢⱼ","M is the causal mask. Aᵢⱼ is the weight that position i assigns to source position j."],
  ["Σ, ∏","Sum and product. Add or multiply the terms over the indicated index."],
  ["LN, ReLU","LayerNorm adjusts the scale of coordinates within one position. ReLU sets negative values to zero and retains nonnegative values."],
  ["z, τ","z is a candidate’s raw score. Positive decoding temperature τ controls the concentration of the output distribution."],
  ["ln, exp","Natural logarithm and exponential with base e. These functions are inverses."],
  ["L, ∇θL","Loss and its gradient with respect to the parameters. The gradient gives the local sensitivity of loss to small parameter changes."]
 ];
 let current=0,view="theory";
 const route=(i,v)=>"#chapter-"+(i+1)+(v==="lab"?"-lab":"");
 const parse=()=>{const m=location.hash.match(/^#chapter-([1-8])(-lab)?$/);return m?{i:Number(m[1])-1,v:m[2]?"lab":"theory"}:null};
 function scrollToReader(){const target=window.matchMedia("(max-width:760px)").matches?$("reader"):$("chapter-title");target.scrollIntoView({block:"start",behavior:"instant"})}
 function tabs(v){
  view=v;const lab=v==="lab";
  $("lab-tab").setAttribute("aria-selected",String(lab));$("theory-tab").setAttribute("aria-selected",String(!lab));
  $("lab-tab").tabIndex=lab?0:-1;$("theory-tab").tabIndex=lab?-1:0;
  $("theory").hidden=lab;$("experiment-panel").hidden=!lab;
  if(lab)AtlasExperiments.mount($("lab"),current);
 }
 function load(i,v){
  current=i;const c=chapters[i];
  document.querySelectorAll(".edition-switch, .dj-locale-switch").forEach(link=>{link.hash=route(i,v)});
  $("chapter-no").textContent="Chapter "+(i+1)+" of 8";$("chapter-en").textContent=c.english;
  $("chapter-title").textContent=c.title;$("chapter-intro").textContent=c.intro;
  $("formula").innerHTML=c.formula;$("notation").innerHTML=c.notation;
  $("prose").innerHTML=c.sections.map(s=>'<section class="prose-block"><h3>'+s.heading+'</h3>'+s.html+'</section>').join("");
  $("question").textContent=c.question;$("answer").innerHTML=c.answer;$("solution").open=false;
  $("citations").innerHTML="Further reading　"+c.refs.map(n=>'<a href="'+refs[n-1].url+'" target="_blank" rel="noopener">['+n+'] '+refs[n-1].author+'</a>').join("　");
  $("toc").querySelectorAll("a").forEach((a,j)=>j===i?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  $("prev").hidden=!i;$("prev").textContent=i?"Previous · "+chapters[i-1].name:"";
  $("next").textContent=i<7?"Next · "+chapters[i+1].name:"View references";
  document.title=c.name+" · Interactive Transformer Notes";
  $("contents-btn").parentElement.classList.remove("expanded");$("contents-btn").setAttribute("aria-expanded","false");$("contents-btn").lastElementChild.textContent="Expand";
  tabs(v);
  AtlasMotion.showChapter(i);
 }
 function go(i,v,scroll=true){
  const hash=route(i,v);
  if(location.hash!==hash){try{history.pushState(null,"",hash)}catch{location.hash=hash}}
  load(i,v);if(scroll){scrollToReader();$("chapter-title").focus({preventScroll:true})}
 }
 function showDialog(title,html){
  $("dialog-title").textContent=title;$("dialog-body").innerHTML=html;
  $("dialog").showModal();$("dialog").scrollTop=0;
 }
 function bibliog(){
  showDialog("References and model details",refs.map((r,i)=>'<section class="reference"><h3>['+(i+1)+'] '+r.author+'</h3><a class="source-title" href="'+r.url+'" target="_blank" rel="noopener" lang="en">'+r.title+'</a><p>'+r.detail+'</p></section>').join("")+
  '<section class="reference"><h3>Scope of the teaching model</h3><p>The 1,944 trainable parameters were learned from 324 Chinese weather-and-outing examples (81 distinct sentences). The model has one block, one head and 22 vocabulary entries. English token glosses preserve the original IDs. Explore a forward pass, the loss on a reference sentence and changes in probability after an input substitution. The small training set supports the comparisons illustrated here.</p></section>');
 }
 $("toc").innerHTML=chapters.map((c,i)=>'<a href="'+route(i,"theory")+'" data-n="'+i+'"><span class="toc-n">'+String(i+1).padStart(2,"0")+'</span>'+c.name+'</a>').join("");
 $("toc").onclick=e=>{const a=e.target.closest("a");if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();go(+a.dataset.n,"theory")};
 $("contents-btn").onclick=e=>{const open=e.currentTarget.parentElement.classList.toggle("expanded");e.currentTarget.setAttribute("aria-expanded",String(open));e.currentTarget.lastElementChild.textContent=open?"Collapse":"Expand"};
 $("read").onclick=e=>{e.preventDefault();go(0,"theory")};$("try").onclick=e=>{e.preventDefault();go(0,"lab")};
 $("navread").onclick=e=>{e.preventDefault();go(current,"theory")};
 function changeTab(v){go(current,v,false);$(v==="lab"?"lab-tab":"theory-tab").focus({preventScroll:true})}
 $("theory-tab").onclick=()=>changeTab("theory");$("lab-tab").onclick=()=>changeTab("lab");
 document.querySelector(".views").onkeydown=e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();changeTab(e.key==="Home"?"theory":e.key==="End"?"lab":view==="lab"?"theory":"lab")};
 $("to-lab").onclick=()=>{go(current,"lab");$("lab-tab").focus({preventScroll:true})};
 $("prev").onclick=()=>{if(current>0)go(current-1,"theory")};$("next").onclick=()=>current===7?bibliog():go(current+1,"theory");
 $("papers").onclick=bibliog;$("symbols").onclick=()=>showDialog("Notation",'<p class="dialog-sub">Each position’s representation is a row vector. A matrix shape gives the number of rows first and columns second.</p><table class="symbols"><thead><tr><th>Symbol</th><th>Meaning</th></tr></thead><tbody>'+symbols.map(([s,meaning])=>'<tr><td>'+s+'</td><td>'+meaning+'</td></tr>').join("")+'</tbody></table>');
 $("close").onclick=()=>$("dialog").close();
 $("dialog").onclick=e=>{if(e.target===$("dialog")){const r=$("dialog").getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$("dialog").close()}};
 const init=parse();load(init?.i??0,init?.v??"theory");if(init)requestAnimationFrame(scrollToReader);
 window.addEventListener("hashchange",()=>{const dest=parse();if(dest){load(dest.i,dest.v);scrollToReader()}});
})();
