(() => {
 "use strict";
 const chapters=globalThis.AtlasChapters;
 const $=id=>document.getElementById(id);
 const refs=[
  {author:"Vaswani 等，2017",title:"Attention Is All You Need",url:"https://arxiv.org/html/1706.03762",detail:"第 3 节给出编码器、解码器、缩放点积注意力、多头机制、前馈网络与位置编码。对照原论文时，留意原版解码器还会读取编码器输出。"},
  {author:"Radford 等，2018",title:"Improving Language Understanding by Generative Pre-Training",url:"https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf",detail:"第 3.1 节把生成式预训练写成条件语言建模目标，并说明如何用 Transformer 解码器从前文预测下一词元。"},
  {author:"Xiong 等，2020",title:"On Layer Normalization in the Transformer Architecture",url:"https://arxiv.org/abs/2002.04745",detail:"对比归一化位于残差分支内外时的训练行为。可用来理解本讲义的 Pre-LN 模型与原论文结构的差异。"},
  {author:"Jain 与 Wallace，2019",title:"Attention is not Explanation",url:"https://arxiv.org/abs/1902.10186",detail:"作者用多种 NLP 任务研究注意力权重能否解释预测。阅读时应区分论文所测试的模型、本页的小模型，以及关于所有 Transformer 的一般结论。"}
 ];
 const symbols=[
  ["xᵢ，tᵢ","序列第 i 个词元或其编号。下标指位置；编号用来查词表。具体记号以本章为准。"],
  ["p(a | b)","条件概率。竖线右边是已经知道的 b，左边是要预测的 a。"],
  ["θ","模型参数的总称。它们在训练中更新，在本页的数值实验中固定。"],
  ["T，d","T 是输入序列长度，d 是每个位置的表示维数。本例开头 T = 6，d = 12。"],
  ["ℝᵐˣⁿ","由 m 行 n 列实数组成的矩阵空间。m × n 描述形状。"],
  ["E，P","词元嵌入表与位置嵌入表。分别按词元编号、位置取出一行。"],
  ["Q，K，V","查询、键和值矩阵。分别用来发起匹配、提供匹配线索和提供被汇集的信息。"],
  ["W，Wᵀ","W 通常是可学习的权重矩阵。上标 T 表示转置，即行列互换。"],
  ["dₖ，√dₖ","一个注意力头的查询和键的维度，以及它的平方根。缩放点积时除以 √dₖ。"],
  ["M，Aᵢⱼ","M 表示因果遮罩，Aᵢⱼ 表示位置 i 从位置 j 汇集信息的权重。"],
  ["Σ，∏","求和与求积。沿指定的一组位置，把每一项相加或相乘。"],
  ["LN，ReLU","层归一化在单个位置内调节各分量尺度。ReLU 把负值置零，保留非负值。"],
  ["z，τ","z 是候选词元的原始分数，τ 是解码温度。正温度控制概率分布的集中程度。"],
  ["ln，exp","自然对数和以 e 为底的指数函数，两者互为反函数。"],
  ["L，∇θL","损失及其对参数的梯度。梯度描述参数发生微小变化时损失的局部变化。"]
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
  $("chapter-no").textContent="第 "+(i+1)+" 章 / 共 8 章";$("chapter-en").textContent=c.english;
  $("chapter-title").textContent=c.title;$("chapter-intro").textContent=c.intro;
  $("formula").innerHTML=c.formula;$("notation").innerHTML=c.notation;
  $("prose").innerHTML=c.sections.map(s=>'<section class="prose-block"><h3>'+s.heading+'</h3>'+s.html+'</section>').join("");
  $("question").textContent=c.question;$("answer").innerHTML=c.answer;$("solution").open=false;
  $("citations").innerHTML="本章阅读　"+c.refs.map(n=>'<a href="'+refs[n-1].url+'" target="_blank" rel="noopener">['+n+'] '+refs[n-1].author+'</a>').join("　");
  $("toc").querySelectorAll("a").forEach((a,j)=>j===i?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  $("prev").hidden=!i;$("prev").textContent=i?"上一章 · "+chapters[i-1].name:"";
  $("next").textContent=i<7?"下一章 · "+chapters[i+1].name:"查看参考文献";
  document.title=c.name+" · Transformer 研究讲义";
  $("contents-btn").parentElement.classList.remove("expanded");$("contents-btn").setAttribute("aria-expanded","false");$("contents-btn").lastElementChild.textContent="展开";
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
  showDialog("参考文献与教学模型",refs.map((r,i)=>'<section class="reference"><h3>['+(i+1)+'] '+r.author+'</h3><a class="source-title" href="'+r.url+'" target="_blank" rel="noopener" lang="en">'+r.title+'</a><p>'+r.detail+'</p></section>').join("")+
  '<section class="reference"><h3>教学模型的适用范围</h3><p>本页的 1,944 个可训练参数来自 324 条自编的天气与出门例句（81 种不同句子）。模型使用 1 层、1 个注意力头和 22 个词元。实验展示前向计算、给定参考句的损失和输入替换后的概率变化。训练数据的规模与覆盖范围只支持这里的教学比较。</p></section>');
 }
 $("toc").innerHTML=chapters.map((c,i)=>'<a href="'+route(i,"theory")+'" data-n="'+i+'"><span class="toc-n">'+String(i+1).padStart(2,"0")+'</span>'+c.name+'</a>').join("");
 $("toc").onclick=e=>{const a=e.target.closest("a");if(!a||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();go(+a.dataset.n,"theory")};
 $("contents-btn").onclick=e=>{const open=e.currentTarget.parentElement.classList.toggle("expanded");e.currentTarget.setAttribute("aria-expanded",String(open));e.currentTarget.lastElementChild.textContent=open?"收起":"展开"};
 $("read").onclick=e=>{e.preventDefault();go(0,"theory")};$("try").onclick=e=>{e.preventDefault();go(0,"lab")};
 $("navread").onclick=e=>{e.preventDefault();go(current,"theory")};
 function changeTab(v){go(current,v,false);$(v==="lab"?"lab-tab":"theory-tab").focus({preventScroll:true})}
 $("theory-tab").onclick=()=>changeTab("theory");$("lab-tab").onclick=()=>changeTab("lab");
 document.querySelector(".views").onkeydown=e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;e.preventDefault();changeTab(e.key==="Home"?"theory":e.key==="End"?"lab":view==="lab"?"theory":"lab")};
 $("to-lab").onclick=()=>{go(current,"lab");$("lab-tab").focus({preventScroll:true})};
 $("prev").onclick=()=>{if(current>0)go(current-1,"theory")};$("next").onclick=()=>current===7?bibliog():go(current+1,"theory");
 $("papers").onclick=bibliog;$("symbols").onclick=()=>showDialog("符号索引",'<p class="dialog-sub">本讲义把每个位置的表示写成行向量。矩阵左边的数量指行数，右边指列数。</p><table class="symbols"><thead><tr><th>符号</th><th>怎么读</th></tr></thead><tbody>'+symbols.map(([s,meaning])=>'<tr><td>'+s+'</td><td>'+meaning+'</td></tr>').join("")+'</tbody></table>');
 $("close").onclick=()=>$("dialog").close();
 $("dialog").onclick=e=>{if(e.target===$("dialog")){const r=$("dialog").getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$("dialog").close()}};
 const init=parse();load(init?.i??0,init?.v??"theory");if(init)requestAnimationFrame(scrollToReader);
 window.addEventListener("hashchange",()=>{const dest=parse();if(dest){load(dest.i,dest.v);scrollToReader()}});
})();
